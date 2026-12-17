import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EXPIRY — Temporal Knowledge Intelligence",
  description:
    "Even knowledge has an expiry date. Adaptive validity, contradiction detection, and dependency intelligence.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
