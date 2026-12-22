/**
 * Dokumenttitlar ur knowledge_chunks på sidans språk. Titlarna är skrivna för
 * hand vid inläsningen och blandar tillverkarens engelska med svenska ord
 * ("CDQ2 driftmanual (CQ2 med givare)"). Bara de svenska orden byts; resten är
 * tillverkarens egen titel och står kvar.
 */
const ORD: readonly [RegExp, string, string, string][] = [
  [/\bSerie 6E elektromekaniska cylindrar\b/g, "Series 6E electromechanical cylinders", "Serie 6E elektromechanische Zylinder", "Serie 6E cilindros electromecánicos"],
  [/-serien\b/g, " series", "-Serie", " serie"],
  [/\bdriftmanual\b/g, "operation manual", "Betriebsanleitung", "manual de instrucciones"],
  [/\bmed givare\b/g, "with sensors", "mit Sensoren", "con detectores"],
  [/\bnästa generation\b/g, "next generation", "nächste Generation", "nueva generación"],
  [/\bbatterilös\b/g, "battery-less", "batterielos", "sin batería"],
];

export function dokumenttitel(titel: string, locale: string): string {
  const i = { en: 1, de: 2, es: 3 }[locale];
  if (!i) return titel;
  return ORD.reduce((t, rad) => t.replace(rad[0], rad[i] as string), titel);
}
