import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clear Air Window",
  description: "Pick the cleanest practice ground and time during winter smog, with honest data confidence.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
