import en from "@/locales/en.json";
import sv from "@/locales/sv.json";
import de from "@/locales/de.json";
import es from "@/locales/es.json";
import enFil from "@/locales/en.json?url";
import svFil from "@/locales/sv.json?url";
import deFil from "@/locales/de.json?url";
import esFil from "@/locales/es.json?url";
import { fyllOrdlista } from "@/lib/oversatt";

export const SUPPORTED_LOCALES = ["en", "sv", "de", "es"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/**
 * Servern har alla fyra språken. Webbläsaren hämtar bara besökarens eget
 * (laddaSprak): de tre andra och den tysk-spanska ordlistan var 68 av
 * huvudskriptets 304 kB (mätt 2027-01-01). Språken har samma nycklar, så
 * engelskan behövs inte som reserv där (tests/sprakfiler.test.ts).
 */
const ordbocker: Partial<Record<Locale, unknown>> = import.meta.env.SSR ? { en, sv, de, es } : {};

const FILER: Record<Locale, string> = { en: enFil, sv: svFil, de: deFil, es: esFil };
/** Språkets fil, så att sidan kan begära den direkt i stället för efter skripten. */
export const sprakfil = (locale: Locale): string => FILER[locale];

const vanta = (ms: number) => new Promise<void>((klar) => setTimeout(klar, ms));

async function hamtaSprak(locale: Locale): Promise<void> {
  const [texter] = await Promise.all([
    fetch(FILER[locale]).then((svar) => {
      // Ordalydelsen känns igen av gammalflik.ts: en flik som stått öppen över
      // en driftsättning laddar om sig själv.
      if (!svar.ok) throw new Error(`Språkfilen saknas: ${locale} (${svar.status})`);
      return svar.json() as Promise<unknown>;
    }),
    locale === "de" || locale === "es"
      ? import("@/lib/oversattningar").then((m) => fyllOrdlista(m.ORDLISTA))
      : undefined,
  ]);
  ordbocker[locale] = texter;
}

const laddas: Partial<Record<Locale, Promise<void>>> = {};

/** Ser till att språkets texter finns innan något ritas på det. Gör inget på servern. */
export function laddaSprak(locale: Locale): Promise<void> | undefined {
  if (ordbocker[locale]) return undefined;
  return (laddas[locale] ??= hamtaSprak(locale).catch((fel) => {
    delete laddas[locale];
    throw fel;
  }));
}

/**
 * När sidan startar: ge aldrig upp. Tills texterna finns är sidan vanlig HTML
 * med fungerande länkar. Ett fel här hade gjort den vit.
 */
export async function laddaSprakVidStart(sokvag: string): Promise<void> {
  const locale = sokvag.split("/")[1];
  if (!isLocale(locale)) return;
  for (let forsok = 0; ; forsok++) {
    try {
      return await laddaSprak(locale);
    } catch {
      await vanta(Math.min(8000, 500 * 2 ** forsok));
    }
  }
}

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function detectBrowserLocale(): Locale {
  if (typeof navigator === "undefined") return DEFAULT_LOCALE;
  const lang = (navigator.language || "en").toLowerCase();
  if (lang.startsWith("sv")) return "sv";
  if (lang.startsWith("de")) return "de";
  if (lang.startsWith("es")) return "es";
  return "en";
}

export function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp("(^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[2]) : null;
}

export function setLocaleCookie(locale: Locale) {
  if (typeof document === "undefined") return;
  const oneYear = 60 * 60 * 24 * 365;
  document.cookie = `lifemap_locale=${locale}; Max-Age=${oneYear}; Path=/; SameSite=Lax`;
}

type Dict = typeof en;
type DotPath<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends object
    ? DotPath<T[K], `${P}${K}.`>
    : `${P}${K}`;
}[keyof T & string];
export type TKey = DotPath<Dict>;

function get(obj: unknown, path: string): string {
  return path.split(".").reduce<unknown>((acc, k) => {
    if (acc && typeof acc === "object" && k in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[k];
    }
    return undefined;
  }, obj) as string;
}

export function translate(locale: Locale, key: TKey): string {
  const v = get(ordbocker[locale], key);
  if (typeof v === "string") return v;
  const fallback = get(ordbocker[DEFAULT_LOCALE], key);
  return typeof fallback === "string" ? fallback : key;
}

export function makeT(locale: Locale) {
  return (key: TKey) => translate(locale, key);
}
