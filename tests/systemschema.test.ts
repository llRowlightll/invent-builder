import { assert, assertEquals } from "jsr:@std/assert@1";
import { delaSchemat, etikettstorlek, NODE_META, type NodeType, RUTA, rutplats, TILLBEHOR } from "../src/lib/systemschema.ts";
import { oversatt } from "../src/lib/oversatt.ts";

const rader = (...typer: NodeType[]) => typer.map((nodeType, idx) => ({ nodeType, idx }));

// Granskningen 2026-12-23: schemat sa "9 komponenter" och ritade 8. Strypback-
// och backventilen hade egna nodtyper men ingen rad att ritas i.
Deno.test("varje rad i stycklistan ritas i schemat, exakt en gång", () => {
  const alla = Object.keys(NODE_META) as NodeType[];
  for (const el of [false, true]) {
    const { flode, givare, tillbehor } = delaSchemat(rader(...alla, "flow_control", "valve"), el);
    const ritade = [...flode.flatMap((f) => f.lines), ...givare, ...tillbehor].map((r) => r.idx).sort((a, b) => a - b);
    assertEquals(ritade, Array.from({ length: alla.length + 2 }, (_, i) => i), el ? "el" : "luft");
  }
});

Deno.test("flödet går i luftens riktning och givaren ligger inte i det", () => {
  const { flode, givare } = delaSchemat(rader("actuator", "sensor", "valve", "frl"), false);
  assertEquals(flode.map((f) => f.type), ["frl", "valve", "actuator"]);
  assertEquals(givare.map((g) => g.idx), [1]);
});

Deno.test("många tillbehör bryts till nya rader i stället för att ritas utanför bilden", () => {
  const bredd = 660;
  for (let i = 0; i < 14; i++) {
    const { x, rad } = rutplats(i, bredd);
    assert(x >= 40 && x + TILLBEHOR.w <= bredd - 16, `ruta ${i} slutar på ${x + TILLBEHOR.w}`);
    assertEquals(rad, Math.floor(i / 4));
  }
});

// "VERSCHRAUBUNG/SCHLAUCH" rann ut ur sin ruta och in i nästa.
Deno.test("varje etikett ryms i sin ruta på alla fyra språken och går att läsa", () => {
  for (const [typ, meta] of Object.entries(NODE_META)) {
    for (const l of ["sv", "en", "de", "es"]) {
      const text = oversatt(l, ...meta.label);
      for (const [bredd, max] of [[RUTA.etikett, 10], [TILLBEHOR.etikett, 9]]) {
        const s = etikettstorlek(text, bredd, max);
        assert(text.length * s * 0.54 <= bredd + 0.5, `${typ} ${l} "${text}" ${s}px`);
        assert(s >= 8, `${typ} ${l} "${text}" blir ${s}px`);
      }
    }
  }
});
