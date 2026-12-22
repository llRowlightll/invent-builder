import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dokumenttitel } from "../src/lib/dokumenttitel.ts";

Deno.test("dokumenttitel: de svenska orden i titlarna följer sidans språk", () => {
  assertEquals(dokumenttitel("SMC — CDQ2 driftmanual (CQ2 med givare)", "sv"), "SMC — CDQ2 driftmanual (CQ2 med givare)");
  assertEquals(dokumenttitel("SMC — CDQ2 driftmanual (CQ2 med givare)", "en"), "SMC — CDQ2 operation manual (CQ2 with sensors)");
  assertEquals(dokumenttitel("SMC — MGP-serien driftmanual", "de"), "SMC — MGP-Serie Betriebsanleitung");
  assertEquals(dokumenttitel("SMC — LEY/LEYG batterilös", "es"), "SMC — LEY/LEYG sin batería");
  assertEquals(dokumenttitel("SMC — LE2Y/LE2YG (nästa generation)", "de"), "SMC — LE2Y/LE2YG (nächste Generation)");
  assertEquals(dokumenttitel("Camozzi — Serie 6E elektromekaniska cylindrar", "en"), "Camozzi — Series 6E electromechanical cylinders");
});

Deno.test("dokumenttitel: tillverkarens egna titlar rörs inte", () => {
  for (const l of ["sv", "en", "de", "es"]) assertEquals(dokumenttitel("Parker — P1D ISO 15552 cylinder", l), "Parker — P1D ISO 15552 cylinder");
});
