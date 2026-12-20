import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "@fontsource-variable/bricolage-grotesque/wdth.css";
import "./globals.css";
import SmoothScroll from "@/components/SmoothScroll";

const body = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-body",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Open Skies",
  description: "Pick the cleanest practice ground and time during winter smog, with honest data confidence.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#a9d0f1" },
    { media: "(prefers-color-scheme: dark)", color: "#09183a" },
  ],
};

// Runs before paint so the page never flashes the wrong theme. Respects the
// user's saved choice; falls back to the OS/browser theme when they haven't
// chosen one.
const THEME_INIT = `
(function () {
  try {
    var stored = localStorage.getItem("openskies:theme");
    var dark = stored ? stored === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", dark);
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={body.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body style={{ ["--font-display" as string]: "'Bricolage Grotesque Variable', 'Bricolage Grotesque'" }}>
        <SmoothScroll />
        <div className="grain" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
