import { assertEquals } from "jsr:@std/assert@1";
import { skaLaddaOm } from "../src/lib/gammalflik.ts";

// En flik som stått öppen över en driftsättning ber om filer som inte finns
// längre. Då ska sidan laddas om en gång, inte visa "Sidan kunde inte visas".
const minne = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const FEL = [
  "Failed to fetch dynamically imported module: https://maskinval.se/assets/guides-abc.js", // Chrome
  "Språkfilen saknas: de (404)", // i18n.ts
  "error loading dynamically imported module: https://maskinval.se/assets/guides-abc.js", // Firefox
  "Importing a module script failed.", // Safari
  "Unable to preload CSS for /assets/x.css", // Vite
];

Deno.test("en saknad fil laddar om sidan en gång, inte i en slinga", () => {
  for (const f of FEL) {
    const l = minne();
    assertEquals(skaLaddaOm(f, "/sv/guider/x", l, 1_000_000), true, f);
    assertEquals(skaLaddaOm(f, "/sv/guider/x", l, 1_005_000), false, `slinga: ${f}`);
    // En ny driftsättning senare samma dag får sin egen omladdning.
    assertEquals(skaLaddaOm(f, "/sv/guider/x", l, 1_000_000 + 10 * 60_000), true);
  }
});

Deno.test("andra fel och blockerad lagring laddar aldrig om", () => {
  assertEquals(skaLaddaOm("Cannot read properties of undefined", "/sv", minne(), 1), false);
  assertEquals(skaLaddaOm(undefined, "/sv", minne(), 1), false);
  const sparrad = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("SecurityError"); } };
  assertEquals(skaLaddaOm(FEL[0], "/sv", sparrad, 1), false);
});
