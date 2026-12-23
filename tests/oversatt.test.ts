// Ingen kundtext får saknas på tyska eller spanska (granskningen 2026-12-22:
// 450 texter i koden fanns bara på svenska och engelska). Testet läser källan
// som ett syntaxträd och letar upp varje oversatt()- och tx()-anrop samt de
// texttabeller som skickas dit.
import { KRAVNAMN } from "../supabase/functions/groq-advisor/resultat-sprak.ts";
import ts from "npm:typescript@5";
import { assertEquals } from "jsr:@std/assert@1";
import { oversatt } from "../src/lib/oversatt.ts";
import { ORDLISTA } from "../src/lib/oversattningar.ts";
import { ORDLISTA_PLC } from "../src/lib/oversattningar-plc.ts";

Deno.test("oversatt: rätt språk, platshållare och engelska när posten saknas", () => {
  const lista = { "Force at {0} bar": ["Kraft bei {0} bar", "Fuerza a {0} bar"] } as const;
  const t = (l: string) => oversatt(l, "Kraft vid {0} bar", "Force at {0} bar", [6], lista);
  assertEquals(["sv", "en", "de", "es"].map(t), ["Kraft vid 6 bar", "Force at 6 bar", "Kraft bei 6 bar", "Fuerza a 6 bar"]);
  assertEquals(oversatt("de", "Nytt", "New", undefined, lista), "New");
});

export function texter(kod: string, fil: string): string[] {
  const ut: string[] = [];
  const sf = ts.createSourceFile(fil, kod, ts.ScriptTarget.Latest, true, fil.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const str = (n?: ts.Node): string | null => (n && ts.isStringLiteralLike(n) ? n.text : null);
  (function g(n: ts.Node) {
    if (ts.isCallExpression(n)) {
      const namn = n.expression.getText();
      const en = namn === "oversatt" ? str(n.arguments[2]) : namn === "tx" ? str(n.arguments[1]) : null;
      if (en) ut.push(en);
    }
    // <VarforBehovs sv="…" en="…" />
    if (ts.isJsxAttributes(n)) {
      const m = Object.fromEntries(n.properties.filter(ts.isJsxAttribute).map((a) => [a.name.getText(), str(a.initializer)]));
      if (m.sv && m.en) ut.push(m.en);
    }
    ts.forEachChild(n, g);
  })(sf);
  return ut;
}

async function* filer(dir: string): AsyncGenerator<string> {
  for await (const e of Deno.readDir(dir)) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory) yield* filer(p);
    else if (/\.tsx?$/.test(e.name) && !/gen\.ts$/.test(e.name)) yield p;
  }
}

// Tabeller med [svenska, engelska] eller { sv, en } som når oversatt() via en
// variabel. Produktkatalogens och guidernas texter ingår inte: de visas på
// engelska på /de och /es.
const TABELLER = [
  "lib/design/status.ts", "lib/likvardiga.ts", "lib/plc/steg.ts", "components/maskin/Resultatstatus.tsx",
  "components/plc/Steg3Funktion.tsx", "components/plc/Steg4Signaler.tsx", "components/plc/Steg5Sekvens.tsx",
  "components/plc/Steg6Larm.tsx", "components/plc/Steg8Leverans.tsx", "routes/$locale/plc.$projektId.tsx",
  "routes/$locale/signup.tsx", "routes/$locale/orders.tsx", "routes/$locale/machine-builder.tsx",
];

function tabelltexter(kod: string, fil: string): string[] {
  const ut: string[] = [];
  const sf = ts.createSourceFile(fil, kod, ts.ScriptTarget.Latest, true, fil.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const str = (n: ts.Node): string | null => (ts.isStringLiteralLike(n) ? n.text : null);
  (function g(n: ts.Node) {
    if (ts.isArrayLiteralExpression(n) && n.elements.length === 2) {
      const [a, b] = n.elements.map(str);
      if (a && b) ut.push(b);
    }
    if (ts.isObjectLiteralExpression(n)) {
      const m: Record<string, string> = {};
      for (const p of n.properties) {
        if (ts.isPropertyAssignment(p) && str(p.initializer)) m[p.name.getText().replace(/"/g, "")] = str(p.initializer)!;
      }
      for (const k of Object.keys(m)) {
        const e = k === "sv" ? "en" : /Sv$/.test(k) ? k.replace(/Sv$/, "En") : null;
        if (e && m[e]) ut.push(m[e]);
      }
    }
    ts.forEachChild(n, g);
  })(sf);
  return ut;
}

/** Koder, inte text: språkkoder och produktkategorier. */
const EJ_TEXT = new Set(["en", "en-eu", "rfqs", "cards"]);

Deno.test("oversatt: varje kundtext finns på tyska och spanska", async () => {
  const rot = new URL("../src", import.meta.url).pathname;
  const saknas: string[] = [];
  for await (const p of filer(rot)) {
    const fil = p.slice(rot.length + 1);
    if (/admin|oversatt/.test(fil)) continue;
    const kod = await Deno.readTextFile(p);
    const lista = /plc/.test(fil) ? ORDLISTA_PLC : ORDLISTA;
    const alla = [...texter(kod, p), ...(TABELLER.includes(fil) ? tabelltexter(kod, p) : [])];
    for (const en of new Set(alla)) {
      if (!lista[en] && !EJ_TEXT.has(en) && /[A-Za-z]{2}/.test(en)) saknas.push(`${fil}: ${en}`);
    }
  }
  assertEquals(saknas, []);
});

Deno.test("oversatt: platshållarna i översättningen finns i den engelska texten", () => {
  const plats = (s: string) => new Set(s.match(/\{\d+\}/g) ?? []);
  for (const [en, par] of Object.entries(ORDLISTA_PLC)) {
    for (const t of par) for (const x of plats(t)) assertEquals(plats(en).has(x), true, `${x} i "${t}"`);
  }
});

// Tolkaren (kravbild.ts) bär sina texter som sv/en-par i datat, så testet ovan
// ser dem inte. Tyska och spanska kunder fick engelska etiketter och frågor
// (2026-12-23).
Deno.test("tolkarens etiketter, frågor och luckor finns på tyska och spanska", async () => {
  const kod = await Deno.readTextFile("supabase/functions/groq-advisor/kravbild.ts");
  const en = new Set<string>();
  for (const m of kod.matchAll(/\ben: "((?:[^"\\]|\\.)+)"/g)) en.add(m[1]);
  const { EGENSKAPSNAMN, OBJEKTNAMN } = await import("../supabase/functions/groq-advisor/kravbild.ts");
  for (const [, e] of [...Object.values(EGENSKAPSNAMN), ...Object.values(OBJEKTNAMN)]) en.add(e);
  // "up to " och "at least " översätts i kravetsVarde.
  const saknas = [...en].filter((t) => /[a-z]{2}/i.test(t) && !/ $/.test(t) && !(t in ORDLISTA) && !(t in ORDLISTA_PLC));
  assertEquals(saknas, []);
  assertEquals(en.size > 50, true);
});

Deno.test("motorns kravnamn på tyska och spanska är samma som panelens", () => {
  // Motorn kan inte läsa sajtens filer, så listan finns på två ställen.
  for (const [en, [de, es]] of Object.entries(KRAVNAMN)) {
    assertEquals([de, es], [...(ORDLISTA[en] ?? [])], en);
  }
});
