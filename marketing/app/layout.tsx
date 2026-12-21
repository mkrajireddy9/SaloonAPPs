import type { Metadata } from "next";
import { origin } from "./config";
import "./site.css";
import "./story.css";
const title = "Halo Salon | Salon booking and management";
const description =
  "Discover salons, book appointments and manage visits with Halo. Explore scheduling, team access, client histories and monthly or annual plans for salon owners.";
export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: {
    title,
    description,
    type: "website",
    url: origin,
    siteName: "Halo Salon",
    images: [{ url: "/studio.webp", alt: "Inside a salon" }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/studio.webp"],
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
