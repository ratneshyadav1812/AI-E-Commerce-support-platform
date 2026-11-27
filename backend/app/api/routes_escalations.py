from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_staff
from app.core.exceptions import not_found
from app.db.models import Escalation, Ticket, User
from app.db.session import get_db
from app.schemas.refund import EscalationDecisionRequest, EscalationResponse
from app.services.escalation_service import decide_escalation

router = APIRouter(prefix="/escalations", tags=["Escalations"])


def _serialize_escalation(db: Session, esc: Escalation) -> EscalationResponse:
    ticket = db.query(Ticket).filter(Ticket.id == esc.ticket_id).first()
    customer = db.query(User).filter(User.id == ticket.customer_id).first() if ticket else None
    assignee = db.query(User).filter(User.id == esc.assigned_to).first() if esc.assigned_to else None
    return EscalationResponse(
        id=esc.id,
        ticket_id=esc.ticket_id,
        ticket_subject=ticket.subject if ticket else None,
        order_id=ticket.order_id if ticket else None,
        customer_name=customer.name if customer else None,
        summary=esc.summary,
        priority=esc.priority,
        assigned_to=esc.assigned_to,
        assigned_agent_name=assignee.name if assignee else None,
        decision=esc.decision,
        internal_note=esc.internal_note,
        created_at=esc.created_at,
        updated_at=esc.updated_at,
        resolved_at=esc.resolved_at,
    )


@router.get("", response_model=List[EscalationResponse])
def list_escalations(
    decision: Optional[str] = Query(default=None),
    _: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    query = db.query(Escalation)
    if decision:
        query = query.filter(Escalation.decision == decision)
    rows = query.order_by(Escalation.created_at.desc()).all()
    return [_serialize_escalation(db, e) for e in rows]


@router.get("/{escalation_id}", response_model=EscalationResponse)
def get_escalation(
    escalation_id: int,
    _: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    esc = db.query(Escalation).filter(Escalation.id == escalation_id).first()
    if esc is None:
        raise not_found("Escalation not found.")
    return _serialize_escalation(db, esc)


@router.post("/{escalation_id}/decision", response_model=EscalationResponse)
def submit_escalation_decision(
    escalation_id: int,
    payload: EscalationDecisionRequest,
    staff_user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    esc = decide_escalation(
        db,
        staff_user=staff_user,
        escalation_id=escalation_id,
        decision=payload.decision,
        internal_note=payload.internal_note,
        customer_message=payload.customer_message,
    )
    return _serialize_escalation(db, esc)
