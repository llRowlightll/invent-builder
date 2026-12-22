// Hittat 2026-12-22 i drift: "etwa 900 N bei 6 bar" lästes som en vikt på 92 kg
// och dubblades. Kunden fick kravet 1800 N och Ø80 där Ø63 räcker (75 % verkningsgrad).
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { calcMinBoreMm, extractHoldingForceN, extractGripForceN, extractLoadKg, extractStatedForceN } from "./signals.ts";

const KRAFT: [string, number][] = [
  ["Ich brauche einen Zylinder für eine Lebensmittelanlage, 80 mm Hub, etwa 900 N bei 6 bar.", 900],
  ["Zylinder mit 900 N Kraft und 100 mm Hub", 900],
  ["Zylinder mit 1.5 kN Schubkraft, Hub 50 mm", 1500],
  ["Jag behöver en cylinder, 80 mm slag, ca 900 N vid 6 bar.", 900],
  ["Cylinder som ger 900 N och 100 mm slag", 900],
  ["Behöver 900 N tryckkraft, slag 80", 900],
  ["I need a cylinder with 80 mm stroke, about 900 N at 6 bar.", 900],
  ["cylinder 900 N force, 100 mm stroke", 900],
  ["push with 900 N over 100 mm", 900],
  ["Necesito un cilindro de 80 mm de carrera, unos 900 N a 6 bar.", 900],
  ["cilindro de 900 N de fuerza", 900],
  ["Lyftcylinder med 900 N tryckkraft, 200 mm slag", 900],
];
Deno.test("en kraft i newton är kravet: ingen vikt och ingen dubblering", () => {
  for (const [t, n] of KRAFT) {
    assertEquals(extractStatedForceN(t, {}), n, t);
    assertEquals(extractLoadKg(t, {}), 0, t);
  }
});

const VIKT: [string, number][] = [
  ["Lasten är 500 N och ska lyftas 200 mm", 500],
  ["The load is 500 N, lift it 200 mm", 500],
  ["Die Last beträgt 500 N, 200 mm heben", 500],
  ["La carga es de 500 N, elevar 200 mm", 500],
  ["Lyfta 500 N 300 mm", 500],
  ["en låda som väger 500 N skjuts 200 mm", 500],
  ["Vertikal cylinder, 500 N, 200 mm slag", 500],
  ["Lyfta en last på 5 kN, 200 mm slag", 5000],
  ["Lift a load of 5 kN by 200 mm", 5000],
];
Deno.test("en vikt i newton eller kilonewton behåller säkerhetsfaktorn", () => {
  for (const [t, n] of VIKT) {
    assertEquals(extractStatedForceN(t, {}), 0, t);
    assertEquals(Math.round(extractLoadKg(t, {}) * 9.81), n, t);
  }
});

Deno.test("grepp- och hållkraft är griporganets krav, inte cylinderns", () => {
  for (const t of ["gripdon med gripkraft 500 N", "gripper with 500 N grip force", "Greifer 500 N Greifkraft"]) {
    assertEquals(extractStatedForceN(t, {}), 0, t);
    assertEquals(extractGripForceN(t, {}), 500, t);
  }
  assertEquals(extractHoldingForceN("sugkopp hållkraft 50 N", {}), 50);
});

Deno.test("900 N vid 6 bar ger nästa standardborrning Ø63, inte Ø80", () => {
  const t = KRAFT[0][0];
  const borr = calcMinBoreMm(extractLoadKg(t, {}), 6, extractStatedForceN(t, {}));
  assertEquals([32, 40, 50, 63, 80, 100].find((b) => b >= borr), 63, `Ø${borr}`);
});

Deno.test("tusentalsavgränsare i newton: 1 800 N är inte 800 N", () => {
  for (const t of ["Cylinder, 1 800 N vid 6 bar", "Zylinder, 1.800 N bei 6 bar", "cylinder, 1,800 N at 6 bar", "pressa med 1 800 N"]) {
    assertEquals(extractStatedForceN(t, {}), 1800, t);
  }
  assertEquals(Math.round(extractLoadKg("Lasten är 2 500 N och lyfts 200 mm", {}) * 9.81), 2500);
  assertEquals(extractGripForceN("gripkraft 1 200 N", {}), 1200);
  // Ett mått före kraften är inget tusental.
  assertEquals(extractStatedForceN("Cylinder Ø32 500 N", {}), 500);
  assertEquals(extractStatedForceN("Zylinder 1.5 N", {}), 1.5);
});
