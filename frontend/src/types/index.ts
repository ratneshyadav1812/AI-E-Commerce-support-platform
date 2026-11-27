export type UserRole = "customer" | "support_agent" | "admin";

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface RefundSummary {
  id: number;
  amount: number;
  status: "pending_review" | "approved" | "rejected" | "processed";
  reason: string;
  decision_note?: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  customer_id: number;
  status: "processing" | "shipped" | "delivered" | "cancelled";
  delivery_date: string | null;
  total_amount: number;
  item_name: string;
  item_category: string;
  items: Array<{ sku?: string; name: string; qty: number; price: number }>;
  return_window_days: number;
  is_within_return_window: boolean;
  refunded_amount: number;
  remaining_refundable_amount: number;
  refunds: RefundSummary[];
  created_at: string;
}

export interface Ticket {
  id: number;
  customer_id: number;
  customer_name?: string | null;
  customer_email?: string | null;
  order_id?: string | null;
  subject: string;
  description: string;
  category: string;
  status: "open" | "in_progress" | "awaiting_customer" | "escalated" | "resolved" | "closed";
  priority: "low" | "medium" | "high" | "urgent";
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: number;
  ticket_id: number;
  sender_type: "customer" | "ai_agent" | "support_agent" | "system";
  sender_id?: number | null;
  content: string;
  metadata?: {
    tools_used?: string[];
    guardrail?: string;
    injection_detected?: boolean;
    refund_id?: number;
    escalation_id?: number;
    error?: boolean;
  } | null;
  created_at: string;
}

export interface InternalNote {
  id: number;
  ticket_id: number;
  author_id: number;
  author_name?: string | null;
  note: string;
  created_at: string;
}

export interface EscalationSummary {
  id: number;
  summary: string;
  priority: string;
  decision: "pending" | "approved" | "rejected" | "more_info_requested";
  internal_note?: string | null;
  created_at: string;
  resolved_at?: string | null;
}

export interface TicketDetail extends Ticket {
  messages: Message[];
  internal_notes: InternalNote[];
  order?: Order | null;
  refunds: RefundSummary[];
  escalations: EscalationSummary[];
}

export interface Refund {
  id: number;
  order_id: string;
  ticket_id?: number | null;
  amount: number;
  reason: string;
  status: "pending_review" | "approved" | "rejected" | "processed";
  idempotency_key?: string | null;
  requested_by: number;
  reviewed_by?: number | null;
  decision_note?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Escalation {
  id: number;
  ticket_id: number;
  ticket_subject?: string | null;
  order_id?: string | null;
  customer_name?: string | null;
  summary: string;
  priority: "low" | "medium" | "high" | "urgent";
  assigned_to?: number | null;
  assigned_agent_name?: string | null;
  decision: "pending" | "approved" | "rejected" | "more_info_requested";
  internal_note?: string | null;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
}
