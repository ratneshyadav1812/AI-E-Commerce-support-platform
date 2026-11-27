import json
from datetime import datetime, timezone
from typing import Any, Dict, List
from sqlalchemy.orm import Session

from app.core.exceptions import not_found
from app.db.models import Order, Refund, User
from app.services.policy_rag import get_return_window_days


def normalize_order_id(order_id: str) -> str:
    return order_id.strip().upper()


def list_orders_for_user(db: Session, user: User) -> List[Order]:
    query = db.query(Order)
    if user.role == "customer":
        query = query.filter(Order.customer_id == user.id)
    return query.order_by(Order.created_at.desc()).all()


def get_order_for_user(db: Session, order_id: str, user: User) -> Order:
    normalized_id = normalize_order_id(order_id)
    order = db.query(Order).filter(Order.id == normalized_id).first()
    if order is None:
        raise not_found("Order not found or inaccessible.", code="ORDER_NOT_FOUND")
    if user.role == "customer" and order.customer_id != user.id:
        # Return identical safe error so customers cannot probe other customers' order IDs
        raise not_found("Order not found or inaccessible.", code="ORDER_NOT_FOUND")
    return order


def get_order_eligibility_snapshot(db: Session, order: Order) -> Dict[str, Any]:
    window_days = get_return_window_days(order.item_category)
    now = datetime.now(timezone.utc)
    days_since_delivery: int | None = None
    is_within_window = False

    if order.status == "delivered" and order.delivery_date is not None:
        delivery_dt = order.delivery_date
        if delivery_dt.tzinfo is None:
            delivery_dt = delivery_dt.replace(tzinfo=timezone.utc)
        days_since_delivery = max(0, (now - delivery_dt).days)
        is_within_window = days_since_delivery <= window_days

    refunds = (
        db.query(Refund)
        .filter(Refund.order_id == order.id)
        .order_by(Refund.created_at.desc())
        .all()
    )
    committed_amount = sum(
        float(r.amount)
        for r in refunds
        if r.status in ("processed", "approved", "pending_review")
    )
    total_amount = float(order.total_amount)
    remaining = max(0.0, round(total_amount - committed_amount, 2))

    return {
        "order_id": order.id,
        "status": order.status,
        "delivery_date": order.delivery_date,
        "total_amount": total_amount,
        "item_name": order.item_name,
        "item_category": order.item_category,
        "return_window_days": window_days,
        "days_since_delivery": days_since_delivery,
        "is_within_return_window": is_within_window,
        "refunded_amount": round(committed_amount, 2),
        "remaining_refundable_amount": remaining,
        "refunds": refunds,
    }


def serialize_order_response(db: Session, order: Order) -> Dict[str, Any]:
    snap = get_order_eligibility_snapshot(db, order)
    try:
        items = json.loads(order.items_json or "[]")
    except json.JSONDecodeError:
        items = []

    return {
        "id": order.id,
        "customer_id": order.customer_id,
        "status": order.status,
        "delivery_date": order.delivery_date,
        "total_amount": float(order.total_amount),
        "item_name": order.item_name,
        "item_category": order.item_category,
        "items": items,
        "return_window_days": snap["return_window_days"],
        "is_within_return_window": snap["is_within_return_window"],
        "refunded_amount": snap["refunded_amount"],
        "remaining_refundable_amount": snap["remaining_refundable_amount"],
        "refunds": [
            {
                "id": r.id,
                "amount": float(r.amount),
                "status": r.status,
                "reason": r.reason,
                "decision_note": r.decision_note,
                "created_at": r.created_at,
            }
            for r in snap["refunds"]
        ],
        "created_at": order.created_at,
    }
