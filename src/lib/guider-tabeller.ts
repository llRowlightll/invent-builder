import type { Guide } from "./guides.ts";
import { rakna, standardKolvstang } from "./cylinderkalkyl.ts";
import { STANDARD_BORES } from "./physics.ts";

/**
 * Guider med tabeller: kraft per borrning, ISO-standarderna och motsvarigheter
 * mellan fabrikat (2027-01-01). Krafterna räknas av samma modell som
 * cylinderräknaren, så att guiden och verktyget aldrig säger olika.
 */
const vid = (borr: number, bar: number) =>
  rakna({ borrMm: borr, tryckBar: bar, slagMm: 0, cyklerPerMin: 0, lastKg: 0, kolvstangMm: standardKolvstang(borr) ?? 0 });
const hel = (n: number) => Math.round(n);
const B = { sv: "Borrning", en: "Bore" };

/** Anslutning, kolvstång och stånggänga: Festo DSNU/DSBC, Norgren RM/28000 och AVENTICS PRA (datablad i kunskapsbasen). */
const MATT: [standard: string, borr: number, stang: number, ganga: string, port: string][] = [
  ["ISO 6432", 8, 4, "M4", "M5"], ["ISO 6432", 10, 4, "M4", "M5"], ["ISO 6432", 12, 6, "M6", "M5"], ["ISO 6432", 16, 6, "M6", "M5"],
  ["ISO 6432", 20, 8, "M8", "G1/8"], ["ISO 6432", 25, 10, "M10×1,25", "G1/8"],
  ["ISO 15552", 32, 12, "M10×1,25", "G1/8"], ["ISO 15552", 40, 16, "M12×1,25", "G1/4"], ["ISO 15552", 50, 20, "M16×1,5", "G1/4"],
  ["ISO 15552", 63, 20, "M16×1,5", "G3/8"], ["ISO 15552", 80, 25, "M20×1,5", "G3/8"], ["ISO 15552", 100, 25, "M20×1,5", "G1/2"],
];
const serie = (namn: string, slug: string) => ({ text: namn, till: `/configurator/${encodeURIComponent(slug)}` });

export const TABELLGUIDER: Guide[] = [
  {
    slug: "cylinderkraft-tabell",
    title: { sv: "Cylinderkraft: tabell för Ø8–Ø200", en: "Cylinder force: table for Ø8–Ø200" },
    metaDescription: {
      sv: "Kraft för pneumatikcylinder Ø8–Ø200 vid 4, 6, 8 och 10 bar, ut och in, plus värdet du ska dimensionera med. Med formel och exempel.",
      en: "Force of a pneumatic cylinder Ø8–Ø200 at 4, 6, 8 and 10 bar, extend and retract, plus the value to size with. With formula and example.",
    },
    intro: {
      sv: "Så många newton ger en cylinder i vanliga borrningar och tryck. Använd den teoretiska kraften för att jämföra med kataloger, och det lägre värdet när du väljer storlek.",
      en: "This is how many newtons a cylinder gives at common bores and pressures. Use the theoretical force to compare with catalogues, and the lower value when you choose a size.",
    },
    sections: [
      {
        h: { sv: "Kraft ut, per borrning och tryck", en: "Extend force by bore and pressure" },
        p: [{ sv: "Teoretisk kraft i newton när kolvstången går ut: trycket gånger hela kolvarean.", en: "Theoretical force in newtons when the rod extends: pressure times the full piston area." }],
        tabell: {
          rubriker: [B, "4 bar", "6 bar", "8 bar", "10 bar", { sv: "Räkna med, 6 bar", en: "Size with, 6 bar" }],
          rader: STANDARD_BORES.map((d) => [`Ø${d}`, ...[4, 6, 8, 10].map((b) => hel(vid(d, b).teoretiskUtN)), hel(vid(d, 6).anvandbarUtN)]),
          not: { sv: "Räkna med = 75 % av den teoretiska kraften, för tätningarnas friktion.", en: "Size with = 75 % of the theoretical force, to allow for seal friction." },
        },
      },
      {
        h: { sv: "Kraft in, när kolvstången drar", en: "Retract force, when the rod pulls" },
        p: [{ sv: "På returslaget tar kolvstången en del av arean, så kraften blir lägre. Värdena gäller kolvstången enligt ISO 6432 (Ø8–25) och ISO 15552 (Ø32 och uppåt).", en: "On the return stroke the rod takes up part of the area, so the force is lower. The values apply to the rod according to ISO 6432 (Ø8–25) and ISO 15552 (Ø32 and up)." }],
        tabell: {
          rubriker: [B, { sv: "Kolvstång", en: "Rod" }, { sv: "Kraft in, 6 bar", en: "Retract, 6 bar" }, { sv: "Mot kraft ut", en: "Versus extend" }],
          rader: STANDARD_BORES.filter((d) => standardKolvstang(d)).map((d) => {
            const r = vid(d, 6);
            return [`Ø${d}`, `Ø${standardKolvstang(d)}`, `${hel(r.teoretiskInN)} N`, `−${Math.round((1 - r.teoretiskInN / r.teoretiskUtN) * 100)} %`];
          }),
        },
      },
      {
        h: { sv: "Så använder du tabellen", en: "How to use the table" },
        p: [
          { sv: "Räkna ut lastens kraft: massa gånger 9,81. En last på 20 kg väger 196 N. Lägg på faktor 2 om den lyfts lodrätt eller rör sig snabbt, alltså 392 N.", en: "Work out the force of the load: mass times 9.81. A load of 20 kg weighs 196 N. Apply a factor of 2 if it is lifted vertically or moves fast, which gives 392 N." },
          { sv: "Gå in i kolumnen Räkna med vid ditt tryck och välj första borrningen som räcker. Vid 6 bar ger Ø32 362 N, vilket är för lite, och Ø40 565 N, vilket räcker.", en: "Go to the Size with column at your pressure and pick the first bore that is enough. At 6 bar, Ø32 gives 362 N, which is too little, and Ø40 gives 565 N, which is enough." },
          { sv: "Räkna med trycket vid cylindern, inte vid kompressorn. Långa slangar och små ventiler gör att trycket sjunker medan cylindern rör sig.", en: "Use the pressure at the cylinder, not at the compressor. Long tubes and small valves make the pressure drop while the cylinder is moving." },
        ],
        lankar: [
          { text: { sv: "Räkna med egna värden i cylinderräknaren", en: "Use your own values in the cylinder calculator" }, till: "/verktyg/cylinderkraft" },
          { text: { sv: "Alla cylindrar med pris och leveranstid", en: "All cylinders with price and lead time" }, till: "/products?category=cylinder" },
        ],
      },
    ],
    faq: [
      { q: { sv: "Hur många kilo lyfter en Ø50-cylinder?", en: "How many kilograms does a Ø50 cylinder lift?" }, a: { sv: "Vid 6 bar är den teoretiska kraften 1 178 N och värdet att räkna med 884 N. Med faktor 2 för lodrät last blir det ungefär 45 kg.", en: "At 6 bar the theoretical force is 1,178 N and the value to size with is 884 N. With a factor of 2 for a vertical load, that is about 45 kg." } },
      { q: { sv: "Varför visar katalogen ett annat värde?", en: "Why does the catalogue show a different value?" }, a: { sv: "Titta på trycket. SMC anger ofta kraften vid 0,5 MPa och AVENTICS vid 6,3 bar, medan Festo använder 6 bar. Räknat vid samma tryck blir värdena lika.", en: "Check the pressure. SMC often states the force at 0.5 MPa and AVENTICS at 6.3 bar, while Festo uses 6 bar. At the same pressure the values agree." } },
    ],
    cta: { sv: "Beskriv lasten och rörelsen, så föreslår verktyget borrning, slag och artikelnummer.", en: "Describe the load and the motion, and the tool suggests bore, stroke and part number." },
    ctaTo: "advisor",
  },
  {
    slug: "iso-15552-iso-6432-iso-21287",
    title: { sv: "ISO 15552, 6432 och 21287: skillnaden", en: "ISO 15552, 6432 and 21287 compared" },
    metaDescription: {
      sv: "Vilken cylinderstandard passar? Borrningar, kolvstångsgänga och anslutning per storlek, och vad standarden garanterar när du byter fabrikat.",
      en: "Which cylinder standard fits? Bores, rod thread and port size per bore, and what the standard guarantees when you change brand.",
    },
    intro: {
      sv: "Standarderna bestämmer måtten som cylindern monteras med. Därför går det att byta fabrikat utan att bygga om maskinen, så länge standard, borrning och slag är desamma.",
      en: "The standards define the dimensions a cylinder is mounted with. That is why you can change brand without rebuilding the machine, as long as standard, bore and stroke are the same.",
    },
    sections: [
      {
        h: { sv: "De tre standarderna", en: "The three standards" },
        p: [{ sv: "Borrningen avgör ofta vilken standard det blir: små cylindrar är runda, stora har profilrör, och kompaktcylindern väljs när platsen är trång.", en: "The bore often decides the standard: small cylinders are round, large ones have a profile barrel, and the compact cylinder is chosen when space is tight." }],
        tabell: {
          rubriker: [{ sv: "Standard", en: "Standard" }, { sv: "Typ", en: "Type" }, B, { sv: "Välj den när", en: "Choose it when" }],
          rader: [
            ["ISO 6432", { sv: "Rundcylinder", en: "Round cylinder" }, "Ø8–Ø25", { sv: "Lätta laster och små rörelser", en: "Light loads and small motions" }],
            ["ISO 15552", { sv: "Profilcylinder", en: "Profile cylinder" }, "Ø32–Ø320", { sv: "Det mesta i maskiner: många fästen och långa slag", en: "Most machine work: many mountings and long strokes" }],
            ["ISO 21287", { sv: "Kompaktcylinder", en: "Compact cylinder" }, "Ø20–Ø100", { sv: "Trångt om plats och korta slag", en: "Tight spaces and short strokes" }],
          ],
        },
        lankar: [
          { text: { sv: "Cylindrar enligt ISO 15552", en: "ISO 15552 cylinders" }, till: "/products?category=cylinder&std=ISO%2015552" },
          { text: { sv: "Cylindrar enligt ISO 6432", en: "ISO 6432 cylinders" }, till: "/products?category=cylinder&std=ISO%206432" },
          { text: { sv: "Cylindrar enligt ISO 21287", en: "ISO 21287 cylinders" }, till: "/products?category=cylinder&std=ISO%2021287" },
        ],
      },
      {
        h: { sv: "Kolvstång, gänga och anslutning per storlek", en: "Rod, thread and port by size" },
        p: [{ sv: "Vanliga värden hos Festo, Norgren och AVENTICS. Kontrollera databladet för just din cylinder innan du beställer gaffelhuvud eller koppling.", en: "Common values from Festo, Norgren and AVENTICS. Check the data sheet for your cylinder before ordering a rod clevis or a fitting." }],
        tabell: {
          rubriker: [{ sv: "Standard", en: "Standard" }, B, { sv: "Kolvstång", en: "Rod" }, { sv: "Stånggänga", en: "Rod thread" }, { sv: "Anslutning", en: "Port" }],
          rader: MATT.map(([std, d, stang, ganga, port]) => [std, `Ø${d}`, `Ø${stang}`, ganga, port]),
        },
      },
      {
        h: { sv: "Det standarden inte lovar", en: "What the standard does not promise" },
        p: [
          { sv: "Fästmåtten är gemensamma, men inte allt runt omkring. Spåret för givare skiljer sig mellan fabrikat, så en givare från den gamla cylindern passar sällan i den nya.", en: "The mounting dimensions are shared, but not everything around them. The sensor slot differs between brands, so a sensor from the old cylinder rarely fits the new one." },
          { sv: "Dämpning, temperaturområde och material skiljer sig också. Byter du fabrikat i en varm, kall eller våt miljö ska de värdena jämföras, inte bara måtten.", en: "Cushioning, temperature range and material differ as well. If you change brand in a hot, cold or wet environment, compare those values and not just the dimensions." },
        ],
      },
    ],
    faq: [
      { q: { sv: "Är ISO 6431 samma sak som ISO 15552?", en: "Is ISO 6431 the same as ISO 15552?" }, a: { sv: "I praktiken ja. ISO 15552 ersatte ISO 6431 och VDMA 24562, och cylindrarna har samma fästmått. Äldre ritningar anger ofta de gamla namnen.", en: "In practice, yes. ISO 15552 replaced ISO 6431 and VDMA 24562, and the cylinders share the same mounting dimensions. Older drawings often use the old names." } },
      { q: { sv: "Kan jag byta en Festo DSBC mot en SMC CP96?", en: "Can I replace a Festo DSBC with an SMC CP96?" }, a: { sv: "Ja, i samma borrning och slag passar fästmåtten, eftersom båda följer ISO 15552. Byt givarna samtidigt och kontrollera anslutningen.", en: "Yes. With the same bore and stroke the mounting dimensions fit, because both follow ISO 15552. Change the sensors at the same time and check the port." } },
    ],
    cta: { sv: "Skriv in numret på typskylten, så visar vi samma cylinder i andra fabrikat.", en: "Enter the number on the type plate and we show the same cylinder from other brands." },
    ctaTo: "advisor",
  },
  {
    slug: "motsvarigheter-mellan-fabrikat",
    title: { sv: "Motsvarigheter: Festo, SMC, Parker m.fl.", en: "Equivalents: Festo, SMC, Parker and more" },
    metaDescription: {
      sv: "Vilken SMC-cylinder motsvarar Festo DSBC? Tabell över serier med samma ISO-standard, och vad du ska kontrollera vid byte av fabrikat.",
      en: "Which SMC cylinder matches the Festo DSBC? Table of series with the same ISO standard, and what to check when replacing.",
    },
    intro: {
      sv: "När en cylinder har gått sönder eller har lång leveranstid är frågan vad som passar i stället. Serier i samma kolumn följer samma standard och har samma fästmått i samma borrning och slag.",
      en: "When a cylinder has failed or has a long lead time, the question is what fits instead. Series in the same column follow the same standard and share mounting dimensions at the same bore and stroke.",
    },
    sections: [
      {
        h: { sv: "Serier med samma standard", en: "Series with the same standard" },
        p: [{ sv: "Öppna en serie för storlekar, pris där det finns, och beställningskod.", en: "Open a series for sizes, price where available, and ordering code." }],
        tabell: {
          rubriker: [{ sv: "Fabrikat", en: "Brand" }, "ISO 15552", "ISO 6432", "ISO 21287"],
          rader: [
            ["SMC", serie("CP96", "cp96"), serie("C85", "c85"), "–"],
            ["Festo", serie("DSBC", "dsbc"), serie("DSNU", "dsnu"), serie("ADN", "adn")],
            ["AVENTICS", serie("PRA", "pra"), "–", "–"],
            ["Parker", serie("P1D", "p1d"), "–", serie("P1P", "p1p")],
            ["Camozzi", serie("Serie 63", "serie 63"), serie("Serie 24", "serie 24"), serie("Serie 32", "serie 32")],
          ],
          not: { sv: "Ett streck betyder att serien inte finns i vår katalog, inte att fabrikatet saknar den.", en: "A dash means the series is not in our catalogue, not that the brand lacks it." },
        },
      },
      {
        h: { sv: "Kontrollera före bytet", en: "Check before you replace" },
        p: [
          { sv: "Börja med borrning och slag. De står i artikelnumret: CP96SDB50-200C är Ø50 med 200 mm slag, och DSBC-50-200 är samma mått hos Festo.", en: "Start with bore and stroke. They are in the part number: CP96SDB50-200C is Ø50 with a 200 mm stroke, and DSBC-50-200 is the same size from Festo." },
          { sv: "Kontrollera sedan kolvstångens gänga, anslutningens gänga, om kolven har magnet för givare, och vilken dämpning den gamla cylindern hade.", en: "Then check the rod thread, the port thread, whether the piston has a magnet for sensors, and which cushioning the old cylinder had." },
          { sv: "Cylindrar utan ISO-standard, som SMC CQ2 eller slidbord, har egna mått. Där krävs oftast ett nytt fäste vid byte av fabrikat.", en: "Cylinders without an ISO standard, such as the SMC CQ2 or slide tables, have their own dimensions. Changing brand usually requires a new bracket." },
        ],
        lankar: [
          { text: { sv: "Sök motsvarighet på artikelnumret", en: "Find an equivalent by part number" }, till: "/replace" },
          { text: { sv: "Alla serier i katalogen", en: "All series in the catalogue" }, till: "/configure" },
        ],
      },
    ],
    faq: [
      { q: { sv: "Vad motsvarar Festo DSNU hos SMC?", en: "What is the SMC equivalent of the Festo DSNU?" }, a: { sv: "SMC C85. Båda är rundcylindrar enligt ISO 6432 i Ø8–25 och har samma fästmått i samma borrning.", en: "SMC C85. Both are round cylinders to ISO 6432 in Ø8–25 and share mounting dimensions at the same bore." } },
      { q: { sv: "Gäller garantin om jag byter fabrikat på en del?", en: "Is the warranty affected if I change the brand of a part?" }, a: { sv: "Fråga maskinens tillverkare om maskinen har garanti kvar. Är maskinen CE-märkt ska bytet också bedömas, särskilt om cylindern ingår i en säkerhetsfunktion.", en: "Ask the machine manufacturer if the machine is still under warranty. If the machine is CE marked, the change must also be assessed, especially if the cylinder is part of a safety function." } },
    ],
    cta: { sv: "Hittar du inte serien? Skicka artikelnumret, så letar vi upp en motsvarighet inom 1–2 arbetsdagar.", en: "Can't find the series? Send the part number and we look up an equivalent within 1–2 working days." },
    ctaTo: "advisor",
  },
];
