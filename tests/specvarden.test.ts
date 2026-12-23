/// <reference lib="deno.ns" />
// Körs med: deno test tests/specvarden.test.ts
import { assertEquals } from "jsr:@std/assert@^1";
import { oversattVarde } from "../src/lib/specvarden.ts";

const sv = (v: string) => oversattVarde(v, "sv");

Deno.test("hela värden översätts, med versal och koder kvar", () => {
  assertEquals(sv("Elastic rings; Self-adjusting pneumatic (PPS); Pneumatic adjustable (PPV)"),
    "Elastiska ringar; Självjusterande pneumatisk (PPS); Pneumatisk, justerbar (PPV)");
  assertEquals(sv("Compressed air, filtered, lubricated or unlubricated"), "Tryckluft, filtrerad, smord eller osmord");
  assertEquals(sv("Magnetic piston, proximity sensor"), "Magnetkolv, närhetsgivare");
  assertEquals(sv("Compressed air ISO 8573-1 [7:4:4]"), "Tryckluft ISO 8573-1 [7:4:4]");
  assertEquals(sv("5/2 monostable; 5/2 bistable (memory); 5/3 exhausted"), "5/2 monostabil; 5/2 bistabil (minne); 5/3 avluftat mittläge");
  assertEquals(sv("Polyurethane (P); NBR (N); FKM/FPM (V)"), "Polyuretan (P); NBR (N); FKM/FPM (V)");
  assertEquals(sv("Rubber bumper"), "Gummidämpning");
  assertEquals(sv("Magnetic piston, band-mounted sensor"), "Magnetkolv, givare med bandfäste");
  assertEquals(sv("Optional reed/PNP sensor"), "Reed- eller PNP-givare som tillval");
});

Deno.test("en okänd del: originalet står kvar, inget halvöversatt", () => {
  assertEquals(sv("Ball screw with quantum lubrication"), null);
  assertEquals(oversattVarde("Rubber bumper, okänd grej", "de"), null);
});

Deno.test("koder, serier, tal och redan svenska värden rörs inte", () => {
  for (const v of ["DSNU", "ISO 15552", "10", "Luftdämpning, effektiv dämpningslängd 5,8 mm", "-20…+80 °C (utan givare), -10…+60 °C (med givare)"]) {
    assertEquals(sv(v), null, v);
  }
  assertEquals(oversattVarde("Double-acting", "en"), null);
});

Deno.test("svenska värden blir engelska, tyska och spanska (var svenska på de andra språken)", () => {
  const temp = "-20…+80 °C (utan givare), -10…+60 °C (med givare)";
  assertEquals(oversattVarde(temp, "en"), "-20…+80 °C (without sensor), -10…+60 °C (with sensor)");
  assertEquals(oversattVarde(temp, "de"), "-20…+80 °C (ohne Sensor), -10…+60 °C (mit Sensor)");
  assertEquals(oversattVarde(temp, "es"), "-20…+80 °C (sin sensor), -10…+60 °C (con sensor)");
  assertEquals(oversattVarde("Slang på andra sidan", "en"), "Tube on the other side");
  assertEquals(oversattVarde("Double-acting", "de"), "Doppeltwirkend");
});

Deno.test("T-spår i ett värde översätts från svenska", () => {
  assertEquals(["en", "de", "es"].map((l) => oversattVarde("T-spår 8mm", l)), ["T-slot 8mm", "T-Nut 8mm", "Ranura en T 8mm"]);
});
