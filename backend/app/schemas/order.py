from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel


class RefundSummary(BaseModel):
    id: int
    amount: float
    status: str
    reason: str
    decision_note: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class OrderResponse(BaseModel):
    id: str
    customer_id: int
    status: str
    delivery_date: Optional[datetime] = None
    total_amount: float
    item_name: str
    item_category: str
    items: List[Any] = []
    return_window_days: int
    is_within_return_window: bool
    refunded_amount: float
    remaining_refundable_amount: float
    refunds: List[RefundSummary] = []
    created_at: datetime
