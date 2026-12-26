import type { ReactNode } from "react";

export function SectionCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`premium-section-card ${className}`}>{children}</section>;
}

export function MetricCard({
  label,
  value,
  detail,
  tone = "purple",
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: "purple" | "green" | "orange" | "pink";
}) {
  return (
    <article className={`premium-metric-card premium-metric-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "purple";
}) {
  return <span className={`premium-status premium-status-${tone}`}>{children}</span>;
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="premium-empty-state">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}
