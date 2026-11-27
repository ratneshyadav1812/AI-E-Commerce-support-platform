import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Bot, Send, ShieldAlert, StickyNote, User as UserIcon } from "lucide-react";
import { api, ApiError } from "../api/client";
import { ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { RefundProgress } from "../components/RefundProgress";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import type { TicketDetail } from "../types";

export function TicketDetailChatPage() {
  const { ticketId } = useParams();
  const { user } = useAuth();
  const numericId = Number(ticketId);
  const isStaff = user?.role === "support_agent" || user?.role === "admin";

  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [chatInput, setChatInput] = useState("");
  const [sending, setSending] = useState(false);

  const [noteInput, setNoteInput] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  const [statusEdit, setStatusEdit] = useState("");
  const [priorityEdit, setPriorityEdit] = useState("");
  const [updatingMeta, setUpdatingMeta] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  async function loadDetail() {
    setError(null);
    try {
      const data = await api.getTicketDetail(numericId);
      setDetail(data);
      setStatusEdit(data.status);
      setPriorityEdit(data.priority);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load ticket.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (Number.isFinite(numericId)) {
      void loadDetail();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numericId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [detail?.messages.length]);

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || sending) return;
    setError(null);
    setSending(true);
    try {
      const idemKey = `msg-${numericId}-${Date.now()}`;
      await api.postMessage(numericId, chatInput.trim(), idemKey);
      setChatInput("");
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setAddingNote(true);
    setError(null);
    try {
      await api.addInternalNote(numericId, noteInput.trim());
      setNoteInput("");
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add internal note.");
    } finally {
      setAddingNote(false);
    }
  }

  async function handleUpdateTicketMeta(e: React.FormEvent) {
    e.preventDefault();
    setUpdatingMeta(true);
    setError(null);
    try {
      await api.updateTicket(numericId, { status: statusEdit, priority: priorityEdit });
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update ticket.");
    } finally {
      setUpdatingMeta(false);
    }
  }

  if (loading) {
    return (
      <main className="page-container">
        <LoadingState label="Loading conversation..." />
      </main>
    );
  }

  if (!detail) {
    return (
      <main className="page-container">
        <ErrorBanner message={error || "Ticket not found."} />
        <Link to={isStaff ? "/support" : "/dashboard"} className="btn btn-secondary">
          <ArrowLeft size={16} /> Back
        </Link>
      </main>
    );
  }

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <Link
            to={isStaff ? "/support" : "/dashboard"}
            className="muted"
            style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", marginBottom: "0.35rem" }}
          >
            <ArrowLeft size={15} /> Back to {isStaff ? "Support Queue" : "Dashboard"}
          </Link>
          <h1 className="page-title">
            Ticket #{detail.id}: {detail.subject}
          </h1>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.45rem", flexWrap: "wrap", alignItems: "center" }}>
            <StatusBadge value={detail.status} />
            <StatusBadge value={detail.priority} />
            <span className="badge badge-gray">{detail.category.replace("_", " ")}</span>
            {detail.order_id && <span className="badge badge-blue">Order {detail.order_id}</span>}
            {isStaff && detail.customer_name && (
              <span className="muted">
                Customer: {detail.customer_name} ({detail.customer_email})
              </span>
            )}
          </div>
        </div>
      </div>

      <ErrorBanner message={error} />

      <div className="grid-chat">
        <section className="card">
          <h2 className="card-title">
            <span>Conversation History</span>
            <span className="muted">{detail.messages.length} messages</span>
          </h2>

          <div className="chat-box" aria-live="polite">
            {detail.messages.map((m) => (
              <div key={m.id} className={`msg-row ${m.sender_type}`}>
                <div className="msg-bubble">{m.content}</div>
                <div className="msg-meta">
                  {m.sender_type === "ai_agent" && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.2rem", fontWeight: 600 }}>
                      <Bot size={13} /> AI Support Agent
                    </span>
                  )}
                  {m.sender_type === "support_agent" && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.2rem", fontWeight: 600 }}>
                      <ShieldAlert size={13} /> Support Specialist
                    </span>
                  )}
                  {m.sender_type === "customer" && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.2rem", fontWeight: 600 }}>
                      <UserIcon size={13} /> Customer
                    </span>
                  )}
                  <span>{new Date(m.created_at).toLocaleString()}</span>
                  {m.metadata?.tools_used?.map((tool) => (
                    <span key={tool} className="tool-pill">
                      {tool}
                    </span>
                  ))}
                  {m.metadata?.injection_detected && (
                    <span className="badge badge-red">Guardrail enforced</span>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="msg-row ai_agent">
                <div className="msg-bubble muted">AI Support Agent is checking policy & order details...</div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleSendMessage} style={{ display: "flex", gap: "0.6rem" }}>
            <input
              type="text"
              className="input"
              aria-label="Reply message"
              placeholder={
                isStaff
                  ? "Send a response to the customer..."
                  : "Ask about your order, share an Order ID (e.g. ORD-1001), or request a refund..."
              }
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={sending}
            />
            <button type="submit" className="btn btn-primary" disabled={sending || !chatInput.trim()}>
              <Send size={16} />
              Send
            </button>
          </form>
        </section>

        <div className="list-stack" style={{ gap: "1.1rem" }}>
          {detail.order && (
            <section className="card">
              <h2 className="card-title">Linked Order ({detail.order.id})</h2>
              <div className="list-stack">
                <div className="list-item-row">
                  <span className="muted">Item</span>
                  <strong>{detail.order.item_name}</strong>
                </div>
                <div className="list-item-row">
                  <span className="muted">Order Status</span>
                  <StatusBadge value={detail.order.status} />
                </div>
                <div className="list-item-row">
                  <span className="muted">Total</span>
                  <strong>₹{detail.order.total_amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</strong>
                </div>
                <div className="list-item-row">
                  <span className="muted">Return Window</span>
                  <span>
                    {detail.order.return_window_days} days (
                    {detail.order.status !== "delivered"
                      ? "not delivered"
                      : detail.order.is_within_return_window
                      ? "eligible"
                      : "expired"}
                    )
                  </span>
                </div>
              </div>
            </section>
          )}

          {detail.refunds.length > 0 && (
            <section className="card">
              <h2 className="card-title">Refund Status</h2>
              <div className="list-stack">
                {detail.refunds.map((ref) => (
                  <div key={ref.id} className="list-item">
                    <StatusBadge value={ref.status} />
                    <RefundProgress refund={ref} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {detail.escalations.length > 0 && (
            <section className="card">
              <h2 className="card-title">Escalations</h2>
              <div className="list-stack">
                {detail.escalations.map((esc) => (
                  <div key={esc.id} className="list-item">
                    <div className="list-item-row" style={{ marginBottom: "0.35rem" }}>
                      <strong>Escalation #{esc.id}</strong>
                      <StatusBadge value={esc.decision} />
                    </div>
                    <div className="muted">{esc.summary}</div>
                    {isStaff && esc.decision === "pending" && (
                      <div style={{ marginTop: "0.6rem" }}>
                        <Link to="/escalations" className="btn btn-primary btn-sm">
                          Review in Escalation Queue
                        </Link>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {isStaff && (
            <>
              <section className="card">
                <h2 className="card-title">Staff Controls</h2>
                <form onSubmit={handleUpdateTicketMeta}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="staff-status">
                      Ticket Status
                    </label>
                    <select
                      id="staff-status"
                      className="select"
                      value={statusEdit}
                      onChange={(e) => setStatusEdit(e.target.value)}
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="awaiting_customer">Awaiting Customer</option>
                      <option value="escalated">Escalated</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="staff-priority">
                      Priority
                    </label>
                    <select
                      id="staff-priority"
                      className="select"
                      value={priorityEdit}
                      onChange={(e) => setPriorityEdit(e.target.value)}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <button type="submit" className="btn btn-secondary" style={{ width: "100%" }} disabled={updatingMeta}>
                    {updatingMeta ? "Saving..." : "Update Ticket Status"}
                  </button>
                </form>
              </section>

              <section className="card">
                <h2 className="card-title">
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                    <StickyNote size={17} /> Internal Staff Notes
                  </span>
                </h2>
                <div className="list-stack" style={{ marginBottom: "0.85rem" }}>
                  {detail.internal_notes.length === 0 ? (
                    <div className="muted">No internal notes yet. Visible only to staff.</div>
                  ) : (
                    detail.internal_notes.map((n) => (
                      <div key={n.id} className="list-item" style={{ background: "#fffbeb" }}>
                        <div style={{ fontSize: "0.88rem" }}>{n.note}</div>
                        <div className="muted" style={{ marginTop: "0.25rem", fontSize: "0.75rem" }}>
                          {n.author_name || `Staff #${n.author_id}`} · {new Date(n.created_at).toLocaleString()}
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleAddNote}>
                  <div className="form-group">
                    <textarea
                      className="textarea"
                      rows={2}
                      placeholder="Add internal note (hidden from customer)..."
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={addingNote}>
                    {addingNote ? "Saving..." : "Add Internal Note"}
                  </button>
                </form>
              </section>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
