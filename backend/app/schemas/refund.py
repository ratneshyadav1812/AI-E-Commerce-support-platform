from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class RefundCreateRequest(BaseModel):
    order_id: str = Field(min_length=2, max_length=32)
    ticket_id: Optional[int] = None
    amount: float = Field(gt=0)
    reason: str = Field(min_length=3, max_length=1000)
    idempotency_key: Optional[str] = Field(default=None, max_length=128)


class RefundReviewRequest(BaseModel):
    decision: str = Field(pattern="^(approved|rejected)$")
    decision_note: Optional[str] = Field(default=None, max_length=1000)


class RefundResponse(BaseModel):
    id: int
    order_id: str
    ticket_id: Optional[int] = None
    amount: float
    reason: str
    status: str
    idempotency_key: Optional[str] = None
    requested_by: int
    reviewed_by: Optional[int] = None
    decision_note: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class EscalationDecisionRequest(BaseModel):
    decision: str = Field(pattern="^(approved|rejected|more_info_requested)$")
    internal_note: Optional[str] = Field(default=None, max_length=2000)
    customer_message: Optional[str] = Field(default=None, max_length=2000)


class EscalationResponse(BaseModel):
    id: int
    ticket_id: int
    ticket_subject: Optional[str] = None
    order_id: Optional[str] = None
    customer_name: Optional[str] = None
    summary: str
    priority: str
    assigned_to: Optional[int] = None
    assigned_agent_name: Optional[str] = None
    decision: str
    internal_note: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None
