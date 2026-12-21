import { assertEquals } from "jsr:@std/assert@1";
import { passandeGivare, valjAndlagesgivare } from "./givare.ts";
import type { CatalogProduct } from "./scoring.ts";

const g = (sku: string, voltage = "24 VDC", brand = "smc"): CatalogProduct =>
  ({ sku, name: `${sku} givare`, category: "sensor", brand, key_specs: { voltage } });

// SMC:s sensorer i katalogen, i den ordning brandSorted ger dem (sku-ordning).
const SMC = [g("SMC-D-A72H", "200 VAC"), g("SMC-D-A73", "24 VDC / 100 VAC"), g("SMC-D-A93", "24 VDC / 100 VAC"), g("SMC-D-M9B"), g("SMC-ZSE10-01-15")];

Deno.test("CP96: D-A72H (200 V AC, A7-serien) passar inte -- SMC:s lista ger D-M9B först", () => {
  assertEquals(valjAndlagesgivare(SMC, "SMC CP96 Ø32 ISO 15552-cylinder, 200 mm slag CP96SDB32-200C")?.sku, "SMC-D-M9B");
});

Deno.test("CP96 utan D-M9 i lager: reedgivaren D-A93 står på SMC:s lista", () => {
  const utanM9 = SMC.filter((p) => p.sku !== "SMC-D-M9B");
  assertEquals(valjAndlagesgivare(utanM9, "CP96SDB32-200C")?.sku, "SMC-D-A93");
});

Deno.test("CP96 utan passande givare i lager: ingen gissning", () => {
  assertEquals(valjAndlagesgivare([g("SMC-D-A72H", "200 VAC"), g("SMC-D-A73")], "CP96SDB40-200C"), null);
});

Deno.test("CQ2: D-M9 enligt SMC:s manual", () => {
  assertEquals(valjAndlagesgivare(SMC, "SMC CQ2 Ø32 kompaktcylinder CDQ2B32-50DZ")?.sku, "SMC-D-M9B");
});

Deno.test("Okänd familj: första givaren för 24 V DC, aldrig en 200 V AC-givare eller vakuumvakt", () => {
  assertEquals(valjAndlagesgivare(SMC, "SMC C85 Ø25 ISO 6432-cylinder CD85N25-200-B")?.sku, "SMC-D-A73");
  assertEquals(valjAndlagesgivare([g("SMC-ZSE10-01-15"), g("SMC-D-A72H", "200 VAC")], "okänd"), null);
});

Deno.test("Okänd spänning stoppar inte valet", () => {
  const festo = [{ sku: "FE-SMT-8M-A", name: "SMT-8M givare", category: "sensor", brand: "festo", key_specs: {} }];
  assertEquals(valjAndlagesgivare(festo, "Festo DSBC-32-200")?.sku, "FE-SMT-8M-A");
});

Deno.test("passandeGivare: listan och källan för CP96, null för okänd familj", () => {
  assertEquals(passandeGivare("CP96SDB32-200C")?.namn, "D-M9N/P/B, D-M9□W, D-M9□A, D-A90/A93/A96");
  assertEquals(passandeGivare("DSBC-32-200"), null);
});
