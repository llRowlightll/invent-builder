import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { cacheLage, cacheNyckel, SPARAS_S } from "./lib/kantcache";
import { datafelSedan } from "./lib/datafel";

declare const __BYGGE__: string;

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => ((m as { default?: ServerEntry }).default ?? (m as unknown as ServerEntry)),
    );
  }
  return serverEntryPromise;
}

function brandedErrorResponse(): Response {
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isCatastrophicSsrErrorBody(body: string, responseStatus: number): boolean {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return false;
  }

  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    return false;
  }

  const fields = payload as Record<string, unknown>;
  const expectedKeys = new Set(["message", "status", "unhandled"]);
  if (!Object.keys(fields).every((key) => expectedKeys.has(key))) {
    return false;
  }

  return (
    fields.unhandled === true &&
    fields.message === "HTTPError" &&
    (fields.status === undefined || fields.status === responseStatus)
  );
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isCatastrophicSsrErrorBody(body, response.status)) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return brandedErrorResponse();
}

/**
 * En adress per sida (SEO-granskningen 2026-11-17): http och www skickas med
 * en permanent omdirigering till https://maskinval.se, och "/" till "/sv"
 * (förut en tillfällig 307). Bara för produktionsdomänen; lokalt och på
 * workers.dev händer ingenting.
 */
function kanoniskOmdirigering(request: Request): Response | null {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  if (host !== "maskinval.se" && host !== "www.maskinval.se") return null;
  let andrad = false;
  if (host === "www.maskinval.se") { url.hostname = "maskinval.se"; andrad = true; }
  // Bara när anslutningen verkligen är okrypterad: Cloudflare sätter
  // cf.tlsVersion för https. Båda villkoren krävs, så att en felaktig
  // protokolluppgift aldrig kan ge en omdirigeringsslinga.
  const tls = (request as Request & { cf?: { tlsVersion?: string } }).cf?.tlsVersion;
  if (url.protocol === "http:" && tls !== undefined && tls === "") { url.protocol = "https:"; andrad = true; }
  if (url.pathname === "/") { url.pathname = "/sv"; andrad = true; }
  // Artikelnummer med snedstreck (43 st, t.ex. RA/8032/M/100) gav 404 när de
  // länkades okodade: /sv/product/MC-FRL-1/4 i stället för MC-FRL-1%2F4.
  const okodad = url.pathname.match(/^\/(sv|en|de|es)\/(product|motsvarighet)\/(.+\/.+)$/);
  if (okodad) {
    try {
      url.pathname = `/${okodad[1]}/${okodad[2]}/${encodeURIComponent(decodeURIComponent(okodad[3]))}`;
      andrad = true;
    } catch {
      // Trasig %-kodning: låt sidan svara som vanligt (404).
    }
  }
  if (!andrad) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  return new Response(null, { status: 301, headers: { Location: url.toString(), "Cache-Control": "public, max-age=3600" } });
}

async function rendera(request: Request, env: unknown, ctx: unknown): Promise<Response> {
  try {
    const handler = await getServerEntry();
    const response = await handler.fetch(request, env, ctx);
    return await normalizeCatastrophicSsrResponse(response);
  } catch (error) {
    console.error(error);
    return brandedErrorResponse();
  }
}

const SPARAD_TID = "x-maskinval-sparad";
/** Sidor som den här instansen håller på att förnya: en i taget per sida. */
const fornyas = new Set<string>();

type Ctx = { waitUntil?: (p: Promise<unknown>) => void };

/**
 * Sparade sidor (reglerna och varför: lib/kantcache.ts). En färsk sida skickas
 * direkt. En gammal skickas också direkt, och en ny byggs i bakgrunden, så att
 * ingen besökare väntar. Fel, 404 och sidor byggda med ett databasfel sparas aldrig.
 */
async function medKantcache(request: Request, env: unknown, ctx: unknown): Promise<Response> {
  const nyckel = import.meta.env.DEV || request.method !== "GET" || request.headers.has("authorization")
    ? null
    : cacheNyckel(new URL(request.url), __BYGGE__);
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (!nyckel || !cache) return rendera(request, env, ctx);

  const bygg = async (): Promise<Response> => {
    const start = Date.now();
    const svar = await rendera(request, env, ctx);
    const typ = svar.headers.get("content-type") ?? "";
    if (svar.status === 200 && !svar.headers.has("set-cookie") && /^(text\/html|application\/json)/.test(typ)) {
      const kopia = svar.clone();
      const spara = (async () => {
        // Hela svaret först: laddarna kan fela medan sidan strömmar ut.
        const kropp = await kopia.arrayBuffer();
        if (datafelSedan(start)) return;
        const huvuden = new Headers(kopia.headers);
        huvuden.set("cache-control", `public, max-age=${SPARAS_S}`);
        huvuden.set(SPARAD_TID, String(Date.now()));
        await cache.put(nyckel, new Response(kropp, { status: 200, headers: huvuden }));
      })().catch((e) => console.error("kantcache", e));
      (ctx as Ctx)?.waitUntil?.(spara);
    }
    return svar;
  };

  const sparad = await cache.match(nyckel).catch(() => undefined);
  if (sparad) {
    const lage = cacheLage((Date.now() - Number(sparad.headers.get(SPARAD_TID))) / 1000);
    if (lage === "gammal" && !fornyas.has(nyckel)) {
      fornyas.add(nyckel);
      (ctx as Ctx)?.waitUntil?.(bygg().then((s) => s.body?.cancel(), () => {}).finally(() => fornyas.delete(nyckel)));
    }
    if (lage !== "utgangen") {
      const ut = new Response(sparad.body, sparad);
      ut.headers.delete(SPARAD_TID);
      // Webbläsaren frågar alltid igen; det är Cloudflare som sparar.
      const json = (ut.headers.get("content-type") ?? "").startsWith("application/json");
      ut.headers.set("cache-control", json ? "public, max-age=300" : "public, max-age=0, must-revalidate");
      ut.headers.set("x-maskinval-cache", lage);
      return ut;
    }
  }
  return bygg();
}

/** Grundskydd på alla svar. Inget av det ändrar hur sidorna fungerar. */
function medSkydd(svar: Response): Response {
  const ut = new Response(svar.body, svar);
  const satt = (k: string, v: string) => { if (!ut.headers.has(k)) ut.headers.set(k, v); };
  satt("x-content-type-options", "nosniff");
  satt("referrer-policy", "strict-origin-when-cross-origin");
  satt("x-frame-options", "SAMEORIGIN");
  satt("strict-transport-security", "max-age=15552000");
  return ut;
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const omdirigering = kanoniskOmdirigering(request);
    if (omdirigering) return omdirigering;
    return medSkydd(await medKantcache(request, env, ctx));
  },
};
