import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, THEME_COOKIE, isLang, type Lang, type Theme } from "./i18n";

/** The language chosen with the ES · EN switch (Spanish by default). */
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : "es";
}

/** Light or dark, chosen with the moon button (light by default). */
export async function getTheme(): Promise<Theme> {
  return (await cookies()).get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
}
