import { target } from "../src/target";
import type { Metadata } from "next";
import "../src/styles.css";
import "../src/design.css";
import "../src/workspace.css";
import "../src/schedule.css";
import "../src/booking.css";
import "../src/directory.css";
import "../src/operations.css";
import "../src/studio.css";
import "../src/consultation.css";
import "../src/secondary.css";
import "../src/overview.css";
import "../src/auth.css";
import "../src/fields.css";
import "../src/dialog.css";
import { DialogProvider } from "../src/components/ActionDialog";
import { geometry } from "../../halo-app";
const tokens={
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
      <body><DialogProvider>{children}</DialogProvider></body>
    </html>
  );
}
