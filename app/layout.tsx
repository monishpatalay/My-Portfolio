import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "@/styles/tokens.css";
import "@/styles/typography.css";
import "@/styles/motion.css";
import "@/styles/timeline.css";
import "./globals.css";
import "@/styles/media-cursor.css";
import SiteShell from "@/components/ui/SiteShell";
import { headers } from "next/headers";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import {baseOpenGraph} from "@/lib/site";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.monishpatalay.dev"),
  title: {default: "Monish Patalay — Software Engineer, Full-Stack & Applied AI", template: "%s — Monish Patalay"},
  description:
    "Monish Patalay builds real-time recommendation systems, AI-powered applications and developer tools. M.S. Computer Science, Cal State LA.",
  openGraph: {...baseOpenGraph, type: "website", url: "/"},
};

// Pre-paint motion mode — PRD §14.4. Reads the explicit choice (cookie,
// falling back to localStorage) and stamps it on <html> before first paint,
// so there is no flash. If there is no explicit choice, the attribute is
// left unset and the prefers-reduced-motion media query in
// styles/tokens.css decides instead.
const MOTION_PREPAINT_SCRIPT = `
(function () {
  try {
    var m = document.cookie.match(/(?:^|; )motion-mode=(full|calm)/);
    var mode = m ? m[1] : localStorage.getItem('motion-mode');
    if (mode === 'full' || mode === 'calm') {
      document.documentElement.dataset.motion = mode;
    }
  } catch (e) {}
})();
`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html suppressHydrationWarning lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: MOTION_PREPAINT_SCRIPT }} />
      </head>
      <body>
        <SiteShell>{children}</SiteShell>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
