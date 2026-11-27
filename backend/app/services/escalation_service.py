from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session

from app.core.exceptions import conflict, forbidden, not_found
from app.db.models import Escalation, Message, Refund, Ticket, User
from app.services.audit_service import record_audit_event


def create_escalation(
    db: Session,
    *,
    ticket: Ticket,
    summary: str,
    priority: str,
    actor_id: Optional[int],
    actor_role: str,
) -> Escalation:
    existing = (
        db.query(Escalation)
        .filter(Escalation.ticket_id == ticket.id, Escalation.decision == "pending")
        .first()
    )
    if existing is not None:
        return existing

    escalation = Escalation(
        ticket_id=ticket.id,
        summary=summary.strip(),
        priority=priority if priority in ("low", "medium", "high", "urgent") else "high",
        decision="pending",
    )
    db.add(escalation)
    db.flush()

    ticket.status = "escalated"
    if priority in ("high", "urgent"):
        ticket.priority = priority

    record_audit_event(
        db,
        actor_id=actor_id,
        actor_role=actor_role,
        action="escalation_created",
        entity_type="escalation",
        entity_id=str(escalation.id),
        details={"ticket_id": ticket.id, "priority": escalation.priority},
    )
    db.commit()
    db.refresh(escalation)
    return escalation


def decide_escalation(
    db: Session,
    *,
    staff_user: User,
    escalation_id: int,
    decision: str,
    internal_note: Optional[str] = None,
    customer_message: Optional[str] = None,
) -> Escalation:
    if staff_user.role not in ("support_agent", "admin"):
        raise forbidden("Only support staff can decide escalations.")

    escalation = db.query(Escalation).filter(Escalation.id == escalation_id).first()
    if escalation is None:
        raise not_found("Escalation not found.")
    if escalation.decision in ("approved", "rejected"):
        raise conflict(f"Escalation #{escalation.id} is already finalized ({escalation.decision}).")

    now = datetime.now(timezone.utc)
    escalation.decision = decision
    escalation.assigned_to = staff_user.id
    if internal_note:
        escalation.internal_note = internal_note.strip()
    if decision in ("approved", "rejected"):
        escalation.resolved_at = now
    escalation.updated_at = now

    ticket = db.query(Ticket).filter(Ticket.id == escalation.ticket_id).first()
    if ticket is not None:
        if decision == "approved":
            ticket.status = "resolved"
        elif decision == "rejected":
            ticket.status = "resolved"
        elif decision == "more_info_requested":
            ticket.status = "awaiting_customer"

        pending_refunds = (
            db.query(Refund)
            .filter(Refund.ticket_id == ticket.id, Refund.status == "pending_review")
            .all()
        )
        for ref in pending_refunds:
            if decision == "approved":
                ref.status = "processed"
                ref.reviewed_by = staff_user.id
                ref.decision_note = internal_note or "Approved via escalation review."
                ref.updated_at = now
                record_audit_event(
                    db,
                    actor_id=staff_user.id,
                    actor_role=staff_user.role,
                    action="refund_approved",
                    entity_type="refund",
                    entity_id=str(ref.id),
                    details={"escalation_id": escalation.id, "amount": float(ref.amount)},
                )
            elif decision == "rejected":
                ref.status = "rejected"
                ref.reviewed_by = staff_user.id
                ref.decision_note = internal_note or "Rejected via escalation review."
                ref.updated_at = now
                record_audit_event(
                    db,
                    actor_id=staff_user.id,
                    actor_role=staff_user.role,
                    action="refund_rejected",
                    entity_type="refund",
                    entity_id=str(ref.id),
                    details={"escalation_id": escalation.id, "amount": float(ref.amount)},
                )

        default_msg = {
            "approved": "Your escalated case has been reviewed and approved by our support specialist.",
            "rejected": "After reviewing your escalated case, our support specialist could not approve the request.",
            "more_info_requested": "Our support specialist needs a bit more information before finalizing your case. Please reply with additional details.",
        }[decision]
        db.add(
            Message(
                ticket_id=ticket.id,
                sender_type="support_agent",
                sender_id=staff_user.id,
                content=(customer_message.strip() if customer_message and customer_message.strip() else default_msg),
            )
        )

    record_audit_event(
        db,
        actor_id=staff_user.id,
        actor_role=staff_user.role,
        action=f"escalation_{decision}",
        entity_type="escalation",
        entity_id=str(escalation.id),
        details={"ticket_id": escalation.ticket_id, "internal_note": internal_note},
    )
    db.commit()
    db.refresh(escalation)
    return escalation
