import type { Metadata, Viewport } from "next";
import { Urbanist } from "next/font/google";
import Image from "next/image";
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
          <Link href="/" className="shrink-0 rounded-[13px] shadow-[0_10px_30px_-10px_rgba(70,45,25,0.35)]" aria-label="Dashboard">
            <Image src="/logo.svg" alt="" width={48} height={48} unoptimized priority />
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
