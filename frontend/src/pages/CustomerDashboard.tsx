import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MessageSquarePlus, Package, RefreshCcw, Ticket as TicketIcon } from "lucide-react";
import { api, ApiError } from "../api/client";
import { EmptyState, ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { OrderDetailModal } from "../components/OrderDetailModal";
import { RefundProgress } from "../components/RefundProgress";
import { StatusBadge } from "../components/StatusBadge";
import type { Order, Refund, Ticket } from "../types";

export function CustomerDashboard() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Ticket form state
  const [category, setCategory] = useState("refund");
  const [orderId, setOrderId] = useState("");
  const [priority, setPriority] = useState("medium");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [creatingTicket, setCreatingTicket] = useState(false);

  async function loadData() {
    setError(null);
    try {
      const [ords, tcks, refs] = await Promise.all([
        api.listOrders(),
        api.listTickets(),
        api.listRefunds(),
      ]);
      setOrders(ords);
      setTickets(tcks);
      setRefunds(refs);
      if (selectedOrder) {
        const updated = ords.find((o) => o.id === selectedOrder.id) || null;
        setSelectedOrder(updated);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (subject.trim().length < 3) {
      setFormError("Subject must be at least 3 characters.");
      return;
    }
    if (description.trim().length < 5) {
      setFormError("Please enter a brief description (at least 5 characters).");
      return;
    }

    setCreatingTicket(true);
    try {
      const created = await api.createTicket({
        category,
        order_id: orderId || null,
        priority,
        subject: subject.trim(),
        description: description.trim(),
      });
      navigate(`/tickets/${created.id}`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create support ticket.");
    } finally {
      setCreatingTicket(false);
    }
  }

  const openTicketsCount = tickets.filter((t) => !["resolved", "closed"].includes(t.status)).length;
  const pendingRefundsCount = refunds.filter((r) => r.status === "pending_review").length;

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Customer Support Dashboard</h1>
          <p className="page-subtitle">
            View your orders, track refund progress, or start a live chat with our AI support agent.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => void loadData()}>
          <RefreshCcw size={16} />
          Refresh
        </button>
      </div>

      <ErrorBanner message={error} />

      <section className="grid-stats" aria-label="Summary metrics">
        <div className="stat-card">
          <div className="stat-label">Total Orders</div>
          <div className="stat-value">{orders.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Open Tickets</div>
          <div className="stat-value">{openTicketsCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Refunds</div>
          <div className="stat-value">{refunds.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pending Review</div>
          <div className="stat-value">{pendingRefundsCount}</div>
        </div>
      </section>

      {loading ? (
        <LoadingState label="Loading your orders and support tickets..." />
      ) : (
        <div className="grid-2">
          <div className="list-stack" style={{ gap: "1.25rem" }}>
            <section className="card">
              <h2 className="card-title">
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
                  <Package size={18} />
                  Recent Orders
                </span>
              </h2>
              {orders.length === 0 ? (
                <EmptyState title="No orders found" description="Your completed e-commerce orders will appear here." />
              ) : (
                <div className="list-stack">
                  {orders.map((ord) => (
                    <div key={ord.id} className="list-item">
                      <div className="list-item-row">
                        <div>
                          <strong>{ord.id}</strong> · {ord.item_name}
                        </div>
                        <StatusBadge value={ord.status} />
                      </div>
                      <div className="list-item-row" style={{ marginTop: "0.45rem" }}>
                        <span className="muted">
                          ₹{ord.total_amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })} ·{" "}
                          {ord.item_category} ·{" "}
                          {ord.delivery_date
                            ? `Delivered ${new Date(ord.delivery_date).toLocaleDateString()}`
                            : "In transit"}
                        </span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSelectedOrder(ord)}
                        >
                          Order & Refund Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <h2 className="card-title">
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
                  <TicketIcon size={18} />
                  Your Support Tickets
                </span>
              </h2>
              {tickets.length === 0 ? (
                <EmptyState
                  title="No support tickets yet"
                  description="Raise a ticket on the right to chat with our AI support agent."
                />
              ) : (
                <div className="list-stack">
                  {tickets.map((t) => (
                    <Link key={t.id} to={`/tickets/${t.id}`} className="list-item" style={{ display: "block" }}>
                      <div className="list-item-row">
                        <strong>
                          #{t.id} · {t.subject}
                        </strong>
                        <div style={{ display: "flex", gap: "0.4rem" }}>
                          <StatusBadge value={t.priority} />
                          <StatusBadge value={t.status} />
                        </div>
                      </div>
                      <div className="list-item-row" style={{ marginTop: "0.4rem" }}>
                        <span className="muted">
                          Category: {t.category.replace("_", " ")} {t.order_id ? `· Order ${t.order_id}` : ""}
                        </span>
                        <span className="muted">{new Date(t.updated_at).toLocaleString()}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {refunds.length > 0 && (
              <section className="card">
                <h2 className="card-title">Refund Status Tracker</h2>
                <div className="list-stack">
                  {refunds.map((ref) => (
                    <div key={ref.id} className="list-item">
                      <div className="list-item-row">
                        <span>
                          Order <strong>{ref.order_id}</strong>
                        </span>
                        <StatusBadge value={ref.status} />
                      </div>
                      <RefundProgress refund={ref} />
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          <section className="card">
            <h2 className="card-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
                <MessageSquarePlus size={18} />
                Create Support Ticket & Chat with AI
              </span>
            </h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Need help with an order or refund? Our AI support agent checks return policies, order eligibility,
              and escalates requests over ₹5,000 to human specialists.
            </p>

            <ErrorBanner message={formError} />

            <form onSubmit={handleCreateTicket}>
              <div className="form-group">
                <label className="form-label" htmlFor="ticket-category">
                  Category
                </label>
                <select
                  id="ticket-category"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="refund">Refund / Return</option>
                  <option value="damaged_item">Damaged / Defective Item</option>
                  <option value="order_status">Order Status & Shipping</option>
                  <option value="general">General Inquiry</option>
                  <option value="account">Account</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ticket-order">
                  Related Order (optional)
                </label>
                <select
                  id="ticket-order"
                  className="select"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                >
                  <option value="">-- No order selected / Ask in chat --</option>
                  {orders.map((ord) => (
                    <option key={ord.id} value={ord.id}>
                      {ord.id} — {ord.item_name} (₹{ord.total_amount.toLocaleString("en-IN")})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ticket-priority">
                  Priority
                </label>
                <select
                  id="ticket-priority"
                  className="select"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ticket-subject">
                  Subject
                </label>
                <input
                  id="ticket-subject"
                  type="text"
                  className="input"
                  placeholder="e.g., Requesting refund for defective headphones"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ticket-description">
                  Message / Description
                </label>
                <textarea
                  id="ticket-description"
                  className="textarea"
                  rows={4}
                  placeholder="Describe what happened. Mention your Order ID (e.g. ORD-1001) if applicable..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={creatingTicket}>
                {creatingTicket ? "Starting AI Support Chat..." : "Create Ticket & Start Chat"}
              </button>
            </form>
          </section>
        </div>
      )}

      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onRefundCreated={loadData}
        />
      )}
    </main>
  );
}
