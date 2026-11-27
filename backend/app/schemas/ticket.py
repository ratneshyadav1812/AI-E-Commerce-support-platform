from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel, Field


class TicketCreateRequest(BaseModel):
    order_id: Optional[str] = Field(default=None, max_length=32)
    subject: str = Field(min_length=3, max_length=255)
    description: str = Field(min_length=5, max_length=4000)
    category: str = Field(default="general", pattern="^(refund|order_status|damaged_item|general|account)$")
    priority: str = Field(default="medium", pattern="^(low|medium|high|urgent)$")


class TicketUpdateRequest(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(open|in_progress|awaiting_customer|escalated|resolved|closed)$")
    priority: Optional[str] = Field(default=None, pattern="^(low|medium|high|urgent)$")


class MessageCreateRequest(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    idempotency_key: Optional[str] = Field(default=None, max_length=128)


class MessageResponse(BaseModel):
    id: int
    ticket_id: int
    sender_type: str
    sender_id: Optional[int] = None
    content: str
    metadata: Optional[dict[str, Any]] = None
    created_at: datetime


class InternalNoteCreateRequest(BaseModel):
    note: str = Field(min_length=2, max_length=2000)


class InternalNoteResponse(BaseModel):
    id: int
    ticket_id: int
    author_id: int
    author_name: Optional[str] = None
    note: str
    created_at: datetime


class TicketResponse(BaseModel):
    id: int
    customer_id: int
    customer_name: Optional[str] = None
    customer_email: Optional[str] = None
    order_id: Optional[str] = None
    subject: str
    description: str
    category: str
    status: str
    priority: str
    created_at: datetime
    updated_at: datetime


class TicketDetailResponse(TicketResponse):
    messages: List[MessageResponse] = []
    internal_notes: List[InternalNoteResponse] = []
    order: Optional[dict[str, Any]] = None
    refunds: List[dict[str, Any]] = []
    escalations: List[dict[str, Any]] = []


class ChatTurnResponse(BaseModel):
    ticket: TicketResponse
    customer_message: MessageResponse
    agent_message: Optional[MessageResponse] = None
