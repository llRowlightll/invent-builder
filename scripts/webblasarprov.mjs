// Provar sajten i en riktig Chrome, utan paket att installera (Node 22+).
//   node scripts/webblasarprov.mjs fel  <bas>            fel, språkbyte, filter, köpflöde, blockerad språkfil
//   node scripts/webblasarprov.mjs matt <bas> [<bas2>]   laddningstid som mobil på långsamt 4G
//   node scripts/webblasarprov.mjs bilder <bas> <mapp>   skärmbilder på mobil och dator
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [lage, ...baser] = process.argv.slice(2);
const MAC = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PRODUKT = "/product/CP96SDB50-200C";
const vanta = (ms) => new Promise((klar) => setTimeout(klar, ms));
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];

const profil = mkdtempSync(join(tmpdir(), "prov-"));
const chrome = spawn(process.env.CHROME ?? (existsSync(MAC) ? MAC : "google-chrome"), [
  "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profil}`, "--no-first-run", "--no-default-browser-check",
  "--disable-extensions", "--disable-background-networking", ...(process.platform === "linux" ? ["--no-sandbox"] : []), "about:blank",
], { stdio: "ignore" });

let nummer = 0;
const svar = new Map(), lyssnare = new Set();
let ws;
const kor = (method, params = {}, sessionId) => new Promise((klar, fel) => {
  svar.set(++nummer, [klar, fel]);
  ws.send(JSON.stringify({ id: nummer, method, params, sessionId }));
});

async function anslut() {
  const fil = join(profil, "DevToolsActivePort");
  for (let i = 0; i < 200 && !existsSync(fil); i++) await vanta(100);
  const [port, vag] = readFileSync(fil, "utf8").trim().split("\n");
  ws = new WebSocket(`ws://127.0.0.1:${port}${vag}`);
  await new Promise((klar, fel) => { ws.onopen = klar; ws.onerror = fel; });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return lyssnare.forEach((l) => l(m));
    const [klar, fel] = svar.get(m.id);
    svar.delete(m.id);
    if (m.error) fel(new Error(m.error.message)); else klar(m.result);
  };
}

// Räknar som egen enhet, så att proven aldrig hamnar i besöksstatistiken.
const START = `try{localStorage.setItem('mv_intern','1')}catch{}
window.__m={lcp:0,cls:0,lt:[],hyd:0};
new PerformanceObserver(l=>{for(const e of l.getEntries())__m.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)__m.cls+=e.value}).observe({type:'layout-shift',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())__m.lt.push([e.startTime,e.duration])}).observe({type:'longtask',buffered:true});
(function k(){const h=document.querySelector('header button');if(h&&Object.keys(h).some(x=>x.startsWith('__react')))__m.hyd=performance.now();else setTimeout(k,25)})()`;

/** Öppnar en ren flik och låter `arbete` använda den. */
async function flik({ mobil = false, blockera = [] }, arbete) {
  const { browserContextId } = await kor("Target.createBrowserContext");
  const { targetId } = await kor("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await kor("Target.attachToTarget", { targetId, flatten: true });
  const cdp = (m, p) => kor(m, p, sessionId);
  const typ = {}, f = { fel: [], filer: [], byte: {} };
  const lyssna = (m) => {
    if (m.sessionId !== sessionId) return;
    const p = m.params;
    if (m.method === "Runtime.exceptionThrown") f.fel.push((p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).slice(0, 220));
    if (m.method === "Runtime.consoleAPICalled" && p.type === "error") f.fel.push(p.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 220));
    if (m.method === "Network.responseReceived") { typ[p.requestId] = p.type; f.filer.push(new URL(p.response.url).pathname); }
    if (m.method === "Network.loadingFinished") f.byte[typ[p.requestId]] = (f.byte[typ[p.requestId]] ?? 0) + p.encodedDataLength;
  };
  lyssnare.add(lyssna);
  try {
    for (const m of ["Page.enable", "Network.enable", "Runtime.enable"]) await cdp(m);
    if (blockera.length) await cdp("Network.setBlockedURLs", { urls: blockera });
    if (mobil) {
      await cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 823, deviceScaleFactor: 1.75, mobile: true });
      await cdp("Emulation.setCPUThrottlingRate", { rate: 4 });
      await cdp("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 2e5, uploadThroughput: 9e4 });
    }
    await cdp("Page.addScriptToEvaluateOnNewDocument", { source: START });
    const js = async (uttryck) => (await cdp("Runtime.evaluate", { expression: uttryck, returnByValue: true, awaitPromise: true })).result.value;
    const tills = async (uttryck, ms) => { for (const t = Date.now(); Date.now() - t < ms; await vanta(50)) if (await js(uttryck)) return true; return false; };
    return await arbete({ ...f, f, cdp, js, tills, ga: (url) => cdp("Page.navigate", { url }) });
  } finally {
    lyssnare.delete(lyssna);
    await kor("Target.disposeBrowserContext", { browserContextId });
  }
}

const SIDOR = ["", "/products?category=cylinder", PRODUKT, "/configurator/cp96", "/chat", "/replace", "/configure", "/guider/cylinderkraft-tabell",
  "/verktyg/cylinderkraft", "/shopping-list", "/machine-builder", "/plc", "/advisor", "/compare", "/login", "/signup", "/kontakt", "/om-oss", "/finns-inte",
  "/motsvarighet/CP96SDB50-200C"];
const sprakfiler = (filer) => [...new Set(filer.map((x) => x.match(/\/assets\/(sv|en|de|es)-[\w-]+\.json$/)?.[1]).filter(Boolean))];

async function provaFel(bas) {
  const brister = [];
  const jobb = ["sv", "en", "de", "es"].flatMap((s) => SIDOR.map((v) => [s, `/${s}${v}`]));
  const antal = jobb.length;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let j; (j = jobb.shift());) await flik({}, async ({ f, js, tills, ga }) => {
      const [sprak, sida] = j;
      await ga(bas + sida);
      if (!(await tills("window.__m&&__m.hyd>0", 15000))) brister.push(`${sida}: blev aldrig klickbar`);
      await vanta(700);
      const nycklar = await js(`(document.body.innerText.match(/\\b(nav|common|index|footer|cookies|auth|products|product|chat|ordersPage)\\.[a-z][A-Za-z]+\\b/g)||[]).slice(0,3).join()`);
      if (nycklar) brister.push(`${sida}: visar nycklar i stället för text (${nycklar})`);
      if (sprakfiler(f.filer).join() !== sprak) brister.push(`${sida}: hämtade språken "${sprakfiler(f.filer)}"`);
      for (const e of new Set(f.fel)) brister.push(`${sida}: ${e}`);
    });
  }));
  console.log(`${antal} sidor öppnade på fyra språk`);

  // Språkbyte utan omladdning: ny fil, ny text, inga fel.
  await flik({}, async ({ f, js, tills, ga }) => {
    await ga(`${bas}/sv${PRODUKT}`);
    await tills("window.__m&&__m.hyd>0", 15000);
    for (const [sprak, ord] of [["de", "Warenkorb"], ["es", "cesta|carrito"], ["en", "cart"], ["sv", "korg"]]) {
      await js(`document.querySelector('[aria-controls=sprakmeny]').click()`);
      await tills("!!document.getElementById('sprakmeny')", 3000);
      await js(`document.querySelector('#sprakmeny [lang=${sprak}]').click()`);
      const bytt = await tills(`location.pathname.startsWith('/${sprak}/')&&/${ord}/i.test(document.body.innerText)`, 10000);
      if (!bytt) brister.push(`språkbyte till ${sprak}: texten byttes inte`);
    }
    if (sprakfiler(f.filer).length !== 4) brister.push(`språkbyte: hämtade ${sprakfiler(f.filer)}`);
    for (const e of new Set(f.fel)) brister.push(`språkbyte: ${e}`);
    console.log("språkbyte sv → de → es → en → sv provat");
  });

  // Tar man bort ett filter ska rubrik och inledning följa med.
  await flik({}, async ({ js, tills, ga }) => {
    await ga(`${bas}/sv/products?category=valve&brand=festo`);
    await tills("window.__m&&__m.hyd>0", 15000);
    const lage = () => js("document.querySelector('h1').textContent+' | '+document.querySelector('main').innerText.slice(0,700)");
    const ta = (namn) => js(`[...document.querySelectorAll('main button')].find((b)=>b.textContent.startsWith('${namn}')&&b.textContent.includes('×'))?.click()`);
    if (!/^Ventiler från Festo \|/.test(await lage()) || /Märken:/.test(await lage())) brister.push(`filter: fel text på Festos ventiler (${(await lage()).slice(0, 300)})`);
    await ta("Festo");
    if (!(await tills("!/Festo/.test(document.querySelector('h1').textContent)", 3000)) || /ventiler från Festo/i.test(await lage())) brister.push("filter: Festo står kvar när filtret tagits bort");
    await ta("Ventil");
    if (!(await tills("document.querySelector('h1').textContent==='Produkter'", 3000))) brister.push(`filter: rubriken blev "${await js("document.querySelector('h1').textContent")}" utan filter`);
    console.log("filter på kategorisidan provat");
  });

  // Från produktsidan till beställningsformuläret. Inget skickas.
  await flik({}, async ({ f, js, tills, ga }) => {
    const klick = (namn) => js(`[...document.querySelectorAll('main button,main a')].find((b)=>b.textContent.trim().startsWith('${namn}'))?.click()`);
    const kr = async (namn) => Number(((await js("document.querySelector('main').innerText")).match(new RegExp(`${namn}\\D*([\\d\\s]+)kr`))?.[1] ?? "").replace(/\s/g, ""));
    await ga(`${bas}/sv${PRODUKT}`);
    await tills("window.__m&&__m.hyd>0", 15000);
    await klick("Lägg i korg");
    if (!(await tills("/korg/i.test(document.querySelector('[data-sonner-toaster]')?.innerText??'')", 5000))) brister.push("köpflödet: ingen bekräftelse när artikeln lades i korgen");
    await ga(`${bas}/sv/shopping-list`);
    const iKorgen = await tills(`((t)=>t.includes('${PRODUKT.split("/").pop()}')&&t.includes('Att betala'))(document.querySelector('main')?.innerText??'')`, 15000);
    const [summa, moms, betala] = [await kr("Summa exkl\\. moms"), await kr("Moms 25\\s%"), await kr("Att betala inkl\\. moms")];
    if (!iKorgen || !summa || summa + moms !== betala) brister.push(`köpflödet: korgen stämmer inte (${summa} + ${moms} ≠ ${betala})`);
    await klick("Beställ");
    if (!(await tills("document.querySelector('input[autocomplete=organization]')?.required===true", 5000))) brister.push("köpflödet: beställningsformuläret öppnades inte eller kräver inte företag");
    for (const e of new Set(f.fel)) brister.push(`köpflödet: ${e}`);
    console.log(`köpflödet provat till formuläret: ${summa} + ${moms} moms = ${betala} kr`);
  });

  // Kommer språkfilen aldrig fram ska sidan stå kvar med innehåll och länkar.
  await flik({ blockera: ["*/assets/sv-*.json"] }, async ({ js, ga }) => {
    await ga(`${bas}/sv${PRODUKT}`);
    await vanta(5000);
    const kvar = await js("document.body.innerText.length>800&&document.querySelectorAll('a[href]').length>20");
    if (!kvar) brister.push("blockerad språkfil: sidan blev tom");
    console.log("blockerad språkfil provad");
  });

  brister.forEach((b) => console.log("❌", b));
  console.log(brister.length ? `${brister.length} brister` : "✅ inga fel");
  return brister.length ? 1 : 0;
}

async function bilder(bas, mapp) {
  mkdirSync(mapp, { recursive: true });
  const sidor = ["", "/products?category=cylinder", "/products?category=valve&brand=festo", "/products?brand=smc", PRODUKT, "/configurator/cp96"];
  for (const [namn, width, height] of [["mobil", 390, 844], ["dator", 1280, 900]]) {
    await Promise.all(sidor.map((sida) => flik({}, async ({ cdp, tills, ga }) => {
      await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: namn === "mobil" });
      await cdp("Network.setCookie", { name: "mv_cookie_consent", value: "necessary", url: bas });
      await ga(`${bas}/sv${sida}`);
      await tills("window.__m&&__m.hyd>0", 20000);
      await vanta(1500);
      const { data } = await cdp("Page.captureScreenshot", { format: "jpeg", quality: 70 });
      writeFileSync(join(mapp, `${namn}${sida.replace(/\W+/g, "-") || "-start"}.jpg`), Buffer.from(data, "base64"));
    })));
  }
  console.log(`${sidor.length * 2} skärmbilder`);
  return 0;
}

async function matt() {
  for (const sida of ["/sv", "/sv/products?category=cylinder", `/sv${PRODUKT}`]) for (const bas of baser) {
    const varv = [];
    for (let i = 0; i < 3; i++) varv.push(await flik({ mobil: true }, async ({ f, js, tills, ga }) => {
      await ga(bas + sida);
      await tills("window.__m&&__m.hyd>0", 25000);
      await vanta(1200);
      const m = await js(`(()=>{const s=performance.getEntriesByName('first-contentful-paint')[0]?.startTime??0;return{lcp:__m.lcp,cls:__m.cls,hyd:__m.hyd,fcp:s,tbt:__m.lt.reduce((a,[t,d])=>a+(t+d>s?Math.max(0,d-50):0),0)}})()`);
      return { ...m, js: f.byte.Script ?? 0, bild: f.byte.Image ?? 0 };
    }));
    const v = (k) => median(varv.map((x) => x[k])), s = (k) => (v(k) / 1000).toFixed(2);
    console.log(`${sida}  ${bas}\n   första innehåll ${s("fcp")} s, största ${s("lcp")} s, klickbar ${s("hyd")} s, blockerad ${Math.round(v("tbt"))} ms, hopp ${v("cls").toFixed(3)}, skript ${Math.round(v("js") / 1000)} kB, bilder ${Math.round(v("bild") / 1000)} kB`);
  }
  return 0;
}

let kod = 1;
try {
  await anslut();
  kod = lage === "matt" ? await matt() : lage === "bilder" ? await bilder(...baser) : await provaFel(baser[0]);
} finally {
  chrome.kill();
  await vanta(500);
  rmSync(profil, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(kod);
