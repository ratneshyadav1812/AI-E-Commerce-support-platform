import type { RefundSummary } from "../types";

export function RefundProgress({ refund }: { refund: RefundSummary }) {
  const isRejected = refund.status === "rejected";
  const isPending = refund.status === "pending_review";
  const isDone = refund.status === "processed" || refund.status === "approved";

  return (
    <div style={{ marginTop: "0.5rem" }}>
      <div className="list-item-row">
        <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>
          Refund #{refund.id} — ₹{refund.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </span>
        <span className="muted">{new Date(refund.created_at).toLocaleString()}</span>
      </div>
      {refund.decision_note && (
        <div className="muted" style={{ marginTop: "0.2rem" }}>
          {refund.decision_note}
        </div>
      )}
      <div className="stepper" aria-label="Refund progress">
        <span className="step-dot done">1. Requested</span>
        <span className={`step-dot ${isPending ? "active" : "done"}`}>
          2. {isPending ? "Human Review" : "Policy Verified"}
        </span>
        <span className={`step-dot ${isDone ? "done" : isRejected ? "rejected" : ""}`}>
          3. {isRejected ? "Rejected" : isDone ? "Processed" : "Final Decision"}
        </span>
      </div>
    </div>
  );
}
