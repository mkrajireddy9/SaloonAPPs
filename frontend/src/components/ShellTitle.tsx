import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

export function ShellTitle({
  eyebrow,
  title,
  copy,
  back,
  onBack,
  action,
}: {
  eyebrow: string;
  title: string;
  copy: ReactNode;
  back?: string;
  onBack?: () => void;
  action?: ReactNode;
}) {
  return (
    <div className="page-title workspace-heading">
      {back && (
        <button type="button" className="back" onClick={onBack}>
          <ArrowLeft size={15} />
          {back}
        </button>
      )}
      <div>
        {eyebrow !== title && <span className="workspace-kicker">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {action && <div className="workspace-actions">{action}</div>}
    </div>
  );
}
