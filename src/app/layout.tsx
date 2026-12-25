import type { Metadata, Viewport } from "next";
import { Urbanist } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { LangSwitch } from "@/components/LangSwitch";
import { Nav } from "@/components/Nav";
import { RouteSignal } from "@/components/RouteSignal";
import { CarrotVoice } from "@/components/CarrotVoice";
import { FullscreenSwitch } from "@/components/FullscreenSwitch";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { getLang, getTheme } from "@/lib/lang-server";
import "./globals.css";

// Downloaded by next/font at build time and served by the app itself (no request to Google from the browser).
const urbanist = Urbanist({ variable: "--font-urbanist", subsets: ["latin"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return {
    title: { default: "Dashboard", template: "%s · Dashboard" },
    description: lang === "en" ? "Your money and your tasks, by voice." : "Tu dinero y tus tareas, con la voz.",
  };
}

export async function generateViewport(): Promise<Viewport> {
  return { themeColor: (await getTheme()) === "dark" ? "#171312" : "#f2eeeb", width: "device-width", initialScale: 1 };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [lang, theme] = await Promise.all([getLang(), getTheme()]);
  return (
    // The font variable goes on <html> so every element, the theme included, can read it.
    <html lang={lang} className={urbanist.variable} data-theme={theme}>
      <body className={`${urbanist.className} antialiased`}>
        <header className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-6">
          <Link href="/" className="shrink-0 rounded-[13px] shadow-[0_10px_30px_-10px_rgba(70,45,25,0.35)]" aria-label="Dashboard">
            <Image src="/logo.svg" alt="" width={48} height={48} unoptimized priority />
          </Link>
          <Nav lang={lang} />
          <div className="ml-auto flex items-center gap-2">
            <LangSwitch lang={lang} />
            <ThemeSwitch lang={lang} theme={theme} />
            <FullscreenSwitch lang={lang} />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-16 pt-6">{children}</main>
        <Suspense fallback={null}>
          <RouteSignal />
        </Suspense>
        <CarrotVoice lang={lang} />
      </body>
    </html>
  );
}
