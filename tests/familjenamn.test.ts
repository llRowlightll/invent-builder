import { assert, assertEquals } from "jsr:@std/assert@1";
import { familjetitel } from "../src/lib/familjenamn.ts";
import { fabrikatI, kategoriText } from "../src/lib/kategoritexter.ts";

Deno.test("familjetitel: seriens namn upprepas inte och typen följer språket", () => {
  const f = { name: "ADVU", title: "ADVU Cylinder" };
  assertEquals(["sv", "en", "de", "es"].map((l) => familjetitel(f, l)), ["Cylinder", "Cylinder", "Zylinder", "Cilindro"]);
  assertEquals(familjetitel({ name: "VTOP-", title: "VTOP- Valve Terminal" }, "sv"), "Ventilterminal");
  assertEquals(familjetitel({ name: "X", title: null }, "sv"), "");
});

Deno.test("familjetitel: en svensk mening visas inte på andra språk", () => {
  const f = { name: "CQ2", title: "Kompaktcylinder ø12–100, dubbel- eller enkelverkande" };
  assertEquals(familjetitel(f, "sv"), f.title);
  for (const l of ["en", "de", "es"]) assert(!/cylinder ø12–100, dubbel/i.test(familjetitel(f, l)), l);
});

Deno.test("kategoritext: fabrikaten räknas ur katalogen, flest först", () => {
  const rad = (slug: string, name: string) => ({ category: { slug }, brand: { name } });
  const k = [rad("vacuum", "SMC"), rad("vacuum", "Parker"), rad("vacuum", "Parker"), rad("valve", "Festo")];
  assertEquals(fabrikatI(k, "vacuum"), ["Parker", "SMC"]);
  assert(kategoriText("vacuum", "de", fabrikatI(k, "vacuum"))!.endsWith("Marken: Parker, SMC."));
  for (const slug of ["vacuum", "silencer", "shock-absorber", "mounting", "cylinder"])
    for (const l of ["sv", "en", "de", "es"]) assert(!/Festo|Camozzi|Metal Work|Rexroth/.test(kategoriText(slug, l)!), `${slug} ${l}`);
});
