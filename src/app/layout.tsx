import type { Metadata, Viewport } from "next";
import { Urbanist } from "next/font/google";
import Link from "next/link";
import { Nav } from "@/components/Nav";
import "./globals.css";

// Downloaded by next/font at build time and served by the app itself (no request to Google from the browser).
const urbanist = Urbanist({ variable: "--font-urbanist", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Dashboard" },
  description: "Tus gastos, apuntados con la voz.",
};

export const viewport: Viewport = { themeColor: "#f2eeeb", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The font variable goes on <html> so every element, the theme included, can read it.
    <html lang="es" className={urbanist.variable}>
      <body className={`${urbanist.className} antialiased`}>
        <header className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-6">
          <Link
            href="/"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/70 bg-card text-lg font-bold text-accent-ink shadow-[0_10px_40px_-12px_rgba(70,45,25,0.14)] backdrop-blur-xl"
            aria-label="Dashboard"
          >
            <span className="grid h-8 w-8 place-items-center rounded-full bg-accent">€</span>
          </Link>
          <Nav />
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-16 pt-6">{children}</main>
      </body>
    </html>
  );
}
