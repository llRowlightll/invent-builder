// supabase-js får en tom realtidsklient (aliaset i vite.config.ts). Anropar en ny
// version något som saknas där slutar hela sajten fungera, så det provas här.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { RealtimeClient } from "../src/lib/utan-realtid.ts";

const ROT = new URL("../", import.meta.url);

Deno.test("utan realtid: allt som supabase-js anropar finns", async () => {
  const kod = await Deno.readTextFile(new URL("node_modules/@supabase/supabase-js/dist/index.mjs", ROT)).catch(async () => {
    const { packages } = JSON.parse(Deno.readTextFileSync(new URL("package-lock.json", ROT)));
    const version = packages["node_modules/@supabase/supabase-js"].version;
    return (await fetch(`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@${version}/dist/index.mjs`)).text();
  });
  const anrop = [...new Set([...kod.matchAll(/this\.realtime\.(\w+)/g)].map((m) => m[1]))];
  assert(anrop.includes("setAuth"), "hittade inga anrop -- har supabase-js bytt form?");
  assertEquals(anrop.filter((a) => !(a in RealtimeClient.prototype)), []);
});

Deno.test("utan realtid: ingen sida lyssnar på databasen", () => {
  const traffar: string[] = [];
  const ga = (mapp: URL) => {
    for (const f of Deno.readDirSync(mapp)) {
      if (f.isDirectory) ga(new URL(`${encodeURIComponent(f.name)}/`, mapp));
      else if (/\.tsx?$/.test(f.name) && f.name !== "utan-realtid.ts") {
        if (/\.channel\(|postgres_changes/.test(Deno.readTextFileSync(new URL(encodeURIComponent(f.name), mapp)))) traffar.push(f.name);
      }
    }
  };
  ga(new URL("src/", ROT));
  assertEquals(traffar, []);
});
