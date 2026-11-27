import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, HelpCircle, XCircle } from "lucide-react";
import { api, ApiError } from "../api/client";
import { EmptyState, ErrorBanner, LoadingState } from "../components/FeedbackStates";
import { StatusBadge } from "../components/StatusBadge";
import type { Escalation } from "../types";

export function EscalationReviewPage() {
  const [escalations, setEscalations] = useState<Escalation[]>([]);
  const [filterDecision, setFilterDecision] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [notesById, setNotesById] = useState<Record<number, string>>({});
  const [replyById, setReplyById] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  async function loadEscalations() {
    setError(null);
    setLoading(true);
    try {
      const data = await api.listEscalations(filterDecision || undefined);
      setEscalations(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load escalations.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadEscalations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterDecision]);

  async function handleDecision(
    escId: number,
    decision: "approved" | "rejected" | "more_info_requested"
  ) {
    setBusyId(escId);
    setError(null);
    setActionMsg(null);
    try {
      await api.decideEscalation(escId, {
        decision,
        internal_note: notesById[escId] || undefined,
        customer_message: replyById[escId] || undefined,
      });
      setActionMsg(`Escalation #${escId} updated to '${decision.replace(/_/g, " ")}'.`);
      await loadEscalations();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit escalation decision.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Escalation Review Queue</h1>
          <p className="page-subtitle">
            Approve or reject high-value refunds (&gt; ₹5,000) or request additional customer information.
          </p>
        </div>
        <select
          className="select"
          style={{ width: "220px" }}
          aria-label="Filter escalations"
          value={filterDecision}
          onChange={(e) => setFilterDecision(e.target.value)}
        >
          <option value="pending">Pending Review</option>
          <option value="more_info_requested">More Info Requested</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="">All Escalations</option>
        </select>
      </div>

      <ErrorBanner message={error} />
      {actionMsg && <div className="alert alert-success">{actionMsg}</div>}

      {loading ? (
        <LoadingState label="Loading escalations..." />
      ) : escalations.length === 0 ? (
        <EmptyState
          title="No escalations in this view"
          description="Escalated tickets and refunds above ₹5,000 will appear here for specialist decision."
        />
      ) : (
        <div className="list-stack" style={{ gap: "1rem" }}>
          {escalations.map((esc) => {
            const finalized = esc.decision === "approved" || esc.decision === "rejected";
            return (
              <article key={esc.id} className="card">
                <div className="list-item-row" style={{ marginBottom: "0.75rem" }}>
                  <div>
                    <strong style={{ fontSize: "1.05rem" }}>
                      Escalation #{esc.id} · Ticket #{esc.ticket_id}
                    </strong>
                    <div className="muted">
                      {esc.ticket_subject} · Customer: {esc.customer_name || "Customer"}{" "}
                      {esc.order_id ? `· Order ${esc.order_id}` : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.45rem", alignItems: "center" }}>
                    <StatusBadge value={esc.priority} />
                    <StatusBadge value={esc.decision} />
                    <Link to={`/tickets/${esc.ticket_id}`} className="btn btn-secondary btn-sm">
                      Open Ticket & Chat
                    </Link>
                  </div>
                </div>

                <div className="list-item" style={{ background: "var(--surface-muted)", marginBottom: "0.9rem" }}>
                  <div style={{ fontWeight: 600, fontSize: "0.86rem", marginBottom: "0.25rem" }}>
                    Escalation Context
                  </div>
                  <div>{esc.summary}</div>
                  {esc.internal_note && (
                    <div className="muted" style={{ marginTop: "0.5rem" }}>
                      <strong>Latest Internal Note:</strong> {esc.internal_note}
                    </div>
                  )}
                </div>

                {!finalized && (
                  <div>
                    <div className="grid-2" style={{ gap: "0.75rem", marginBottom: "0.75rem" }}>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">Internal Staff Note</label>
                        <input
                          type="text"
                          className="input"
                          placeholder="Reason for approval/rejection (internal)..."
                          value={notesById[esc.id] || ""}
                          onChange={(e) => setNotesById({ ...notesById, [esc.id]: e.target.value })}
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">Message to Customer (optional)</label>
                        <input
                          type="text"
                          className="input"
                          placeholder="Custom response posted to ticket chat..."
                          value={replyById[esc.id] || ""}
                          onChange={(e) => setReplyById({ ...replyById, [esc.id]: e.target.value })}
                        />
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={busyId === esc.id}
                        onClick={() => void handleDecision(esc.id, "approved")}
                      >
                        <CheckCircle2 size={16} />
                        Approve & Process Refund
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={busyId === esc.id}
                        onClick={() => void handleDecision(esc.id, "rejected")}
                      >
                        <XCircle size={16} />
                        Reject Request
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busyId === esc.id}
                        onClick={() => void handleDecision(esc.id, "more_info_requested")}
                      >
                        <HelpCircle size={16} />
                        Request More Info
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
