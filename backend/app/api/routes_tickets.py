import json
from typing import List, Optional
from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_staff
from app.core.exceptions import forbidden, not_found
from app.db.models import Escalation, InternalNote, Message, Refund, Ticket, User
from app.db.session import get_db
from app.schemas.ticket import (
    ChatTurnResponse,
    InternalNoteCreateRequest,
    InternalNoteResponse,
    MessageCreateRequest,
    MessageResponse,
    TicketCreateRequest,
    TicketDetailResponse,
    TicketResponse,
    TicketUpdateRequest,
)
from app.services.ai_agent import run_support_agent_turn
from app.services.audit_service import record_audit_event
from app.services.order_service import get_order_for_user, serialize_order_response

router = APIRouter(prefix="/tickets", tags=["Tickets & Chat"])


def _serialize_message(m: Message) -> MessageResponse:
    meta = None
    if m.metadata_json:
        try:
            meta = json.loads(m.metadata_json)
        except json.JSONDecodeError:
            meta = None
    return MessageResponse(
        id=m.id,
        ticket_id=m.ticket_id,
        sender_type=m.sender_type,
        sender_id=m.sender_id,
        content=m.content,
        metadata=meta,
        created_at=m.created_at,
    )


def _serialize_ticket(db: Session, t: Ticket) -> TicketResponse:
    customer = db.query(User).filter(User.id == t.customer_id).first()
    return TicketResponse(
        id=t.id,
        customer_id=t.customer_id,
        customer_name=customer.name if customer else None,
        customer_email=customer.email if customer else None,
        order_id=t.order_id,
        subject=t.subject,
        description=t.description,
        category=t.category,
        status=t.status,
        priority=t.priority,
        created_at=t.created_at,
        updated_at=t.updated_at,
    )


def _get_authorized_ticket(db: Session, ticket_id: int, user: User) -> Ticket:
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise not_found("Ticket not found.")
    if user.role == "customer" and ticket.customer_id != user.id:
        raise forbidden("You do not have access to this support ticket.")
    return ticket


@router.get("", response_model=List[TicketResponse])
def list_tickets(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Ticket)
    if current_user.role == "customer":
        query = query.filter(Ticket.customer_id == current_user.id)
    if status_filter:
        query = query.filter(Ticket.status == status_filter)
    if priority:
        query = query.filter(Ticket.priority == priority)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Ticket.subject.ilike(term),
                Ticket.description.ilike(term),
                Ticket.order_id.ilike(term),
            )
        )

    tickets = query.order_by(Ticket.updated_at.desc()).all()
    return [_serialize_ticket(db, t) for t in tickets]


@router.post("", response_model=TicketDetailResponse, status_code=status.HTTP_201_CREATED)
def create_ticket(
    payload: TicketCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verified_order_id: Optional[str] = None
    if payload.order_id and payload.order_id.strip():
        order = get_order_for_user(db, payload.order_id, current_user)
        verified_order_id = order.id

    ticket = Ticket(
        customer_id=current_user.id,
        order_id=verified_order_id,
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        category=payload.category,
        status="open",
        priority=payload.priority,
    )
    db.add(ticket)
    db.flush()

    initial_msg = Message(
        ticket_id=ticket.id,
        sender_type="customer",
        sender_id=current_user.id,
        content=payload.description.strip(),
    )
    db.add(initial_msg)
    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_role=current_user.role,
        action="ticket_created",
        entity_type="ticket",
        entity_id=str(ticket.id),
        details={"category": ticket.category, "order_id": verified_order_id},
    )
    db.commit()
    db.refresh(ticket)

    # Trigger initial AI support agent response automatically
    run_support_agent_turn(
        db,
        ticket=ticket,
        customer=current_user,
        customer_message_text=payload.description.strip(),
    )
    return get_ticket_detail(ticket.id, current_user, db)


@router.get("/{ticket_id}", response_model=TicketDetailResponse)
def get_ticket_detail(
    ticket_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = _get_authorized_ticket(db, ticket_id, current_user)
    base = _serialize_ticket(db, ticket)

    messages = [_serialize_message(m) for m in ticket.messages]

    notes: List[InternalNoteResponse] = []
    if current_user.role in ("support_agent", "admin"):
        raw_notes = (
            db.query(InternalNote)
            .filter(InternalNote.ticket_id == ticket.id)
            .order_by(InternalNote.created_at.asc())
            .all()
        )
        for n in raw_notes:
            author = db.query(User).filter(User.id == n.author_id).first()
            notes.append(
                InternalNoteResponse(
                    id=n.id,
                    ticket_id=n.ticket_id,
                    author_id=n.author_id,
                    author_name=author.name if author else None,
                    note=n.note,
                    created_at=n.created_at,
                )
            )

    order_data = None
    if ticket.order_id and ticket.order is not None:
        order_data = serialize_order_response(db, ticket.order)

    refunds = (
        db.query(Refund)
        .filter(Refund.ticket_id == ticket.id)
        .order_by(Refund.created_at.desc())
        .all()
    )
    escalations = (
        db.query(Escalation)
        .filter(Escalation.ticket_id == ticket.id)
        .order_by(Escalation.created_at.desc())
        .all()
    )

    return TicketDetailResponse(
        **base.model_dump(),
        messages=messages,
        internal_notes=notes,
        order=order_data,
        refunds=[
            {
                "id": r.id,
                "order_id": r.order_id,
                "amount": float(r.amount),
                "status": r.status,
                "reason": r.reason,
                "decision_note": r.decision_note,
                "created_at": r.created_at,
            }
            for r in refunds
        ],
        escalations=[
            {
                "id": e.id,
                "summary": e.summary,
                "priority": e.priority,
                "decision": e.decision,
                "internal_note": e.internal_note if current_user.role in ("support_agent", "admin") else None,
                "created_at": e.created_at,
                "resolved_at": e.resolved_at,
            }
            for e in escalations
        ],
    )


@router.patch("/{ticket_id}", response_model=TicketResponse)
def update_ticket(
    ticket_id: int,
    payload: TicketUpdateRequest,
    staff_user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    ticket = _get_authorized_ticket(db, ticket_id, staff_user)
    if payload.status:
        ticket.status = payload.status
    if payload.priority:
        ticket.priority = payload.priority
    record_audit_event(
        db,
        actor_id=staff_user.id,
        actor_role=staff_user.role,
        action="ticket_updated",
        entity_type="ticket",
        entity_id=str(ticket.id),
        details={"status": ticket.status, "priority": ticket.priority},
    )
    db.commit()
    db.refresh(ticket)
    return _serialize_ticket(db, ticket)


@router.get("/{ticket_id}/messages", response_model=List[MessageResponse])
def list_ticket_messages(
    ticket_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = _get_authorized_ticket(db, ticket_id, current_user)
    return [_serialize_message(m) for m in ticket.messages]


@router.post("/{ticket_id}/messages", response_model=ChatTurnResponse, status_code=status.HTTP_201_CREATED)
def post_ticket_message(
    ticket_id: int,
    payload: MessageCreateRequest,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = _get_authorized_ticket(db, ticket_id, current_user)
    sender_type = "customer" if current_user.role == "customer" else "support_agent"

    msg = Message(
        ticket_id=ticket.id,
        sender_type=sender_type,
        sender_id=current_user.id,
        content=payload.content.strip(),
    )
    db.add(msg)
    if sender_type == "customer" and ticket.status == "awaiting_customer":
        ticket.status = "in_progress"
    db.commit()
    db.refresh(msg)

    agent_msg: Optional[Message] = None
    if current_user.role == "customer":
        effective_key = payload.idempotency_key or idempotency_key
        agent_msg = run_support_agent_turn(
            db,
            ticket=ticket,
            customer=current_user,
            customer_message_text=payload.content.strip(),
            idempotency_key=effective_key,
        )

    db.refresh(ticket)
    return ChatTurnResponse(
        ticket=_serialize_ticket(db, ticket),
        customer_message=_serialize_message(msg),
        agent_message=_serialize_message(agent_msg) if agent_msg else None,
    )


@router.post("/{ticket_id}/notes", response_model=InternalNoteResponse, status_code=status.HTTP_201_CREATED)
def add_internal_note(
    ticket_id: int,
    payload: InternalNoteCreateRequest,
    staff_user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    ticket = _get_authorized_ticket(db, ticket_id, staff_user)
    note = InternalNote(
        ticket_id=ticket.id,
        author_id=staff_user.id,
        note=payload.note.strip(),
    )
    db.add(note)
    record_audit_event(
        db,
        actor_id=staff_user.id,
        actor_role=staff_user.role,
        action="internal_note_added",
        entity_type="ticket",
        entity_id=str(ticket.id),
    )
    db.commit()
    db.refresh(note)
    return InternalNoteResponse(
        id=note.id,
        ticket_id=note.ticket_id,
        author_id=note.author_id,
        author_name=staff_user.name,
        note=note.note,
        created_at=note.created_at,
    )
