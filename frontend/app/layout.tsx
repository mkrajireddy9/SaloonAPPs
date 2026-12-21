import { target } from "../src/target";
import type { Metadata } from "next";
import "../src/styles.css";
import "../src/design.css";
import { design, geometry } from "../../halo-app";
const p=design[target.role];
const tokens={
 "--dark":p.primary,"--rust":p.accentDark,"--cream":p.background,"--ink":p.text,
 "--muted":p.textMuted,"--line":p.border,"--sage":p.accentSoft,"--halo-accent":p.accent,
 "--halo-subtle":p.surfaceSubtle,"--halo-on-dark":p.textMutedOnDark,"--halo-alt":p.primarySoft,
 "--halo-control":geometry.control+"px","--halo-card":geometry.card+"px",
 "--halo-gutter":geometry.gutter+"px","--halo-touch":geometry.touch+"px"
} as React.CSSProperties;

export const metadata: Metadata = {
  title: target.name,
  description:
    "Personalized hair consultations, salon appointments, and stylist-ready recommendations.",
  keywords: ["hair salon", "hair consultation", "salon appointments"],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-halo={target.id} style={tokens}>
      <body>{children}</body>
    </html>
  );
}
