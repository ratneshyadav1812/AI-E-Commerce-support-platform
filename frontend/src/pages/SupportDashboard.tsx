import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Search, ShieldAlert, XCircle } from "lucide-react";
import { api, ApiError } from "../api/client";
import { EmptyState, ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { StatusBadge } from "../components/StatusBadge";
import type { Escalation, Refund, Ticket } from "../types";

export function SupportDashboard() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [escalations, setEscalations] = useState<Escalation[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyRefundId, setBusyRefundId] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");

  async function loadQueue() {
    setError(null);
    setLoading(true);
    try {
      const [tcks, escs, refs] = await Promise.all([
        api.listTickets({
          search: search || undefined,
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
        }),
        api.listEscalations("pending"),
        api.listRefunds(),
      ]);
      setTickets(tcks);
      setEscalations(escs);
      setRefunds(refs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load support queue.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, priorityFilter]);

  async function handleRefundReview(refundId: number, decision: "approved" | "rejected") {
    setBusyRefundId(refundId);
    setError(null);
    setActionMsg(null);
    try {
      await api.reviewRefund(refundId, decision);
      setActionMsg(`Refund #${refundId} was ${decision}.`);
      await loadQueue();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to review refund.");
    } finally {
      setBusyRefundId(null);
    }
  }

  const pendingRefunds = refunds.filter((r) => r.status === "pending_review");

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Internal Support Dashboard</h1>
          <p className="page-subtitle">
            Review customer tickets, inspect order/AI conversation context, and resolve escalations.
          </p>
        </div>
        <Link to="/escalations" className="btn btn-primary">
          <ShieldAlert size={16} />
          Escalation Queue ({escalations.length})
        </Link>
      </div>

      <ErrorBanner message={error} />
      {actionMsg && <div className="alert alert-success">{actionMsg}</div>}

      <section className="grid-stats">
        <div className="stat-card">
          <div className="stat-label">Matching Tickets</div>
          <div className="stat-value">{tickets.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pending Escalations</div>
          <div className="stat-value">{escalations.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Refunds Awaiting Review</div>
          <div className="stat-value">{pendingRefunds.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Resolved Tickets</div>
          <div className="stat-value">{tickets.filter((t) => t.status === "resolved").length}</div>
        </div>
      </section>

      {pendingRefunds.length > 0 && (
        <section className="card" style={{ marginBottom: "1.25rem" }}>
          <h2 className="card-title">Refund Requests Awaiting Staff Review</h2>
          <div className="list-stack">
            {pendingRefunds.map((ref) => (
              <div key={ref.id} className="list-item">
                <div className="list-item-row">
                  <div>
                    <strong>
                      Refund #{ref.id} · Order {ref.order_id}
                    </strong>{" "}
                    — ₹{ref.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    <div className="muted" style={{ marginTop: "0.2rem" }}>
                      {ref.reason}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                    <StatusBadge value={ref.status} />
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={busyRefundId === ref.id}
                      onClick={() => void handleRefundReview(ref.id, "approved")}
                    >
                      <CheckCircle2 size={14} /> Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyRefundId === ref.id}
                      onClick={() => void handleRefundReview(ref.id, "rejected")}
                    >
                      <XCircle size={14} /> Reject
                    </button>
                    {ref.ticket_id && (
                      <Link to={`/tickets/${ref.ticket_id}`} className="btn btn-secondary btn-sm">
                        View Ticket #{ref.ticket_id}
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <div className="filter-bar">
          <div style={{ display: "flex", gap: "0.4rem" }}>
            <input
              type="text"
              className="input"
              placeholder="Search subject, order ID (e.g. ORD-2002)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void loadQueue();
              }}
            />
            <button type="button" className="btn btn-secondary" onClick={() => void loadQueue()} aria-label="Search">
              <Search size={16} />
            </button>
          </div>
          <select
            className="select"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="awaiting_customer">Awaiting Customer</option>
            <option value="escalated">Escalated</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
          <select
            className="select"
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        {loading ? (
          <LoadingState label="Loading support tickets..." />
        ) : tickets.length === 0 ? (
          <EmptyState title="No tickets match your filters" description="Try clearing the search or status filters." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Customer</th>
                  <th>Order</th>
                  <th>Category</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <strong>#{t.id}</strong> {t.subject}
                    </td>
                    <td>{t.customer_name || `User #${t.customer_id}`}</td>
                    <td>{t.order_id || <span className="muted">—</span>}</td>
                    <td>{t.category.replace("_", " ")}</td>
                    <td>
                      <StatusBadge value={t.priority} />
                    </td>
                    <td>
                      <StatusBadge value={t.status} />
                    </td>
                    <td className="muted">{new Date(t.updated_at).toLocaleString()}</td>
                    <td>
                      <Link to={`/tickets/${t.id}`} className="btn btn-secondary btn-sm">
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
