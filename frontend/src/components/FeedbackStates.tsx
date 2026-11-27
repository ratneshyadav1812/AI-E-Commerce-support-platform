import { AlertCircle } from "lucide-react";

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="empty-state" role="status">
      {label}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="empty-state">
      <div style={{ fontWeight: 600, color: "var(--text)" }}>{title}</div>
      {description && <div className="muted" style={{ marginTop: "0.25rem" }}>{description}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="alert alert-error" role="alert">
      <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "2px" }} />
      <span>{message}</span>
    </div>
  );
}
