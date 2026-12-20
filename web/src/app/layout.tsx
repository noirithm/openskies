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

// iOS launch screens: [pixel width, pixel height, CSS width, CSS height, pixel ratio].
// Keep in sync with SPLASH in scripts/make-icons.mjs.
const STARTUP = (
  [
    [1320, 2868, 440, 956, 3],
    [1206, 2622, 402, 874, 3],
    [1290, 2796, 430, 932, 3],
    [1179, 2556, 393, 852, 3],
    [1284, 2778, 428, 926, 3],
    [1170, 2532, 390, 844, 3],
    [1242, 2688, 414, 896, 3],
    [1125, 2436, 375, 812, 3],
    [828, 1792, 414, 896, 2],
    [750, 1334, 375, 667, 2],
  ] as const
).map(([w, h, cw, ch, r]) => ({
  url: `/splash/splash-${w}x${h}.png`,
  media: `(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
}));

export const metadata: Metadata = {
  title: "Open Skies",
  description: "Pick the cleanest practice ground and time during winter smog, with honest data confidence.",
  applicationName: "Open Skies",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "Open Skies", statusBarStyle: "default", startupImage: STARTUP },
  formatDetection: { telephone: false },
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
