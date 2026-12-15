/// <reference lib="deno.ns" />
// Körs med: deno test tests/tidscache.test.ts
import { assertEquals, assertRejects } from "jsr:@std/assert@^1";
import { tidsbegransad } from "../src/lib/tidscache.ts";

// En klocka som testet styr.
function klocka(start = 0) {
  let t = start;
  return { nu: () => t, fram: (ms: number) => { t += ms; } };
}

Deno.test("tidsbegransad: inom tidsgränsen hämtas inget på nytt", async () => {
  const k = klocka();
  let anrop = 0;
  const hamta = tidsbegransad(async () => ++anrop, 1000, k.nu);
  assertEquals(await hamta(), 1);
  k.fram(999);
  assertEquals(await hamta(), 1);
  assertEquals(anrop, 1);
});

Deno.test("tidsbegransad: efter tidsgränsen hämtas nya data", async () => {
  // 2026-12-15: katalogen låg kvar i Workerns minne tills instansen dog, så
  // 344 nyaktiverade cylindrar syntes inte på kategorisidan eller i sitemapen.
  const k = klocka();
  let anrop = 0;
  const hamta = tidsbegransad(async () => ++anrop, 1000, k.nu);
  await hamta();
  k.fram(1000);
  assertEquals(await hamta(), 2);
});

Deno.test("tidsbegransad: samtidiga anrop delar på en hämtning", async () => {
  let anrop = 0;
  let slapp!: () => void;
  const hamta = tidsbegransad(() => new Promise<number>((r) => { anrop++; slapp = () => r(anrop); }), 1000);
  const a = hamta();
  const b = hamta();
  slapp();
  assertEquals([await a, await b], [1, 1]);
  assertEquals(anrop, 1);
});

Deno.test("tidsbegransad: ett fel utan tidigare data försöks igen nästa gång", async () => {
  // Förut låg det misslyckade löftet kvar, och varje senare anrop fick samma fel.
  let anrop = 0;
  const hamta = tidsbegransad(async () => {
    anrop++;
    if (anrop === 1) throw new Error("nät");
    return "ok";
  }, 1000);
  await assertRejects(() => hamta(), Error, "nät");
  assertEquals(await hamta(), "ok");
});

Deno.test("tidsbegransad: ett fel med tidigare data ger de gamla data", async () => {
  const k = klocka();
  let anrop = 0;
  const hamta = tidsbegransad(async () => {
    anrop++;
    if (anrop === 2) throw new Error("nät");
    return anrop;
  }, 1000, k.nu);
  assertEquals(await hamta(), 1);
  k.fram(1000);
  assertEquals(await hamta(), 1); // felet döljs, de gamla data gäller
  assertEquals(await hamta(), 3); // och nästa anrop försöker igen
});

Deno.test("tidsbegransad: rensa tvingar fram en ny hämtning", async () => {
  let anrop = 0;
  const hamta = tidsbegransad(async () => ++anrop, 60_000);
  await hamta();
  hamta.rensa();
  assertEquals(await hamta(), 2);
});
