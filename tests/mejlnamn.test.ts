/**
 * Mejlen visar samma produktnamn som sajten. Edge-funktionerna packas ur
 * supabase/functions, så översättaren ligger där som en kopia. Den får aldrig
 * glida isär från originalet.
 */
import { assertEquals } from "jsr:@std/assert@1";

const FILER = ["produktnamn.ts", "frasmotor.ts"];

Deno.test("kopian av namnöversättaren är identisk med originalet", async () => {
  for (const f of FILER) {
    const original = await Deno.readTextFile(new URL(`../src/lib/${f}`, import.meta.url));
    const kopia = await Deno.readTextFile(new URL(`../supabase/functions/_shared/namn/${f}`, import.meta.url));
    assertEquals(kopia === original, true, `kör: cp src/lib/${f} supabase/functions/_shared/namn/${f}`);
  }
});
