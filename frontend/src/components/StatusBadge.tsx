interface StatusBadgeProps {
  value: string;
}

const COLOR_MAP: Record<string, string> = {
  open: "badge-blue",
  in_progress: "badge-blue",
  awaiting_customer: "badge-amber",
  escalated: "badge-purple",
  resolved: "badge-green",
  closed: "badge-gray",
  delivered: "badge-green",
  shipped: "badge-blue",
  processing: "badge-amber",
  cancelled: "badge-red",
  processed: "badge-green",
  approved: "badge-green",
  pending_review: "badge-amber",
  pending: "badge-amber",
  more_info_requested: "badge-amber",
  rejected: "badge-red",
  low: "badge-gray",
  medium: "badge-blue",
  high: "badge-amber",
  urgent: "badge-red",
};

export function StatusBadge({ value }: StatusBadgeProps) {
  const cls = COLOR_MAP[value] || "badge-gray";
  return <span className={`badge ${cls}`}>{value.replace(/_/g, " ")}</span>;
}
