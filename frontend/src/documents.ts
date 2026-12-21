export function pdf(html: string) {
  const w = window.open("", "_blank");
  if (!w) return window.alert("Allow pop-ups to print or save the PDF.");
  w.opener = null;
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}
