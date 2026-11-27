import type {
  Escalation,
  InternalNote,
  Message,
  Order,
  Refund,
  Ticket,
  TicketDetail,
  User,
} from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";
const TOKEN_KEY = "shopassist_token";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new ApiError("Unable to reach the server. Please check if the backend is running.", 0, "NETWORK_ERROR");
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code = "HTTP_ERROR";
    try {
      const body = await res.json();
      if (body?.error?.message) {
        message = body.error.message;
        code = body.error.code || code;
      } else if (body?.detail?.message) {
        message = body.detail.message;
        code = body.detail.code || code;
      } else if (typeof body?.detail === "string") {
        message = body.detail;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(message, res.status, code);
  }

  return (await res.json()) as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  register: (name: string, email: string, password: string) =>
    request<{ access_token: string; user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    }),

  logout: () => request<{ message: string }>("/auth/logout", { method: "POST" }),

  getMe: () => request<User>("/auth/me"),

  listOrders: () => request<Order[]>("/orders"),
  getOrder: (orderId: string) => request<Order>(`/orders/${encodeURIComponent(orderId)}`),

  listTickets: (params?: { status?: string; priority?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.priority) qs.set("priority", params.priority);
    if (params?.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<Ticket[]>(`/tickets${suffix}`);
  },

  createTicket: (payload: {
    order_id?: string | null;
    subject: string;
    description: string;
    category: string;
    priority: string;
  }) =>
    request<TicketDetail>("/tickets", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getTicketDetail: (ticketId: number) => request<TicketDetail>(`/tickets/${ticketId}`),

  updateTicket: (ticketId: number, payload: { status?: string; priority?: string }) =>
    request<Ticket>(`/tickets/${ticketId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  postMessage: (ticketId: number, content: string, idempotencyKey?: string) =>
    request<{ ticket: Ticket; customer_message: Message; agent_message: Message | null }>(
      `/tickets/${ticketId}/messages`,
      {
        method: "POST",
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        body: JSON.stringify({ content, idempotency_key: idempotencyKey }),
      }
    ),

  addInternalNote: (ticketId: number, note: string) =>
    request<InternalNote>(`/tickets/${ticketId}/notes`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),

  listRefunds: () => request<Refund[]>("/refunds"),

  createRefund: (payload: {
    order_id: string;
    ticket_id?: number | null;
    amount: number;
    reason: string;
    idempotency_key?: string;
  }) =>
    request<Refund>("/refunds", {
      method: "POST",
      headers: payload.idempotency_key ? { "Idempotency-Key": payload.idempotency_key } : undefined,
      body: JSON.stringify(payload),
    }),

  reviewRefund: (refundId: number, decision: "approved" | "rejected", decisionNote?: string) =>
    request<Refund>(`/refunds/${refundId}/review`, {
      method: "POST",
      body: JSON.stringify({ decision, decision_note: decisionNote }),
    }),

  listEscalations: (decision?: string) => {
    const suffix = decision ? `?decision=${encodeURIComponent(decision)}` : "";
    return request<Escalation[]>(`/escalations${suffix}`);
  },

  decideEscalation: (
    escalationId: number,
    payload: {
      decision: "approved" | "rejected" | "more_info_requested";
      internal_note?: string;
      customer_message?: string;
    }
  ) =>
    request<Escalation>(`/escalations/${escalationId}/decision`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
