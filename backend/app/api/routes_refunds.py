from typing import List, Optional
from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_staff
from app.core.exceptions import forbidden, not_found
from app.db.models import Refund, User
from app.db.session import get_db
from app.schemas.refund import RefundCreateRequest, RefundResponse, RefundReviewRequest
from app.services.refund_service import create_refund_request, review_refund

router = APIRouter(prefix="/refunds", tags=["Refunds"])


@router.get("", response_model=List[RefundResponse])
def list_refunds(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Refund)
    if current_user.role == "customer":
        query = query.filter(Refund.requested_by == current_user.id)
    refunds = query.order_by(Refund.created_at.desc()).all()
    return [RefundResponse.model_validate(r) for r in refunds]


@router.get("/{refund_id}", response_model=RefundResponse)
def get_refund(
    refund_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    refund = db.query(Refund).filter(Refund.id == refund_id).first()
    if refund is None:
        raise not_found("Refund not found.")
    if current_user.role == "customer" and refund.requested_by != current_user.id:
        raise forbidden("You do not have access to this refund.")
    return RefundResponse.model_validate(refund)


@router.post("", response_model=RefundResponse, status_code=status.HTTP_201_CREATED)
def submit_refund_request(
    payload: RefundCreateRequest,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    effective_key = payload.idempotency_key or idempotency_key
    refund, _, _, _ = create_refund_request(
        db,
        actor=current_user,
        order_id=payload.order_id,
        amount=payload.amount,
        reason=payload.reason,
        ticket_id=payload.ticket_id,
        idempotency_key=effective_key,
    )
    return RefundResponse.model_validate(refund)


@router.post("/{refund_id}/review", response_model=RefundResponse)
def review_refund_request(
    refund_id: int,
    payload: RefundReviewRequest,
    staff_user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    refund = review_refund(
        db,
        staff_user=staff_user,
        refund_id=refund_id,
        decision=payload.decision,
        decision_note=payload.decision_note,
    )
    return RefundResponse.model_validate(refund)
