import type { useQuestion } from "./components/ActionDialog";

export function pdf(html: string, ask: ReturnType<typeof useQuestion>) {
  const w = window.open("", "_blank");
  if (!w) return void ask({
    title: "Print window blocked",
    detail: "Allow pop-ups for this site in your browser, then try printing or saving the PDF again.",
    action: "Got it",
    notice: true,
  });
  w.opener = null;
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}
