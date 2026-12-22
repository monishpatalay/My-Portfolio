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

// Motion is on for every visit: the motion toggle only lasts for the current page view, and only the
// visitor's prefers-reduced-motion setting (styles/tokens.css, lib/motion/governor) starts the site calm.
// This clears the choice older versions saved, which otherwise kept returning visitors stuck in calm mode.
// (The script also keeps the layout reading the request nonce, so it stays dynamically rendered.)
const MOTION_PREPAINT_SCRIPT = `
(function () {
  try {
    document.cookie = 'motion-mode=; path=/; max-age=0; samesite=lax';
    localStorage.removeItem('motion-mode');
  } catch (e) {}
  // Hide the loader before first paint in a tab that has already entered the site.
  try {
    if (sessionStorage.getItem('intro-seen')) document.documentElement.dataset.intro = 'seen';
    else sessionStorage.setItem('intro-seen', '1');
  } catch (e) {}
})();
`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html suppressHydrationWarning lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: MOTION_PREPAINT_SCRIPT }} />
        <noscript><style>{"[data-preloader]{display:none}"}</style></noscript>
      </head>
      <body>
        <SiteShell>{children}</SiteShell>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
