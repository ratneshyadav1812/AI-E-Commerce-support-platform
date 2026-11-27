from datetime import datetime, timezone
from typing import Optional, Tuple
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import bad_request, conflict, forbidden, not_found
from app.db.models import Escalation, Message, Refund, Ticket, User
from app.services.audit_service import record_audit_event
from app.services.order_service import get_order_eligibility_snapshot, get_order_for_user


def create_refund_request(
    db: Session,
    *,
    actor: User,
    order_id: str,
    amount: float,
    reason: str,
    ticket_id: Optional[int] = None,
    idempotency_key: Optional[str] = None,
) -> Tuple[Refund, bool, Optional[Escalation], bool]:
    """
    Validate and create a refund record strictly on the server.

    Returns:
        (refund, escalated_to_human, escalation_obj, is_idempotent_replay)
    """
    settings = get_settings()
    clean_key = idempotency_key.strip() if idempotency_key and idempotency_key.strip() else None

    # 1. Idempotency guard: replay exact same refund without creating a duplicate
    if clean_key:
        existing = db.query(Refund).filter(Refund.idempotency_key == clean_key).first()
        if existing is not None:
            if actor.role == "customer" and existing.requested_by != actor.id:
                raise forbidden("Idempotency key belongs to another user.")
            return existing, existing.status == "pending_review", None, True

    # 2. Verify order exists and belongs to the customer (unless staff)
    order = get_order_for_user(db, order_id, actor)

    # Verify ticket ownership if ticket_id is supplied
    ticket: Optional[Ticket] = None
    if ticket_id is not None:
        ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
        if ticket is None:
            raise not_found("Ticket not found.")
        if actor.role == "customer" and ticket.customer_id != actor.id:
            raise forbidden("You do not have permission to link this ticket.")

    # 3. Check order delivery status
    if order.status != "delivered" or order.delivery_date is None:
        record_audit_event(
            db,
            actor_id=actor.id,
            actor_role=actor.role,
            action="refund_rejected_policy",
            entity_type="order",
            entity_id=order.id,
            details={"reason": "ORDER_NOT_DELIVERED", "amount": amount},
        )
        db.commit()
        raise bad_request(
            f"Order {order.id} is currently '{order.status}' and has not been delivered yet.",
            code="ORDER_NOT_DELIVERED",
        )

    # 4. Check return window policy
    snapshot = get_order_eligibility_snapshot(db, order)
    if not snapshot["is_within_return_window"]:
        record_audit_event(
            db,
            actor_id=actor.id,
            actor_role=actor.role,
            action="refund_rejected_policy",
            entity_type="order",
            entity_id=order.id,
            details={"reason": "RETURN_WINDOW_EXPIRED", "amount": amount},
        )
        db.commit()
        raise bad_request(
            (
                f"Return window expired: {order.item_category} orders allow returns within "
                f"{snapshot['return_window_days']} days of delivery "
                f"(delivered {snapshot['days_since_delivery']} days ago)."
            ),
            code="RETURN_WINDOW_EXPIRED",
        )

    # 5. Prevent duplicate / excessive refunds
    remaining = snapshot["remaining_refundable_amount"]
    if remaining <= 0:
        record_audit_event(
            db,
            actor_id=actor.id,
            actor_role=actor.role,
            action="refund_rejected_duplicate",
            entity_type="order",
            entity_id=order.id,
            details={"reason": "DUPLICATE_REFUND", "amount": amount},
        )
        db.commit()
        raise conflict(
            f"Order {order.id} already has a processed or pending refund covering its full refundable amount.",
            code="DUPLICATE_REFUND",
        )
    if amount <= 0:
        raise bad_request("Refund amount must be greater than zero.", code="INVALID_AMOUNT")
    if round(amount, 2) > remaining:
        raise bad_request(
            f"Requested refund ₹{amount:.2f} exceeds remaining refundable amount ₹{remaining:.2f} for order {order.id}.",
            code="EXCEEDS_REFUNDABLE_AMOUNT",
        )

    # 6. Check ₹5,000 threshold — above limit MUST escalate, never auto-process
    if amount > settings.AUTO_REFUND_LIMIT_INR:
        # Ensure standalone refund requests (> ₹5,000) also create a ticket & escalation for staff review
        if ticket is None:
            ticket = Ticket(
                customer_id=order.customer_id,
                order_id=order.id,
                subject=f"High-value refund review for {order.id} (₹{amount:,.2f})",
                description=reason.strip(),
                category="refund",
                status="escalated",
                priority="high",
            )
            db.add(ticket)
            db.flush()
            db.add(
                Message(
                    ticket_id=ticket.id,
                    sender_type="customer",
                    sender_id=actor.id,
                    content=f"Submitted refund request for {order.id} (₹{amount:,.2f}). Reason: {reason.strip()}",
                )
            )

        refund = Refund(
            order_id=order.id,
            ticket_id=ticket.id,
            amount=round(amount, 2),
            reason=reason.strip(),
            status="pending_review",
            idempotency_key=clean_key,
            requested_by=actor.id,
            decision_note=(
                f"Escalated for human review: requested amount ₹{amount:.2f} exceeds "
                f"₹{settings.AUTO_REFUND_LIMIT_INR:.0f} auto-approval limit."
            ),
        )
        db.add(refund)
        db.flush()

        escalation = (
            db.query(Escalation)
            .filter(Escalation.ticket_id == ticket.id, Escalation.decision == "pending")
            .first()
        )
        if escalation is None:
            escalation = Escalation(
                ticket_id=ticket.id,
                summary=(
                    f"High-value refund request of ₹{amount:.2f} for order {order.id} "
                    f"({order.item_name}). Reason: {reason.strip()}"
                ),
                priority="high",
                decision="pending",
            )
            db.add(escalation)
            db.flush()
        ticket.status = "escalated"
        ticket.priority = "high"

        record_audit_event(
            db,
            actor_id=actor.id,
            actor_role=actor.role,
            action="refund_escalated_high_value",
            entity_type="refund",
            entity_id=str(refund.id),
            details={"order_id": order.id, "amount": float(refund.amount), "ticket_id": ticket.id if ticket else None},
        )
        if escalation is not None:
            record_audit_event(
                db,
                actor_id=actor.id,
                actor_role=actor.role,
                action="escalation_created",
                entity_type="escalation",
                entity_id=str(escalation.id),
                details={"ticket_id": ticket.id if ticket else None, "reason": "high_value_refund"},
            )
        db.commit()
        db.refresh(refund)
        if escalation:
            db.refresh(escalation)
        return refund, True, escalation, False

    # 7. Eligible refund <= ₹5,000 -> create simulated processed refund
    refund = Refund(
        order_id=order.id,
        ticket_id=ticket.id if ticket else None,
        amount=round(amount, 2),
        reason=reason.strip(),
        status="processed",
        idempotency_key=clean_key,
        requested_by=actor.id,
        decision_note=(
            f"Auto-processed: within {snapshot['return_window_days']}-day {order.item_category} "
            f"return window and <= ₹{settings.AUTO_REFUND_LIMIT_INR:.0f}."
        ),
    )
    db.add(refund)
    db.flush()

    if ticket is not None:
        ticket.status = "resolved"

    record_audit_event(
        db,
        actor_id=actor.id,
        actor_role=actor.role,
        action="refund_processed",
        entity_type="refund",
        entity_id=str(refund.id),
        details={"order_id": order.id, "amount": float(refund.amount), "ticket_id": ticket.id if ticket else None},
    )
    db.commit()
    db.refresh(refund)
    return refund, False, None, False


def review_refund(
    db: Session,
    *,
    staff_user: User,
    refund_id: int,
    decision: str,
    decision_note: Optional[str] = None,
) -> Refund:
    if staff_user.role not in ("support_agent", "admin"):
        raise forbidden("Only support staff can review refunds.")

    refund = db.query(Refund).filter(Refund.id == refund_id).first()
    if refund is None:
        raise not_found("Refund not found.")
    if refund.status != "pending_review":
        raise conflict(f"Refund #{refund.id} has already been reviewed (status: {refund.status}).")

    now = datetime.now(timezone.utc)
    refund.reviewed_by = staff_user.id
    refund.decision_note = decision_note or (
        "Approved and processed by support staff." if decision == "approved" else "Rejected by support staff."
    )
    refund.status = "processed" if decision == "approved" else "rejected"
    refund.updated_at = now

    if refund.ticket_id is not None:
        ticket = db.query(Ticket).filter(Ticket.id == refund.ticket_id).first()
        if ticket is not None:
            ticket.status = "resolved"
            db.add(
                Message(
                    ticket_id=ticket.id,
                    sender_type="support_agent",
                    sender_id=staff_user.id,
                    content=(
                        f"Refund #{refund.id} for ₹{float(refund.amount):.2f} has been "
                        f"{'approved and processed' if decision == 'approved' else 'rejected'}. "
                        f"Note: {refund.decision_note}"
                    ),
                )
            )
        pending_escs = (
            db.query(Escalation)
            .filter(Escalation.ticket_id == refund.ticket_id, Escalation.decision == "pending")
            .all()
        )
        for esc in pending_escs:
            esc.decision = decision
            esc.assigned_to = staff_user.id
            esc.resolved_at = now
            if decision_note:
                esc.internal_note = decision_note

    record_audit_event(
        db,
        actor_id=staff_user.id,
        actor_role=staff_user.role,
        action=f"refund_{decision}",
        entity_type="refund",
        entity_id=str(refund.id),
        details={"order_id": refund.order_id, "amount": float(refund.amount), "note": refund.decision_note},
    )
    db.commit()
    db.refresh(refund)
    return refund
