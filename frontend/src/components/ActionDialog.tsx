"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CircleHelp, TriangleAlert, X } from "lucide-react";
import { usePathname } from "next/navigation";

type Question = { title: string; detail: string; action: string; danger?: boolean; notice?: boolean };
type Ask = (question: Question) => Promise<boolean>;
const Questions = createContext<Ask | null>(null);
export function useQuestion() {
  const ask = useContext(Questions);
  if (!ask) throw new Error("Missing DialogProvider");
  return ask;
}

export function ActionDialog({ title, icon, children, onDismiss, busy = false, danger = false }: {
  title: string; icon: ReactNode; children: ReactNode; onDismiss: () => void;
  busy?: boolean; danger?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="halo-action" ref={ref} aria-labelledby={titleId} aria-busy={busy}
      data-danger={danger || undefined}
      onCancel={event => { event.preventDefault(); if (!busy) onDismiss(); }}>
      <div className="action-heading">
        <span aria-hidden="true">{icon}</span>
        <h2 id={titleId}>{title}</h2>
        <button type="button" disabled={busy} aria-label="Close" onClick={onDismiss}><X size={19}/></button>
      </div>
      {children}
    </dialog>
  );
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const pending = useRef<((result: boolean) => void) | null>(null);
  const path = usePathname();
  useEffect(() => {
    setQuestion(null);
    return () => {
      pending.current?.(false);
      pending.current = null;
    };
  }, [path]);
  const ask: Ask = options => new Promise(resolve => {
    if (pending.current) return resolve(false);
    pending.current = resolve;
    setQuestion(options);
  });
  function finish(result: boolean) {
    pending.current?.(result);
    pending.current = null;
    setQuestion(null);
  }
  return (
    <Questions.Provider value={ask}>
      {children}
      {question && (
        <ActionDialog title={question.title} danger={question.danger} onDismiss={() => finish(false)}
          icon={question.danger ? <TriangleAlert size={22}/> : <CircleHelp size={22}/>}>
          <p>{question.detail}</p>
          <div className="action-buttons">
            {!question.notice && <button onClick={() => finish(false)}>Cancel</button>}
            <button className="action-submit" onClick={() => finish(true)}>{question.action}</button>
          </div>
        </ActionDialog>
      )}
    </Questions.Provider>
  );
}
