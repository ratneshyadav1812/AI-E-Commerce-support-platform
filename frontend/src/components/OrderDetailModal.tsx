import React, { useState } from "react";
import { X } from "lucide-react";
import { api, ApiError } from "../api/client";
import type { Order } from "../types";
import { RefundProgress } from "./RefundProgress";
import { StatusBadge } from "./StatusBadge";

interface OrderDetailModalProps {
  order: Order;
  onClose: () => void;
  onRefundCreated: () => Promise<void>;
}

export function OrderDetailModal({ order, onClose, onRefundCreated }: OrderDetailModalProps) {
  const [amount, setAmount] = useState<string>(String(order.remaining_refundable_amount || order.total_amount));
  const [reason, setReason] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleRefundSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Please enter a valid refund amount greater than 0.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Please describe the reason for your refund request.");
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `ui-${order.id}-${numericAmount}-${Date.now()}`;
      const refund = await api.createRefund({
        order_id: order.id,
        amount: numericAmount,
        reason: reason.trim(),
        idempotency_key: idempotencyKey,
      });
      setSuccessMsg(
        refund.status === "pending_review"
          ? `Refund #${refund.id} submitted for human review (exceeds ₹5,000 auto-approval limit).`
          : `Refund #${refund.id} for ₹${refund.amount.toLocaleString("en-IN")} was approved and processed!`
      );
      setReason("");
      await onRefundCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit refund request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="order-modal-title">
      <div className="modal-content">
        <div className="list-item-row" style={{ marginBottom: "1rem" }}>
          <div>
            <h2 id="order-modal-title" style={{ margin: 0, fontSize: "1.2rem" }}>
              Order {order.id}
            </h2>
            <span className="muted">{order.item_name}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="list-stack" style={{ marginBottom: "1rem" }}>
          <div className="list-item">
            <div className="list-item-row">
              <span>Status</span>
              <StatusBadge value={order.status} />
            </div>
            <div className="list-item-row" style={{ marginTop: "0.45rem" }}>
              <span>Category</span>
              <strong>{order.item_category} ({order.return_window_days}-day return window)</strong>
            </div>
            <div className="list-item-row" style={{ marginTop: "0.45rem" }}>
              <span>Order Total</span>
              <strong>₹{order.total_amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</strong>
            </div>
            <div className="list-item-row" style={{ marginTop: "0.45rem" }}>
              <span>Delivery Date</span>
              <span>{order.delivery_date ? new Date(order.delivery_date).toLocaleDateString() : "Pending delivery"}</span>
            </div>
            <div className="list-item-row" style={{ marginTop: "0.45rem" }}>
              <span>Return Window</span>
              <span>
                {order.status !== "delivered"
                  ? "Starts after delivery"
                  : order.is_within_return_window
                  ? "Eligible (within window)"
                  : "Expired"}
              </span>
            </div>
            <div className="list-item-row" style={{ marginTop: "0.45rem" }}>
              <span>Remaining Refundable</span>
              <strong>₹{order.remaining_refundable_amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
        </div>

        {order.refunds.length > 0 && (
          <div style={{ marginBottom: "1.15rem" }}>
            <h3 style={{ margin: "0 0 0.5rem", fontSize: "0.95rem" }}>Refund Progress</h3>
            <div className="list-stack">
              {order.refunds.map((ref) => (
                <div key={ref.id} className="list-item">
                  <div className="list-item-row">
                    <StatusBadge value={ref.status} />
                  </div>
                  <RefundProgress refund={ref} />
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ borderTop: "1px solid var(--border)", paddingTop: "1rem" }}>
          <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.98rem" }}>Request a Refund</h3>
          {error && <div className="alert alert-error">{error}</div>}
          {successMsg && <div className="alert alert-success">{successMsg}</div>}
          <form onSubmit={handleRefundSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="refund-amount">
                Refund Amount (₹)
              </label>
              <input
                id="refund-amount"
                type="number"
                step="0.01"
                min="1"
                className="input"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="refund-reason">
                Reason
              </label>
              <textarea
                id="refund-reason"
                className="textarea"
                rows={2}
                placeholder="Explain the issue (e.g., item arrived damaged, defective mic)..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "Submitting..." : "Submit Refund Request"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
