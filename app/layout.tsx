import type { Metadata, Viewport } from "next";
import { Figtree, Instrument_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { Providers } from "@/components/queue/providers";
import "@/styles/globals.css";

// Downloaded at build time and served by the app, so visitors never contact Google.
const text = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
/** The salon's name, headings and tokens. */
const display = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument-sans" });

export const metadata: Metadata = {
  title: { default: "Tulip & Comb", template: "%s · Tulip & Comb" },
  description: "One fair queue for walk-ins and appointments.",
};

export const viewport: Viewport = { themeColor: "#efece6", colorScheme: "light" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${display.variable}`}>
      <body className="min-h-dvh bg-page text-body-regular text-text-primary">
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  );
}
