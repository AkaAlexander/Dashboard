import type { Metadata, Viewport } from "next";
import { Urbanist } from "next/font/google";
import Link from "next/link";
import { LangSwitch } from "@/components/LangSwitch";
import { Nav } from "@/components/Nav";
import { getLang } from "@/lib/lang-server";
import "./globals.css";

// Downloaded by next/font at build time and served by the app itself (no request to Google from the browser).
const urbanist = Urbanist({ variable: "--font-urbanist", subsets: ["latin"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return {
    title: { default: "Dashboard", template: "%s · Dashboard" },
    description: lang === "en" ? "Your expenses, recorded by voice." : "Tus gastos, apuntados con la voz.",
  };
}

export const viewport: Viewport = { themeColor: "#f2eeeb", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    // The font variable goes on <html> so every element, the theme included, can read it.
    <html lang={lang} className={urbanist.variable}>
      <body className={`${urbanist.className} antialiased`}>
        <header className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-6">
          <Link
            href="/"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/70 bg-card text-lg font-bold text-accent-ink shadow-[0_10px_40px_-12px_rgba(70,45,25,0.14)] backdrop-blur-xl"
            aria-label="Dashboard"
          >
            <span className="grid h-8 w-8 place-items-center rounded-full bg-accent">€</span>
          </Link>
          <Nav lang={lang} />
          <div className="ml-auto">
            <LangSwitch lang={lang} />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-16 pt-6">{children}</main>
      </body>
    </html>
  );
}
