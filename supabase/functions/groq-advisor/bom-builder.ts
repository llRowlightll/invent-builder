// ─────────────────────────────────────────────────────────────────────────────
// bom-builder.ts — mandatory BOM row / custom-solution assembly (pure, no I/O).
//
// Extracted from index.ts (alongside signals.ts) so this logic can be
// unit-tested with `deno test` without starting the Deno.serve HTTP entrypoint,
// mirroring scoring.ts's existing precedent. Nothing here performs network,
// Deno.env, or Supabase access — keep it that way. Every function here takes
// already-fetched data (a product pool, a fully-populated BomCtx) and returns
// plain data; the impure fetch happens in index.ts's handleBom() before these
// are called.
// ─────────────────────────────────────────────────────────────────────────────

import { passandeGivare, valjAndlagesgivare } from "./givare.ts";
import { fabrikatsnamnAv } from "./fabrikat.ts";
import { basta, gangaAv, gangstorlek, normGanga, slangOdAv, stammer } from "./porter.ts";
import { provaGripkraft, provaSpanning, provaTryck, SPANNINGSSATTA, TRYCKSATTA, type Kontroll, type Spanning, provaIp } from "./kontroller.ts";
import { kravtextPaSprak } from "./kravstatus-sprak.ts";
import { type CatalogProduct, arBorrningsspann, borrningstal, familjeborrning, isAtexCapableProduct, isBeltDrivenProduct, isElectricActuator, isFamilyProduct, isPneumaticActuatorProduct, parseStrokeFromSpecs } from "./scoring.ts";
import { arStoppgrind, type HazardFlags, SEAL_EFFICIENCY, requiredForceN, griporgansKrav, onskadGripdonstyp, pick, isPneumaticByDrive, isNonArticulatingActuator, tolkaTempSpann } from "./signals.ts";

export function buildCustomSolutionOption(
  minStroke: number, locale: string, maxCatalogStroke: number, catalogCanHandle: boolean,
  ctx: HazardFlags,
) {
  const { isWashdown, isVerticalLoad, isFoodGrade, isBatteryDryroom, isHydraulic, isAtex, isSilSafety } = ctx;

  // Build a context-specific "why" with product family recommendations
  let whyLines: string[] = [];

  if (!catalogCanHandle && maxCatalogStroke > 0 && minStroke > 0) {
    whyLines.push(pick(locale, {
      sv: `Längsta katalogprodukten når ${maxCatalogStroke} mm — kravet är ${minStroke} mm.`,
      en: `Longest catalog product reaches ${maxCatalogStroke} mm — requirement is ${minStroke} mm.`,
      de: `Das längste Katalogprodukt erreicht ${maxCatalogStroke} mm — die Anforderung beträgt ${minStroke} mm.`,
      es: `El producto de catálogo más largo alcanza ${maxCatalogStroke} mm — el requisito es ${minStroke} mm.`,
    }));
  }

  // Washdown + vertical + food = most demanding scenario — give two explicit architectural paths.
  // Produktuppgifterna kontrollerade mot tillverkarna 2026-10-08. Tidigare stod
  // här SMC HY "IP69K/316L" (har aluminiumhus och är enligt SMC inte avsedd för
  // livsmedelszonen), Rexroth "EMC-HD-XC" (ingen sådan IP69K-variant belagd) och
  // Parker ETH "Washdown" (IP54/IP65). Belagt: Parker P1S är en rostfri
  // ISO-rundcylinder med fluorgummitätningar och H1-fett; någon IP-klass gick
  // inte att belägga (Parkers sidor svarar 403), så den kontrolleras med
  // Parker. SMC HF2A-LEY har IP69K-kapsling (kablar IP67), 5–40 °C, får inte
  // ha direkt livsmedelskontakt och låset är inget säkerhetslås.
  if (isWashdown && isVerticalLoad && isFoodGrade) {
    whyLines.push(pick(locale, {
      sv: `⚙️ Rekommenderade arkitekturval för slakteri/IP69K-miljö:\n` +
        `▸ ALT A – Pneumatisk rostfri cylinder: t.ex. Parker P1S (rostfri ISO-rundcylinder, yttre tätningar i fluorgummi, livsmedelsgodkänt H1-fett). Kontrollera IP-klassen och att den tål er högtryckstvätt med Parker. Komplettera med pneumatisk stångbroms (rod lock) för säker hållning vid tryckfall.\n` +
        `▸ ALT B – Kapslad el-cylinder IP69K: t.ex. SMC HF2A-LEY (IP69K-kapsling, metalldelar i rostfritt 304, livsmedelsgodkänt fett, drifttemperatur 5–40 °C; inte för direkt livsmedelskontakt). Kablar (IP67), drivenhet och ventilationsslang är inte IP69K och måste skyddas. Kräver motorbroms och en säkerhetsfunktion med den nivå riskbedömningen ger — SMC:s lås får inte användas som säkerhetslås.`,
      en: `⚙️ Recommended architectural paths for slaughterhouse/IP69K:\n` +
        `▸ ALT A – Stainless pneumatic cylinder: e.g. Parker P1S (stainless ISO round cylinder, fluororubber outer seals, H1 food-grade grease). Check the IP rating and resistance to your high-pressure washdown with Parker. Add a pneumatic rod lock for safe holding on pressure loss.\n` +
        `▸ ALT B – Enclosed IP69K electric cylinder: e.g. SMC HF2A-LEY (IP69K enclosure, stainless 304 metal parts, food-grade grease, operating temperature 5–40 °C; not for direct food contact). Cables (IP67), driver and breathing tube are not IP69K and must be protected. Requires a motor brake and a safety function at the level the risk assessment sets — SMC states its lock must not be used as a safety lock.`,
      de: `⚙️ Empfohlene Architekturansätze für Schlachthof-/IP69K-Umgebung:\n` +
        `▸ VARIANTE A – Pneumatischer Edelstahlzylinder: z. B. Parker P1S (Edelstahl-Rundzylinder nach ISO, äußere Dichtungen aus Fluorkautschuk, lebensmitteltaugliches H1-Fett). IP-Schutzart und Beständigkeit gegen Ihre Hochdruckreinigung mit Parker klären. Ergänzen mit pneumatischer Kolbenstangenbremse (Rod Lock) für sicheres Halten bei Druckabfall.\n` +
        `▸ VARIANTE B – Gekapselter Elektrozylinder IP69K: z. B. SMC HF2A-LEY (Schutzart IP69K, Metallteile aus Edelstahl 304, lebensmitteltaugliches Fett, Betriebstemperatur 5–40 °C; nicht für direkten Lebensmittelkontakt). Kabel (IP67), Treiber und Belüftungsschlauch sind nicht IP69K und müssen geschützt werden. Erfordert eine Motorbremse und eine Sicherheitsfunktion auf dem Niveau, das die Risikobeurteilung ergibt — laut SMC darf die Verriegelung nicht als Sicherheitsverriegelung verwendet werden.`,
      es: `⚙️ Rutas de arquitectura recomendadas para entorno de matadero/IP69K:\n` +
        `▸ OPCIÓN A – Cilindro neumático de acero inoxidable: p. ej. Parker P1S (cilindro redondo ISO de acero inoxidable, juntas exteriores de caucho fluorado, grasa alimentaria H1). Confirme con Parker el grado IP y la resistencia a su lavado a alta presión. Añadir bloqueo de vástago neumático (rod lock) para sujeción segura ante caída de presión.\n` +
        `▸ OPCIÓN B – Cilindro eléctrico encapsulado IP69K: p. ej. SMC HF2A-LEY (envolvente IP69K, piezas metálicas de acero inoxidable 304, grasa alimentaria, temperatura de funcionamiento 5–40 °C; no apto para contacto directo con alimentos). Los cables (IP67), el driver y el tubo de respiración no son IP69K y deben protegerse. Requiere freno de motor y una función de seguridad del nivel que determine la evaluación de riesgos — según SMC, su bloqueo no debe usarse como bloqueo de seguridad.`,
    }));
  } else if (isWashdown && isFoodGrade) {
    whyLines.push(pick(locale, {
      sv: `Livsmedel${ctx.isSpolmiljo ? " + spolning" : ""}: rostfria cylindrar med livsmedelsgodkänt fett, t.ex. Parker P1S (rostfri ISO-rundcylinder, yttre tätningar i fluorgummi, H1-fett; IP-klassen kontrolleras med Parker), eller som el-alternativ SMC HF2A-LEY (IP69K-kapsling, rostfritt 304, 5–40 °C; inte för direkt livsmedelskontakt). Kontrollera IP69K för vald variant och begär EHEDG-intyg om hygienisk konstruktion krävs.`,
      en: `Food${ctx.isSpolmiljo ? " + washdown" : ""}: stainless cylinders with food-grade grease, e.g. Parker P1S (stainless ISO round cylinder, fluororubber outer seals, H1 grease; check the IP rating with Parker), or as an electric alternative SMC HF2A-LEY (IP69K enclosure, stainless 304, 5–40 °C; not for direct food contact). Check IP69K for the chosen variant and ask for EHEDG certification if hygienic design is required.`,
      de: `Lebensmittel${ctx.isSpolmiljo ? " + Nassreinigung" : ""}: Edelstahlzylinder mit lebensmitteltauglichem Fett, z. B. Parker P1S (Edelstahl-Rundzylinder nach ISO, äußere Dichtungen aus Fluorkautschuk, H1-Fett; IP-Schutzart mit Parker klären), oder als elektrische Alternative SMC HF2A-LEY (Schutzart IP69K, Edelstahl 304, 5–40 °C; nicht für direkten Lebensmittelkontakt). IP69K für die gewählte Variante prüfen und eine EHEDG-Zertifizierung anfordern, wenn hygienisches Design gefordert ist.`,
      es: `Alimentos${ctx.isSpolmiljo ? " + lavado" : ""}: cilindros de acero inoxidable con grasa alimentaria, p. ej. Parker P1S (cilindro redondo ISO de acero inoxidable, juntas exteriores de caucho fluorado, grasa H1; confirme el grado IP con Parker), o como alternativa eléctrica SMC HF2A-LEY (envolvente IP69K, inoxidable 304, 5–40 °C; no apto para contacto directo con alimentos). Compruebe IP69K para la variante elegida y solicite certificación EHEDG si se exige diseño higiénico.`,
    }));
  } else if (isWashdown && ctx.isSpolmiljo) {
    // Förut stod IP67-produkter under rubriken "IP69K-krav". Katalogens rostfria
    // cylindrar är korrosionsbeständiga; IP69K måste kontrolleras per variant.
    whyLines.push(pick(locale, {
      sv: `IP69K-krav: rostfria cylindrar i hygienisk utformning. Katalogens rostfria cylindrar (t.ex. Festo CRDSNU, Camozzi Serie 90 i AISI 316) är korrosionsbeständiga — kontrollera att vald variant är IP69K-klassad, eller begär offert på en sådan. Inga standardcylindrar i aluminium.`,
      en: `IP69K requirement: stainless cylinders of hygienic design. The catalogue's stainless cylinders (e.g. Festo CRDSNU, Camozzi Series 90 in AISI 316) are corrosion-resistant — check that the chosen variant is IP69K-rated, or request a quote for one. No standard aluminium cylinders.`,
      de: `IP69K-Anforderung: Edelstahlzylinder in hygienischer Ausführung. Die Edelstahlzylinder im Katalog (z. B. Festo CRDSNU, Camozzi Serie 90 in AISI 316) sind korrosionsbeständig — prüfen, ob die gewählte Variante IP69K-klassifiziert ist, oder ein Angebot dafür anfordern. Keine Standard-Aluminiumzylinder.`,
      es: `Requisito IP69K: cilindros de acero inoxidable de diseño higiénico. Los cilindros inoxidables del catálogo (p. ej. Festo CRDSNU, Camozzi Serie 90 en AISI 316) son resistentes a la corrosión — compruebe que la variante elegida tenga clasificación IP69K o solicite una oferta. Sin cilindros de aluminio estándar.`,
    }));
  } else if (isWashdown) {
    // Korrosiv miljö utan spolning: rätt material, inget IP69K-krav.
    whyLines.push(pick(locale, {
      sv: `Korrosiv miljö: korrosionsbeständiga cylindrar, t.ex. Festo CRDSNU (rostfri) eller Camozzi Serie 90 (AISI 316). Syrafast rostfritt (A4/316) vid saltvatten eller kemikalier. Inga standardcylindrar i aluminium.`,
      en: `Corrosive environment: corrosion-resistant cylinders, e.g. Festo CRDSNU (stainless) or Camozzi Series 90 (AISI 316). Acid-proof stainless (A4/316) for salt water or chemicals. No standard aluminium cylinders.`,
      de: `Korrosive Umgebung: korrosionsbeständige Zylinder, z. B. Festo CRDSNU (Edelstahl) oder Camozzi Serie 90 (AISI 316). Säurebeständiger Edelstahl (A4/316) bei Salzwasser oder Chemikalien. Keine Standard-Aluminiumzylinder.`,
      es: `Entorno corrosivo: cilindros resistentes a la corrosión, p. ej. Festo CRDSNU (inoxidable) o Camozzi Serie 90 (AISI 316). Inoxidable resistente a ácidos (A4/316) con agua salada o productos químicos. Sin cilindros de aluminio estándar.`,
    }));
  }

  if (isVerticalLoad && isSilSafety) {
    whyLines.push(pick(locale, {
      // SMC MHF2 är ett gripdon, ingen stångbroms; och nivån (SIL/PL) har kunden
      // inte angett -- den bestäms i riskbedömningen (2026-10-08).
      sv: `⚠️ Vertikal last + säkerhetsfunktion: mekanisk stångbroms eller integrerad motorbroms OBLIGATORISK. Säkerhetsnivån (PL/SIL) och därmed ventilen bestäms i maskinens riskbedömning${ctx.sakerhetsniva ? ` — angivet krav: ${ctx.sakerhetsniva}` : ""}.`,
      en: `⚠️ Vertical load + safety function: mechanical rod lock or integrated motor brake MANDATORY. The safety level (PL/SIL), and with it the valve, is set by the machine's risk assessment${ctx.sakerhetsniva ? ` — stated requirement: ${ctx.sakerhetsniva}` : ""}.`,
      de: `⚠️ Vertikale Last + Sicherheitsfunktion: mechanische Kolbenstangenbremse oder integrierte Motorbremse ZWINGEND ERFORDERLICH. Das Sicherheitsniveau (PL/SIL) und damit das Ventil ergibt sich aus der Risikobeurteilung der Maschine${ctx.sakerhetsniva ? ` — angegebene Anforderung: ${ctx.sakerhetsniva}` : ""}.`,
      es: `⚠️ Carga vertical + función de seguridad: bloqueo de vástago mecánico o freno de motor integrado OBLIGATORIO. El nivel de seguridad (PL/SIL), y con él la válvula, lo determina la evaluación de riesgos de la máquina${ctx.sakerhetsniva ? ` — requisito indicado: ${ctx.sakerhetsniva}` : ""}.`,
    }));
  } else if (isVerticalLoad && ctx.isRodLock) {
    // Lasten får inte falla (t.ex. personal under lasten): "backventil eller
    // stångbroms" lät som att backventilen räckte (kritikerrundan 2026-11-18).
    whyLines.push(pick(locale, {
      sv: `⚠️ Vertikal last som inte får falla: mekanisk stångbroms (eller hållbroms på en elektrisk axel) OBLIGATORISK. En backventil håller trycket men inte lasten vid slangbrott eller nödstopp.`,
      en: `⚠️ Vertical load that must not fall: mechanical rod lock (or holding brake on an electric axis) MANDATORY. A check valve holds pressure but not the load through a hose rupture or emergency stop.`,
      de: `⚠️ Vertikale Last, die nicht fallen darf: mechanische Kolbenstangenbremse (oder Haltebremse an einer elektrischen Achse) ZWINGEND ERFORDERLICH. Ein Rückschlagventil hält den Druck, aber nicht die Last bei Schlauchbruch oder Not-Halt.`,
      es: `⚠️ Carga vertical que no debe caer: bloqueo de vástago mecánico (o freno de mantenimiento en un eje eléctrico) OBLIGATORIO. Una válvula antirretorno mantiene la presión, pero no la carga ante rotura de manguera o parada de emergencia.`,
    }));
  } else if (isVerticalLoad) {
    whyLines.push(pick(locale, {
      sv: `⚠️ Vertikal rörelse: Pilotmanövrerad backslagsventil eller stångbroms OBLIGATORISK för att förhindra fall vid lufttrycksfall.`,
      en: `⚠️ Vertical movement: Pilot-operated check valve or rod lock MANDATORY to prevent drop on air loss.`,
      de: `⚠️ Vertikale Bewegung: Pilotgesteuertes Rückschlagventil oder Kolbenstangenbremse ZWINGEND ERFORDERLICH, um ein Absinken bei Luftdruckverlust zu verhindern.`,
      es: `⚠️ Movimiento vertical: Válvula antirretorno pilotada o bloqueo de vástago OBLIGATORIO para evitar la caída ante pérdida de presión de aire.`,
    }));
  }

  if (isBatteryDryroom) {
    whyLines.push(pick(locale, {
      // SMC:s manualer (25A-JSY, knowledge_chunks): "restriction on the use of
      // copper and zinc as main components", spår kan finnas, och serien
      // rekommenderas för låg daggpunkt. Nickel och PFPE nämns inte (2026-10-11).
      sv: `⛔ Torrum (batteritillverkning): koppar och zink får inte förekomma. SMC:s 25A-serie är gjord för det — koppar och zink används inte som huvudmaterial, och serien är avsedd för låg daggpunkt. Spår kan ändå finnas i aluminium och vissa rostfria stål, och nickelfrihet måste begäras särskilt. Begär materialdeklaration.`,
      en: `⛔ Dry room (battery manufacturing): copper and zinc must not be present. SMC's 25A series is made for this — copper and zinc are not used as main materials, and the series is intended for low dew points. Traces can still occur in aluminium and some stainless steels, and nickel-free must be requested separately. Request a material declaration.`,
      de: `⛔ Trockenraum (Batteriefertigung): Kupfer und Zink dürfen nicht vorkommen. Die SMC-Serie 25A ist dafür ausgelegt — Kupfer und Zink werden nicht als Hauptwerkstoffe verwendet, und die Serie ist für niedrige Taupunkte vorgesehen. Spuren können dennoch in Aluminium und einigen Edelstählen vorkommen, und Nickelfreiheit muss gesondert angefragt werden. Materialdeklaration anfordern.`,
      es: `⛔ Sala seca (fabricación de baterías): no debe haber cobre ni zinc. La serie SMC 25A está pensada para ello — no utiliza cobre ni zinc como materiales principales y está prevista para puntos de rocío bajos. Aun así puede haber trazas en el aluminio y en algunos aceros inoxidables, y la ausencia de níquel debe solicitarse aparte. Solicite una declaración de materiales.`,
    }));
  }

  if (isHydraulic) {
    whyLines.push(pick(locale, {
      sv: `Hydraulisk applikation: utanför vår pneumatiska standardkatalog. Exempel på hydraulcylindrar: Parker HMI (ISO 6020/2, upp till 210 bar), Bosch Rexroth CDL2 (160 bar) och SMC:s CH-serier (upp till 16 MPa, alltså 160 bar). Välj serie efter systemtrycket.`,
      en: `Hydraulic application: outside our pneumatic standard catalogue. Examples of hydraulic cylinders: Parker HMI (ISO 6020/2, up to 210 bar), Bosch Rexroth CDL2 (160 bar) and SMC's CH series (up to 16 MPa, i.e. 160 bar). Choose the series by system pressure.`,
      de: `Hydraulische Anwendung: außerhalb unseres pneumatischen Standardkatalogs. Beispiele für Hydraulikzylinder: Parker HMI (ISO 6020/2, bis 210 bar), Bosch Rexroth CDL2 (160 bar) und die SMC-CH-Serien (bis 16 MPa, also 160 bar). Die Serie nach dem Systemdruck wählen.`,
      es: `Aplicación hidráulica: fuera de nuestro catálogo neumático estándar. Ejemplos de cilindros hidráulicos: Parker HMI (ISO 6020/2, hasta 210 bar), Bosch Rexroth CDL2 (160 bar) y las series CH de SMC (hasta 16 MPa, es decir 160 bar). Elija la serie según la presión del sistema.`,
    }));
  }

  if (isAtex) {
    whyLines.push(pick(locale, {
      // Kategorierna enligt 2014/34/EU. Exemplen ur databladen i
      // knowledge_chunks: Festo DSBF, DSBG och DRVS (II 2G/2D) och Rexroths
      // ISO 15552-cylindrar ("ATEX optional", II 2G2D). Förut stod här
      // "NAMUR/IECEx-certifierade" (NAMUR är ett gränssnitt, ingen certifiering)
      // och "Parker P1X ATEX" och "SMC CDQMB-ATEX", som inte gick att belägga.
      sv: `ATEX-zon: varje komponent måste vara ATEX-godkänd för zonen — kategori 2 (II 2G/2D) för zon 1 och 21; i zon 2 och 22 räcker kategori 3. Exempel med ATEX-utförande: Festo DSBF och DSBG (II 2G/2D), Festo DRVS-vridenheter (II 2G/2D) och Bosch Rexroths ISO 15552-cylindrar (tillval, II 2G/2D). Ventiler, spolar och givare måste också vara ATEX-märkta.`,
      en: `ATEX zone: every component must be ATEX-approved for the zone — category 2 (II 2G/2D) for zones 1 and 21; category 3 is enough in zones 2 and 22. Examples with an ATEX version: Festo DSBF and DSBG (II 2G/2D), Festo DRVS rotary actuators (II 2G/2D) and Bosch Rexroth ISO 15552 cylinders (option, II 2G/2D). Valves, coils and sensors must be ATEX-marked too.`,
      de: `ATEX-Zone: jede Komponente muss für die Zone ATEX-zugelassen sein — Kategorie 2 (II 2G/2D) für Zone 1 und 21; in Zone 2 und 22 genügt Kategorie 3. Beispiele mit ATEX-Ausführung: Festo DSBF und DSBG (II 2G/2D), Festo-Schwenkantriebe DRVS (II 2G/2D) und Bosch Rexroth ISO-15552-Zylinder (Option, II 2G/2D). Ventile, Spulen und Sensoren müssen ebenfalls ATEX-gekennzeichnet sein.`,
      es: `Zona ATEX: cada componente debe estar homologado ATEX para la zona — categoría 2 (II 2G/2D) para las zonas 1 y 21; en las zonas 2 y 22 basta la categoría 3. Ejemplos con versión ATEX: Festo DSBF y DSBG (II 2G/2D), actuadores giratorios Festo DRVS (II 2G/2D) y cilindros ISO 15552 de Bosch Rexroth (opcional, II 2G/2D). Las válvulas, bobinas y sensores también deben llevar marcado ATEX.`,
    }));
  }

  if (whyLines.length === 0) {
    whyLines.push(pick(locale, {
      sv: `Vill du ha en lösning helt anpassad efter era exakta krav? Vi sköter leverantörsdialogen och levererar en komplett offert med exakt pris och leveranstid.`,
      en: `Want a solution fully tailored to your exact requirements? We manage the supplier dialogue and deliver a complete quote with exact pricing and lead time.`,
      de: `Möchten Sie eine Lösung, die exakt auf Ihre Anforderungen zugeschnitten ist? Wir übernehmen den Dialog mit dem Lieferanten und liefern ein vollständiges Angebot mit genauem Preis und Lieferzeit.`,
      es: `¿Desea una solución totalmente adaptada a sus requisitos exactos? Nos encargamos del diálogo con el proveedor y entregamos una oferta completa con precio y plazo de entrega exactos.`,
    }));
  }

  return {
    sku: "CUSTOM-SOLUTION",
    name: pick(locale, { sv: "Kundspecifik lösning", en: "Custom engineered solution", de: "Kundenspezifische Lösung", es: "Solución personalizada" }),
    badge: pick(locale, { sv: "Kundlösning", en: "Custom solution", de: "Kundenlösung", es: "Solución a medida" }),
    bore_mm: null, stroke_mm: minStroke > 0 ? minStroke : null, force_n: null,
    why: whyLines.join(" "),
    pros: pick(locale, {
      sv: ["Exakt anpassad till era krav", "Vi kör dialogen med leverantören", "Offert med pris och leveranstid"],
      en: ["Exactly matched to your requirements", "We manage the supplier dialogue", "Quote with pricing and lead time"],
      de: ["Exakt auf Ihre Anforderungen abgestimmt", "Wir führen den Lieferantendialog", "Angebot mit Preis und Lieferzeit"],
      es: ["Exactamente adaptado a sus requisitos", "Gestionamos el diálogo con el proveedor", "Oferta con precio y plazo de entrega"],
    }),
    cons: pick(locale, {
      sv: ["Längre ledtid än lagerprodukt", "Kräver offertförfrågan"],
      en: ["Longer lead time than stock items", "Requires a quote request"],
      de: ["Längere Lieferzeit als Lagerware", "Erfordert eine Angebotsanfrage"],
      es: ["Plazo de entrega más largo que los artículos en stock", "Requiere solicitud de oferta"],
    }),
  };
}

/**
 * v40: Find the best catalog product of a given component type.
 * Returns null if no catalog match exists — caller should use SPECIFY.
 */
/** En 5/2-vägs styrventil -- inte en spole, ejektor, kul- eller vinkelsätesventil. */
export function arStyrventil52(p: CatalogProduct): boolean {
  const text = `${p.name} ${p.sku} ${String(p.key_specs?.function ?? "")} ${String(p.key_specs?.valve_function ?? "")}`;
  return /\b5\/2\b/.test(text) &&
    !/spole|\bcoil\b|ejekt|ejector|vakuum|vacuum|kulventil|ball valve|vinkels|angle seat/i.test(p.name);
}

/** Pilotstyrd backventil (t.ex. Festo HGL), inte en vanlig backventil. */
export function arPilotbackventil(p: CatalogProduct): boolean {
  const text = `${p.name} ${p.sku}`;
  const arBackventil = p.category === "check-valve" || /backslagsventil|backventil|check.valve|sperrventil|non.return/i.test(text);
  return arBackventil && /pilot|\bHGL\b/i.test(text);
}

export function findCatalogProductByType(
  type: "valve" | "frl" | "check-valve" | "shock-absorber" | "sensor" | "valve-terminal" | "fitting" | "cable" | "mounting" | "servo-motor" | "servo-drive" | "silencer" | "flow-control" | "tubing",
  products: CatalogProduct[]
): CatalogProduct | null {
  // FRL: prefer Festo MS4/MS6 first — avoids Camozzi MC- sorting to front alphabetically
  if (type === "frl") {
    const arLuftberedning = (p: CatalogProduct) => p.category === "frl" || /\bFRL\b|\bLFR\b|\bHFR\b/i.test(p.name + " " + p.sku);
    // Cylindrarna i katalogen är smörjfria ("Non-lube"), och radens motivering
    // lovar filtrerad luft och inställbart tryck: en filterregulator. En enhet
    // med dimsmörjare väljs bara när ingen filterregulator finns (2026-12-21).
    return (
      products.find(p => /\bMS4\b|\bMS6\b/i.test(p.name + " " + p.sku)) ??
      products.find(p => arLuftberedning(p) && klassaLuftberedning(p.name) === "filter_regulator") ??
      products.find(arLuftberedning) ??
      null
    );
  }
  // Prefer catalog SKUs with a brand prefix (FESTO-/FE-/SMC-/MW-/…) over raw,
  // un-prefixed manufacturer part numbers so BOMs stay consistent and clean.
  const BRAND_PREFIX = /^(festo|fe|smc|mw|cam|camozzi|nor|norgren|parker|br)-/i;
  const ordered = [...products].sort(
    (a, b) => (BRAND_PREFIX.test(a.sku) ? 0 : 1) - (BRAND_PREFIX.test(b.sku) ? 0 : 1)
  );
  // Stycklistans ventilrad är en 5/2-vägs styrventil. Kategorin "valve" rymmer
  // också magnetspolar, vakuumejektorer, kul- och vinkelsätesventiler och
  // 2/2-ventiler för media. Förut togs den första produkten i kategorin: i
  // drift 2026-10-06 råkade det vara en 5/2-ventil (MFH-5-1/8-S), men nästa
  // i kön var en vakuumejektor (VADMI-95). Finns ingen 5/2-ventil blir raden
  // SPECIFY -- en ärlig lucka i stället för fel komponent.
  if (type === "valve") return ordered.find(arStyrventil52) ?? null;
  // Stycklistans backventilrad är en PILOTSTYRD backventil på cylinderporten.
  // Kategorin "check-valve" rymmer också vanliga backventiler (SMC AKH,
  // öppningstryck 0,005 MPa) som stänger frånluften men aldrig släpper den
  // på styrsignal. Kundgranskningen 2026-11-13 hittade AKH beskriven som
  // lasthållande; här får bara en pilotstyrd ventil fylla raden, annars SPECIFY.
  if (type === "check-valve") return ordered.find(arPilotbackventil) ?? null;
  // Exact category match wins (branded-first) so a loose name regex for one type
  // can't grab a product from another category — e.g. a "silencer" (ljuddämpare)
  // must never satisfy a "shock-absorber" (stötdämpare) lookup via "dämpare".
  const exactCat = ordered.find(p => p.category === type);
  if (exactCat) return exactCat;
  for (const p of ordered) {
    const nameSkuLower = (p.name + " " + p.sku).toLowerCase();
    switch (type) {
      case "shock-absorber":
        if (p.category === "shock-absorber" || /st.tdämpare|shock.?absorber|st.tdämp/i.test(nameSkuLower)) return p;
        break;
      case "sensor":
        if (p.category === "sensor" || /\bSME\b|\bSMT\b|\bgivare\b|\breed.switch\b|\bproximity\b|\bend.pos/i.test(p.name + " " + p.sku)) return p;
        break;
      case "valve-terminal":
        if (p.category === "valve-terminal" || /\bCPV\b|\bVTSA\b|\bMPA\b|\bventilramp\b|\bventilterminal\b/i.test(p.name + " " + p.sku)) return p;
        break;
      case "fitting":
        if (p.category === "fitting" || /\bQS\b|\bQST\b|\bKQ\b|\bHB-\b|\bsnabbkoppling\b|\bpush.in/i.test(p.name + " " + p.sku)) return p;
        break;
      case "cable":
        if (p.category === "cable" || /\bkabel\b|\bcable\b|\bNEBU\b|\bSBOO\b|\bmotor.*kabel\b/i.test(p.name + " " + p.sku)) return p;
        break;
      case "mounting":
        if (p.category === "mounting" || /fotfäste|foot.mount|flansfäste|flange.mount|monteringsfäste|bracket|trunnion/i.test(nameSkuLower)) return p;
        break;
      case "servo-motor":
        if (p.category === "servo-motor" || /\bservo.?motor\b|\bstegmotor\b|\bstepper.?motor\b|\bEMMS\b|\bEMME\b|\bEMCA\b|\bEMMT\b/i.test(p.name + " " + p.sku)) return p;
        break;
      case "servo-drive":
        if (p.category === "servo-drive" || /\bservodriv|\bdrivsteg\b|\bamplifier\b|\bCMMP\b|\bCMMT\b|\bLECP\b|\bLECA\b|\bSTM\b/i.test(p.name + " " + p.sku)) return p;
        break;
      case "silencer":
        if (p.category === "silencer" || /ljuddämp|silencer|muffler|schalldämp/i.test(nameSkuLower)) return p;
        break;
      case "flow-control":
        if (p.category === "flow-control" || /flödesregler|flow.?control|strypback|speed.?control|throttle|drossel/i.test(nameSkuLower)) return p;
        break;
      case "tubing":
        if (p.category === "tubing" || /\bslang\b|tubing|polyuret|\bpun\b|\bpan\b|\btu\b/i.test(nameSkuLower)) return p;
        break;
    }
  }
  return null;
}

/** Find a real catalog actuator for a secondary axis (electric axis or pneumatic
 *  cylinder) matching a target stroke — so multi-axis BOMs emit real SKUs, not
 *  "ej i katalog" placeholders. */
/**
 * Alla artiklar som findCatalogProductByType godtar för typen, i samma
 * ordning, med dess eget val först. Används för att välja tillbehör i rätt
 * gänga och slangdimension (porter.ts). En koppling måste vara en rak
 * instickskoppling med gänga och slangdimension -- inte en ljuddämpare,
 * kabel eller plugg som råkar ligga i kategorin "fitting".
 */
export function kandidaterAvTyp(
  type: "fitting" | "silencer" | "flow-control" | "tubing",
  products: CatalogProduct[],
): CatalogProduct[] {
  const passar = (p: CatalogProduct) => type !== "fitting" || (
    !!gangaAv(p) && slangOdAv(p) != null &&
    !/silencer|ljuddämp|flow.?control|strypning|strypback|kabel|cable|plug|bracket|nipple|exhaust|skott|bulkhead|[TY]-?koppling|[TY]-fitting/i.test(`${p.name} ${p.sku}`));
  const forst = findCatalogProductByType(type, products);
  const alla = products.filter((p) => findCatalogProductByType(type, [p]) === p).filter(passar);
  // Typens eget val först -- om det är en riktig koppling. I kategorin
  // "fitting" ligger också ljuddämpare och kablar (FESTO-2307 "Silencer").
  return forst && passar(forst) ? [forst, ...alla.filter((p) => p !== forst)] : alla;
}

/**
 * En rad om tillbehöret inte har den gänga eller slangdimension som behövs
 * (porter.ts). Tom sträng när den stämmer eller inte kan avgöras.
 */
function portNot(p: CatalogProduct | null, onskat: { ganga?: string | null; od?: number | null }, locale: string): string {
  if (stammer(p, onskat) !== false) return "";
  // Samma storlek i en annan standard (R1/8 i en G1/8-port): storleken stämmer,
  // det är gängformen som skiljer. Säg det i stället för att be om en annan
  // storlek (SMC KQ2H06-01AS till en SMC CP96, 2026-12-21).
  const g = onskat.ganga ? gangaAv(p) : null;
  const odStammer = !onskat.od || slangOdAv(p) == null || slangOdAv(p) === onskat.od;
  // R (konisk hane) i Rc (konisk hona) är paret ISO 7-1 är gjord för.
  if (g && onskat.ganga && /^R\d/.test(g) && /^Rc\d/.test(onskat.ganga) &&
    gangstorlek(g) === gangstorlek(onskat.ganga) && odStammer) return "";
  if (g && onskat.ganga && g !== onskat.ganga && gangstorlek(g) === gangstorlek(onskat.ganga) && odStammer) {
    const konisk = /^(R|Rc|NPT)/.test(g) && !/^(R|Rc|NPT)/.test(onskat.ganga);
    return pick(locale, {
      sv: konisk
        ? ` Obs: ${g} är konisk gänga och porten är ${onskat.ganga} (cylindrisk) — samma storlek. Täta gängan, eller välj tillverkarens ${onskat.ganga}-variant.`
        : ` Obs: artikeln har ${g} och porten är ${onskat.ganga} — samma storlek, annan gängstandard. Kontrollera tätningen.`,
      en: konisk
        ? ` Note: ${g} is a tapered thread and the port is ${onskat.ganga} (parallel) — same size. Seal the thread, or choose the manufacturer's ${onskat.ganga} version.`
        : ` Note: the item has ${g} and the port is ${onskat.ganga} — same size, different thread standard. Check the seal.`,
      de: konisk
        ? ` Hinweis: ${g} ist ein kegeliges Gewinde, der Anschluss ist ${onskat.ganga} (zylindrisch) — gleiche Größe. Gewinde abdichten oder die ${onskat.ganga}-Ausführung des Herstellers wählen.`
        : ` Hinweis: Der Artikel hat ${g}, der Anschluss ist ${onskat.ganga} — gleiche Größe, anderer Gewindestandard. Abdichtung prüfen.`,
      es: konisk
        ? ` Nota: ${g} es rosca cónica y el puerto es ${onskat.ganga} (cilíndrica) — mismo tamaño. Selle la rosca o elija la versión ${onskat.ganga} del fabricante.`
        : ` Nota: el artículo tiene ${g} y el puerto es ${onskat.ganga} — mismo tamaño, otro estándar de rosca. Compruebe el sellado.`,
    });
  }
  const vad = [onskat.ganga, onskat.od ? `Ø${onskat.od}` : null].filter(Boolean).join(", ");
  return pick(locale, {
    sv: ` Obs: katalogen saknar den här artikeln i ${vad} — välj storlek efter porten och slangen.`,
    en: ` Note: the catalogue lacks this item in ${vad} — choose the size to match the port and tube.`,
    de: ` Hinweis: Der Katalog führt diesen Artikel nicht in ${vad} — Größe passend zu Anschluss und Schlauch wählen.`,
    es: ` Nota: el catálogo no tiene este artículo en ${vad} — elija el tamaño según el puerto y el tubo.`,
  });
}

/** Raden för ett griporgan som lagts till ett lyft. */
function griporgansRad(ctx: BomCtx, uc: number): BomRow {
  const { locale } = ctx;
  if (ctx.griporganTillagg === "vacuum") {
    const krav = griporgansKrav("vacuum", ctx);
    return {
      sku: "SPECIFY", quantity: uc, kind: "actuator", griporgan: "vacuum",
      role: pick(locale, { sv: "Griporgan — vakuum", en: "End effector — vacuum", de: "Greiforgan — Vakuum", es: "Efector final — vacío" }),
      reason: pick(locale, {
        sv: `Sugkoppar och ejektor väljs efter lasten: ${krav.angiven ? "" : "≈ "}${krav.n} N hållkraft, med marginal för läckage. Antal koppar och storlek bestäms i offerten.`,
        en: `Suction cups and ejector are chosen for the load: ${krav.angiven ? "" : "≈ "}${krav.n} N holding force, with a margin for leakage. Number and size of cups are set in the quote.`,
        de: `Sauger und Ejektor werden nach der Last gewählt: ${krav.angiven ? "" : "≈ "}${krav.n} N Haltekraft, mit Reserve für Leckage. Anzahl und Größe der Sauger werden im Angebot festgelegt.`,
        es: `Las ventosas y el eyector se eligen según la carga: ${krav.angiven ? "" : "≈ "}${krav.n} N de fuerza de sujeción, con margen para fugas. El número y tamaño de ventosas se fijan en la oferta.`,
      }),
      verifiering: "kraver_verifiering",
      verifieringsskal: pick(locale, {
        sv: "Vakuumgreppet konfigureras: välj koppar och ejektor som håller lasten före beställning.",
        en: "The vacuum grip is configured: choose cups and ejector that hold the load before ordering.",
        de: "Der Vakuumgreifer wird konfiguriert: Sauger und Ejektor, die die Last halten, vor der Bestellung wählen.",
        es: "El agarre por vacío se configura: elija ventosas y eyector que sujeten la carga antes de pedir.",
      }),
    };
  }
  const krav = griporgansKrav("gripper", ctx);
  const alla = ctx.products.filter((p) => p.category === "gripper");
  const typ = onskadGripdonstyp(ctx.griporganText ?? "");
  const avTyp = alla.filter((p) => gripperTypeOf(p) === typ);
  const pool = avTyp.length ? avTyp : alla;
  const kraft = (p: CatalogProduct) => Math.round(isGripperFamily(p) ? gripperForceMaxN(p.key_specs ?? {}) : gripperForceN(p.key_specs ?? {}));
  const vald = krav.n > 0
    ? pool.filter((p) => kraft(p) >= krav.n).sort((a, b) => kraft(a) - kraft(b))[0]
    : undefined;
  const role = pick(locale, { sv: "Griporgan — gripdon", en: "End effector — gripper", de: "Greiforgan — Greifer", es: "Efector final — pinza" });
  const ungefar = krav.angiven ? "" : "≈ ";
  if (vald) {
    return {
      sku: vald.sku, quantity: uc, kind: "actuator", griporgan: "gripper", role,
      reason: pick(locale, {
        sv: `Valt för ${ungefar}${krav.n} N gripkraft${krav.angiven ? "" : " (lastens massa × 100 vid friktionsgrepp)"}.`,
        en: `Chosen for ${ungefar}${krav.n} N grip force${krav.angiven ? "" : " (load mass × 100 for a friction grip)"}.`,
        de: `Ausgelegt auf ${ungefar}${krav.n} N Greifkraft${krav.angiven ? "" : " (Lastmasse × 100 bei Reibschluss)"}.`,
        es: `Elegida para ${ungefar}${krav.n} N de fuerza de agarre${krav.angiven ? "" : " (masa de la carga × 100 en agarre por fricción)"}.`,
      }),
    };
  }
  return {
    sku: "SPECIFY", quantity: uc, kind: "actuator", griporgan: "gripper", role,
    reason: pick(locale, {
      sv: `Inget gripdon i katalogen når ${ungefar}${krav.n} N gripkraft. Gripdonet specificeras i offerten.`,
      en: `No gripper in the catalogue reaches ${ungefar}${krav.n} N grip force. The gripper is specified in the quote.`,
      de: `Kein Greifer im Katalog erreicht ${ungefar}${krav.n} N Greifkraft. Der Greifer wird im Angebot spezifiziert.`,
      es: `Ninguna pinza del catálogo alcanza ${ungefar}${krav.n} N de fuerza de agarre. La pinza se especifica en la oferta.`,
    }),
    verifiering: "ej_uppfyllt",
    verifieringsskal: pick(locale, {
      sv: `Inget gripdon i katalogen når kravet ${ungefar}${krav.n} N. Välj gripdon före beställning.`,
      en: `No gripper in the catalogue meets ${ungefar}${krav.n} N. Choose a gripper before ordering.`,
      de: `Kein Greifer im Katalog erfüllt ${ungefar}${krav.n} N. Greifer vor der Bestellung wählen.`,
      es: `Ninguna pinza del catálogo cumple ${ungefar}${krav.n} N. Elija una pinza antes de pedir.`,
    }),
  };
}

/**
 * En verklig katalogaktuator för en axel, eller null när ingen räcker.
 *
 * Kundgranskningen 2026-11-13 (palleteringscell, lyft 600 mm och sidled
 * 1200 mm, 12 kg): båda axlarna fick en AVENTICS GPC-BV Ø12 med 100 mm slag.
 * En artikel utan slaguppgift räknades som "passar", inget slag krävdes när
 * ingen passade (då togs den första), och ingen jämförde kraften med lasten.
 * Nu gäller: slaget ska räcka, en lyftande pneumatisk axel ska orka lasten
 * vid 6 bar (minsta borrning i en familj som gör det), och en lång vågrät
 * axel med last tas helst som kolvstångslös enhet. Räcker inget blir raden
 * en lucka -- en felaktig artikel är sämre än ingen.
 */
export function findAxisActuator(
  products: CatalogProduct[], strokeMm: number, isElectric: boolean,
  krav: { kraftN?: number; vagrat?: boolean; marke?: string; styrd?: boolean } = {},
): CatalogProduct | null {
  const cands = products.filter(p => isElectric
    ? isElectricActuator(p) && !isPneumaticByDrive(p)
    : isPneumaticActuatorProduct(p) && !isElectricActuator(p));
  if (cands.length === 0) return null;
  if (!(strokeMm > 0)) return cands[0];
  const kraftN = krav.kraftN ?? 0;
  const racker = cands.filter(p => {
    const s = parseStrokeFromSpecs(p.key_specs ?? {});
    if (!(s >= strokeMm)) return false;
    if (kraftN > 0 && !isElectric) return axelnsBorrning(p, kraftN) > 0;
    return true;
  });
  if (racker.length === 0) return null;
  // Nattestet 2026-11-19 (portal x 500, y 300, z 150 mm): Y- och Z-axeln fick
  // båda en AVENTICS RTC-HD med 600 mm slag, den första artikeln i primärens
  // fabrikat vars slag räckte. Nu går närmast passande slag före: en serie som
  // beställs i valfritt slag räknas som exakt, en fast artikel efter sitt
  // överskott. Samma fabrikat väljs bara bland de som ligger nära. En lodrät
  // pneumatisk axel som bär ett griporgan tas helst styrd (vridskydd, tål
  // sidokraft), inte kolvstångslös.
  const overskott = (p: CatalogProduct) =>
    isFamilyProduct(p) ? 0 : parseStrokeFromSpecs(p.key_specs ?? {}) - strokeMm;
  const nara = (p: CatalogProduct) => overskott(p) <= Math.max(50, strokeMm * 0.5);
  const marke = krav.marke?.toLowerCase();
  const sammaMarke = (p: CatalogProduct) => !!marke && p.brand?.toLowerCase() === marke;
  const styrdArtikel = (p: CatalogProduct) => {
    const t = `${p.name} ${p.sku} ${p.key_specs?.cylinder_type ?? ""}`;
    return /guide|styrd|führung|slide|linjärslid/i.test(t) && !/rodless|kolvstångslös|stånglös/i.test(t);
  };
  const vilStyrd = !!krav.styrd && !isElectric;
  const rang = (p: CatalogProduct) =>
    (nara(p) ? 0 : 4) + (vilStyrd && !styrdArtikel(p) ? 2 : 0) + (sammaMarke(p) ? 0 : 1);
  const ordnade = racker
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rang(a.p) - rang(b.p) || overskott(a.p) - overskott(b.p) || a.i - b.i)
    .map(({ p }) => p);
  if (krav.vagrat && strokeMm >= 500) {
    const stanglos = ordnade.find(p => /rodless|kolvstångslös|stånglös|linear drive|linjärenhet|band cylinder/i.test(`${p.name} ${p.key_specs?.cylinder_type ?? ""}`) || p.category === "linear-module");
    if (stanglos) return stanglos;
  }
  return ordnade[0];
}

/**
 * Minsta borrning hos artikeln som ger kraften vid 6 bar (med tätnings-
 * förlusterna i SEAL_EFFICIENCY), 0 om ingen gör det eller borrningen saknas.
 */
export function axelnsBorrning(p: CatalogProduct, kraftN: number): number {
  const behov = minstaBorrning(kraftN);
  const borr = borrningstal(p.key_specs?.bore_mm);
  if (borr.length === 0) return 0;
  if (borr.length > 1) return familjeborrning(p.key_specs?.bore_mm, behov);
  return borr[0] >= behov ? borr[0] : 0;
}

function minstaBorrning(kraftN: number): number {
  return Math.ceil(2 * Math.sqrt(kraftN / (6 * 0.1 * SEAL_EFFICIENCY) / Math.PI));
}

// `extends HazardFlags` (not `Pick<HazardFlags, ...>`) is deliberate: every
// hazard field HazardFlags has TODAY becomes required here, and every field
// it gains in the FUTURE automatically becomes required at this call site
// too -- a missing flag fails the TypeScript build, not a customer's request
// at runtime. Only genuinely non-hazard, product-fetch/SKU-specific fields
// are added on top.
export interface BomCtx extends HazardFlags {
  primarySku: string;
  primaryIsFamilyProd: boolean;
  isElectric: boolean;          // derived from primaryCategory (impure fetch) + isAtex/isAtexDust
  locale: string;
  products: CatalogProduct[];
  primaryBoreMm: number;   // fetched by SKU — `products` (30/category) may miss the primary
  primaryBrand: string;    // same as above — see fetchPrimaryInfo() call site
  unitCount: number;       // extractUnitCount() — N identical stations; 1 when not stated
  /**
   * Högsta temperatur kunden angett, i °C. 0 när inget sagts eller när det
   * ligger under 80 °C -- extractRequiredMaxTemp släpper igenom allt därunder,
   * eftersom standardtätningar klarar det och en kontroll då bara blir brus.
   * Över den gränsen är det ett krav som varje rad ska mätas mot.
   */
  kravTempC: number;
  /**
   * Primärartikelns egna specifikationer, hämtade på SKU. `products` är en
   * slice på 30 rader per kategori och missar ofta just primären (se
   * fetchPrimaryInfo), så utan den här går det inte att kontrollera den
   * viktigaste raden i listan mot kundens krav.
   */
  primarySpecs: Record<string, unknown>;
  /** Lägsta temperatur kunden angett, °C. NaN när ingen minusgrad nämnts. */
  kravTempMinC: number;
  /** Matningstryck kunden angett (kravbilden), bar. 0 = inte angivet. */
  kravTryckBar?: number;
  /** Styrspänning kunden angett (kravbilden), t.ex. 24 V DC. */
  kravSpanning?: Spanning | null;
  /** Miljön kunden beskrivit (kravbilden), t.ex. "torr, lätt damm". */
  kravMiljo?: string;
  /** Angiven kapslingsklass ur kravbilden ("IP69K"), prövas per rad (provaIp). */
  kravIp?: string;
  /** Primärens kategori (slug). "gripper"/"vacuum" när kunden valt griporganet
   *  som huvudkomponent; då är det inte en lyftande cylinder. */
  primaryCategory?: string;
  /** Lyft med griporgan: griporganet läggs som egen rad (signals.ts lyftMedGriporgan). */
  griporganTillagg?: "gripper" | "vacuum" | null;
  /** Beskrivning och svar, för önskad gripdonstyp. */
  griporganText?: string;
  /** Primärens namn, ur fetchPrimaryInfo: `products` är ATEX-filtrerad och
   *  saknar ofta primären. */
  primaryName?: string;
}

/**
 * v40: Build ALL mandatory BOM rows using deterministic engineering rules.
 * This replaces per-component injections scattered across handleBom().
 * The LLM cannot affect these rows — they are always present.
 */
/**
 * Stabil, lokaloberoende komponenttyp. Skild från `role`, som är lokaliserad
 * visningstext ("Primär aktuator" / "Primary actuator") och därför inte går
 * att resonera kring i kod -- topologin nedan skulle bytt betydelse med språk.
 *
 * "warning" är ingen komponent utan en annotation (⚠️/⛔-rader). Den får
 * aldrig kopplingar och ska aldrig ritas som en nod.
 */
export type BomKind =
  | "actuator" | "motor" | "drive"
  | "valve" | "valve_terminal" | "check_valve" | "flow_control" | "silencer"
  | "frl" | "tubing" | "fitting"
  | "rod_lock" | "shock_absorber" | "mount"
  | "sensor" | "cable" | "ejector"
  | "warning";

/**
 * Hur säkert vi vet att raden stämmer.
 *
 * Fanns inte alls, och det är grundorsaken till att lösningar kunde se
 * kompletta ut när de inte var det. En rad kunde bara finnas eller inte finnas
 * -- den kunde inte vara OSÄKER. Varje gång systemet saknade ett faktum
 * producerade det i stället en rimlig mening, och läsaren hade ingen chans att
 * skilja den från ett verifierat påstående.
 *
 * Statusen sätts av KOD ur vad databasen faktiskt innehåller, aldrig av
 * språkmodellen. Samma princip som badge: struktur är serverns, prosa är
 * modellens.
 */
export type Verifiering =
  | "verifierad"            // NÅGOT prövades mot ett angivet krav och höll; skälet säger vad
  | "inga_krav"             // inget krav fanns att pröva mot -- ingen kontroll, inget påstående
  | "kraver_konfiguration"  // rätt familj, men fullständig typkod saknas
  | "kraver_verifiering"    // en kritisk uppgift eller relation saknas
  | "avvikelse"             // uppfyller funktionen men avviker från ett krav
  | "ej_uppfyllt"           // ett obligatoriskt krav saknas helt
  | "ej_godkand"            // får inte användas i den här konfigurationen
  // Sedan 2026-10-13 ersätter de tre nedan "inga_krav", som blandade ihop
  // "inget krav gäller" med "vi kan inte pröva det" (manualens punkt 5.6).
  | "underlag_saknas"       // ett krav gäller, men katalogen saknar uppgiften
  | "stods_inte"            // ett krav gäller, men ingen automatisk kontroll finns för det
  | "ej_tillampligt";       // inget angivet krav gäller den här komponenttypen

/** Statusar som INTE får finnas i en lösning som kallas beställningsklar. */
const BLOCKERANDE: ReadonlySet<Verifiering> = new Set<Verifiering>([
  "kraver_verifiering", "ej_uppfyllt", "ej_godkand",
]);

export interface BomRow {
  sku: string;
  quantity: number;
  kind: BomKind;
  /** Raden är ett griporgan som lagts till ett lyft (lyftMedGriporgan). */
  griporgan?: "gripper" | "vacuum";
  role: string;
  reason: string;
  /** Utelämnad = "verifierad". Sätts av koden, aldrig av modellen. */
  verifiering?: Verifiering;
  /** Varför statusen är vad den är, i klartext för läsaren. */
  verifieringsskal?: string;
  /** Varje krav som prövades eller inte kunde prövas mot raden. */
  kontroller?: Kontroll[];
}

/**
 * Får lösningen kallas beställningsklar?
 *
 * Nej så snart en enda rad är oviss. Det är hela poängen: en lösning med en
 * overifierad givare är inte "nästan klar", den är inte klar -- och den som
 * beställer på den upptäcker det först när delarna inte passar ihop.
 */
export function bedomLosning(rows: BomRow[]): {
  bestallningsklar: boolean;
  blockerande: Array<{ sku: string; role: string; verifiering: Verifiering; skal: string }>;
  /**
   * Hur mycket som FAKTISKT prövades. Tillagt 2026-10-02 efter en genomgång
   * av fyra typfall där alla fyra kom tillbaka bestallningsklar = true med
   * varenda rad "inga_krav" -- alltså noll genomförda kontroller.
   *
   * Grinden gör rätt: ingenting blockerar. Men ordet "beställningsklar" läses
   * som ett utlåtande, och ett utlåtande byggt på noll prövningar är precis
   * det fel vi tog bort på radnivå samma dag. Räkningen låter gränssnittet
   * säga hur tunt underlaget är i stället för att tystnaden ser ut som ett
   * godkännande.
   */
  kontrollerat: {
    verifierade: number; utan_krav: number; blockerande: number; rader: number;
    /** Sedan 2026-10-13: hur många rader som saknar underlag, inte kan prövas
     *  automatiskt, inte berörs av något krav, eller har en öppen konfiguration. */
    underlag_saknas: number; stods_inte: number; ej_tillampligt: number; konfiguration: number;
    /** Rader där minst ett krav inte kunde prövas för att underlaget saknas,
     *  oavsett radens status. Avgör om kompatibiliteten kan kallas kontrollerad. */
    med_luckor: number;
  };
} {
  const komponenter = rows.filter(r => r.kind !== "warning");
  const blockerande = rows
    .filter(r => r.verifiering && BLOCKERANDE.has(r.verifiering))
    .map(r => ({
      sku: r.sku, role: r.role,
      verifiering: r.verifiering as Verifiering,
      skal: r.verifieringsskal ?? "",
    }));
  // En komponentrad utan vald artikel går inte att beställa. Kundgranskningen
  // 2026-11-13: en stycklista med ventiler utan spolar och en ventilö som
  // "SPECIFY" kallades ändå beställningsklar.
  for (const r of komponenter) {
    if (r.sku === "SPECIFY" && !(r.verifiering && BLOCKERANDE.has(r.verifiering))) {
      blockerande.push({ sku: r.sku, role: r.role, verifiering: "kraver_konfiguration" as Verifiering, skal: "Artikeln är inte vald än – den bestäms i offerten." });
    }
  }
  return {
    bestallningsklar: blockerande.length === 0,
    blockerande,
    kontrollerat: {
      verifierade: komponenter.filter(r => r.verifiering === "verifierad").length,
      utan_krav: komponenter.filter(r => r.verifiering === "inga_krav").length,
      blockerande: blockerande.length,
      rader: komponenter.length,
      underlag_saknas: komponenter.filter(r => r.verifiering === "underlag_saknas").length,
      stods_inte: komponenter.filter(r => r.verifiering === "stods_inte").length,
      ej_tillampligt: komponenter.filter(r => r.verifiering === "ej_tillampligt").length,
      konfiguration: komponenter.filter(r => r.verifiering === "kraver_konfiguration" || r.verifiering === "avvikelse").length,
      med_luckor: komponenter.filter(r => (r.kontroller ?? []).some(k => k.utfall === "underlag_saknas" || k.utfall === "stods_inte")).length,
    },
  };
}

/** En kant i maskingrafen. Relationstyperna är exakt de som bom_connections
 *  tillåter, och delar vokabulär med product_relations. Riktningen är alltid
 *  beroende -> det den beror på: (aktuator, controlled_by, ventil). */
export interface BomConnection {
  fromIndex: number;
  toIndex: number;
  relation: "controlled_by" | "air_supply" | "requires" | "accessory" | "mounted_on" | "senses";
}

/**
 * Vad luftberedningsprodukten FAKTISKT är.
 *
 * Kategorin "air-preparation" blandar fyra olika saker, och BOM-raden kallade
 * dem alla "FRL-enhet (Filter-Regulator-Smörjare)" oavsett vilken som matchade.
 * En granskning fångade följden: MS4 Filter G1/4 presenterades som komplett FRL
 * med motiveringen att den "säkerställer rätt arbetstryck". Ett filter reglerar
 * inget tryck.
 *
 * Det spelar roll bortom ordvalet: utan REGULATOR går arbetstrycket inte att
 * ställa, och då går presskraften inte att begränsa. Strypbackventiler reglerar
 * hastighet, inte statisk kraft.
 *
 * Ordningen är viktig -- mest specifik först, eftersom "MS4 Filter+Regulator"
 * innehåller både ordet filter och ordet regulator.
 */
export type Luftberedning = "frl" | "filter_regulator" | "endast_regulator" | "endast_filter" | "okand";

export function klassaLuftberedning(namn: string): Luftberedning {
  const n = (namn ?? "").toLowerCase();
  if (!n) return "okand";
  // Smörjare med: hel FRL. "-AS" är Festos ändelse för kombienhet.
  if (/\bfrl\b|service\s?unit|smörj|lubric|öler|-as\b/.test(n)) return "frl";
  if (/filter\s*[+\-–/]?\s*regulator|filter-regulator|\blfr\b|\bac\d|\baw\d|\bfr-\s?\d/.test(n)) return "filter_regulator";
  if (/\bregulator\b|tryckreducering|druckregel|reguladora|\blr-|\bar\d/.test(n)) return "endast_regulator";
  if (/\bfilter\b|separator|avskiljare|\blf-/.test(n)) return "endast_filter";
  return "okand";
}

export function buildMandatoryBomRows(ctx: BomCtx): BomRow[] {
  const { primarySku, primaryIsFamilyProd, isElectric, isAtex, isAtexDust,
          isVerticalLoad, isHighSpeed, valveTerminal, isEndPosDetect, locale, products,
          isMounting, isGuided, isArticulated, isRodLock, primaryBoreMm, primaryBrand: primaryBrandFetched, isHighTemp, isWashdown, isSilSafety, isHydraulic, isVeryHighForce,
          isSpolmiljo, isFoodGrade, sakerhetsniva,
          isMultiAxis, perAxisStrokes, isBatteryDryroom, unitCount } = ctx;
  // Hydraulik är inte pneumatik: "hydraulcylinder 200 bar" fick en 5/2-
  // magnetventil, luftberedning och tryckluftsslang (nattestet 2026-11-19).
  const isPneumatic = !isElectric && !isAtex && !isAtexDust && !isHydraulic;
  // Found 2026-08-28 (adversarial test): a "6 identiska cylinderstationer"
  // request got a BOM sized for exactly 1 -- every row below was a hardcoded
  // literal with no concept of station count at all. unitCount defaults to 1
  // (a no-op multiplier), so every existing single-unit request is byte-for-
  // byte unchanged; it only takes effect when extractUnitCount() finds an
  // explicit count. Applied per-row, not as a blanket post-pass, because not
  // everything scales 1:1: genuinely per-station hardware (actuator, valve,
  // sensors, fittings, mounts) does; shared infrastructure that consolidates
  // across stations by design (a valve terminal's own unit count, a central
  // FRL, the valve-terminal case's centralized silencer) and pure warning/
  // requirement rows (⚠️/⛔ rows with no purchasable quantity) do not -- see
  // each row below for which case it is.
  const uc = unitCount > 0 ? unitCount : 1;
  const rows: BomRow[] = [];

  // Primären är ett griporgan (gripdon eller sugkopp), ingen lyftande cylinder.
  // Lyftet ingår då bara om stycklistan själv har en lyftande axel: en
  // fleraxlig lösning med Z-axel. Till 2026-10-14 togs fallskyddet bort från
  // en sådan Z-axel, och en rad påstod att lyftet inte ingick (granskningen).
  const primarArGriporgan = ctx.primaryCategory === "gripper" || ctx.primaryCategory === "vacuum";
  const lyftaxel = primarArGriporgan && isMultiAxis && perAxisStrokes.length >= 2 && perAxisStrokes.some(a => a.axis === "Z");
  const lyftetIngar = !primarArGriporgan || lyftaxel;

  // ── 1. Primary actuator (ALWAYS first) ───────────────────────────
  // In a multi-axis job the primary covers the LONGEST-stroke axis — label rows by
  // axis so X/Z are never ambiguous (and "primary" isn't just "first parsed").
  const primaryAxisIdx = perAxisStrokes.length && !primarArGriporgan
    ? perAxisStrokes.reduce((best, a, i, arr) => (a.stroke > arr[best].stroke ? i : best), 0)
    : -1;
  const primaryAxisLabel = (isMultiAxis && primaryAxisIdx >= 0) ? perAxisStrokes[primaryAxisIdx].axis.toUpperCase() : "";
  // Varje elektrisk axel har sin egen motor, drivare och kabel: plock och
  // placera med X- och Z-axel fick en av varje (nattestet 2026-11-19).
  const elAxlar = isElectric && isMultiAxis && perAxisStrokes.length >= 2 && !primarArGriporgan ? perAxisStrokes.length : 1;
  const perAxelNot = elAxlar > 1 ? pick(locale, {
    sv: ` En per axel (${elAxlar} axlar).`, en: ` One per axis (${elAxlar} axes).`, de: ` Eine je Achse (${elAxlar} Achsen).`, es: ` Uno por eje (${elAxlar} ejes).`,
  }) : "";
  // Samma sak för en pneumatisk portal: x 500, y 300, z 150 mm fick ventil,
  // strypbackventiler, givare och kopplingar för en cylinder (nattestet,
  // omgång 4). Varje axel är en egen cylinder med egen ventilplats.
  const pnAxlar = isPneumatic && isMultiAxis && perAxisStrokes.length >= 2 && !primarArGriporgan ? perAxisStrokes.length : 1;
  // Varje pneumatisk axel ska orka lasten: lyftet 2 × tyngden, och i sidled
  // samma tumregel som motorn använder för en cylinder i sidled (signals.ts).
  // En vågrät axel tas dessutom helst kolvstångslös.
  const axelkrav = (axel: string): { kraftN?: number; vagrat?: boolean; marke?: string; styrd?: boolean } => {
    const kraftN = requiredForceN(ctx.loadKg ?? 0, ctx.statedForceN ?? 0);
    const marke = primaryBrandFetched || undefined;
    return /^z$/i.test(axel) ? { kraftN, marke, styrd: true } : { kraftN, vagrat: true, marke };
  };
  const famStorlek = primarArFamiljespann(ctx) && !primarArGriporgan ? primaryBoreMm : 0;
  const famNote = primaryIsFamilyProd && primarArGriporgan ? pick(locale, {
    sv: " ⚠️ Produktfamilj — välj storleken efter gripkraften och ange komplett beställningskod vid order.",
    en: " ⚠️ Product family — choose the size by grip force and specify the full ordering code when ordering.",
    de: " ⚠️ Produktfamilie — Größe nach Greifkraft wählen und vollständigen Bestellcode bei der Bestellung angeben.",
    es: " ⚠️ Familia de productos — elija el tamaño según la fuerza de agarre e indique el código de pedido completo al realizar el pedido.",
  }) : primaryIsFamilyProd && famStorlek > 0 ? pick(locale, {
    sv: ` ⚠️ Produktfamilj — beställ i Ø${famStorlek}, minsta storlek i serien som ger den kraft som krävs. Ange komplett beställningskod (borrning + slag + varianter) vid order.`,
    en: ` ⚠️ Product family — order it in Ø${famStorlek}, the smallest size in the series that gives the required force. Specify the full ordering code (bore + stroke + variants) when ordering.`,
    de: ` ⚠️ Produktfamilie — in Ø${famStorlek} bestellen, die kleinste Größe der Serie, die die erforderliche Kraft liefert. Vollständigen Bestellcode (Bohrung + Hub + Varianten) bei der Bestellung angeben.`,
    es: ` ⚠️ Familia de productos — pídalo en Ø${famStorlek}, el tamaño más pequeño de la serie que da la fuerza necesaria. Indique el código de pedido completo (diámetro + carrera + variantes) al realizar el pedido.`,
  }) : primaryIsFamilyProd && ctx.primaryCategory === "shock-absorber" ? pick(locale, {
    // En stötdämpare har gänga och slag, ingen borrning (Groq-provet 2026-11-19).
    sv: " ⚠️ Välj storleken efter energin per slag (se databladet) och ange komplett beställningskod vid order.",
    en: " ⚠️ Choose the size by energy per stroke (see the datasheet) and specify the full ordering code when ordering.",
    de: " ⚠️ Größe nach der Energie pro Hub wählen (siehe Datenblatt) und vollständigen Bestellcode bei der Bestellung angeben.",
    es: " ⚠️ Elija el tamaño según la energía por carrera (vea la hoja de datos) e indique el código de pedido completo al realizar el pedido.",
  }) : primaryIsFamilyProd && isElectric ? pick(locale, {
    // En elaxel har storlek, inte borrning.
    sv: " ⚠️ Produktfamilj — ange komplett beställningskod (storlek + slaglängd + varianter) vid order.",
    en: " ⚠️ Product family — specify full ordering code (size + stroke + variants) when ordering.",
    de: " ⚠️ Produktfamilie — vollständigen Bestellcode (Baugröße + Hub + Varianten) bei der Bestellung angeben.",
    es: " ⚠️ Familia de productos — indique el código de pedido completo (tamaño + carrera + variantes) al realizar el pedido.",
  }) : primaryIsFamilyProd ? pick(locale, {
    sv: " ⚠️ Produktfamilj — ange komplett beställningskod (borrning + slag + varianter) vid order.",
    en: " ⚠️ Product family — specify full ordering code (bore + stroke + variants) when ordering.",
    de: " ⚠️ Produktfamilie — vollständigen Bestellcode (Bohrung + Hub + Varianten) bei der Bestellung angeben.",
    es: " ⚠️ Familia de productos — indique el código de pedido completo (diámetro + carrera + variantes) al realizar el pedido.",
  }) : "";
  rows.push({
    sku: primarySku, quantity: uc,
    kind: "actuator",
    role: (primarArGriporgan
      ? (ctx.primaryCategory === "vacuum"
        ? pick(locale, { sv: "Griporgan — vakuum", en: "End effector — vacuum", de: "Greiforgan — Vakuum", es: "Efector final — vacío" })
        : pick(locale, { sv: "Griporgan — gripdon", en: "End effector — gripper", de: "Greiforgan — Greifer", es: "Efector final — pinza" }))
      : ctx.primaryCategory === "shock-absorber"
        ? pick(locale, { sv: "Stötdämpare (bromsar lasten)", en: "Shock absorber (decelerates the load)", de: "Stoßdämpfer (bremst die Last)", es: "Amortiguador (frena la carga)" })
        : pick(locale, { sv: "Primär aktuator", en: "Primary actuator", de: "Primäraktuator", es: "Actuador primario" }))
      + (primaryAxisLabel ? pick(locale, { sv: ` — ${primaryAxisLabel}-axel`, en: ` — ${primaryAxisLabel}-axis`, de: ` — ${primaryAxisLabel}-Achse`, es: ` — eje ${primaryAxisLabel}` }) : ""),
    reason: pick(locale, { sv: "Vald primär aktuator", en: "Selected primary actuator", de: "Ausgewählter Primäraktuator", es: "Actuador primario seleccionado" }) + famNote,
  });

  // ── 1. Stoppcylindern till ett stopp med stötdämpare ─────────────────
  // Nattestet 2026-11-19: pallstoppet fick stötdämparen, magnetventil, givare
  // och luftberedning -- men ingen cylinder som fäller stoppet. Raden är en
  // lucka (SPECIFY): stoppcylindern väljs efter massan och sidokraften.
  const stoppIText = arStoppgrind(ctx.griporganText ?? "");
  if (ctx.primaryCategory === "shock-absorber" && stoppIText) {
    rows.push({
      sku: "SPECIFY", quantity: uc,
      kind: "actuator",
      role: pick(locale, { sv: "Stoppcylinder (fäller upp och ned stoppet)", en: "Stopper cylinder (raises and lowers the stop)", de: "Stopperzylinder (hebt und senkt den Anschlag)", es: "Cilindro de tope (sube y baja el tope)" }),
      reason: pick(locale, {
        sv: "Stötdämparen bromsar lasten; stoppet fälls upp och ned av en cylinder. Välj stoppcylindern efter lastens massa och sidokraften vid anslaget — tillverkarnas stoppcylindrar är gjorda för det. Ventil, givare och luftberedning nedan hör till den.",
        en: "The shock absorber decelerates the load; the stop is raised and lowered by a cylinder. Choose the stopper cylinder by the load's mass and the side force at impact — manufacturers' stopper cylinders are made for this. The valve, sensors and air preparation below belong to it.",
        de: "Der Stoßdämpfer bremst die Last; der Anschlag wird von einem Zylinder gehoben und gesenkt. Den Stopperzylinder nach Masse der Last und Querkraft beim Anschlag wählen — die Stopperzylinder der Hersteller sind dafür gemacht. Ventil, Sensoren und Druckluftaufbereitung unten gehören dazu.",
        es: "El amortiguador frena la carga; el tope lo sube y baja un cilindro. Elija el cilindro de tope según la masa de la carga y la fuerza lateral en el impacto — los cilindros de tope de los fabricantes están hechos para ello. La válvula, los sensores y el tratamiento de aire de abajo le corresponden.",
      }),
    });
  }

  // ── 1. Flera cylindrar på samma last ─────────────────────────────────
  // Nattestet 2026-11-19: "två cylindrar som ska lyfta ett bord på 80 kg
  // synkront" fick en cylinder utan förbehåll. Pneumatiska cylindrar går inte
  // i takt av sig själva; bordet kantar och kärvar utan mekanisk synkning.
  // Dimensioneringen står kvar på hela lasten per cylinder (säker sida).
  if (/\b(?:två|2|tre|3|fyra|4|two|three|four|zwei|drei|vier|dos|tres|cuatro)\s+(?:cylindrar|cylinders?|zylinder|cilindros)\b[^.]{0,80}\b(?:synkron\w*|synchron\w*|samtidigt|i takt|simultaneous\w*|together|gleichzeitig|sincroniz\w*|a la vez|al mismo tiempo)/i.test(ctx.griporganText ?? "")) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⚠️ Flera cylindrar på samma last: synkning krävs", en: "⚠️ Several cylinders on one load: synchronisation required", de: "⚠️ Mehrere Zylinder an einer Last: Synchronisation erforderlich", es: "⚠️ Varios cilindros en una carga: se requiere sincronización" }),
      reason: pick(locale, {
        sv: "Pneumatiska cylindrar går inte i takt av sig själva — luften är kompressibel och lasten fördelas sällan jämnt, så bordet kantar och kärvar. Lös det mekaniskt: linjärstyrningar med en synkroniseringsaxel (kuggstång/kugghjul), eller en cylinder i mitten med styrning. Cylindern ovan är dimensionerad för hela lasten.",
        en: "Pneumatic cylinders do not move in step by themselves — air is compressible and the load is rarely shared evenly, so the table tilts and binds. Solve it mechanically: linear guides with a synchronising shaft (rack and pinion), or one central cylinder with guides. The cylinder above is sized for the whole load.",
        de: "Pneumatikzylinder laufen nicht von selbst synchron — Luft ist kompressibel und die Last verteilt sich selten gleichmäßig, sodass der Tisch verkantet und klemmt. Mechanisch lösen: Linearführungen mit Synchronwelle (Zahnstange/Ritzel) oder ein mittiger Zylinder mit Führung. Der Zylinder oben ist für die ganze Last ausgelegt.",
        es: "Los cilindros neumáticos no se mueven sincronizados por sí solos — el aire es compresible y la carga rara vez se reparte por igual, así que la mesa se inclina y se atasca. Resuélvalo mecánicamente: guías lineales con un eje de sincronización (cremallera y piñón) o un cilindro central con guía. El cilindro de arriba está dimensionado para toda la carga.",
      }),
    });
  }

  // ── 1a. Griporganet till ett lyft (ägarens beslut 2026-11-12) ─────────
  // Lyftet är huvudvalet och griporganet en egen rad: båda ingår i offerten.
  // Gripdonet väljs som det minsta som når gripkraften (vikt × 100 N eller
  // angiven); räcker inget blir raden en lucka som stoppar beställningen.
  // Vakuum konfigureras alltid (koppar och ejektor efter lasten).
  if (ctx.griporganTillagg && !primarArGriporgan) rows.push(griporgansRad(ctx, uc));

  // ── 1b. Vakuum som huvudkomponent ─────────────────────────────────────
  // Kundgranskningen 2026-11-13 (palleteringscell): stycklistan hade en
  // sugkopp VTCL-40 i antal 1 fast steg 3 sa "≈ 5 koppar behövs", ingen
  // ejektor och ingen vakuumvakt -- beställd efter listan ger den inget vakuum
  // alls. Nu: antalet koppar ur kravet, och ejektor och vakuumvakt som rader.
  // Koppar, ejektor och vakuumvakt behövs lika mycket när en Z-axel lyfter
  // greppet (samma granskning: med lyft- och sidledsaxel stod en enda kopp
  // kvar, utan ejektor).
  const vakuumUtanLyft = ctx.primaryCategory === "vacuum" && !lyftetIngar;
  if (ctx.primaryCategory === "vacuum") {
    const dia = firstNumAbs(ctx.primarySpecs?.cup_diameter_mm ?? ctx.primarySpecs?.pad_diameter_mm);
    const krav = griporgansKrav("vacuum", ctx);
    const perKopp = dia > 0 ? Math.PI * (dia / 2) ** 2 * 0.04 : 0; // ≈ 0,4 bar effektivt, marginal för läckage
    const kopparPerStation = krav.n > 0 && perKopp > 0 ? Math.max(1, Math.ceil(krav.n / perKopp)) : 0;
    if (kopparPerStation > 1 && rows[0]?.kind === "actuator") {
      rows[0] = {
        ...rows[0], quantity: kopparPerStation * uc,
        reason: rows[0].reason + pick(locale, {
          sv: ` ${kopparPerStation} koppar per station: kravet ${krav.angiven ? "" : "≈ "}${krav.n} N delat på ≈ ${Math.round(perKopp)} N per kopp (Ø${dia} vid ≈ 0,4 bar effektivt).`,
          en: ` ${kopparPerStation} cups per station: the requirement ${krav.angiven ? "" : "≈ "}${krav.n} N divided by ≈ ${Math.round(perKopp)} N per cup (Ø${dia} at ≈ 0.4 bar effective).`,
          de: ` ${kopparPerStation} Sauger je Station: Anforderung ${krav.angiven ? "" : "≈ "}${krav.n} N geteilt durch ≈ ${Math.round(perKopp)} N je Sauger (Ø${dia} bei ≈ 0,4 bar effektiv).`,
          es: ` ${kopparPerStation} ventosas por estación: el requisito ${krav.angiven ? "" : "≈ "}${krav.n} N dividido por ≈ ${Math.round(perKopp)} N por ventosa (Ø${dia} a ≈ 0,4 bar efectivo).`,
        }),
      };
    }
    const ejektor = products.find((p) => /eject|ejekt|venturi/i.test(`${p.name} ${p.sku} ${p.key_specs?.type ?? ""}`));
    rows.push({
      sku: ejektor?.sku ?? "SPECIFY", quantity: uc, kind: "ejector",
      role: pick(locale, { sv: "Vakuumejektor", en: "Vacuum ejector", de: "Vakuumejektor", es: "Eyector de vacío" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK — ejektorn skapar vakuumet ur tryckluften. Dimensionera sugflödet efter antal koppar och hur tät ytan är; porös kartong läcker och kräver mer flöde.",
        en: "MANDATORY — the ejector generates the vacuum from compressed air. Size the suction flow by the number of cups and how tight the surface is; porous cardboard leaks and needs more flow.",
        de: "ZWINGEND ERFORDERLICH — der Ejektor erzeugt das Vakuum aus Druckluft. Saugvolumenstrom nach Anzahl der Sauger und Dichtheit der Oberfläche auslegen; poröser Karton leckt und braucht mehr Durchfluss.",
        es: "OBLIGATORIO — el eyector genera el vacío a partir del aire comprimido. Dimensione el caudal de aspiración según el número de ventosas y la estanqueidad de la superficie; el cartón poroso fuga y necesita más caudal.",
      }),
    });
    const vakt = products.find((p) => /vakuumvakt|vacuum switch|vacuum sensor|vakuumgivare|\bZSE|\bPSE|\bSDE|\bSPAB/i.test(`${p.name} ${p.sku}`));
    rows.push({
      sku: vakt?.sku ?? "SPECIFY", quantity: uc, kind: "sensor",
      role: pick(locale, { sv: "Vakuumvakt", en: "Vacuum switch", de: "Vakuumschalter", es: "Vacuostato" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK — bekräftar till styrsystemet att greppet håller innan lyftet startar, och larmar om vakuumet faller.",
        en: "MANDATORY — confirms to the control system that the grip holds before the move starts, and alarms if the vacuum drops.",
        de: "ZWINGEND ERFORDERLICH — bestätigt der Steuerung, dass der Griff hält, bevor die Bewegung startet, und meldet Vakuumabfall.",
        es: "OBLIGATORIO — confirma al sistema de control que el agarre sujeta antes de iniciar el movimiento y avisa si cae el vacío.",
      }),
    });
  }

  // Prefer the primary's brand when picking motor/drive/sensor/secondary axis, so
  // e.g. an SMC axis gets an SMC drive rather than a Festo one. Same-brand sorted
  // to front. Found 2026-08-21: this used to look up the primary's brand via
  // `products.find(p => p.sku === primarySku)`, but `products` here is capped at
  // 30 per category and ordered by brand slug then SKU — for a category with
  // >30 rows before a given brand alphabetically (e.g. "cylinder" has 45
  // bosch-rexroth rows alone, so nothing from smc/norgren/parker/metal-work ever
  // survives the cut), the primary SKU itself is silently absent from `products`,
  // so this returned "" and brandSorted silently fell back to unsorted `products`
  // every time — the exact same failure mode primaryBoreMm was already fetched
  // separately to avoid (see its comment above). Reusing that same fetch now that
  // it also returns brand, instead of re-deriving it from a pool that may not
  // contain the one product that actually matters here.
  const primaryBrand = primaryBrandFetched.toLowerCase();
  const brandSorted = primaryBrand
    ? [...products].sort((a, b) => (a.brand?.toLowerCase() === primaryBrand ? 0 : 1) - (b.brand?.toLowerCase() === primaryBrand ? 0 : 1))
    : products;

  // ── 2. Servo motor (all electric axes; brake emphasised when vertical) ───
  if (isElectric) {
    const motorMatch = findCatalogProductByType("servo-motor", brandSorted);
    const sameBrandMotor = !!motorMatch && !!primaryBrand && motorMatch.brand?.toLowerCase() === primaryBrand;
    if (sameBrandMotor) {
      // Separate-motor brands (e.g. Festo EGSK + EMME, Parker HMR + MPP) — the axis
      // needs its own servo motor whether horizontal or vertical.
      // Label by the ACTUAL motor type — a Camozzi MTS is a STEPPER, not a servo.
      // Hard-coding "Servomotor" produced the stepper/servo mix-up users flagged.
      const stepperMotor = /steg|stepper/i.test(`${motorMatch!.name} ${motorMatch!.sku}`);
      rows.push({
        sku: motorMatch!.sku, quantity: uc * elAxlar,
        kind: "motor",
        role: isVerticalLoad
          ? pick(locale, { sv: "Bromsmotor (vertikal säkerhet)", en: "Brake motor (vertical safety)", de: "Bremsmotor (vertikale Sicherheit)", es: "Motor con freno (seguridad vertical)" })
          : pick(locale, stepperMotor
              ? { sv: "Stegmotor", en: "Stepper motor", de: "Schrittmotor", es: "Motor paso a paso" }
              : { sv: "Servomotor", en: "Servo motor", de: "Servomotor", es: "Servomotor" }),
        reason: `${motorMatch!.name} (${fabrikatsnamnAv(motorMatch!.brand ?? "")}) — ` + (isVerticalLoad
          ? pick(locale, {
              sv: "OBLIGATORISK för vertikal elektrisk axel — beställ med integrerad hållbroms som håller lasten vid strömavbrott/nödstopp.",
              en: "MANDATORY for a vertical electric axis — order with integrated holding brake to keep the load on power loss/E-stop.",
              de: "ZWINGEND ERFORDERLICH für eine vertikale elektrische Achse — mit integrierter Haltebremse bestellen, die die Last bei Stromausfall/Not-Halt hält.",
              es: "OBLIGATORIO para un eje eléctrico vertical — pedir con freno de retención integrado que sujete la carga ante fallo de alimentación/parada de emergencia.",
            })
          : pick(locale, {
              sv: "Driver axeln — matcha moment/varvtal mot lasten; samma märke som axel och drivare.",
              en: "Drives the axis — match torque/speed to the load; same brand as the axis and drive.",
              de: "Treibt die Achse an — Drehmoment/Drehzahl auf die Last abstimmen; gleiche Marke wie Achse und Antrieb.",
              es: "Impulsa el eje — ajuste el par/velocidad a la carga; misma marca que el eje y el accionamiento.",
            })),
      });
    } else if (isVerticalLoad) {
      // Integrated-motor actuator (e.g. SMC LE-series) — the holding brake is an
      // ORDER OPTION on the actuator, not a separate (foreign-brand) motor.
      rows[0].reason += pick(locale, {
        sv: " Beställ med integrerad hållbroms (bromsoption) för vertikal säkerhet — håller lasten vid strömavbrott.",
        en: " Order with the integrated holding-brake option for vertical safety — holds the load on power loss.",
        de: " Mit der Option integrierte Haltebremse für vertikale Sicherheit bestellen — hält die Last bei Stromausfall.",
        es: " Pedir con la opción de freno de retención integrado para seguridad vertical — sujeta la carga ante fallo de alimentación.",
      });
    } else {
      // Found 2026-08-28 (adversarial test): an SMC-LEY BOM (SMC has zero
      // standalone servo-motor products -- its electric axes are integrated-
      // motor units) got a servo-drive row but NO motor row and NO explanation
      // -- the vertical-load branch above already correctly explains this for
      // integrated-motor actuators, but the (more common) non-vertical case
      // stayed completely silent. Indistinguishable from "the BOM forgot the
      // motor" to a customer, even though nothing is actually missing to buy.
      rows[0].reason += pick(locale, {
        sv: " Motorn är integrerad i axeln — ingen separat servomotor behöver beställas.",
        en: " The motor is integrated into the axis — no separate servo motor needs to be ordered.",
        de: " Der Motor ist in die Achse integriert — es muss kein separater Servomotor bestellt werden.",
        es: " El motor está integrado en el eje — no es necesario pedir un servomotor independiente.",
      });
    }
  }

  // Found 2026-08-21 (adversarial test): an electric axis explicitly asked for
  // end-position sensors got zero acknowledgment of that anywhere in the BOM -
  // isEndPosDetect only ever adds a row inside `isPneumatic` (or, since the
  // ATEX fix above, `isAtex`/`isAtexDust`) branches, and isElectric is none of
  // those. Less severe than the ATEX case (a servo axis's integrated encoder
  // genuinely already provides position feedback, so no separate sensor is
  // actually missing) but the same "stated requirement silently vanished"
  // problem applies - say so, appended to the primary actuator row rather
  // than inventing a purchasable-looking row for something that isn't one.
  if (isEndPosDetect && isElectric) {
    rows[0].reason += pick(locale, {
      sv: " OBS: separat ändlägesgivare behövs inte — servoaxelns inbyggda encoder ger redan exakt lägesåterkoppling till PLC:n.",
      en: " Note: a separate end-position sensor isn't needed — the servo axis's built-in encoder already provides precise position feedback to the PLC.",
      de: " Hinweis: ein separater Endlagensensor ist nicht erforderlich — der integrierte Encoder der Servoachse liefert bereits eine präzise Positionsrückmeldung an die SPS.",
      es: " Nota: no se necesita un sensor de fin de carrera independiente — el encoder integrado del eje servo ya proporciona una retroalimentación de posición precisa al PLC.",
    });
  }

  // ── 2b. Servo drive / amplifier (all electric axes) ──────────────
  if (isElectric) {
    const driveMatch = findCatalogProductByType("servo-drive", brandSorted);
    const sameBrandDrive = !!driveMatch && !!primaryBrand && driveMatch.brand?.toLowerCase() === primaryBrand;
    const bU = primaryBrand ? fabrikatsnamnAv(primaryBrand) : "";
    const stepperDrive = !!driveMatch && /steg|stepper/i.test(`${driveMatch.name} ${driveMatch.sku}`);
    rows.push({
      sku: sameBrandDrive ? driveMatch!.sku : "SPECIFY", quantity: uc * elAxlar,
      kind: "drive",
      role: pick(locale, stepperDrive
        ? { sv: "Stegmotordrivare (drivsteg)", en: "Stepper drive (driver)", de: "Schrittmotortreiber (Endstufe)", es: "Controlador de motor paso a paso" }
        : { sv: "Servodrivare (drivsteg)", en: "Servo drive (amplifier)", de: "Servoantrieb (Endstufe)", es: "Accionamiento servo (amplificador)" }),
      reason: sameBrandDrive
        ? `${driveMatch!.name} (${fabrikatsnamnAv(driveMatch!.brand ?? "")}). ` + pick(locale, {
            sv: "Driver och styr motorn — matcha effekt/spänning mot axeln; ange styrgränssnitt (step/dir eller fältbuss).",
            en: "Drives and controls the motor — match power/voltage to the axis; specify control interface (step/dir or fieldbus).",
            de: "Treibt und steuert den Motor — Leistung/Spannung auf die Achse abstimmen; Steuerschnittstelle angeben (Step/Dir oder Feldbus).",
            es: "Impulsa y controla el motor — ajuste la potencia/tensión al eje; indique la interfaz de control (paso/dirección o bus de campo).",
          })
        : pick(locale, {
            sv: `Specificera kompatibel drivare för ${bU ? bU + "-" : ""}axeln — vi har ingen ${bU}-drivare i katalogen ännu, begär offert.`,
            en: `Specify a compatible drive for the ${bU ? bU + " " : ""}axis — no ${bU} drive in the catalogue yet, request a quote.`,
            de: `Kompatiblen Antrieb für die ${bU ? bU + "-" : ""}Achse angeben — wir haben noch keinen ${bU}-Antrieb im Katalog, bitte Angebot anfordern.`,
            es: `Especifique un accionamiento compatible para el eje ${bU ? bU + " " : ""}— todavía no tenemos un accionamiento ${bU} en el catálogo, solicite una oferta.`,
          }),
    });
  }

  // ── 3. Check valve (vertical pneumatic) ──────────────────────────
  // Backventil och stångbroms hör till den lyftande cylindern: primären, eller
  // Z-axeln när primären är ett griporgan. Utan lyftande axel får griporganet
  // dem inte (till 2026-10-14 fick ett gripdon en stångbroms i Ø32); lyftet
  // blir då en egen rad nedan, så att kravet står kvar.
  if (isVerticalLoad && isPneumatic && lyftetIngar) {
    const cvMatch = findCatalogProductByType("check-valve", products);
    rows.push({
      sku: cvMatch?.sku ?? "SPECIFY", quantity: uc,
      kind: "check_valve",
      role: pick(locale, { sv: "Pilotmanövrerad backslagsventil", en: "Pilot-operated check valve", de: "Pilotgesteuertes Rückschlagventil", es: "Válvula antirretorno pilotada" }),
      reason: pick(locale, {
        // Texten sa tidigare att ventilen "förhindrar att lasten faller".
        // Det är att lova för mycket: den håller TRYCKET kvar i cylindern, men
        // luft komprimeras och tätningar läcker, och vid slangbrott eller
        // nödstoppsavluftning håller den ingenting. Rad 3b nedan säger redan
        // detta korrekt om stångbromsen -- den här raden motsa den.
        sv: "OBLIGATORISK vid pneumatisk vertikal last — håller kvar trycket i cylindern vid lufttrycksförlust och minskar oavsiktlig rörelse. Ersätter INTE en mekanisk stångbroms: vid slangbrott eller nödstoppsavluftning håller den ingenting.",
        en: "MANDATORY for pneumatic vertical load — traps pressure in the cylinder on air loss and reduces unintended movement. Does NOT replace a mechanical rod lock: it holds nothing through a hose rupture or e-stop venting.",
        de: "ZWINGEND ERFORDERLICH bei pneumatischer vertikaler Last — hält den Druck im Zylinder bei Luftverlust und verringert unbeabsichtigte Bewegung. Ersetzt KEINE mechanische Kolbenstangenbremse: bei Schlauchbruch oder Not-Halt-Entlüftung hält sie nichts.",
        es: "OBLIGATORIO para carga vertical neumática — retiene la presión en el cilindro ante pérdida de aire y reduce el movimiento involuntario. NO sustituye un bloqueo de vástago mecánico: ante rotura de manguera o purga de emergencia no sujeta nada.",
      }),
    });
  }

  // ── 3b. Mechanical rod lock (fail-safe holding) — bore-matched ────
  // Explicitly demanded ("stångbroms/mekaniskt lås/får inte falla") or vertical +
  // SIL/e-stop context. The check valve holds PRESSURE; only a spring-applied rod
  // lock holds the load through a broken hose or e-stop venting. Same matching
  // rule as mountings: a real SKU only when its bore equals the primary's,
  // otherwise SPECIFY with the required Ø called out — never a mismatched lock.
  // En kolvstångslös cylinder har ingen kolvstång att låsa (nattestet
  // 2026-11-19): raden ber då om en broms för vagnen i stället.
  // Namnet ur ctx.primaryName (hämtat för primären); poolen behöver inte
  // innehålla den (den spanska dörren 2026-11-19 fick en stångbroms ändå).
  const primarProdukt = products.find((p) => p.sku === ctx.primarySku);
  const primarNamn = `${ctx.primaryName ?? primarProdukt?.name ?? ""} ${ctx.primarySpecs?.cylinder_type ?? primarProdukt?.key_specs?.cylinder_type ?? ""}`;
  const primarKolvstangslos = !primarArGriporgan && (ctx.primaryCategory ?? primarProdukt?.category) === "cylinder" &&
    /rodless|kolvstångslös|stånglös|band cylinder/i.test(primarNamn);
  if (isRodLock && isPneumatic && lyftetIngar && primarKolvstangslos) {
    rows.push({
      sku: "SPECIFY", quantity: uc,
      kind: "rod_lock",
      role: pick(locale, { sv: "Broms för vagnen (kolvstångslös cylinder)", en: "Carriage brake (rodless cylinder)", de: "Schlittenbremse (kolbenstangenloser Zylinder)", es: "Freno del carro (cilindro sin vástago)" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK när lasten inte får falla — en kolvstångslös cylinder har ingen kolvstång att låsa. Ange tillverkarens broms- eller klämenhet för vagnen, fjäderbelastad så att den håller vid luftbortfall, eller välj en cylinder med kolvstång och stångbroms.",
        en: "MANDATORY when the load must not fall — a rodless cylinder has no piston rod to lock. Specify the manufacturer's brake or clamping unit for the carriage, spring-applied so it holds on air loss, or choose a cylinder with a piston rod and a rod lock.",
        de: "ZWINGEND ERFORDERLICH, wenn die Last nicht fallen darf — ein kolbenstangenloser Zylinder hat keine Kolbenstange zum Verriegeln. Brems- oder Klemmeinheit des Herstellers für den Schlitten angeben, federbetätigt, damit sie bei Luftausfall hält, oder einen Zylinder mit Kolbenstange und Kolbenstangenbremse wählen.",
        es: "OBLIGATORIO cuando la carga no debe caer — un cilindro sin vástago no tiene vástago que bloquear. Indique la unidad de freno o de bloqueo del fabricante para el carro, accionada por resorte para que sujete ante pérdida de aire, o elija un cilindro con vástago y bloqueo de vástago.",
      }),
    });
  } else if (isRodLock && isPneumatic && lyftetIngar) {
    // Griporganets borrning är inte lyftaxelns: med ett griporgan som primär
    // matchas stångbromsen mot Z-axelns artikel (samma val som raden nedan).
    const zAxel = lyftaxel ? findAxisActuator(brandSorted, perAxisStrokes.find(a => a.axis === "Z")?.stroke ?? 0, isElectric, axelkrav("Z")) : null;
    const zBorr = zAxel && !isElectric ? axelnsBorrning(zAxel, axelkrav("Z").kraftN ?? 0) : 0;
    const pBore = primarArGriporgan ? (zBorr || firstNumAbs(zAxel?.key_specs?.bore_mm)) : primarBorrning(ctx);
    const boreTxt = pBore > 0 ? `Ø${pBore}` : pick(locale, { sv: "cylinderns borrning", en: "the cylinder's bore", de: "die Zylinderbohrung", es: "el diámetro del cilindro" });
    const lock = products.find(p =>
      p.category === "rod-lock" && pBore > 0 &&
      (firstNumAbs(p.key_specs?.bore_mm) === pBore || firstNumAbs(p.name.match(/Ø\s?(\d+)/)?.[1]) === pBore));
    rows.push({
      sku: lock?.sku ?? "SPECIFY", quantity: uc,
      kind: "rod_lock",
      role: pick(locale, { sv: "Stångbroms/mekaniskt lås (fail-safe)", en: "Rod lock / mechanical brake (fail-safe)", de: "Kolbenstangenbremse/mechanische Verriegelung (fail-safe)", es: "Bloqueo de vástago/freno mecánico (fail-safe)" }),
      reason: lock
        ? pick(locale, {
            sv: `${lock.name} — fjäderbelastat lås som låser kolvstången vid luftbortfall, ${boreTxt}-matchad mot cylindern. Backventilen håller trycket; låset håller lasten även vid slangbrott eller nödstoppsavluftning.`,
            en: `${lock.name} — spring-applied lock that clamps the rod on air loss, ${boreTxt}-matched to the cylinder. The check valve holds pressure; the lock holds the load even through hose rupture or e-stop venting.`,
            de: `${lock.name} — federbetätigte Verriegelung, die die Kolbenstange bei Luftverlust festklemmt, ${boreTxt}-passend zum Zylinder. Das Rückschlagventil hält den Druck; die Verriegelung hält die Last auch bei Schlauchbruch oder Not-Halt-Entlüftung.`,
            es: `${lock.name} — bloqueo accionado por resorte que sujeta el vástago ante pérdida de aire, ajustado a ${boreTxt} del cilindro. La válvula antirretorno mantiene la presión; el bloqueo sujeta la carga incluso ante rotura de manguera o purga por parada de emergencia.`,
          })
        : pick(locale, {
            sv: `Ange stångbroms/mekaniskt lås i ${boreTxt} — fjäderbelastat, låser vid luft-/strömbortfall. MÅSTE matcha cylinderns borrning; ${boreTxt}-variant saknas i lager (kundspecifik/offert).`,
            en: `Specify a rod lock / mechanical brake in ${boreTxt} — spring-applied, locks on air/power loss. MUST match the cylinder bore; no ${boreTxt} variant in stock (custom/quote).`,
            de: `Kolbenstangenbremse/mechanische Verriegelung in ${boreTxt} angeben — federbetätigt, verriegelt bei Luft-/Stromausfall. MUSS zur Zylinderbohrung passen; ${boreTxt}-Variante nicht auf Lager (kundenspezifisch/Angebot).`,
            es: `Indique un bloqueo de vástago/freno mecánico en ${boreTxt} — accionado por resorte, bloquea ante fallo de aire/alimentación. DEBE coincidir con el diámetro del cilindro; no hay variante ${boreTxt} en stock (a medida/oferta).`,
          }),
    });
  }

  // ── 3c. Styrning / vridskydd ─────────────────────────────────────
  // Kravet hade ingenstans att ta vägen: det fanns ingen isGuided-flagga, så
  // "Ja, ledning" i wizarden gav varken rad eller varning. Optionskortet skrev
  // mycket riktigt "ingen inbyggd guidning" bland nackdelarna, men stycklistan
  // visste inget om det.
  //
  // En kolvstångscylinder kan rotera kring sin axel och tål dåligt sidokrafter.
  // Bär den en pressplatta eller ett verktyg krävs antingen en STYRD cylinder
  // (katalogen har 118, t.ex. Bosch Rexroth GPC-BV) eller en separat
  // linjärstyrning. Är den primära redan styrd behövs ingenting.
  if (isGuided && isPneumatic && !primarArGriporgan) {
    const primaryProd = products.find(p => p.sku === primarySku);
    const primaryArStyrd = primaryProd ? isNonArticulatingActuator(primaryProd) : false;
    if (!primaryArStyrd) {
      const styrd = products.find(p =>
        p.category === "cylinder" && /guide|styrd|führung/i.test(`${p.name} ${p.sku}`) &&
        primaryBoreMm > 0 && firstNumAbs(p.key_specs?.bore_mm) === primaryBoreMm);
      rows.push({
        sku: styrd?.sku ?? "SPECIFY", quantity: uc,
        kind: "mount",
        role: pick(locale, { sv: "Styrning / vridskydd", en: "Guidance / anti-rotation", de: "Führung / Verdrehsicherung", es: "Guiado / antigiro" }),
        reason: styrd
          ? pick(locale, {
              sv: `${styrd.name} — styrd cylinder i samma borrning. Den valda cylindern har ingen inbyggd styrning: en kolvstång kan rotera kring sin axel och tål dåligt sidokrafter. Byt till den här, eller behåll den valda och lägg till en separat linjärstyrning.`,
              en: `${styrd.name} — guided cylinder in the same bore. The selected cylinder has no built-in guidance: a piston rod can rotate about its axis and tolerates side loads poorly. Switch to this one, or keep the selected cylinder and add a separate linear guide.`,
              de: `${styrd.name} — geführter Zylinder in gleicher Bohrung. Der gewählte Zylinder hat keine integrierte Führung: eine Kolbenstange kann sich um ihre Achse drehen und verträgt Querkräfte schlecht. Auf diesen wechseln oder den gewählten behalten und eine separate Linearführung ergänzen.`,
              es: `${styrd.name} — cilindro guiado del mismo diámetro. El cilindro elegido no tiene guiado integrado: un vástago puede girar sobre su eje y tolera mal las cargas laterales. Cambie a este, o conserve el elegido y añada una guía lineal separada.`,
            })
          : pick(locale, {
              sv: "OBLIGATORISK — den valda cylindern har ingen inbyggd styrning, och en kolvstång kan rotera kring sin axel och tål dåligt sidokrafter. Ange styrd cylinder eller separat linjärstyrning dimensionerad för lastens moment. Ingen matchande styrd variant i katalogen för den här borrningen.",
              en: "MANDATORY — the selected cylinder has no built-in guidance, and a piston rod can rotate about its axis and tolerates side loads poorly. Specify a guided cylinder or a separate linear guide sized for the load's moment. No matching guided variant in the catalogue for this bore.",
              de: "ZWINGEND ERFORDERLICH — der gewählte Zylinder hat keine integrierte Führung, und eine Kolbenstange kann sich um ihre Achse drehen und verträgt Querkräfte schlecht. Geführten Zylinder oder separate Linearführung angeben, ausgelegt auf das Lastmoment. Keine passende geführte Variante im Katalog für diese Bohrung.",
              es: "OBLIGATORIO — el cilindro elegido no tiene guiado integrado, y un vástago puede girar sobre su eje y tolera mal las cargas laterales. Indique un cilindro guiado o una guía lineal separada dimensionada para el momento de la carga. No hay variante guiada equivalente en el catálogo para este diámetro.",
            }),
      });
    }
  }

  // Gängan tillbehören ska ha: ventilens port (en enskild ventil). Vid en
  // ventilramp finns ingen enskild port, och då väljs inget efter gänga.
  let tillbehorsPort: string | null = null;
  // ── 4. Valve terminal (multi-actuator / fieldbus) OR single directional valve ─
  if (valveTerminal && isPneumatic) {
    // Med angiven buss: en ventilö med den bussen, annars en ärlig lucka.
    const bus = ctx.faltbuss ?? null;
    const vtKandidater = products.filter((p) => p.category === "valve-terminal" || /\bCPV\b|\bVTSA\b|\bMPA\b|\bventilramp\b|\bventilterminal\b/i.test(`${p.name} ${p.sku}`));
    const busRe = bus ? new RegExp(bus.replace("/", "[\\s/-]?").replace("-", "-?"), "i") : null;
    const vtMatch = busRe
      ? vtKandidater.find((p) => busRe.test(`${p.name} ${JSON.stringify(p.key_specs ?? {})}`)) ?? null
      : findCatalogProductByType("valve-terminal", products);
    // Shared infrastructure -- one manifold consolidates N stations' valves by
    // design, so this row does NOT scale by uc the way per-station hardware
    // does. When uc > 1, the valve count it needs to be sized for is stated
    // explicitly instead of the generic "specify valve count" phrasing.
    const vtSizingNote = uc > 1 ? pick(locale, {
      sv: ` Dimensionera för minst ${uc} ventilpositioner (en per station).`,
      en: ` Size for at least ${uc} valve positions (one per station).`,
      de: ` Für mindestens ${uc} Ventilpositionen dimensionieren (eine je Station).`,
      es: ` Dimensione para al menos ${uc} posiciones de válvula (una por estación).`,
    }) : "";
    // Är primären själv en ventilterminal läggs ingen till: "ventilterminal
    // för 8 cylindrar med PROFINET" fick både den valda 8-platsersön och en
    // 16-platsers ventilö (nattestet 2026-11-19).
    if (ctx.primaryCategory !== "valve-terminal") rows.push({
      sku: vtMatch?.sku ?? "SPECIFY", quantity: 1,
      kind: "valve_terminal",
      role: pick(locale, { sv: "Ventilramp (ventilterminal)", en: "Valve terminal (manifold)", de: "Ventilinsel (Ventilterminal)", es: "Terminal de válvulas (colector)" }),
      reason: (bus
        ? pick(locale, {
            sv: `OBLIGATORISK för fältbussanslutning (${bus}) — ventilön samlar alla ventiler i en enhet med en bussnod.${vtMatch ? "" : ` Katalogen saknar en ventilö med ${bus}; den bestäms i offerten.`} Ange ventilantal och funktion per plats (5/2, 5/3).`,
            en: `MANDATORY for the fieldbus connection (${bus}) — the valve terminal combines all valves in one unit with a bus node.${vtMatch ? "" : ` The catalogue has no valve terminal with ${bus}; it is set in the quote.`} State the number of valves and the function per station (5/2, 5/3).`,
            de: `ZWINGEND ERFORDERLICH für die Feldbusanbindung (${bus}) — die Ventilinsel fasst alle Ventile in einer Einheit mit Busknoten zusammen.${vtMatch ? "" : ` Der Katalog führt keine Ventilinsel mit ${bus}; sie wird im Angebot festgelegt.`} Ventilanzahl und Funktion je Platz (5/2, 5/3) angeben.`,
            es: `OBLIGATORIO para la conexión de bus de campo (${bus}) — el terminal agrupa todas las válvulas en una unidad con nodo de bus.${vtMatch ? "" : ` El catálogo no tiene un terminal con ${bus}; se define en la oferta.`} Indique el número de válvulas y la función por estación (5/2, 5/3).`,
          })
        : pick(locale, {
            sv: "Rekommenderas med flera ventiler — ventilön samlar dem i en enhet och minskar kablaget. Välj inkoppling efter styrsystemet: multipolkontakt, IO-Link eller fältbussnod. Ange ventilantal och funktion per plats (5/2, 5/3).",
            en: "Recommended with several valves — the valve terminal combines them in one unit and reduces wiring. Choose the connection to suit the control system: multipole, IO-Link or a fieldbus node. State the number of valves and the function per station (5/2, 5/3).",
            de: "Empfohlen bei mehreren Ventilen — die Ventilinsel fasst sie in einer Einheit zusammen und reduziert die Verkabelung. Anschluss passend zur Steuerung wählen: Multipol, IO-Link oder Feldbusknoten. Ventilanzahl und Funktion je Platz (5/2, 5/3) angeben.",
            es: "Recomendado con varias válvulas — el terminal las agrupa en una unidad y reduce el cableado. Elija la conexión según el sistema de control: multipolo, IO-Link o nodo de bus de campo. Indique el número de válvulas y la función por estación (5/2, 5/3).",
          })) + vtSizingNote,
    });
  } else if (isPneumatic) {
    const valveMatch = findCatalogProductByType("valve", products);
    // Anslutningen hårdkodades till G1/4 oavsett vilken ventil som matchades.
    // Resultatet motsade sig själv i en och samma rad: komponenten var
    // MFH-5-1/8-S med G1/8, medan motiveringen bad kunden välja G1/4.
    //
    // Den läses nu ur den MATCHADE produkten -- ur portspecen om den finns,
    // annars ur namnet, där den oftast står. Hittas den inte sägs ingen
    // storlek alls, för en påhittad storlek är sämre än ingen.
    const ventilPort =
      (valveMatch?.key_specs?.port as string | undefined) ??
      (valveMatch?.key_specs?.port_size as string | undefined) ??
      (`${valveMatch?.name ?? ""} ${valveMatch?.sku ?? ""}`.match(/\bG\s?\d\/\d\b|\bM\d+\b/i)?.[0]);
    tillbehorsPort = normGanga(ventilPort) ?? (valveMatch ? gangaAv(valveMatch) : null);
    const portText = ventilPort
      ? pick(locale, {
          sv: ` Ventilens anslutning är ${ventilPort} — kontrollera att den matchar cylinderns portar.`,
          en: ` The valve's port is ${ventilPort} — check that it matches the cylinder's ports.`,
          de: ` Der Anschluss des Ventils ist ${ventilPort} — prüfen, ob er zu den Zylinderanschlüssen passt.`,
          es: ` La conexión de la válvula es ${ventilPort} — compruebe que coincide con los puertos del cilindro.`,
        })
      : pick(locale, {
          sv: " Välj anslutning efter cylinderns portstorlek.",
          en: " Select the port to match the cylinder's port size.",
          de: " Anschluss passend zur Anschlussgröße des Zylinders wählen.",
          es: " Elija la conexión según el tamaño de puerto del cilindro.",
        });

    if (ctx.primaryCategory === "vacuum") {
      // Ejektorn slås på och av med en egen ventil. Utan lyft är den den enda
      // ventilen; med en lyftaxel tillkommer axelns ventil nedan.
      const v32 = products.find((p) => /\b3\/2\b/.test(`${p.name} ${JSON.stringify(p.key_specs ?? {})}`) && !/spole|coil|kulventil|ball valve/i.test(p.name));
      rows.push({
        sku: v32?.sku ?? "SPECIFY", quantity: uc, kind: "valve",
        role: pick(locale, { sv: "Magnetventil för ejektorn (3/2, normalt stängd)", en: "Solenoid valve for the ejector (3/2, normally closed)", de: "Magnetventil für den Ejektor (3/2, stromlos geschlossen)", es: "Electroválvula para el eyector (3/2, normalmente cerrada)" }),
        reason: pick(locale, {
          sv: "Slår på tryckluften till ejektorn för att greppa och stänger för att släppa. Välj 24 V DC spole.",
          en: "Switches compressed air to the ejector to grip and closes to release. Select a 24 V DC coil.",
          de: "Schaltet die Druckluft zum Ejektor zum Greifen und schließt zum Lösen. 24-V-DC-Spule wählen.",
          es: "Conecta el aire comprimido al eyector para agarrar y cierra para soltar. Seleccione bobina de 24 V CC.",
        }),
      });
    }
    if (ctx.primaryCategory !== "vacuum" || lyftetIngar) rows.push({
      sku: valveMatch?.sku ?? "SPECIFY", quantity: uc,
      kind: "valve",
      role: pick(locale, { sv: "Magnetventil (5/2-vägs styrventil)", en: "Solenoid valve (5/2-way directional)", de: "Magnetventil (5/2-Wege-Steuerventil)", es: "Electroválvula (5/2 vías)" }),
      reason: pick(locale, {
        // Gängan ensam räcker inte som dimensionering: ventilen måste klara
        // cylinderns LUFTFLÖDE vid den cykelfrekvens applikationen kräver.
        // En Ø80 på 15 cykler/min drar långt mer än en Ø20 på samma gänga.
        sv: "OBLIGATORISK för pneumatisk cylinder — 5/2-vägs magnetventil styr cylinderns riktning (fram/åter). Välj 24 V DC spole. Dimensionera efter erforderligt luftflöde vid cylinderns volym och cykelfrekvens, inte bara efter gängan.",
        en: "MANDATORY for a pneumatic cylinder — the 5/2-way solenoid valve controls direction (extend/retract). Select a 24 V DC coil. Size it by the air flow required at the cylinder's volume and cycle rate, not by the thread alone.",
        de: "ZWINGEND ERFORDERLICH für Pneumatikzylinder — das 5/2-Wege-Magnetventil steuert die Richtung (Aus-/Einfahren). 24-V-DC-Spule wählen. Nach dem erforderlichen Luftdurchsatz bei Zylindervolumen und Taktrate auslegen, nicht allein nach dem Gewinde.",
        es: "OBLIGATORIO para cilindro neumático — la electroválvula 5/2 controla la dirección (avance/retroceso). Seleccione bobina de 24 V CC. Dimensiónela por el caudal de aire necesario según el volumen del cilindro y la frecuencia de ciclo, no solo por la rosca.",
      }) + portText,
    });
  }

  let kopplingVal: CatalogProduct | null = null;
  let slangOd: number | null = null;
  // Var kopplingarna sitter avgörs av strypventilen och luftberedningen (8).
  let kopplingsPoolVal: CatalogProduct[] = [];
  let strypVal: CatalogProduct | null = null;
  let luftVal: CatalogProduct | null = null;
  // ── 4b. Silencer + one-way flow control (all pneumatic) ──────────
  if (isPneumatic) {
    const silMatch = tillbehorsPort
      ? basta(kandidaterAvTyp("silencer", products), { ganga: tillbehorsPort })
      : findCatalogProductByType("silencer", products);
    // Kopplingarna väljs här, före strypventilerna, så att slangdimensionen
    // är känd: ventilens gänga, sedan slangen kopplingen tar.
    // Tvättzon och livsmedel: rostfria kopplingar om katalogen har dem
    // (kundgranskningen 2026-11-13: mässingskopplingar i en washdown-zon
    // fast MW-MRFX-SS i AISI 316L fanns).
    const allaKopplingar = kandidaterAvTyp("fitting", products);
    const rostfria = allaKopplingar.filter((p) => /rostfri|stainless|inox|aisi\s*3[01]6|\b316l?\b|\b304\b|-SS\b/i.test(`${p.name} ${p.sku} ${String(p.key_specs?.material ?? "")}`));
    const kopplingsPool = (isSpolmiljo || isFoodGrade) && rostfria.length ? rostfria : allaKopplingar;
    kopplingsPoolVal = kopplingsPool;
    kopplingVal = tillbehorsPort
      ? basta(kopplingsPool, { ganga: tillbehorsPort })
      : ((isSpolmiljo || isFoodGrade) && rostfria.length ? rostfria[0] : findCatalogProductByType("fitting", products));
    slangOd = slangOdAv(kopplingVal);
    rows.push({
      // valveTerminal case: one central exhaust unit serves all stations by
      // design (same shared-infrastructure reasoning as the valve terminal
      // itself) -- does not scale by uc. Individual-valve case: each
      // station's own valve needs its own exhaust silencing -- does.
      sku: silMatch?.sku ?? "SPECIFY", quantity: valveTerminal ? 1 : 2 * uc,
      kind: "silencer",
      role: pick(locale, { sv: "Ljuddämpare (avluftning)", en: "Silencer (exhaust)", de: "Schalldämpfer (Entlüftung)", es: "Silenciador (escape)" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK på ventilens avluftningsportar (3/5) — sänker ljudnivån och skyddar mot smuts. En per avluftningsport (2 st för en 5/2-ventil); vid ventilramp räcker en central enhet.",
        en: "MANDATORY on the valve exhaust ports (3/5) — cuts noise and keeps dirt out. One per exhaust port (2 for a 5/2 valve); one central unit suffices on a manifold.",
        de: "ZWINGEND ERFORDERLICH an den Entlüftungsanschlüssen des Ventils (3/5) — reduziert den Geräuschpegel und hält Schmutz fern. Einer je Entlüftungsanschluss (2 Stück bei einem 5/2-Ventil); bei einer Ventilinsel genügt eine zentrale Einheit.",
        es: "OBLIGATORIO en los puertos de escape de la válvula (3/5) — reduce el nivel de ruido y evita la entrada de suciedad. Uno por puerto de escape (2 para una válvula 5/2); en un terminal de válvulas basta una unidad central.",
      }) + portNot(silMatch, { ganga: tillbehorsPort }, locale),
    });
    // Strypventilerna sitter på cylinderns portar: cylinderns gänga om den
    // står i katalogen, annars ventilens.
    const cylPort = normGanga(ctx.primarySpecs?.port) ?? tillbehorsPort;
    const fcOnskat = { ganga: cylPort, od: slangOd };
    const fcMatch = cylPort || slangOd
      ? basta(kandidaterAvTyp("flow-control", products), fcOnskat)
      : findCatalogProductByType("flow-control", products);
    if (!vakuumUtanLyft) strypVal = fcMatch;
    // Vakuum utan lyft har ingen cylinder vars fart ska ställas.
    if (!vakuumUtanLyft) rows.push({
      sku: fcMatch?.sku ?? "SPECIFY", quantity: 2 * uc,
      kind: "flow_control",
      role: pick(locale, { sv: "Strypbackventil (hastighetsreglering)", en: "One-way flow control (speed)", de: "Drosselrückschlagventil (Geschwindigkeitsregelung)", es: "Regulador de caudal unidireccional (velocidad)" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK för att ställa cylinderns hastighet — 2 st strypbackventiler (meter-out) på cylinderns portar ger jämn, kontrollerad rörelse fram och åter.",
        en: "MANDATORY to set cylinder speed — 2 one-way flow-control valves (meter-out) on the cylinder ports give smooth, controlled extend/retract.",
        de: "ZWINGEND ERFORDERLICH zur Einstellung der Zylindergeschwindigkeit — 2 Drosselrückschlagventile (Abluftdrosselung) an den Zylinderanschlüssen sorgen für eine gleichmäßige, kontrollierte Aus-/Einfahrbewegung.",
        es: "OBLIGATORIO para ajustar la velocidad del cilindro — 2 reguladores de caudal unidireccionales (regulación de escape) en los puertos del cilindro proporcionan un movimiento de avance/retroceso suave y controlado.",
      }) + portNot(fcMatch, fcOnskat, locale),
    });
  }

  // ── 5. FRL (all pneumatic) ────────────────────────────────────────
  if (isPneumatic) {
    const frlMatch = findCatalogProductByType("frl", products);
    luftVal = frlMatch;
    // Shared infrastructure -- one central air-prep unit feeds N stations by
    // design (same reasoning as the valve terminal), so this does NOT scale
    // by uc; the flow capacity it needs to be sized for is stated instead.
    const frlSizingNote = uc > 1 ? pick(locale, {
      sv: ` Dimensionera flödeskapaciteten för ${uc} stationer.`,
      en: ` Size the flow capacity for ${uc} stations.`,
      de: ` Die Durchflusskapazität für ${uc} Stationen dimensionieren.`,
      es: ` Dimensione la capacidad de caudal para ${uc} estaciones.`,
    }) : "";
    // Rollen beskriver vad produkten FAKTISKT är, inte vad kategorin heter.
    // Tidigare stod "FRL-enhet (Filter-Regulator-Smörjare)" även när matchen var
    // MS4 Filter G1/4 -- ett filter -- med motiveringen att den "säkerställer
    // rätt arbetstryck". Ett filter reglerar inget tryck.
    const sort = klassaLuftberedning(frlMatch?.name ?? "");
    const harRegulator = sort === "frl" || sort === "filter_regulator" || sort === "endast_regulator";

    const roll = pick(locale, {
      sv: sort === "frl" ? "FRL-enhet (filter, regulator, smörjare)"
        : sort === "filter_regulator" ? "Filterregulator (filter + tryckregulator)"
        : sort === "endast_regulator" ? "Tryckregulator"
        : sort === "endast_filter" ? "Luftfilter (UTAN regulator)"
        : "Luftberedning",
      en: sort === "frl" ? "FRL unit (filter, regulator, lubricator)"
        : sort === "filter_regulator" ? "Filter-regulator (filter + pressure regulator)"
        : sort === "endast_regulator" ? "Pressure regulator"
        : sort === "endast_filter" ? "Air filter (WITHOUT regulator)"
        : "Air preparation",
      de: sort === "frl" ? "FRL-Einheit (Filter, Regler, Öler)"
        : sort === "filter_regulator" ? "Filterregler (Filter + Druckregler)"
        : sort === "endast_regulator" ? "Druckregler"
        : sort === "endast_filter" ? "Luftfilter (OHNE Regler)"
        : "Luftaufbereitung",
      es: sort === "frl" ? "Unidad FRL (filtro, regulador, lubricador)"
        : sort === "filter_regulator" ? "Filtro-regulador (filtro + regulador de presión)"
        : sort === "endast_regulator" ? "Regulador de presión"
        : sort === "endast_filter" ? "Filtro de aire (SIN regulador)"
        : "Tratamiento de aire",
    });

    rows.push({
      sku: frlMatch?.sku ?? "SPECIFY", quantity: 1,
      kind: "frl",
      role: roll,
      reason: (harRegulator
        ? pick(locale, {
            sv: "OBLIGATORISK för pneumatiskt system — filtrerad luft (≥40 µm) och inställbart arbetstryck. Regulatorn är också det som begränsar cylinderns kraft: kraften följer trycket, så ställ in det efter önskad presskraft och läs av på manometern.",
            en: "MANDATORY for a pneumatic system — filtered air (≥40 µm) and adjustable working pressure. The regulator is also what limits cylinder force: force follows pressure, so set it for the intended press force and read it on the gauge.",
            de: "ZWINGEND ERFORDERLICH für pneumatische Systeme — gefilterte Luft (≥40 µm) und einstellbarer Arbeitsdruck. Der Regler begrenzt auch die Zylinderkraft: die Kraft folgt dem Druck, also auf die gewünschte Presskraft einstellen und am Manometer ablesen.",
            es: "OBLIGATORIO para sistemas neumáticos — aire filtrado (≥40 µm) y presión de trabajo ajustable. El regulador es además lo que limita la fuerza del cilindro: la fuerza sigue a la presión, así que ajústela a la fuerza de prensado deseada y léala en el manómetro.",
          })
        : pick(locale, {
            sv: "Filtrerar luften (≥40 µm) men REGLERAR INGET TRYCK. Komplettera med en tryckregulator med manometer — utan den går arbetstrycket inte att ställa, och därmed inte heller cylinderns kraft.",
            en: "Filters the air (≥40 µm) but REGULATES NO PRESSURE. Add a pressure regulator with a gauge — without one the working pressure cannot be set, and therefore neither can the cylinder force.",
            de: "Filtert die Luft (≥40 µm), REGELT ABER KEINEN DRUCK. Mit einem Druckregler mit Manometer ergänzen — ohne ihn lässt sich der Arbeitsdruck nicht einstellen und damit auch nicht die Zylinderkraft.",
            es: "Filtra el aire (≥40 µm) pero NO REGULA NINGUNA PRESIÓN. Añada un regulador de presión con manómetro — sin él no se puede ajustar la presión de trabajo ni, por tanto, la fuerza del cilindro.",
          })) + frlSizingNote,
    });

    // Saknas regulatorn är det inte en formuleringsfråga utan en lucka i
    // lösningen: presskraften går då inte att begränsa. Strypbackventilerna
    // nedan reglerar HASTIGHET, inte statisk kraft.
    if (!harRegulator) {
      const regMatch = products.find(p => klassaLuftberedning(p.name ?? "") === "endast_regulator");
      rows.push({
        sku: regMatch?.sku ?? "SPECIFY", quantity: 1,
        kind: "frl",
        role: pick(locale, { sv: "Tryckregulator med manometer", en: "Pressure regulator with gauge", de: "Druckregler mit Manometer", es: "Regulador de presión con manómetro" }),
        reason: pick(locale, {
          sv: "OBLIGATORISK — luftberedningen ovan filtrerar men reglerar inget tryck. Cylinderkraften följer trycket, så utan regulator går presskraften inte att begränsa. Strypbackventiler reglerar hastighet, inte statisk kraft.",
          en: "MANDATORY — the air preparation above filters but regulates no pressure. Cylinder force follows pressure, so without a regulator the press force cannot be limited. Flow-control valves regulate speed, not static force.",
          de: "ZWINGEND ERFORDERLICH — die Luftaufbereitung oben filtert, regelt aber keinen Druck. Die Zylinderkraft folgt dem Druck, ohne Regler lässt sich die Presskraft nicht begrenzen. Drosselrückschlagventile regeln die Geschwindigkeit, nicht die statische Kraft.",
          es: "OBLIGATORIO — el tratamiento de aire anterior filtra pero no regula presión. La fuerza del cilindro sigue a la presión, así que sin regulador no se puede limitar la fuerza de prensado. Las válvulas reguladoras de caudal regulan la velocidad, no la fuerza estática.",
        }),
      });
    }
  }

  // ── 6. Shock absorbers (high speed ≥1000 mm/s) ───────────────────
  // En cylinder bromsas av sin dämpning och av stötdämpare: vid över 1 m/s är
  // de ett krav. En servoaxel bromsas av drivsteget; ändstopp och stötdämpare
  // är där ett skydd vid fel, ingen del av rörelsen (Geminis punkt 4,
  // 2026-10-11: "OBLIGATORISK … skador på cylinderände" stod på en servoaxel).
  if (isHighSpeed && isElectric) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⚠️ Rekommenderas: ändstopp som skydd", en: "⚠️ Recommended: end stops as protection", de: "⚠️ Empfohlen: Endanschläge als Schutz", es: "⚠️ Recomendado: topes finales como protección" }),
      reason: pick(locale, {
        sv: "Servot bromsar axeln vid varje stopp. Mekaniska ändstopp eller stötdämpare rekommenderas som skydd vid ett styrfel eller nödstopp, dimensionerade för lastens massa och fart. Kontrollera också att drivsteget hinner bromsa inom axelns slaglängd.",
        en: "The servo brakes the axis at every stop. Mechanical end stops or shock absorbers are recommended as protection against a control fault or emergency stop, sized for the load's mass and speed. Also check that the drive can stop within the axis stroke.",
        de: "Der Servo bremst die Achse bei jedem Halt. Mechanische Endanschläge oder Stoßdämpfer werden als Schutz bei Steuerungsfehlern oder Not-Halt empfohlen, ausgelegt auf Masse und Geschwindigkeit der Last. Außerdem prüfen, dass der Antrieb innerhalb des Achshubs anhalten kann.",
        es: "El servo frena el eje en cada parada. Se recomiendan topes finales mecánicos o amortiguadores como protección ante un fallo de control o una parada de emergencia, dimensionados para la masa y la velocidad de la carga. Compruebe también que el accionamiento puede frenar dentro de la carrera del eje.",
      }),
    });
  } else if (isHighSpeed && !primarArGriporgan) {
    const saMatch = findCatalogProductByType("shock-absorber", products);
    rows.push({
      sku: saMatch?.sku ?? "SPECIFY", quantity: 2 * uc,
      kind: "shock_absorber",
      role: pick(locale, { sv: "Hydraulisk stötdämpare", en: "Hydraulic shock absorber", de: "Hydraulischer Stoßdämpfer", es: "Amortiguador hidráulico" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK vid slaghastighet >1 m/s — förhindrar skador på cylinderände och maskinkonstruktion. Välj justerbar hydraulisk stötdämpare dimensionerad för cylinderkraft och massa.",
        en: "MANDATORY at stroke speed >1 m/s — prevents end-stop damage to cylinder and machine frame. Select adjustable hydraulic shock absorber sized for cylinder force and mass.",
        de: "ZWINGEND ERFORDERLICH bei einer Hubgeschwindigkeit >1 m/s — verhindert Endlagenschäden am Zylinder und am Maschinenrahmen. Einstellbaren hydraulischen Stoßdämpfer wählen, dimensioniert für Zylinderkraft und Masse.",
        es: "OBLIGATORIO a velocidad de carrera >1 m/s — evita daños en el tope final del cilindro y en la estructura de la máquina. Seleccione un amortiguador hidráulico ajustable dimensionado para la fuerza y la masa del cilindro.",
      }),
    });
  }

  // ── 6b. Elaxelns noggrannhet och last (följdfrågorna 2026-10-11) ─────────
  // Absolut noggrannhet över hela slaget med kuggrem: remmen töjer sig, så
  // läget behöver mätas på vagnen. En utskjutande last belastar styrningen
  // med ett moment som katalogen inte anger per storlek.
  if (isElectric && ctx.absolutNoggrannhet && ctx.precisionMm > 0 && ctx.precisionMm <= 0.2 &&
      isBeltDrivenProduct({ sku: primarySku, name: "", category: "", brand: "", key_specs: ctx.primarySpecs ?? {} })) {
    rows.push({
      sku: "SPECIFY", quantity: uc,
      kind: "sensor",
      role: pick(locale, { sv: "Linjärt mätsystem (sluten loop)", en: "Linear measuring system (closed loop)", de: "Lineares Messsystem (geschlossener Regelkreis)", es: "Sistema de medición lineal (lazo cerrado)" }),
      reason: pick(locale, {
        sv: `Absolut noggrannhet ±${String(ctx.precisionMm).replace(".", ",")} mm över hela slaget: en kuggrem töjer sig med lasten, så läget mäts med en linjärgivare på vagnen som drivsteget reglerar mot. Alternativet är en kulskruvsaxel med lägre fart.`,
        en: `Absolute accuracy ±${ctx.precisionMm} mm over the whole stroke: a toothed belt stretches under load, so the position is measured with a linear encoder on the carriage that the drive controls against. The alternative is a ball screw axis at lower speed.`,
        de: `Absolute Genauigkeit ±${String(ctx.precisionMm).replace(".", ",")} mm über den gesamten Hub: Ein Zahnriemen dehnt sich unter Last, daher wird die Position mit einem Linearmessgeber am Schlitten gemessen, auf den der Antrieb regelt. Die Alternative ist eine Spindelachse mit geringerer Geschwindigkeit.`,
        es: `Precisión absoluta ±${String(ctx.precisionMm).replace(".", ",")} mm en toda la carrera: una correa dentada se estira con la carga, por lo que la posición se mide con un encóder lineal en el carro contra el que regula el accionamiento. La alternativa es un eje de husillo a menor velocidad.`,
      }),
    });
  }
  if (isElectric && ctx.utskjutandeLast) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⚠️ Utskjutande last: kontrollera momentet", en: "⚠️ Overhanging load: check the moment", de: "⚠️ Auskragende Last: Moment prüfen", es: "⚠️ Carga en voladizo: compruebe el momento" }),
      reason: pick(locale, {
        sv: "Lasten sticker ut från vagnen och belastar axelns styrning med ett moment (massa × avstånd till tyngdpunkten). Jämför med vagnens tillåtna moment i axelns datablad och välj en större storlek om det inte räcker.",
        en: "The load overhangs the carriage and loads the axis guide with a moment (mass × distance to the centre of gravity). Compare with the carriage's permissible moments in the axis datasheet and choose a larger size if it is not enough.",
        de: "Die Last kragt über den Schlitten aus und belastet die Achsführung mit einem Moment (Masse × Abstand zum Schwerpunkt). Mit den zulässigen Momenten des Schlittens im Datenblatt vergleichen und bei Bedarf eine größere Baugröße wählen.",
        es: "La carga sobresale del carro y somete la guía del eje a un momento (masa × distancia al centro de gravedad). Compárelo con los momentos admisibles del carro en la hoja de datos del eje y elija un tamaño mayor si no basta.",
      }),
    });
  }

  // ── 7. End-position sensors (2 pcs, one per end) ─────────────────
  // Found 2026-08-21 (adversarial test): asking for an ATEX cylinder WITH
  // end-position sensors produced zero sensor row at all - isPneumatic is
  // false for isAtex/isAtexDust (by design, so the block below never fires),
  // and nothing else covers it, so a stated requirement just silently
  // vanished from the BOM. Standard 24V sensors are exactly what the ATEX
  // section's own final warning row already says is forbidden, and the
  // catalog has no ATEX-rated sensor to substitute (checked - none of the
  // "sensor" rows carry any Ex-relevant certification data), so SPECIFY is
  // the honest answer, same pattern as the other ATEX-only rows below.
  if (isEndPosDetect && (isAtex || isAtexDust)) {
    rows.push({
      sku: "SPECIFY", quantity: 2 * uc,
      kind: "sensor",
      role: pick(locale, { sv: "ATEX-ändlägesgivare (zon-certifierad)", en: "ATEX end-position sensor (zone-certified)", de: "ATEX-Endlagensensor (zonzertifiziert)", es: "Sensor de fin de carrera ATEX (certificado para la zona)" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK — 2 st ATEX/IECEx-certifierade lägesgivare (en per ändläge) krävs för PLC-feedback. Standard 24V-givare är EJ tillåtna i zonen; vi har ingen zon-certifierad givare i lager, begär offert.",
        en: "MANDATORY — 2 ATEX/IECEx-certified position sensors (one per end position) required for PLC feedback. Standard 24 V sensors are NOT permitted in the zone; we don't stock a zone-certified sensor, request a quote.",
        de: "ZWINGEND ERFORDERLICH — 2 ATEX/IECEx-zertifizierte Positionssensoren (einer je Endlage) für die SPS-Rückmeldung erforderlich. Standard-24-V-Sensoren sind in der Zone NICHT zulässig; wir führen keinen zonenzertifizierten Sensor, bitte Angebot anfordern.",
        es: "OBLIGATORIO — se requieren 2 sensores de posición certificados ATEX/IECEx (uno por posición final) para la retroalimentación al PLC. Los sensores estándar de 24 V NO están permitidos en la zona; no tenemos en stock un sensor certificado para la zona, solicite una oferta.",
      }),
    });
  } else if (isEndPosDetect && isPneumatic && !vakuumUtanLyft) {
    // Found 2026-08-21 (adversarial test): this used plain `products` — the
    // catalog has both T-slot AND C-slot sensors (e.g. SMC-D-A72H is C-slot,
    // SMC-D-A73/D-A93 are T-slot; Festo's SIES/SIET/SMT lines are all T-slot)
    // and neither groove type is universal across brands. A real test with an
    // SMC-CQ2 primary actuator got FE-SIES-8M — a Festo sensor — recommended,
    // with zero brand or groove-type check at all. There's no groove-type spec
    // on the cylinder to match exactly, so brand is the strongest signal we
    // have: manufacturers design their sensor lines for their own cylinders'
    // grooves, so a same-brand pairing is far more likely to physically fit
    // than a cross-brand one. brandSorted already exists (same pattern used
    // for servo-motor/servo-drive above) — just wasn't being used here.
    // Givaren ska passa cylinderns spår och en PLC-ingång på 24 V DC (givare.ts):
    // den första av samma fabrikat var för en SMC CP96 en 200 V AC-givare ur
    // A7-serien, som inte passar CP96.
    const cylinderText = `${ctx.primaryName ?? ""} ${primarySku}`;
    const sensorMatch = valjAndlagesgivare(brandSorted, cylinderText);
    const givarlista = passandeGivare(cylinderText);
    rows.push({
      sku: sensorMatch?.sku ?? "SPECIFY", quantity: 2 * uc,
      kind: "sensor",
      role: pick(locale, { sv: "Ändlägesgivare (hemläge + utsträckt läge)", en: "End-position sensor (home + extended)", de: "Endlagensensor (Grundstellung + ausgefahren)", es: "Sensor de fin de carrera (posición inicial + extendida)" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK — 2 st magnetgivare (en per ändläge) krävs för PLC-feedback. Välj givare som passar cylinderns givarspår (T-spår eller C-spår, beroende på fabrikat) samt styrsystem (24 V DC NPN/PNP).",
        en: "MANDATORY — 2 magnetic sensors (one per end position) required for PLC feedback. Select a sensor matching the cylinder's sensor groove (T-slot or C-slot, depending on brand) and control voltage (24 V DC NPN/PNP).",
        de: "ZWINGEND ERFORDERLICH — 2 Magnetsensoren (einer je Endlage) für die SPS-Rückmeldung erforderlich. Sensor passend zur Sensornut des Zylinders (T-Nut oder C-Nut, je nach Hersteller) und zur Steuerspannung wählen (24 V DC NPN/PNP).",
        es: "OBLIGATORIO — se requieren 2 sensores magnéticos (uno por posición final) para la retroalimentación al PLC. Seleccione un sensor compatible con la ranura del cilindro (ranura en T o en C, según el fabricante) y la tensión de control (24 V CC NPN/PNP).",
      }) + (isWashdown && isSpolmiljo
        // Found 2026-08-21: the catalog does not currently stock an IP69K-rated
        // cylinder position sensor at all (checked every "sensor" row's
        // ip_rating - none reach it), so a washdown/food-grade job always gets
        // a standard-rated sensor here with no better option to substitute.
        // Rather than presenting that pick as an unqualified "MANDATORY" match
        // the way every other row does, say so plainly.
        ? pick(locale, {
            sv: " ⚠️ Vi har ingen IP69K-klassad ändlägesgivare i lager — vald givare kan behöva bytas mot en washdown-tålig variant, begär offert.",
            en: " ⚠️ We don't stock an IP69K-rated end-position sensor — the selected one may need swapping for a washdown-rated variant, request a quote.",
            de: " ⚠️ Wir führen keinen IP69K-klassifizierten Endlagensensor — der ausgewählte Sensor muss ggf. gegen eine waschdown-taugliche Variante ausgetauscht werden, bitte Angebot anfordern.",
            es: " ⚠️ No tenemos en stock un sensor de fin de carrera con clasificación IP69K — puede que el seleccionado deba sustituirse por una variante apta para washdown, solicite una oferta.",
          })
        : "") + (givarlista ? pick(locale, {
          sv: ` Passande givare enligt tillverkaren: ${givarlista.namn} (${givarlista.kalla}).`,
          en: ` Applicable sensors per the manufacturer: ${givarlista.namn} (${givarlista.kalla}).`,
          de: ` Passende Sensoren laut Hersteller: ${givarlista.namn} (${givarlista.kalla}).`,
          es: ` Sensores compatibles según el fabricante: ${givarlista.namn} (${givarlista.kalla}).`,
        }) : ""),
    });
  }

  // ── 8. Push-in fitting (all pneumatic) ───────────────────────────
  // Kopplingarna räknas per port. SMC CP96 i drift 2026-12-21: 4 st R1/8
  // "till cylinderns G-port" fast strypbackventilerna satt där med egen
  // Ø6-anslutning, och luftberedningens Rc1/4 saknade koppling. Ventilen tar
  // P, A och B (en ventilö A och B per plats), cylindern två -- utom när
  // strypbackventilen i porten har egen slanganslutning -- och
  // luftberedningens utgång en i sin egen gänga.
  let huvudKoppling: BomRow | null = null;
  let luftTillHuvud = 0;
  const delade = new Set<BomRow>();
  if (isPneumatic) {
    // Vald i 4b (samma villkor, isPneumatic). Ingen reserv till typens
    // första träff: den kan vara en ljuddämpare som ligger i kategorin.
    const fittingMatch = kopplingVal;
    if (fittingMatch) {
      const strypHarSlang = slangOdAv(strypVal) !== null;
      const ventilsidan = (valveTerminal ? 2 : 3) * uc;
      const cylindersidan = strypHarSlang ? 0 : 2 * uc;
      const ventilText = valveTerminal
        ? pick(locale, {
            sv: `${ventilsidan} st i ventilöns arbetsportar (A och B per ventilplats)`,
            en: `${ventilsidan} in the valve terminal's working ports (A and B per valve position)`,
            de: `${ventilsidan} in den Arbeitsanschlüssen der Ventilinsel (A und B je Ventilplatz)`,
            es: `${ventilsidan} en los puertos de trabajo de la terminal de válvulas (A y B por posición)`,
          })
        : pick(locale, {
            sv: `${ventilsidan} st i ventilens portar (P, A och B)`,
            en: `${ventilsidan} in the valve ports (P, A and B)`,
            de: `${ventilsidan} in den Ventilanschlüssen (P, A und B)`,
            es: `${ventilsidan} en los puertos de la válvula (P, A y B)`,
          });
      const cylText = strypHarSlang
        ? pick(locale, {
            sv: "Cylinderns portar tas av strypbackventilerna, som har egen slanganslutning.",
            en: "The cylinder ports take the flow-control valves, which have their own tube connection.",
            de: "Die Zylinderanschlüsse nehmen die Drosselrückschlagventile auf, die einen eigenen Schlauchanschluss haben.",
            es: "Los puertos del cilindro llevan los reguladores de caudal, que tienen su propia conexión de tubo.",
          })
        : pick(locale, {
            sv: `${cylindersidan} st i cylinderns portar.`,
            en: `${cylindersidan} in the cylinder ports.`,
            de: `${cylindersidan} in den Zylinderanschlüssen.`,
            es: `${cylindersidan} en los puertos del cilindro.`,
          });
      huvudKoppling = {
        sku: fittingMatch.sku, quantity: vakuumUtanLyft ? 4 * uc : ventilsidan + cylindersidan,
        kind: "fitting",
        role: pick(locale, { sv: "Snabbkoppling (push-in fitting)", en: "Push-in fitting", de: "Steckverschraubung (Push-in-Fitting)", es: "Racor instantáneo (push-in)" }),
        reason: (vakuumUtanLyft
          ? pick(locale, {
              sv: "Ansluter ventil och utrustning till luftslang — välj diameter (6/8/10 mm) efter slangen.",
              en: "Connects valve and equipment to air tubing — select diameter (6/8/10 mm) to match the tube.",
              de: "Verbindet Ventil und Geräte mit dem Luftschlauch — Durchmesser (6/8/10 mm) passend zum Schlauch wählen.",
              es: "Conecta la válvula y el equipo al tubo de aire — seleccione el diámetro (6/8/10 mm) según el tubo.",
            })
          : pick(locale, {
              sv: `Ansluter luftslangen: ${ventilText}. ${cylText}`,
              en: `Connects the air tubing: ${ventilText}. ${cylText}`,
              de: `Verbindet den Luftschlauch: ${ventilText}. ${cylText}`,
              es: `Conecta el tubo de aire: ${ventilText}. ${cylText}`,
            })) + portNot(fittingMatch, { ganga: tillbehorsPort }, locale),
      };
      rows.push(huvudKoppling);

      // Luftberedningens utgång: en koppling, delad av hela systemet.
      const luftGanga = vakuumUtanLyft ? null : gangaAv(luftVal);
      if (luftGanga) {
        if (gangstorlek(luftGanga) === gangstorlek(gangaAv(fittingMatch))) {
          luftTillHuvud = 1;
          huvudKoppling.quantity += luftTillHuvud;
          huvudKoppling.reason += pick(locale, {
            sv: " Plus en i luftberedningens utgång.",
            en: " Plus one in the air preparation unit's outlet.",
            de: " Plus eine im Ausgang der Wartungseinheit.",
            es: " Más uno en la salida de la unidad de tratamiento de aire.",
          });
        } else {
          const luftOnskat = { ganga: luftGanga, od: slangOd };
          const kand = basta(kopplingsPoolVal, luftOnskat);
          const passar = !!kand && gangstorlek(gangaAv(kand)) === gangstorlek(luftGanga) &&
            (slangOd === null || slangOdAv(kand) === slangOd);
          if (kand && passar) {
            const rad: BomRow = {
              sku: kand.sku, quantity: 1,
              kind: "fitting",
              role: pick(locale, { sv: "Snabbkoppling vid luftberedningen", en: "Push-in fitting at the air preparation unit", de: "Steckverschraubung an der Wartungseinheit", es: "Racor instantáneo en la unidad de tratamiento de aire" }),
              reason: pick(locale, {
                sv: `Ansluter luftberedningens utgång (${luftGanga}) till slangen mot ventilen.`,
                en: `Connects the air preparation unit's outlet (${luftGanga}) to the tube towards the valve.`,
                de: `Verbindet den Ausgang der Wartungseinheit (${luftGanga}) mit dem Schlauch zum Ventil.`,
                es: `Conecta la salida de la unidad de tratamiento de aire (${luftGanga}) con el tubo hacia la válvula.`,
              }) + portNot(kand, luftOnskat, locale),
            };
            delade.add(rad);
            rows.push(rad);
          } else {
            huvudKoppling.reason += pick(locale, {
              sv: ` Luftberedningens utgång är ${luftGanga}: välj en koppling i den storleken.`,
              en: ` The air preparation unit's outlet is ${luftGanga}: choose a fitting in that size.`,
              de: ` Der Ausgang der Wartungseinheit ist ${luftGanga}: eine Verschraubung in dieser Größe wählen.`,
              es: ` La salida de la unidad de tratamiento de aire es ${luftGanga}: elija un racor de ese tamaño.`,
            });
          }
        }
      }
    }
  }

  // ── 8b. Tubing (all pneumatic) ───────────────────────────────────
  if (isPneumatic) {
    const tubeMatch = slangOd
      ? basta(kandidaterAvTyp("tubing", products), { od: slangOd })
      : findCatalogProductByType("tubing", products);
    if (tubeMatch) {
      // quantity stays 1 regardless of uc -- it's a "per metre" placeholder
      // even for a single station (the real length is installation-specific
      // and unknown here), so scaling the row count wouldn't map onto an
      // actual metre figure. Total length scaling with station count is
      // called out in the note instead.
      const tubeNote = uc > 1 ? pick(locale, {
        sv: ` Total längd skalar med antal stationer (${uc} st) och layout.`,
        en: ` Total length scales with station count (${uc}) and layout.`,
        de: ` Die Gesamtlänge skaliert mit der Stationsanzahl (${uc}) und dem Layout.`,
        es: ` La longitud total escala con el número de estaciones (${uc}) y el diseño.`,
      }) : "";
      // En rulle är ingen metervara: "PAN-V0 … 50m" stod som "(per meter)"
      // med antal 1 (genomgången 2026-11-12).
      const rulleM = `${tubeMatch.name} ${tubeMatch.sku}`.match(/(?<![\d.,])(\d{2,3})\s*m\b(?![\w/])/i)?.[1];
      rows.push({
        sku: tubeMatch.sku, quantity: 1,
        kind: "tubing",
        role: rulleM
          ? pick(locale, { sv: `Tryckluftsslang (rulle ${rulleM} m)`, en: `Pneumatic tubing (${rulleM} m reel)`, de: `Druckluftschlauch (Rolle ${rulleM} m)`, es: `Tubo neumático (rollo de ${rulleM} m)` })
          : pick(locale, { sv: "Tryckluftsslang (per meter)", en: "Pneumatic tubing (per metre)", de: "Druckluftschlauch (pro Meter)", es: "Tubo neumático (por metro)" }),
        reason: pick(locale, {
          sv: `Förbinder ventil, FRL och cylinder — välj ytterdiameter (6/8/10 mm) och längd efter installationen.${rulleM ? ` Artikeln är en rulle på ${rulleM} m.` : " Anges per meter."}`,
          en: `Connects valve, FRL and cylinder — select outer diameter (6/8/10 mm) and length per the installation.${rulleM ? ` The article is a ${rulleM} m reel.` : " Sold per metre."}`,
          de: `Verbindet Ventil, FRL-Einheit und Zylinder — Außendurchmesser (6/8/10 mm) und Länge passend zur Installation wählen.${rulleM ? ` Der Artikel ist eine Rolle mit ${rulleM} m.` : " Wird pro Meter angegeben."}`,
          es: `Conecta la válvula, la unidad FRL y el cilindro — seleccione el diámetro exterior (6/8/10 mm) y la longitud según la instalación.${rulleM ? ` El artículo es un rollo de ${rulleM} m.` : " Se indica por metro."}`,
        }) + tubeNote + portNot(tubeMatch, { od: slangOd }, locale),
      });
    }
  }

  // ── 9. Motor cable (electric) ─────────────────────────────────────
  if (isElectric) {
    const cableMatch = findCatalogProductByType("cable", products);
    if (cableMatch) {
      rows.push({
        sku: cableMatch.sku, quantity: uc * elAxlar,
        kind: "cable",
        role: pick(locale, { sv: "Motorkabel", en: "Motor cable", de: "Motorkabel", es: "Cable de motor" }),
        reason: pick(locale, {
          sv: "Anslutningskabel till drivenheten — välj längd och kontakttyp kompatibel med vald motor och drivare.",
          en: "Connection cable to the drive — select length and connector type compatible with the chosen motor and drive.",
          de: "Anschlusskabel zum Antrieb — Länge und Steckertyp passend zum gewählten Motor und Antrieb wählen.",
          es: "Cable de conexión al accionamiento — seleccione la longitud y el tipo de conector compatibles con el motor y el accionamiento elegidos.",
        }),
      });
    }
  }

  // ── 10. Mounting (when requested) — must MATCH the primary's bore ─────────
  // A mounting whose bore differs from the cylinder physically does not fit. We
  // only emit a real SKU when its bore equals the primary's; otherwise SPECIFY
  // with the required Ø called out (recommend, never force a mismatched part).
  // Inte för ett griporgan: "monteringsstation" är ingen begäran om ett
  // cylinderfäste, och fästet ska passa en borrning griporganet inte har.
  if ((isMounting || isArticulated) && !primarArGriporgan) {
    const pBore = primarBorrning(ctx);
    const boreTxt = pBore > 0 ? `Ø${pBore}` : pick(locale, { sv: "cylinderns borrning", en: "the cylinder's bore", de: "die Zylinderbohrung", es: "el diámetro del cilindro" });
    const mounts = products.filter(p =>
      p.category === "mounting" ||
      /fotfäste|foot.?mount|flansfäste|flänsfäste|flange|monteringsfäste|bracket|trunnion|svängfläns|gaffel|clevis|swivel|ledlager/i.test(`${p.name} ${p.sku}`));
    const mountBore = (p: CatalogProduct) =>
      firstNumAbs(p.key_specs?.bore_mm) || firstNumAbs(p.name.match(/Ø\s?(\d+)/)?.[1]);
    const boreOk = (p: CatalogProduct) => pBore > 0 && mountBore(p) === pBore;

    if (isArticulated) {
      // Angled push: rear pivot + rod clevis, both bore-matched.
      const swivel = mounts.find(p => boreOk(p) && /svängfläns|swivel|pivå|trunnion|ledlager/i.test(p.name));
      const clevis = mounts.find(p => boreOk(p) && /gaffel|clevis/i.test(p.name));
      rows.push({
        sku: swivel?.sku ?? "SPECIFY", quantity: uc,
        kind: "mount",
        role: pick(locale, { sv: "Svängfläns/ledlager (bakgavel)", en: "Rear swivel/pivot flange", de: "Schwenkflansch/Gelenklager (Hinterseite)", es: "Brida giratoria/rótula (parte trasera)" }),
        reason: swivel
          ? pick(locale, {
              sv: `${swivel.name} — matchar cylinderns borrning (${boreTxt}). Tillåter cylindern att vinkla sig under slaget; ISO 15552-fäste.`,
              en: `${swivel.name} — matches the cylinder bore (${boreTxt}). Lets the cylinder pivot during the stroke; ISO 15552 mount.`,
              de: `${swivel.name} — passt zur Zylinderbohrung (${boreTxt}). Ermöglicht dem Zylinder, sich während des Hubs zu neigen; ISO-15552-Befestigung.`,
              es: `${swivel.name} — coincide con el diámetro del cilindro (${boreTxt}). Permite que el cilindro se incline durante la carrera; fijación ISO 15552.`,
            })
          : pick(locale, {
              sv: `Ange svängfläns/ledlager i ${boreTxt} — vi saknar ${boreTxt}-varianten i lager; fästet MÅSTE matcha cylinderns borrning.`,
              en: `Specify a rear swivel/pivot flange in ${boreTxt} — no ${boreTxt} variant in stock; the mount MUST match the cylinder bore.`,
              de: `Schwenkflansch/Gelenklager in ${boreTxt} angeben — die ${boreTxt}-Variante ist nicht auf Lager; die Befestigung MUSS zur Zylinderbohrung passen.`,
              es: `Indique una brida giratoria/rótula en ${boreTxt} — no hay variante ${boreTxt} en stock; la fijación DEBE coincidir con el diámetro del cilindro.`,
            }),
      });
      rows.push({
        sku: clevis?.sku ?? "SPECIFY", quantity: uc,
        kind: "mount",
        role: pick(locale, { sv: "Gaffelfäste (kolvstångsände)", en: "Rod clevis (rod end)", de: "Gabelkopf (Kolbenstangenende)", es: "Horquilla (extremo del vástago)" }),
        reason: clevis
          ? pick(locale, {
              sv: `${clevis.name} — matchar kolvstångsgängan för ${boreTxt}-cylindern. Bildar ledad infästning tillsammans med svängflänsen.`,
              en: `${clevis.name} — matches the rod thread of the ${boreTxt} cylinder. Forms the articulated linkage together with the swivel flange.`,
              de: `${clevis.name} — passt zum Kolbenstangengewinde des ${boreTxt}-Zylinders. Bildet zusammen mit dem Schwenkflansch die gelenkige Verbindung.`,
              es: `${clevis.name} — coincide con la rosca del vástago del cilindro ${boreTxt}. Forma la unión articulada junto con la brida giratoria.`,
            })
          : pick(locale, {
              sv: `Ange gaffelfäste i ${boreTxt} — vi saknar ${boreTxt}-varianten i lager; gaffeln MÅSTE matcha kolvstångsgängan.`,
              en: `Specify a rod clevis in ${boreTxt} — no ${boreTxt} variant in stock; the clevis MUST match the rod thread.`,
              de: `Gabelkopf in ${boreTxt} angeben — die ${boreTxt}-Variante ist nicht auf Lager; der Gabelkopf MUSS zum Kolbenstangengewinde passen.`,
              es: `Indique una horquilla en ${boreTxt} — no hay variante ${boreTxt} en stock; la horquilla DEBE coincidir con la rosca del vástago.`,
            }),
      });
    } else {
      // A foot/flange request must never fall back to a different mounting TYPE —
      // a bore-matched rod clevis is still the wrong part (conveyor-stopper test
      // emitted HNC-40 gaffelkoppling as "fotfäste"). Only foot/flange-style mounts
      // qualify; if the bore variant is missing, SPECIFY (with the Ø called out).
      const footish = mounts.filter(p => !/gaffel|clevis|svängfläns|swivel|pivå|trunnion|ledlager/i.test(p.name));
      const mount = footish.find(p => boreOk(p) && /fotfäste|foot/i.test(p.name)) ?? footish.find(boreOk) ?? null;
      rows.push({
        sku: mount?.sku ?? "SPECIFY", quantity: uc,
        kind: "mount",
        role: pick(locale, { sv: "Monteringsfäste (fotfäste/flänsfäste)", en: "Mounting bracket (foot/flange mount)", de: "Befestigungswinkel (Fuß-/Flanschbefestigung)", es: "Soporte de montaje (pie/brida)" }),
        reason: mount
          ? pick(locale, {
              sv: `${mount.name} — matchar cylinderns borrning (${boreTxt}). Kontrollera hålavstånd mot ritning.`,
              en: `${mount.name} — matches the cylinder bore (${boreTxt}). Verify hole pattern against drawing.`,
              de: `${mount.name} — passt zur Zylinderbohrung (${boreTxt}). Lochbild anhand der Zeichnung prüfen.`,
              es: `${mount.name} — coincide con el diámetro del cilindro (${boreTxt}). Verifique el patrón de orificios según el plano.`,
            })
          : pick(locale, {
              sv: `Ange fotfäste/flänsfäste i ${boreTxt} — vi saknar ${boreTxt}-varianten i lager; fästet MÅSTE matcha cylinderns borrning och serie.`,
              en: `Specify a foot/flange mount in ${boreTxt} — no ${boreTxt} variant in stock; the mount MUST match the cylinder bore and series.`,
              de: `Fuß-/Flanschbefestigung in ${boreTxt} angeben — die ${boreTxt}-Variante ist nicht auf Lager; die Befestigung MUSS zu Bohrung und Serie des Zylinders passen.`,
              es: `Indique un soporte de pie/brida en ${boreTxt} — no hay variante ${boreTxt} en stock; el soporte DEBE coincidir con el diámetro y la serie del cilindro.`,
            }),
      });
    }
  }

  // ── 11. Multi-axis secondary actuators ───────────────────────────
  if (isMultiAxis && perAxisStrokes.length >= 2) {
    // Secondary = every axis EXCEPT the primary (longest-stroke) one — so the
    // primary axis is never also emitted as a secondary, and labels stay correct.
    const secondaryAxes = perAxisStrokes.filter((_, i) => i !== primaryAxisIdx);
    for (const ax of secondaryAxes) {
      const axLabel = ax.axis.toUpperCase();
      // P0: match a REAL catalog actuator for this axis instead of a placeholder.
      const axMatch = findAxisActuator(brandSorted, ax.stroke, isElectric, axelkrav(ax.axis));
      const axBorr = axMatch && !isElectric && axelkrav(ax.axis).kraftN ? axelnsBorrning(axMatch, axelkrav(ax.axis).kraftN!) : 0;
      const lyft = /^z$/i.test(ax.axis);
      const borrTxt = axBorr > 0 && arBorrningsspann(axMatch?.key_specs?.bore_mm) ? ` Beställ i Ø${axBorr} (minsta storlek som ${lyft ? "lyfter" : "flyttar"} lasten vid 6 bar).` : "";
      const borrTxtEn = axBorr > 0 && arBorrningsspann(axMatch?.key_specs?.bore_mm) ? ` Order it in Ø${axBorr} (the smallest size that ${lyft ? "lifts" : "moves"} the load at 6 bar).` : "";
      rows.push({
        sku: axMatch?.sku ?? "SPECIFY", quantity: uc,
        kind: "actuator",
        role: pick(locale, { sv: `Aktuator — ${axLabel}-axel`, en: `Actuator — ${axLabel}-axis`, de: `Aktuator — ${axLabel}-Achse`, es: `Actuador — eje ${axLabel}` }),
        reason: axMatch
          ? pick(locale, {
              sv: `${ax.stroke > 0 ? ax.stroke + " mm slag — " : ""}${axMatch.name} (${fabrikatsnamnAv(axMatch.brand ?? "")}). Samma drivtyp/spänning som primäraxeln; konfigurera slaglängd och fäste för ${axLabel}-axeln.${borrTxt}`,
              en: `${ax.stroke > 0 ? ax.stroke + " mm stroke — " : ""}${axMatch.name} (${fabrikatsnamnAv(axMatch.brand ?? "")}). Same drive type/voltage as the primary axis; configure stroke and mounting for the ${axLabel}-axis.${borrTxtEn}`,
              de: `${ax.stroke > 0 ? ax.stroke + " mm Hub — " : ""}${axMatch.name} (${fabrikatsnamnAv(axMatch.brand ?? "")}). Gleicher Antriebstyp/Spannung wie die Primärachse; Hub und Befestigung für die ${axLabel}-Achse konfigurieren.`,
              es: `${ax.stroke > 0 ? ax.stroke + " mm de carrera — " : ""}${axMatch.name} (${fabrikatsnamnAv(axMatch.brand ?? "")}). Mismo tipo de accionamiento/tensión que el eje primario; configure la carrera y el montaje para el eje ${axLabel}.`,
            })
          : pick(locale, {
              sv: `Ingen exakt katalogmatch för ${axLabel}-axeln (${ax.stroke > 0 ? ax.stroke + " mm" : "okänt slag"}) — begär offert så specar vi rätt ${isElectric ? "elektrisk axel" : "cylinder"} (gissa inte ihop en lösning).`,
              en: `No exact catalog match for the ${axLabel}-axis (${ax.stroke > 0 ? ax.stroke + " mm" : "unknown stroke"}) — request a quote and we'll spec the right ${isElectric ? "electric axis" : "cylinder"} (do not guess a solution).`,
              de: `Keine exakte Katalogübereinstimmung für die ${axLabel}-Achse (${ax.stroke > 0 ? ax.stroke + " mm" : "unbekannter Hub"}) — bitte Angebot anfordern, damit wir ${isElectric ? "die richtige elektrische Achse" : "den richtigen Zylinder"} spezifizieren (keine Lösung erraten).`,
              es: `No hay coincidencia exacta en el catálogo para el eje ${axLabel} (${ax.stroke > 0 ? ax.stroke + " mm" : "carrera desconocida"}) — solicite una oferta y especificaremos ${isElectric ? "el eje eléctrico" : "el cilindro"} correcto (no adivinar una solución).`,
            }),
      });
    }
  }

  // ── 8a. Ingen PLC ────────────────────────────────────────────────
  if (ctx.saknarPlc) {
    rows.push({
      sku: "SPECIFY", quantity: 1, kind: "warning",
      role: pick(locale, { sv: "⚠️ Styrning behövs", en: "⚠️ A control system is needed", de: "⚠️ Eine Steuerung wird benötigt", es: "⚠️ Se necesita un sistema de control" }),
      reason: pick(locale, {
        sv: "Du har ingen PLC. Något måste styra ventilerna i rätt ordning och läsa givarna: en liten PLC eller ett programmerbart relä räcker ofta. Vi föreslår styrningen i offerten -- se också Styrning & PLC.",
        en: "You have no PLC. Something must switch the valves in the right order and read the sensors: a small PLC or a programmable relay is often enough. We suggest the control in the quote -- see also Control & PLC.",
        de: "Sie haben keine SPS. Etwas muss die Ventile in der richtigen Reihenfolge schalten und die Sensoren lesen: eine kleine SPS oder ein Steuerrelais reicht oft. Wir schlagen die Steuerung im Angebot vor.",
        es: "No tiene PLC. Algo debe conmutar las válvulas en el orden correcto y leer los sensores: suele bastar un PLC pequeño o un relé programable. Proponemos el control en la oferta.",
      }),
    });
  }

  // ── 8b. Servoaxlar i en pneumatisk station ───────────────────────
  // Stycklistan väljer en drivtyp. Kundgranskningen 2026-11-13: "12 cylindrar
  // … 2 servoaxlar" gav bara cylindrar och tystnad om servona.
  if (ctx.blandadDrift && !isElectric) {
    rows.push({
      sku: "SPECIFY", quantity: 1, kind: "warning",
      role: pick(locale, { sv: "⚠️ Servoaxlarna ingår inte i den här stycklistan", en: "⚠️ The servo axes are not in this bill of materials", de: "⚠️ Die Servoachsen sind nicht in dieser Stückliste", es: "⚠️ Los ejes servo no están en esta lista de materiales" }),
      reason: pick(locale, {
        sv: "Stycklistan gäller cylindrarna. Servoaxlarna (axel, motor, drivsteg och kablar) väljs separat efter slag, last och hastighet -- beskriv dem som en egen axel eller begär offert.",
        en: "The bill of materials covers the cylinders. The servo axes (axis, motor, drive and cables) are chosen separately for stroke, load and speed -- describe them as a separate axis or request a quote.",
        de: "Die Stückliste umfasst die Zylinder. Die Servoachsen (Achse, Motor, Regler und Kabel) werden separat nach Hub, Last und Geschwindigkeit gewählt -- als eigene Achse beschreiben oder Angebot anfordern.",
        es: "La lista cubre los cilindros. Los ejes servo (eje, motor, accionamiento y cables) se eligen por separado según carrera, carga y velocidad: descríbalos como un eje aparte o solicite una oferta.",
      }),
    });
  }

  // ── 9. Washdown / food-grade IP69K warning ───────────────────────
  // IP69K bara vid spolning; korrosiv miljö och livsmedel får egna rader.
  if (isWashdown && !(isSpolmiljo || isFoodGrade)) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⚠️ Korrosiv miljö — korrosionsbeständigt material", en: "⚠️ Corrosive environment — corrosion-resistant materials", de: "⚠️ Korrosive Umgebung — korrosionsbeständiges Material", es: "⚠️ Entorno corrosivo — material resistente a la corrosión" }),
      reason: pick(locale, {
        sv: "Cylinder, ventil och givare i korrosionsbeständigt utförande: rostfritt stål (syrafast A4/316 vid saltvatten, syror eller kemikalier) och tätningar som tål mediet. Kontrollera tätningsmaterialet mot de ämnen som används.",
        en: "Cylinder, valve and sensor in corrosion-resistant versions: stainless steel (acid-proof A4/316 for salt water, acids or chemicals) and seals compatible with the medium. Check the seal material against the substances used.",
        de: "Zylinder, Ventil und Sensor in korrosionsbeständiger Ausführung: Edelstahl (säurebeständig A4/316 bei Salzwasser, Säuren oder Chemikalien) und medienbeständige Dichtungen. Dichtungswerkstoff gegen die verwendeten Stoffe prüfen.",
        es: "Cilindro, válvula y sensor en versión resistente a la corrosión: acero inoxidable (resistente a ácidos A4/316 con agua salada, ácidos o productos químicos) y juntas compatibles con el medio. Compruebe el material de las juntas frente a las sustancias utilizadas.",
      }),
    });
  }
  // Livsmedel utan spolning: hygien och fett är kraven. Kapslingsklassen beror
  // på rengöringen, som kunden inte beskrivit (2026-12-23).
  if (isWashdown && isFoodGrade && !isSpolmiljo) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⚠️ Livsmedelsmiljö — hygienisk utformning", en: "⚠️ Food environment — hygienic design", de: "⚠️ Lebensmittelumgebung — hygienische Ausführung", es: "⚠️ Entorno alimentario — diseño higiénico" }),
      reason: pick(locale, {
        sv: "Cylinder, ventil och givare i korrosionsbeständigt utförande med livsmedelsgodkänt fett (NSF H1) där de sitter i eller nära livsmedelszonen. Kapslingsklassen beror på rengöringen: högtrycksspolas maskinen behövs IP69K. Bestäm rengöringssättet före beställning.",
        en: "Cylinder, valve and sensor in corrosion-resistant versions with food-grade grease (NSF H1) where they sit in or near the food zone. The IP rating depends on the cleaning: if the machine is hosed down at high pressure, IP69K is needed. Settle the cleaning method before ordering.",
        de: "Zylinder, Ventil und Sensor in korrosionsbeständiger Ausführung mit lebensmitteltauglichem Fett (NSF H1), wenn sie in oder nahe der Lebensmittelzone sitzen. Die Schutzart hängt von der Reinigung ab: Bei Hochdruckreinigung ist IP69K nötig. Reinigungsverfahren vor der Bestellung festlegen.",
        es: "Cilindro, válvula y sensor en versión resistente a la corrosión con grasa alimentaria (NSF H1) si están en la zona de alimentos o cerca de ella. El grado IP depende de la limpieza: si la máquina se limpia a alta presión, se necesita IP69K. Defina el método de limpieza antes de hacer el pedido.",
      }),
    });
  }
  if (isWashdown && isSpolmiljo) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⚠️ Washdown IP69K — korrosionsbeständigt material", en: "⚠️ Washdown IP69K — corrosion-resistant materials", de: "⚠️ Washdown IP69K — korrosionsbeständiges Material", es: "⚠️ Washdown IP69K — material resistente a la corrosión" }),
      reason: pick(locale, {
        sv: "KRAV IP69K: Cylinder, ventil och givare måste ha IP69K-klassning och korrosionsbeständigt material (316L rostfritt stål eller ytbehandlad aluminium). Specificera variant -H1 (food-grade smörjning) vid livsmedelsproduktion.",
        en: "REQUIRED IP69K: Cylinder, valve and sensor must be IP69K-rated with corrosion-resistant materials (316L stainless or coated aluminium). Specify -H1 variant (food-grade lubrication) for food production.",
        de: "ANFORDERUNG IP69K: Zylinder, Ventil und Sensor müssen IP69K-klassifiziert sein und aus korrosionsbeständigem Material bestehen (316L Edelstahl oder beschichtetes Aluminium). Bei Lebensmittelproduktion die Variante -H1 (lebensmittelechte Schmierung) angeben.",
        es: "REQUISITO IP69K: el cilindro, la válvula y el sensor deben tener clasificación IP69K y material resistente a la corrosión (acero inoxidable 316L o aluminio recubierto). Especifique la variante -H1 (lubricación de grado alimenticio) para producción alimentaria.",
      }),
    });
  }

  // ── 10. High-temperature warning (>80°C) ─────────────────────────
  if (isHighTemp) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⚠️ Tätningsmaterial — hög temperatur >80°C", en: "⚠️ Sealing material — high temperature >80°C", de: "⚠️ Dichtungsmaterial — hohe Temperatur >80 °C", es: "⚠️ Material de sellado — alta temperatura >80 °C" }),
      reason: pick(locale, {
        sv: "KRAV: PTFE- eller FKM-tätningar obligatoriska vid >80°C — standard-NBR-tätningar degraderar och läcker. Beställ cylinder med high-temp tätningssats eller PTFE-variant.",
        en: "MANDATORY: PTFE or FKM seals required above 80°C — standard NBR seals degrade and leak. Order cylinder with high-temp seal kit or PTFE variant.",
        de: "ANFORDERUNG: PTFE- oder FKM-Dichtungen oberhalb von 80 °C zwingend erforderlich — Standard-NBR-Dichtungen verschleißen und lecken. Zylinder mit Hochtemperatur-Dichtungssatz oder PTFE-Variante bestellen.",
        es: "REQUISITO: juntas de PTFE o FKM obligatorias por encima de 80 °C — las juntas NBR estándar se degradan y presentan fugas. Pida el cilindro con kit de juntas de alta temperatura o variante PTFE.",
      }),
    });
  }

  // ── 10. SIL/functional-safety certified valve ─────────────────────
  if (isSilSafety) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      // Nivån skrivs bara ut när kunden angett den (2026-10-08). "Nödstopp" eller
      // "skyddsgrind" säger att det finns en säkerhetsfunktion, inte vilken nivå.
      // SMC VFS är en vanlig ventilserie och stod här som säkerhetsventil.
      role: sakerhetsniva
        ? pick(locale, { sv: `⚠️ Säkerhetsventil för ${sakerhetsniva}`, en: `⚠️ Safety valve for ${sakerhetsniva}`, de: `⚠️ Sicherheitsventil für ${sakerhetsniva}`, es: `⚠️ Válvula de seguridad para ${sakerhetsniva}` })
        : pick(locale, { sv: "⚠️ Säkerhetsfunktion — nivå enligt riskbedömningen", en: "⚠️ Safety function — level per the risk assessment", de: "⚠️ Sicherheitsfunktion — Niveau gemäß Risikobeurteilung", es: "⚠️ Función de seguridad — nivel según la evaluación de riesgos" }),
      reason: sakerhetsniva
        ? pick(locale, {
            sv: `Angivet krav ${sakerhetsniva} (ISO 13849 / IEC 62061): en säkerhetscertifierad ventil med redundant styrning och övervakning krävs. En standardventil räcker inte.`,
            en: `Stated requirement ${sakerhetsniva} (ISO 13849 / IEC 62061): a safety-certified valve with redundant control and monitoring is required. A standard valve is not sufficient.`,
            de: `Angegebene Anforderung ${sakerhetsniva} (ISO 13849 / IEC 62061): ein sicherheitszertifiziertes Ventil mit redundanter Ansteuerung und Überwachung ist erforderlich. Ein Standardventil reicht nicht aus.`,
            es: `Requisito indicado ${sakerhetsniva} (ISO 13849 / IEC 62061): se requiere una válvula certificada de seguridad con control redundante y supervisión. Una válvula estándar no es suficiente.`,
          })
        : pick(locale, {
            sv: "Beskrivningen nämner en säkerhetsfunktion (t.ex. nödstopp eller skyddsgrind). Vilken nivå som krävs — PL enligt ISO 13849 eller SIL enligt IEC 62061 — avgörs i maskinens riskbedömning. Från PL d krävs normalt en säkerhetsventil med redundans och övervakning; en standardventil räcker då inte.",
            en: "The description mentions a safety function (e.g. emergency stop or guard). The required level — PL per ISO 13849 or SIL per IEC 62061 — is set by the machine's risk assessment. From PL d a safety valve with redundancy and monitoring is normally required; a standard valve is then not sufficient.",
            de: "Die Beschreibung nennt eine Sicherheitsfunktion (z. B. Not-Halt oder Schutztür). Das erforderliche Niveau — PL nach ISO 13849 oder SIL nach IEC 62061 — ergibt sich aus der Risikobeurteilung der Maschine. Ab PL d ist in der Regel ein Sicherheitsventil mit Redundanz und Überwachung erforderlich; ein Standardventil reicht dann nicht aus.",
            es: "La descripción menciona una función de seguridad (p. ej. parada de emergencia o resguardo). El nivel requerido — PL según ISO 13849 o SIL según IEC 62061 — lo determina la evaluación de riesgos de la máquina. A partir de PL d normalmente se requiere una válvula de seguridad con redundancia y supervisión; entonces una válvula estándar no es suficiente.",
          }),
    });
  }

  // ── 11. Hydraulic / very-high-force out-of-scope warning ──────────
  if (isHydraulic || isVeryHighForce) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⚠️ Varning: utanför pneumatisk katalog", en: "⚠️ Warning: outside pneumatic catalog", de: "⚠️ Warnung: außerhalb des pneumatischen Katalogs", es: "⚠️ Aviso: fuera del catálogo neumático" }),
      reason: pick(locale, {
        sv: "UTANFÖR KATALOG: Hydrauliska cylindrar och kraft >5 kN hanteras ej av pneumatisk katalog. Kontakta hydraulikspecialist (Parker, Bosch Rexroth, Enerpac). Pneumatisk katalog täcker max ~2 kN vid 6 bar.",
        en: "OUT OF SCOPE: Hydraulic cylinders and force >5 kN are outside the pneumatic catalog. Contact hydraulic specialist (Parker, Bosch Rexroth, Enerpac). Pneumatic catalog covers max ~2 kN at 6 bar.",
        de: "AUSSERHALB DES KATALOGS: Hydraulikzylinder und Kräfte >5 kN werden vom pneumatischen Katalog nicht abgedeckt. Hydraulikspezialisten kontaktieren (Parker, Bosch Rexroth, Enerpac). Der pneumatische Katalog deckt max. ~2 kN bei 6 bar ab.",
        es: "FUERA DE CATÁLOGO: los cilindros hidráulicos y fuerzas >5 kN quedan fuera del catálogo neumático. Contacte con un especialista en hidráulica (Parker, Bosch Rexroth, Enerpac). El catálogo neumático cubre un máximo de ~2 kN a 6 bar.",
      }),
    });
  }

  // ── 11b. Battery dryroom (Cu/Zn/Ni ban) — deterministic, LLM-independent ──
  // Found 2026-08-28 (adversarial test): isBatteryDryroom only ever produced
  // guidance inside buildCustomSolutionOption (the options-flow's custom-
  // solution text) -- the bom flow had no deterministic row for it at all,
  // unlike every other safety hazard here (ATEX, washdown, vertical, SIL,
  // hydraulic), which the v40 architecture guarantees survive even when the
  // LLM is rate-limited. A dryroom BOM request that happened to hit a rate
  // limit got zero mention of the Cu/Zn/Ni material ban anywhere in the
  // response -- a real material-compatibility risk for battery manufacturing,
  // not a cosmetic gap.
  if (isBatteryDryroom) {
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⛔ Dryroom-krav: Cu/Zn/Ni-fritt", en: "⛔ Dryroom requirement: Cu/Zn/Ni-free", de: "⛔ Trockenraum-Anforderung: Cu/Zn/Ni-frei", es: "⛔ Requisito de sala seca: sin Cu/Zn/Ni" }),
      reason: pick(locale, {
        sv: "OBLIGATORISKT för torrumsmiljö (batteritillverkning): koppar (Cu), zink (Zn) och nickel (Ni) förbjudet i alla vätta/rörliga delar. Standardkulskruvar, zinkbelagda styrningar och de flesta fetter är EJ tillåtna. Begär materialdeklaration — SMC:s 25A-serie använder inte koppar och zink som huvudmaterial (nickelfrihet måste begäras särskilt).",
        en: "MANDATORY for dryroom environments (battery manufacturing): copper (Cu), zinc (Zn) and nickel (Ni) are forbidden in any wetted or moving part. Standard ball screws, zinc-coated guides and most greases are NOT allowed. Request a material declaration — SMC's 25A series does not use copper and zinc as main materials (nickel-free must be requested separately).",
        de: "ZWINGEND ERFORDERLICH für Trockenraumumgebungen (Batteriefertigung): Kupfer (Cu), Zink (Zn) und Nickel (Ni) sind in allen benetzten/beweglichen Teilen verboten. Standard-Kugelumlaufspindeln, zinkbeschichtete Führungen und die meisten Fette sind NICHT zulässig. Materialdeklaration anfordern — die SMC-Serie 25A verwendet Kupfer und Zink nicht als Hauptwerkstoffe (Nickelfreiheit gesondert anfragen).",
        es: "OBLIGATORIO para entornos de sala seca (fabricación de baterías): el cobre (Cu), el zinc (Zn) y el níquel (Ni) están prohibidos en cualquier pieza húmeda o móvil. Los husillos de bolas estándar, las guías con recubrimiento de zinc y la mayoría de las grasas NO están permitidos. Solicite una declaración de materiales — la serie SMC 25A no utiliza cobre ni zinc como materiales principales (la ausencia de níquel debe solicitarse aparte).",
      }),
    });
  }

  // ── 12. ATEX completeness: an ATEX pneumatic system still needs a control
  // valve and air prep — but they must be ATEX-certified, so they are emitted
  // as SPECIFY (catalog valves/FRL are NOT zone-rated). Without this an ATEX
  // query returned only the bare primary actuator. Skip if electric (electric
  // is forbidden in ATEX and handled elsewhere) or if no primary is pneumatic.
  if ((isAtex || isAtexDust) && !isElectric) {
    rows.push({
      sku: "SPECIFY", quantity: uc,
      kind: "valve",
      role: pick(locale, { sv: "ATEX-magnetventil (zon-certifierad)", en: "ATEX solenoid valve (zone-certified)", de: "ATEX-Magnetventil (zonzertifiziert)", es: "Electroválvula ATEX (certificada para la zona)" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK styrventil för ATEX-zon — använd ATEX/IECEx-certifierad ventil (t.ex. Festo VOFC/tryckluftsstyrd) eller montera standardventil UTANFÖR zonen och dra slang in. Standardkatalogventiler är EJ zon-godkända.",
        en: "MANDATORY control valve for ATEX zone — use an ATEX/IECEx-certified valve (e.g. Festo VOFC / air-piloted) or mount a standard valve OUTSIDE the zone with tubing in. Standard catalog valves are NOT zone-rated.",
        de: "ZWINGEND ERFORDERLICHES Steuerventil für die ATEX-Zone — ein ATEX/IECEx-zertifiziertes Ventil verwenden (z. B. Festo VOFC/luftpilotiert) oder ein Standardventil AUSSERHALB der Zone montieren und die Leitung hineinführen. Standard-Katalogventile sind NICHT zonenzertifiziert.",
        es: "Válvula de control OBLIGATORIA para zona ATEX — utilice una válvula certificada ATEX/IECEx (p. ej. Festo VOFC/pilotada por aire) o monte una válvula estándar FUERA de la zona con el tubo hacia el interior. Las válvulas estándar del catálogo NO están certificadas para la zona.",
      }),
    });
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "frl",
      role: pick(locale, { sv: "ATEX-luftberedning (FRL utanför zon)", en: "ATEX air preparation (FRL outside zone)", de: "ATEX-Luftaufbereitung (FRL außerhalb der Zone)", es: "Tratamiento de aire ATEX (FRL fuera de la zona)" }),
      reason: pick(locale, {
        sv: "OBLIGATORISK luftberedning — placera FRL-enheten utanför den klassade zonen. Använd antistatisk slang och jordning av cylinder/rör per EN 80079-36.",
        en: "MANDATORY air preparation — locate the FRL outside the classified zone. Use antistatic tubing and ground the cylinder/piping per EN 80079-36.",
        de: "ZWINGEND ERFORDERLICHE Luftaufbereitung — die FRL-Einheit außerhalb der klassifizierten Zone platzieren. Antistatische Schläuche verwenden und Zylinder/Rohrleitung gemäß EN 80079-36 erden.",
        es: "Tratamiento de aire OBLIGATORIO — coloque la unidad FRL fuera de la zona clasificada. Utilice tubos antiestáticos y conecte a tierra el cilindro/tubería según EN 80079-36.",
      }),
    });
    // Vertical ATEX still needs an anti-drop device. It can't be electric (forbidden
    // in the zone) and the standard check-valve row is gated on isPneumatic (which
    // excludes ATEX), so add an explicit ATEX-rated load-holding row here.
    if (isVerticalLoad && lyftetIngar) {
      rows.push({
        sku: "SPECIFY", quantity: uc,
        kind: "rod_lock",
        role: pick(locale, { sv: "ATEX-fallspärr (pilotbackventil / mekanisk stångbroms)", en: "ATEX anti-drop (pilot check valve / mechanical rod lock)", de: "ATEX-Fallsicherung (pilotgesteuertes Rückschlagventil / mechanische Kolbenstangenbremse)", es: "Antirretorno ATEX (válvula antirretorno pilotada / bloqueo mecánico de vástago)" }),
        reason: pick(locale, {
          sv: "OBLIGATORISK vid vertikal last i ATEX-zon — förhindrar lastfall vid lufttrycksförlust. Använd ATEX/IECEx-klassad pilotmanövrerad backslagsventil eller mekanisk stångbroms. Elektrisk bromsmotor är EJ tillåten i zonen.",
          en: "MANDATORY for vertical load in an ATEX zone — prevents load drop on air loss. Use an ATEX/IECEx-rated pilot-operated check valve or mechanical rod lock. An electric brake motor is NOT permitted in the zone.",
          de: "ZWINGEND ERFORDERLICH bei vertikaler Last in der ATEX-Zone — verhindert ein Absinken der Last bei Luftverlust. ATEX/IECEx-zertifiziertes pilotgesteuertes Rückschlagventil oder mechanische Kolbenstangenbremse verwenden. Ein elektrischer Bremsmotor ist in der Zone NICHT zulässig.",
          es: "OBLIGATORIO para carga vertical en zona ATEX — evita la caída de la carga ante pérdida de aire. Utilice una válvula antirretorno pilotada certificada ATEX/IECEx o un bloqueo mecánico de vástago. Un motor con freno eléctrico NO está permitido en la zona.",
        }),
      });
    }
    rows.push({
      sku: "SPECIFY", quantity: 1,
      kind: "warning",
      role: pick(locale, { sv: "⚠️ ATEX: alla komponenter zon-certifierade + jordade", en: "⚠️ ATEX: all components zone-certified + grounded", de: "⚠️ ATEX: alle Komponenten zonenzertifiziert + geerdet", es: "⚠️ ATEX: todos los componentes certificados para la zona + conectados a tierra" }),
      reason: pick(locale, {
        sv: "KRAV ATEX/IECEx: cylinder, givare, ventil och tillbehör måste vara märkta för aktuell zon/gasgrupp/temperaturklass. Inga standard-24V-givare utan ATEX-godkännande. Verifiera ekvipotential jordning och dokumentera enligt direktiv 2014/34/EU.",
        en: "ATEX/IECEx REQUIREMENT: cylinder, sensors, valve and accessories must be marked for the zone/gas group/temperature class. No standard 24 V sensors without ATEX approval. Verify equipotential grounding and document per Directive 2014/34/EU.",
        de: "ATEX/IECEx-ANFORDERUNG: Zylinder, Sensoren, Ventil und Zubehör müssen für die jeweilige Zone/Gasgruppe/Temperaturklasse gekennzeichnet sein. Keine Standard-24-V-Sensoren ohne ATEX-Zulassung. Potentialausgleichserdung prüfen und gemäß Richtlinie 2014/34/EU dokumentieren.",
        es: "REQUISITO ATEX/IECEx: el cilindro, los sensores, la válvula y los accesorios deben estar marcados para la zona/grupo de gas/clase de temperatura correspondiente. Ningún sensor estándar de 24 V sin homologación ATEX. Verifique la conexión equipotencial a tierra y documente conforme a la Directiva 2014/34/UE.",
      }),
    });
  }

  // Primären är griporganet och lasten lyfts, men stycklistan har ingen
  // lyftande axel: lyftet ingår inte. Det blir en blockerande rad, inte en tyst
  // lucka -- lösningen är inte beställningsklar förrän lyftet är valt. Raden är
  // en anmärkning ("warning"), ingen komponent: den kopplas inte till
  // griporganet och får inga stångbromsar som alternativ (granskningen
  // 2026-10-14). Har kunden redan ett lyft blockerar den inte, men det prövas
  // inte heller.
  if (primarArGriporgan && isVerticalLoad && !lyftaxel) {
    rows.push({
      sku: "SPECIFY", quantity: uc, kind: "warning",
      role: pick(locale, { sv: "⚠️ Lyftet ingår inte: lyftande aktuator med fallskydd", en: "⚠️ The lift is not included: lifting actuator with fall protection", de: "⚠️ Der Hub ist nicht enthalten: Hubaktuator mit Absturzsicherung", es: "⚠️ La elevación no está incluida: actuador de elevación con protección contra caídas" }),
      reason: pick(locale, {
        sv: "Lösningen är griporganet; lyftet ingår inte. Den lyftande aktuatorn och dess fallskydd (pilotstyrd backventil, fjäderbelastad stångbroms) väljs separat, efter lyfthöjd och total massa inklusive griporganet.",
        en: "The solution is the end effector; the lift is not included. The lifting actuator and its fall protection (pilot check valve, spring-applied rod lock) are chosen separately, for the stroke and the total mass including the end effector.",
        de: "Die Lösung ist der Endeffektor; der Hub ist nicht enthalten. Der Hubaktuator und seine Absturzsicherung (entsperrbares Rückschlagventil, federbetätigte Kolbenstangenbremse) werden separat gewählt, nach Hub und Gesamtmasse einschließlich Endeffektor.",
        es: "La solución es el efector final; la elevación no está incluida. El actuador de elevación y su protección contra caídas (válvula antirretorno pilotada, bloqueo de vástago por resorte) se eligen por separado, según la carrera y la masa total incluido el efector.",
      }),
      ...(ctx.befintligtLyft
        ? {
            verifiering: "stods_inte" as const,
            verifieringsskal: pick(locale, {
              sv: "Beskrivningen anger ett befintligt lyft. Kontrollera att det och dess fallskydd bär lasten inklusive griporganet; det prövas inte här.",
              en: "The description states an existing lift. Check that it and its fall protection carry the load including the end effector; this is not checked here.",
              de: "Die Beschreibung nennt einen vorhandenen Hub. Prüfen, dass er samt Absturzsicherung die Last einschließlich Greiforgan trägt; das wird hier nicht geprüft.",
              es: "La descripción indica una elevación existente. Compruebe que ella y su protección contra caídas soportan la carga incluido el efector; aquí no se comprueba.",
            }),
          }
        : { verifiering: "ej_uppfyllt" as const, verifieringsskal: pick(locale, {
            sv: "Lyftet ingår inte i lösningen. Välj den lyftande aktuatorn och dess fallskydd före beställning.",
            en: "The lift is not part of the solution. Choose the lifting actuator and its fall protection before ordering.",
            de: "Der Hub ist nicht Teil der Lösung. Hubaktuator und Absturzsicherung vor der Bestellung wählen.",
            es: "La elevación no forma parte de la solución. Elija el actuador de elevación y su protección contra caídas antes de pedir.",
          }) }),
    });
  }

  // Lasten får inte falla och primären är griporganet: kravet gäller också
  // greppet. Ett dubbelverkande gripdon tappar kraften när luften försvinner,
  // och en ejektor slutar suga. Till 2026-10-14 försvann kravet när lasten inte
  // var vertikal ("detaljen får inte falla vid tryckfall"), och lösningen blev
  // beställningsklar (granskningen).
  if ((primarArGriporgan || ctx.griporganTillagg) && (isVerticalLoad || isRodLock)) {
    const vakuum = primarArGriporgan ? ctx.primaryCategory === "vacuum" : ctx.griporganTillagg === "vacuum";
    const sakring = primarArGriporgan ? String(ctx.primarySpecs?.gripping_force_backup ?? "").trim() : "";
    rows.push({
      sku: "SPECIFY", quantity: uc, kind: "warning",
      role: vakuum
        ? pick(locale, { sv: "⚠️ Vakuumet ska hålla vid tryckfall", en: "⚠️ The vacuum must hold on loss of air", de: "⚠️ Das Vakuum muss bei Druckausfall halten", es: "⚠️ El vacío debe mantenerse ante la pérdida de aire" })
        : pick(locale, { sv: "⚠️ Greppet ska hålla vid tryckfall", en: "⚠️ The grip must hold on loss of air", de: "⚠️ Der Griff muss bei Druckausfall halten", es: "⚠️ El agarre debe mantenerse ante la pérdida de aire" }),
      reason: vakuum
        ? pick(locale, {
            sv: "En ejektor slutar suga när tryckluften försvinner, och lasten släpper. Använd en ejektor med backventil och vakuumbehållare, eller en vakuumpump med reservoar, och räkna med läckage genom kopparna.",
            en: "An ejector stops generating vacuum when the compressed air is lost, and the load is released. Use an ejector with a check valve and a vacuum reservoir, or a vacuum pump with a reservoir, and allow for leakage through the cups.",
            de: "Ein Ejektor erzeugt kein Vakuum mehr, wenn die Druckluft ausfällt, und die Last fällt. Ejektor mit Rückschlagventil und Vakuumbehälter oder eine Vakuumpumpe mit Speicher verwenden und Leckage durch die Sauger einplanen.",
            es: "Un eyector deja de generar vacío cuando falta el aire comprimido, y la carga se suelta. Utilice un eyector con válvula antirretorno y depósito de vacío, o una bomba de vacío con depósito, y tenga en cuenta las fugas por las ventosas.",
          })
        : pick(locale, {
            sv: `Ett dubbelverkande gripdon tappar gripkraften när luften försvinner. Välj ett gripdon med fjäderbelastad greppkraftssäkring, eller en pilotstyrd backventil på den anslutning som håller greppet.${sakring ? ` Serien finns med greppkraftssäkring (${sakring}); välj det utförandet.` : ""}`,
            en: `A double-acting gripper loses its grip force when the air is lost. Choose a gripper with spring-loaded gripping-force retention, or a pilot-operated check valve on the port that holds the grip.${sakring ? ` The series is available with gripping-force retention (${sakring}); choose that version.` : ""}`,
            de: `Ein doppeltwirkender Greifer verliert bei Luftausfall seine Greifkraft. Greifer mit federunterstützter Greifkraftsicherung wählen oder ein entsperrbares Rückschlagventil am greifenden Anschluss.${sakring ? ` Die Baureihe gibt es mit Greifkraftsicherung (${sakring}); diese Ausführung wählen.` : ""}`,
            es: `Una pinza de doble efecto pierde la fuerza de agarre cuando falta el aire. Elija una pinza con retención de la fuerza de agarre por resorte, o una válvula antirretorno pilotada en la conexión que mantiene el agarre.${sakring ? ` La serie existe con retención de la fuerza de agarre (${sakring}); elija esa versión.` : ""}`,
          }),
      verifiering: "kraver_verifiering",
      verifieringsskal: pick(locale, {
        sv: "Inte prövat mot artikeln. Bekräfta hur greppet hålls vid tryckfall före beställning.",
        en: "Not checked against the item. Confirm how the grip is held on loss of air before ordering.",
        de: "Nicht gegen den Artikel geprüft. Vor der Bestellung bestätigen, wie der Griff bei Druckausfall gehalten wird.",
        es: "No comprobado frente al artículo. Confirme cómo se mantiene el agarre ante la pérdida de aire antes de pedir.",
      }),
    });
  }

  satteVerifiering(rows, ctx);
  if (perAxelNot) for (const r of rows) if (r.kind === "motor" || r.kind === "drive" || r.kind === "cable") r.reason += perAxelNot;
  if (pnAxlar > 1) {
    const perCylinder = pick(locale, {
      sv: ` Räknat för ${pnAxlar} axlar.`, en: ` Counted for ${pnAxlar} axes.`, de: ` Gerechnet für ${pnAxlar} Achsen.`, es: ` Calculado para ${pnAxlar} ejes.`,
    });
    const ventilplatser = pick(locale, {
      sv: ` Minst ${pnAxlar * uc} ventilplatser (en per axel).`, en: ` At least ${pnAxlar * uc} valve positions (one per axis).`,
      de: ` Mindestens ${pnAxlar * uc} Ventilplätze (einer je Achse).`, es: ` Al menos ${pnAxlar * uc} posiciones de válvula (una por eje).`,
    });
    const andlage = /ändläge|end-position|Endlagen|fin de carrera/i;
    for (const r of rows) {
      const perAxel = r.kind === "flow_control" || (r.kind === "fitting" && !delade.has(r)) ||
        (r.kind === "sensor" && andlage.test(r.role)) ||
        (r.kind === "valve" && /5\/2/.test(r.role));
      // Luftberedningens koppling delas av alla axlar och räknas en gång.
      const delad = r === huvudKoppling ? luftTillHuvud : 0;
      if (perAxel) { r.quantity = (r.quantity - delad) * pnAxlar + delad; r.reason += perCylinder; }
      else if (r.kind === "valve_terminal") r.reason += ventilplatser;
    }
  }
  return rows;
}

/** Om primären är en familj enligt sin borrning -- ett spann eller en lista. */
function primarArFamiljespann(ctx: BomCtx): boolean {
  const primary = ctx.products.find(p => p.sku === ctx.primarySku);
  return arBorrningsspann(ctx.primarySpecs?.bore_mm) || arBorrningsspann(ctx.primarySpecs?.bore_range) ||
    arBorrningsspann(primary?.key_specs?.bore_range);
}

/**
 * Borrningen följdraderna -- stångbroms, fästen -- ska matcha.
 *
 * För en familj är det storleken motorn valt för lasten (primaryBoreMm,
 * satt i handleBom via familjeborrning). Är den okänd blir svaret 0 och
 * raden säger "cylinderns borrning". Den får aldrig falla tillbaka på ett tal
 * ur spannet: firstNumAbs("8–63") är 8, och så hamnade en stångbroms i Ø8 på
 * en last om 45 kg (hittat 2026-10-02).
 */
export function primarBorrning(ctx: BomCtx): number {
  if (ctx.primaryBoreMm > 0) return ctx.primaryBoreMm;
  if (primarArFamiljespann(ctx)) return 0;
  const primary = ctx.products.find(p => p.sku === ctx.primarySku);
  return firstNumAbs(primary?.key_specs?.bore_mm) ||
    firstNumAbs((primary?.name ?? "").match(/Ø\s?(\d+)/)?.[1]);
}

export function firstNumAbs(v: unknown): number {
  const m = String(v ?? "").match(/-?\d+(?:[.,]\d+)?/);
  return m ? Math.abs(parseFloat(m[0].replace(",", "."))) : 0;
}

/**
 * Gripkraften katalogen anger, i N. 0 när den är okänd. För en serie är det
 * den MINSTA storlekens kraft (första talet i spannet); se gripperForceMaxN.
 *
 * Läses inte (granskningen 2026-10-14): force_n, som i normaliserade specar
 * ofta är kolvkraften räknad ur borrningen; max_jaw_force_Fz, den största
 * tillåtna lasten på backarna; och gripping_force_n, som är kraft per finger
 * vid 0,5 MPa i fritext. Ingen av dem är gripdonets gripkraft.
 */
export function gripperForceN(s: Record<string, unknown>): number {
  const nyckel = gripkraftsnyckel(s);
  if (!nyckel) return 0;
  return firstNumAbs(s[nyckel]) * (nyckel === "grip_force_kgf" ? 9.81 : 1);
}

/** Den största kraften en serie når: sista talet i spannet "106–6300". */
export function gripperForceMaxN(s: Record<string, unknown>): number {
  const nyckel = gripkraftsnyckel(s);
  if (!nyckel) return 0;
  const tal = [...String(s[nyckel] ?? "").matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => parseFloat(m[0].replace(",", ".")));
  return tal.length ? Math.max(...tal) * (nyckel === "grip_force_kgf" ? 9.81 : 1) : 0;
}

function gripkraftsnyckel(s: Record<string, unknown>): string | null {
  // grip_force_5bar_N gäller vid 5 bar, lägre än vid 6: kravet prövas försiktigt.
  for (const k of ["clamping_force", "grip_force_kgf", "gripping_force_N", "gripping_force_closing_N", "grip_force_5bar_N"]) {
    if (s[k] != null && String(s[k]).trim() !== "") return k;
  }
  return null;
}

/** En serie med flera storlekar: en storlekslista eller en kraft som spann. */
export function arGripdonsserie(s: Record<string, unknown>): boolean {
  const nyckel = gripkraftsnyckel(s);
  return /,/.test(String(s.sizes ?? "")) || (nyckel != null && /\d\s*[–—-]\s*\d/.test(String(s[nyckel])));
}

export function gripperTypeOf(p: CatalogProduct): "parallel" | "angular" | "radial" {
  const blob = `${p.key_specs?.gripper_type ?? ""} ${p.key_specs?.type ?? ""} ${p.name}`.toLowerCase();
  if (/radial|3[\s-]?jaw|three[\s-]?jaw|self-?center|(?<![a-zåäö])tre-?back|centrer|3-?finger/.test(blob)) return "radial";
  if (/angle|angular|hinged|vinkel/.test(blob)) return "angular";
  return "parallel";
}

export const isGripperFamily = (p: CatalogProduct) => arGripdonsserie(p.key_specs ?? {});

/**
 * Härleder maskingrafen ur stycklistan.
 *
 * Medvetet DETERMINISTISK och inte LLM-genererad. Rad 1714 i index.ts slår
 * fast att all SKU-selektion redan är deterministisk och att modellen bara
 * skriver prosa -- topologin i ett pneumatiskt system är lika bestämd av
 * komponenttyperna, och att fråga en LLM om den vore att bjuda in exakt den
 * sortens påhitt vi rättat på annat håll (uppdiktade kraftberäkningar,
 * fabricerade ATEX-intyg). Luft går från beredning till ventil till aktuator,
 * oavsett vad en modell tycker.
 *
 * Riktning: alltid beroende -> det den beror på. (aktuator, controlled_by,
 * ventil) läses "aktuatorn styrs av ventilen".
 *
 * Parning vid flera aktuatorer (fleraxlig maskin): ventiler och givare paras
 * mot aktuator i tur och ordning när antalen går jämnt ut, annars mot den
 * primära. Att hellre koppla mot primären än att gissa är avsiktligt -- en
 * felaktig kant är värre än en förenklad, eftersom den ser lika auktoritativ ut.
 */
/**
 * Sätter verifieringsstatus på varje rad, deterministiskt ur vad vi FAKTISKT
 * vet. Körs sist i buildMandatoryBomRows så den kan resonera om helheten.
 *
 * Reglerna är avsiktligt försiktiga: tveksamma fall blir "kräver verifiering",
 * aldrig "verifierad". Det är billigare att be någon kontrollera en rad som
 * stämde än att skicka en lösning som inte gör det.
 */
function satteVerifiering(rows: BomRow[], ctx: BomCtx): void {
  const { products, primaryBrand, locale, kravTempC, kravTempMinC, primarySku, primarySpecs, requiredStrokeMm } = ctx;
  const fabrikatAv = (sku: string) => products.find(p => p.sku === sku)?.brand ?? "";

  for (const r of rows) {
    if (r.kind === "warning") continue;          // annotation, ingen komponent
    if (r.verifiering) continue;                 // redan satt av sin egen rad

    // Ingen produkt hittades. Raden beskriver ett KRAV, inte en artikel.
    if (r.sku === "SPECIFY") {
      // Styrning och lastsäkring är obligatoriska krav som användaren begärt.
      // Saknas artikeln är kravet inte uppfyllt, inte bara overifierat.
      const arObligatoriskt = r.kind === "mount" || r.kind === "rod_lock";
      r.verifiering = arObligatoriskt ? "ej_uppfyllt" : "kraver_verifiering";
      r.verifieringsskal = pick(locale, {
        sv: "Ingen artikel i katalogen matchar kravet — måste anges manuellt före beställning.",
        en: "No catalogue item matches this requirement — must be specified manually before ordering.",
        de: "Kein Katalogartikel erfüllt diese Anforderung — muss vor der Bestellung manuell angegeben werden.",
        es: "Ningún artículo del catálogo cumple este requisito — debe especificarse manualmente antes de pedir.",
      });
      continue;
    }

    // GIVARE ÖVER FABRIKATSGRÄNS. Granskningen fångade en Festo SIES-givare
    // vald till en Metal Work CMPC. Att båda nämner T-spår räcker inte:
    // spårdimension, magnettyp och montering måste stämma. Tillverkare
    // konstruerar sina givarlinjer för sina EGNA cylindrars spår, så ett
    // korsfabrikat är obekräftat tills product_relations säger annat -- och
    // den tabellen täcker 2,5 % av katalogen.
    if (r.kind === "sensor" && primaryBrand) {
      const givarFabrikat = fabrikatAv(r.sku);
      if (givarFabrikat && givarFabrikat !== primaryBrand) {
        const givare = fabrikatsnamnAv(givarFabrikat), cylinder = fabrikatsnamnAv(primaryBrand);
        r.verifiering = "kraver_verifiering";
        r.verifieringsskal = pick(locale, {
          sv: `Givaren är ${givare}, cylindern ${cylinder}. Spårtyp, spårdimension, magnettyp och montering är inte verifierade mot varandra — kontrollera mot databladen eller välj en givare från ${cylinder}.`,
          en: `The sensor is ${givare}, the cylinder ${cylinder}. Groove type, groove dimension, magnet type and mounting are not verified against each other — check the datasheets or choose a ${cylinder} sensor.`,
          de: `Der Sensor ist ${givare}, der Zylinder ${cylinder}. Nutform, Nutmaß, Magnettyp und Montage sind nicht gegeneinander verifiziert — Datenblätter prüfen oder einen ${cylinder}-Sensor wählen.`,
          es: `El sensor es ${givare} y el cilindro ${cylinder}. Tipo de ranura, dimensión, tipo de imán y montaje no están verificados entre sí — compruebe las hojas de datos o elija un sensor ${cylinder}.`,
        });
        continue;
      }
    }

    // TEMPERATUR. Fram till 2026-10-01 satte den här funktionen "verifierad" på
    // allt som varken var en SPECIFY-rad eller en givare över fabrikatsgräns --
    // utan att jämföra en enda siffra mot ett enda krav.
    //
    // Hittat i ett eget hårt testfall: kunden angav 90 °C, och FE-HGL-1-4-B --
    // den pilotstyrda backslagsventil vars ENDA uppgift är att hålla 45 kg kvar
    // ovanför en operatör som arbetar under lasten -- är katalogsatt -10…+70 °C.
    // Raden kom tillbaka märkt "verifierad".
    //
    // Ordet påstår att någon kontrollerat. Saknas uppgiften är det sanna svaret
    // "kräver verifiering", inte tystnad. parseProductTempMax returnerar 0 för
    // okänt med kommentaren "do not block", och det är rätt för RANKNING: en
    // produkt utan uppgift ska inte sorteras bort. Men samma 0 blir en osanning
    // i det ögonblick den trycks ut som en etikett till kunden.
    // Specarna: primären slås upp på sina EGNA först. `products` är en slice
    // på 30 rader per kategori, och fetchPrimaryInfo:s egen kommentar säger att
    // en primär sent i alfabetet ofta saknas där.
    const specar = r.sku === primarySku && Object.keys(primarySpecs).length > 0
      ? primarySpecs
      : products.find(p => p.sku === r.sku)?.key_specs;
    const spann = specar ? tolkaTempSpann(specar) : undefined;
    const sv = locale === "sv";

    // ── Griporganet (sedan 2026-10-14) ─────────────────────────────────────
    // Ett gripdon som primär väljs efter gripkraften, och den prövas FÖRST.
    // Till 2026-10-14 avbröt en saknad temperaturuppgift raden innan
    // gripkraften prövades: raden nämnde bara temperaturen, fast gripdonet
    // inte räckte (granskningen). En serie prövas i sin största storlek.
    // Ett griporgan som lagts till ett lyft (r.griporgan) prövas som en
    // primär: gripkraften först, ATEX, och inga slagkontroller.
    const griptyp = r.griporgan ?? (r.sku === primarySku ? ctx.primaryCategory : undefined);
    const primarGriporgan = !!r.griporgan || (r.sku === primarySku && (ctx.primaryCategory === "gripper" || ctx.primaryCategory === "vacuum"));
    const serie = primarGriporgan && griptyp === "gripper" && arGripdonsserie(specar ?? {});
    const gripKrav = griporgansKrav("gripper", ctx);
    // Kontrollerna skriver svenska eller engelska; på de och es översätts de
    // här, så att raden, skälet och sammanfattningen säger samma sak.
    const paSidansSprak = (k: Kontroll): Kontroll => ({ ...k, krav: kravtextPaSprak(k.krav, locale), text: kravtextPaSprak(k.text, locale) });
    const gripKontroll = primarGriporgan && griptyp === "gripper"
      ? paSidansSprak(provaGripkraft(gripKrav, serie ? gripperForceMaxN(specar ?? {}) : gripperForceN(specar ?? {}), sv, serie))
      : undefined;
    if (gripKontroll?.utfall === "ej_uppfyllt") {
      r.kontroller = [gripKontroll];
      r.verifiering = "ej_uppfyllt";
      r.verifieringsskal = pick(locale, {
        sv: `Kravet ${gripKontroll.krav} uppfylls inte: ${gripKontroll.text}. Artikeln måste bytas före beställning.`,
        en: `The requirement ${gripKontroll.krav} is not met: ${gripKontroll.text}. The item must be replaced before ordering.`,
        de: `Die Anforderung ${gripKontroll.krav} ist nicht erfüllt: ${gripKontroll.text}. Der Artikel muss vor der Bestellung ersetzt werden.`,
        es: `El requisito ${gripKontroll.krav} no se cumple: ${gripKontroll.text}. El artículo debe cambiarse antes de pedir.`,
      });
      continue;
    }
    // ATEX: ett griporgan väljs inte ur en ATEX-filtrerad lista, som en
    // cylinder gör. Utan ATEX-märkning i katalogen får det inte användas i
    // zonen. Till 2026-10-14 blev raden grön så snart gripkraften räckte.
    if (primarGriporgan && (ctx.isAtex || ctx.isAtexDust) &&
        !isAtexCapableProduct({ sku: r.sku, name: (r.griporgan ? undefined : ctx.primaryName) ?? products.find(p => p.sku === r.sku)?.name ?? "", category: griptyp ?? "", brand: "", key_specs: specar ?? {} })) {
      r.kontroller = [
        { krav: "ATEX", utfall: "underlag_saknas", text: pick(locale, { sv: "katalogen anger ingen ATEX-märkning för artikeln", en: "the catalogue gives no ATEX marking for the item", de: "der Katalog nennt keine ATEX-Kennzeichnung für den Artikel", es: "el catálogo no indica marcado ATEX para el artículo" }) },
        ...(gripKontroll ? [gripKontroll] : []),
      ];
      r.verifiering = "kraver_verifiering";
      r.verifieringsskal = pick(locale, {
        sv: "ATEX: katalogen anger ingen ATEX-märkning för artikeln. Den får inte användas i zonen utan ett intyg för zonen; kontrollera före beställning.",
        en: "ATEX: the catalogue gives no ATEX marking for the item. It must not be used in the zone without a certificate for the zone; check before ordering.",
        de: "ATEX: der Katalog nennt keine ATEX-Kennzeichnung für den Artikel. Ohne Bescheinigung für die Zone darf er dort nicht eingesetzt werden; vor der Bestellung prüfen.",
        es: "ATEX: el catálogo no indica marcado ATEX para el artículo. No debe usarse en la zona sin un certificado para la zona; compruébelo antes de pedir.",
      });
      continue;
    }

    // Vad som FAKTISKT prövades mot ett angivet krav. Tom lista betyder att
    // ingenting prövades -- och då får raden inte kallas verifierad.
    const provat: string[] = [];
    let fallde = false;

    // ── Värme ──────────────────────────────────────────────────────────────
    if (kravTempC > 0) {
      if (!spann || !Number.isFinite(spann.max)) {
        r.verifiering = "kraver_verifiering";
        r.verifieringsskal = pick(locale, {
          sv: `Kravet är ${kravTempC} °C och vi har ingen temperaturuppgift för artikeln. Kontrollera mot databladet innan beställning — vi påstår inte att den klarar det.`,
          en: `The requirement is ${kravTempC} °C and we hold no temperature rating for this item. Check the datasheet before ordering — we are not claiming it is suitable.`,
          de: `Gefordert sind ${kravTempC} °C, und für diesen Artikel liegt uns keine Temperaturangabe vor. Vor der Bestellung im Datenblatt prüfen — wir behaupten nicht, dass er geeignet ist.`,
          es: `El requisito es ${kravTempC} °C y no disponemos de dato de temperatura para este artículo. Compruébelo en la hoja de datos antes de pedir — no afirmamos que sea apto.`,
        });
        fallde = true;
      } else if (spann.max < kravTempC) {
        r.verifiering = "ej_uppfyllt";
        const variantnot = spann.variantberoende
          ? pick(locale, {
              sv: ` Katalogtexten anger flera spann ("${spann.text}") — siffran ovan är den som gäller oavsett utförande.`,
              en: ` The catalogue text lists several ranges ("${spann.text}") — the figure above is the one that holds for every variant.`,
              de: ` Der Katalogtext nennt mehrere Bereiche ("${spann.text}") — der obige Wert gilt für jede Variante.`,
              es: ` El texto del catálogo indica varios rangos ("${spann.text}") — la cifra anterior es la que se cumple en todas las variantes.`,
            })
          : "";
        r.verifieringsskal = pick(locale, {
          sv: `Katalogen anger max ${spann.max} °C för artikeln, kravet är ${kravTempC} °C. Komponenten är inte godkänd för miljön och måste bytas före beställning.`,
          en: `The catalogue rates this item to max ${spann.max} °C, the requirement is ${kravTempC} °C. The component is not approved for this environment and must be replaced before ordering.`,
          de: `Der Katalog gibt für diesen Artikel max. ${spann.max} °C an, gefordert sind ${kravTempC} °C. Die Komponente ist für diese Umgebung nicht zugelassen und muss vor der Bestellung ersetzt werden.`,
          es: `El catálogo indica un máximo de ${spann.max} °C para este artículo y el requisito es ${kravTempC} °C. El componente no está homologado para este entorno y debe sustituirse antes de pedir.`,
        }) + variantnot;
        fallde = true;
      } else {
        provat.push(pick(locale, {
          sv: `värme upp till ${kravTempC} °C (artikeln klarar ${spann.max} °C)`,
          en: `heat up to ${kravTempC} °C (the item is rated ${spann.max} °C)`,
          de: `Wärme bis ${kravTempC} °C (der Artikel ist für ${spann.max} °C zugelassen)`,
          es: `calor hasta ${kravTempC} °C (el artículo admite ${spann.max} °C)`,
        }));
      }
    }

    // ── Kyla ───────────────────────────────────────────────────────────────
    // Fanns inte alls före 2026-10-02. "Frysrum, -30 °C" gav kravTempC = 0,
    // hela blocket hoppades över, och allt märktes "verifierad" -- fastän
    // tätningar hårdnar och polyamidslang blir spröd långt innan dess.
    if (!fallde && Number.isFinite(kravTempMinC)) {
      if (!spann || !Number.isFinite(spann.min)) {
        r.verifiering = "kraver_verifiering";
        r.verifieringsskal = pick(locale, {
          sv: `Kravet är ${kravTempMinC} °C och vi har ingen uppgift om artikelns undre gräns. Kontrollera mot databladet innan beställning.`,
          en: `The requirement is ${kravTempMinC} °C and we hold no lower temperature limit for this item. Check the datasheet before ordering.`,
          de: `Gefordert sind ${kravTempMinC} °C, und zur unteren Grenze dieses Artikels liegt uns nichts vor. Vor der Bestellung im Datenblatt prüfen.`,
          es: `El requisito es ${kravTempMinC} °C y no disponemos del límite inferior de este artículo. Compruébelo en la hoja de datos antes de pedir.`,
        });
        fallde = true;
      } else if (spann.min > kravTempMinC) {
        r.verifiering = "ej_uppfyllt";
        r.verifieringsskal = pick(locale, {
          sv: `Katalogen anger lägst ${spann.min} °C för artikeln, kravet är ${kravTempMinC} °C. Komponenten är inte godkänd för kylan och måste bytas före beställning.`,
          en: `The catalogue rates this item down to ${spann.min} °C, the requirement is ${kravTempMinC} °C. The component is not approved for this cold and must be replaced before ordering.`,
          de: `Der Katalog gibt für diesen Artikel min. ${spann.min} °C an, gefordert sind ${kravTempMinC} °C. Die Komponente ist für diese Kälte nicht zugelassen und muss vor der Bestellung ersetzt werden.`,
          es: `El catálogo indica un mínimo de ${spann.min} °C para este artículo y el requisito es ${kravTempMinC} °C. El componente no está homologado para este frío y debe sustituirse antes de pedir.`,
        });
        fallde = true;
      } else {
        provat.push(pick(locale, {
          sv: `kyla ned till ${kravTempMinC} °C (artikeln klarar ${spann.min} °C)`,
          en: `cold down to ${kravTempMinC} °C (the item is rated ${spann.min} °C)`,
          de: `Kälte bis ${kravTempMinC} °C (der Artikel ist für ${spann.min} °C zugelassen)`,
          es: `frío hasta ${kravTempMinC} °C (el artículo admite ${spann.min} °C)`,
        }));
      }
    }

    if (fallde) continue;

    // ── Tryck, spänning och miljö (sedan 2026-10-13) ───────────────────────
    // Kraven kommer ur kravbilden: det kunden faktiskt angett. Ingen uppgift
    // i katalogen ger "underlag saknas", aldrig ett tyst godkännande.
    const kontroller: Kontroll[] = [];
    const pneumatiskRad = TRYCKSATTA.has(r.kind) || (r.kind === "actuator" && !ctx.isElectric);
    if ((ctx.kravTryckBar ?? 0) > 0 && pneumatiskRad) kontroller.push(provaTryck(ctx.kravTryckBar!, specar, sv));
    // GRIPKRAFT (sedan 2026-10-14). Ett gripdon som primär prövas mot kraften
    // det ska hålla. Till dess prövades bara trycket, och ett gripdon på 170 N
    // märktes "Kontrollerat mot angivna krav" för en last på 50 kg där
    // resultatet självt räknade fram 981 N. Specarna är primärens egna, råa
    // (fetchPrimaryInfo) -- gripkraften står där som clamping_force m.fl.
    if (gripKontroll) kontroller.push(gripKontroll);
    if (ctx.kravSpanning && SPANNINGSSATTA.has(r.kind)) kontroller.push(provaSpanning(ctx.kravSpanning, specar, sv));
    const miljoRad = r.kind === "actuator" || r.kind === "valve" || r.kind === "valve_terminal" || r.kind === "sensor";
    if (ctx.kravIp && miljoRad) kontroller.push(provaIp(ctx.kravIp, specar, sv));
    else if (ctx.kravMiljo && miljoRad) {
      kontroller.push({
        krav: sv ? `miljö (${ctx.kravMiljo})` : `environment (${ctx.kravMiljo})`,
        utfall: "stods_inte",
        text: sv ? "ingen automatisk kontroll av kapslingsklass mot miljön" : "no automatic check of enclosure rating against the environment",
      });
    }
    kontroller.splice(0, kontroller.length, ...kontroller.map(paSidansSprak));
    if (kontroller.length) r.kontroller = kontroller;
    const underkand = kontroller.find(k => k.utfall === "ej_uppfyllt");
    if (underkand) {
      r.verifiering = "ej_uppfyllt";
      r.verifieringsskal = pick(locale, {
        sv: `Kravet ${underkand.krav} uppfylls inte: ${underkand.text}. Artikeln måste bytas före beställning.`,
        en: `The requirement ${underkand.krav} is not met: ${underkand.text}. The item must be replaced before ordering.`,
        de: `Die Anforderung ${underkand.krav} ist nicht erfüllt: ${underkand.text}. Der Artikel muss vor der Bestellung ersetzt werden.`,
        es: `El requisito ${underkand.krav} no se cumple: ${underkand.text}. El artículo debe cambiarse antes de pedir.`,
      });
      continue;
    }
    for (const k of kontroller) if (k.utfall === "uppfyllt") provat.push(`${k.krav} (${k.text})`);
    const utanUnderlag = kontroller.filter(k => k.utfall === "underlag_saknas").map(k => k.krav);
    const ejAutomatiskt = kontroller.filter(k => k.utfall === "stods_inte").map(k => k.krav);

    // Gripkraften är det gripdonet väljs efter. Går den inte att pröva är
    // raden inte verifierad, hur väl trycket än stämmer: till 2026-10-14 blev
    // ett gripdon med okänd gripkraft grönt på trycket (granskningen).
    if (gripKontroll?.utfall === "underlag_saknas") {
      r.verifiering = "kraver_verifiering";
      r.verifieringsskal = pick(locale, {
        sv: `Gripkraften kan inte prövas: ${gripKontroll.text}. Gripdonet väljs efter gripkraften; kontrollera mot databladet före beställning.`,
        en: `The grip force cannot be checked: ${gripKontroll.text}. The gripper is chosen by grip force; check the datasheet before ordering.`,
        de: `Die Greifkraft kann nicht geprüft werden: ${gripKontroll.text}. Der Greifer wird nach der Greifkraft gewählt; vor der Bestellung im Datenblatt prüfen.`,
        es: `No se puede comprobar la fuerza de agarre: ${gripKontroll.text}. La pinza se elige por la fuerza de agarre; compruébela en la hoja de datos antes de pedir.`,
      }) + (provat.length ? ` ${pick(locale, { sv: "Kontrollerat", en: "Checked", de: "Geprüft", es: "Comprobado" })}: ${provat.join("; ")}.` : "");
      continue;
    }

    // En serie gripdon räcker i sin största storlek: storleken väljs vid order.
    if (serie && gripKontroll?.utfall === "uppfyllt") {
      r.verifiering = "kraver_konfiguration";
      r.verifieringsskal = pick(locale, {
        sv: `Raden avser en serie med flera storlekar, inte en enskild artikel; ${gripKontroll.text}. Välj den storlek som ger minst ${gripKrav.n} N och ange komplett typkod före order.`,
        en: `This row refers to a series with several sizes, not a single item; ${gripKontroll.text}. Choose the size that gives at least ${gripKrav.n} N and specify the complete type code before ordering.`,
        de: `Diese Zeile bezieht sich auf eine Serie mit mehreren Größen, nicht auf einen Einzelartikel; ${gripKontroll.text}. Wählen Sie die Größe, die mindestens ${gripKrav.n} N liefert, und geben Sie vor der Bestellung den vollständigen Typencode an.`,
        es: `Esta línea corresponde a una serie con varios tamaños, no a un artículo concreto; ${gripKontroll.text}. Elija el tamaño que dé al menos ${gripKrav.n} N e indique el código de tipo completo antes de pedir.`,
      });
      continue;
    }

    // SLAGET AVVIKER FRÅN DEN ÖNSKADE RÖRELSEN (lådsorteringstestet: vald
    // cylinder med 400 mm slag, sammanfattningen lovade 350 mm). Vanligt och
    // ofta rätt -- med ett ställbart ändstopp -- men det är ett val som någon
    // ska göra och dokumentera, inte en tyst avrundning.
    // En familj (borrning eller slag som spann) konfigureras vid order; där
    // väljs slaget, och det fångas av familjekontrollen nedan.
    const arFamilj = [specar?.bore_mm, specar?.bore_range].some(arBorrningsspann) ||
      /\d\s*[–—-]\s*\d/.test(String(specar?.stroke_range ?? "")) || /\d\s*[–—-]\s*\d/.test(String(specar?.stroke_mm ?? ""));
    if (r.kind === "actuator" && r.sku === primarySku && requiredStrokeMm > 0 && specar && !arFamilj && !primarGriporgan) {
      const slag = firstNumAbs(specar.stroke_mm);
      if (slag > requiredStrokeMm) {
        r.verifiering = "avvikelse";
        r.verifieringsskal = pick(locale, {
          sv: `Vald artikel har ${slag} mm slag; önskad rörelse är ${requiredStrokeMm} mm. Öppen konfigurationspunkt: välj en variant med ${requiredStrokeMm} mm slag, begränsa rörelsen med ett ställbart ändstopp, eller bekräfta att ${slag} mm fungerar. Punkten stängs först med en dokumenterad lösning.`,
          en: `The selected item has a ${slag} mm stroke; the required travel is ${requiredStrokeMm} mm. Open configuration point: choose a ${requiredStrokeMm} mm variant, limit the travel with an adjustable end stop, or confirm that ${slag} mm works. The point closes only with a documented solution.`,
          de: `Der gewählte Artikel hat ${slag} mm Hub; gefordert sind ${requiredStrokeMm} mm Weg. Offener Konfigurationspunkt: Variante mit ${requiredStrokeMm} mm Hub wählen, den Weg mit einem einstellbaren Endanschlag begrenzen oder bestätigen, dass ${slag} mm passt. Der Punkt wird erst mit einer dokumentierten Lösung geschlossen.`,
          es: `El artículo elegido tiene ${slag} mm de carrera; el recorrido requerido es ${requiredStrokeMm} mm. Punto de configuración abierto: elija una variante de ${requiredStrokeMm} mm, limite el recorrido con un tope ajustable o confirme que ${slag} mm sirve. El punto se cierra solo con una solución documentada.`,
        });
        continue;
      }
    }

    // SLAGLÄNGD SOM INGEN HAR ANGETT.
    //
    // Hittat 2026-10-02 i en genomgång av fyra typfall: ett stoppdon för 5 kg
    // kartonger fick "AVENTICS KPZ Ø20 kompaktcylinder, 5 mm slag", och ett
    // plock-och-placera med vakuum fick Ø16 med 5 mm slag. Ett stoppdon måste
    // resa sig upp i kartongens bana; fem millimeter räcker inte till något.
    //
    // Orsaken sitter i rankningen: actuatorTier säger `meets = requiredStroke
    // === 0 || ...`, så när slaglängden är OKÄND uppfyller varje produkt
    // kravet, och den minsta konkreta artikeln som klarar kraften vinner. Det
    // beteendet är avsiktligt och regressionstestat för fallet då ett krav
    // finns, så rankningen rörs inte här.
    //
    // Det som saknas är ärligheten: slaglängd är den mest avgörande siffran i
    // en linjär aktuator, och säger kunden den inte ska systemet fråga efter
    // den -- inte välja åt kunden och tiga. Villkoret är datadrivet: bara
    // produkter som HAR ett slagmått har en slaglängd att sakna. En
    // vridenhet har en vinkel i stället och berörs inte.
    // Ett griporgans slagmått är backarnas, inte rörelsens, och texten nedan
    // ("klarar kraften") stämmer inte för det.
    if (r.kind === "actuator" && requiredStrokeMm === 0 && specar && !primarGriporgan &&
        (specar.stroke_mm != null || specar.stroke_range != null)) {
      r.verifiering = "kraver_verifiering";
      r.verifieringsskal = pick(locale, {
        sv: "Ingen slaglängd är angiven, och slaglängden avgör vilken variant som är rätt. Den valda artikeln klarar kraften, men vi kan inte säga att den har rätt rörelse — ange slaglängd före beställning.",
        en: "No stroke length has been stated, and the stroke decides which variant is right. The selected item meets the force requirement, but we cannot say it has the right travel — specify the stroke before ordering.",
        de: "Es ist kein Hub angegeben, und der Hub entscheidet, welche Variante richtig ist. Der gewählte Artikel erfüllt die Kraftanforderung, aber wir können nicht sagen, dass er den richtigen Weg hat — Hub vor der Bestellung angeben.",
        es: "No se ha indicado ninguna carrera, y la carrera decide qué variante es la correcta. El artículo seleccionado cumple el requisito de fuerza, pero no podemos afirmar que tenga el recorrido adecuado — indique la carrera antes de pedir.",
      });
      continue;
    }

    // FAMILJERAD MED SPECIFIKT ARTIKELNUMMER.
    //
    // Hittat 2026-10-02: FESTO-193986 står i katalogen som "ISO cylinder" med
    // bore_mm = 8–63, alltså hela DSNU-serien. Men 193986 är hos Festo en
    // DSNU-8 -- en cylinder med ÅTTA millimeters borrning. Vårt testfall
    // behövde 63 mm, och raden visade ändå det numret. Tar en inköpare numret
    // rakt av får hen fel cylinder.
    //
    // 17 artiklar i katalogen har den formen: ett riktigt Festo-nummer på en
    // rad som egentligen är en familj. Urvalet är inte fel -- kraft och slag
    // stämmer -- men numret är inte beställningsbart som det står.
    //
    // Det är precis vad kraver_konfiguration finns för, och statusen hade
    // aldrig satts av någon kod. Den blockerar inte: att välja utförande vid
    // order är ett normalt steg i den här branschen, och alternativmärket
    // säger redan "Konfigurera slag vid order". Men den ska SYNAS, och den
    // sätts efter temperaturen -- en komponent som inte tål miljön är fel
    // oavsett vilket utförande man konfigurerar fram.
    //
    // Borrningen läses med samma tolkning som urvalet (borrningstal), så att
    // även listor som "12,16,20,25" räknas som familjer. Normaliserade specar
    // har familjens max i bore_mm och själva spannet i bore_range.
    const arSpann = (v: unknown) => /\d\s*[–—-]\s*\d/.test(String(v ?? ""));
    const borrSpann = [specar?.bore_mm, specar?.bore_range].find(arBorrningsspann);
    if (specar && (borrSpann != null || arSpann(specar.stroke_range))) {
      // Är raden primären och storleken vald för lasten säger vi vilken.
      const storlek = r.sku === primarySku && !primarGriporgan && borrSpann != null && ctx.primaryBoreMm > 0 ? ctx.primaryBoreMm : 0;
      const spann = String(borrSpann ?? specar.stroke_range);
      r.verifiering = "kraver_konfiguration";
      r.verifieringsskal = pick(locale, {
        sv: `Raden avser en produktfamilj, inte en enskild artikel — katalogen anger ett spann (${spann}). Artikelnumret ovan är familjens, inte det du beställer.${storlek ? ` Beställ i Ø${storlek}: minsta storlek i serien som ger den kraft som krävs.` : ""} Komplett typkod måste anges före order.`,
        en: `This row refers to a product family, not a single item — the catalogue gives a range (${spann}). The article number above is the family's, not the one you order.${storlek ? ` Order it in Ø${storlek}: the smallest size in the series that gives the required force.` : ""} A complete type code must be specified before ordering.`,
        de: `Diese Zeile bezieht sich auf eine Produktfamilie, nicht auf einen Einzelartikel — der Katalog nennt einen Bereich (${spann}). Die Artikelnummer oben ist die der Familie, nicht die zu bestellende.${storlek ? ` In Ø${storlek} bestellen: die kleinste Größe der Serie, die die erforderliche Kraft liefert.` : ""} Vor der Bestellung ist ein vollständiger Typencode anzugeben.`,
        es: `Esta línea corresponde a una familia de productos, no a un artículo concreto — el catálogo indica un rango (${spann}). El número de artículo anterior es el de la familia, no el que se pide.${storlek ? ` Pídalo en Ø${storlek}: el tamaño más pequeño de la serie que da la fuerza necesaria.` : ""} Debe especificarse un código de tipo completo antes de pedir.`,
      });
      continue;
    }

    // "Verifierad" betyder att NÅGOT prövades och höll, och skälet säger vad.
    // Prövades ingenting finns inget att intyga -- och då säger vi det, i
    // stället för att låta tystnad se ut som ett godkännande.
    // Det som inte kunde prövas sägs ut i samma mening som det som prövades.
    const ovrigt = [
      utanUnderlag.length ? `${pick(locale, { sv: "Underlag saknas för", en: "Data missing for", de: "Daten fehlen für", es: "Faltan datos para" })}: ${utanUnderlag.join("; ")}.` : "",
      ejAutomatiskt.length ? `${pick(locale, { sv: "Automatisk kontroll stöds inte för", en: "No automatic check for", de: "Automatische Prüfung nicht möglich für", es: "Sin comprobación automática para" })}: ${ejAutomatiskt.join("; ")}.` : "",
    ].filter(Boolean).join(" ");

    if (provat.length > 0) {
      r.verifiering = "verifierad";
      r.verifieringsskal = pick(locale, {
        sv: `Kontrollerat mot angivna krav: ${provat.join("; ")}.`,
        en: `Checked against stated requirements: ${provat.join("; ")}.`,
        de: `Gegen angegebene Anforderungen geprüft: ${provat.join("; ")}.`,
        es: `Comprobado frente a los requisitos indicados: ${provat.join("; ")}.`,
      }) + (ovrigt ? " " + ovrigt : "");
      continue;
    }

    if (utanUnderlag.length > 0) {
      r.verifiering = "underlag_saknas";
      r.verifieringsskal = ovrigt + pick(locale, { sv: " Kontrollera mot databladet före beställning.", en: " Check the datasheet before ordering.", de: " Vor der Bestellung im Datenblatt prüfen.", es: " Compruebe la hoja de datos antes de pedir." });
      continue;
    }

    if (ejAutomatiskt.length > 0) {
      r.verifiering = "stods_inte";
      r.verifieringsskal = ovrigt + pick(locale, { sv: " Bedöm mot databladet.", en: " Assess against the datasheet.", de: " Anhand des Datenblatts beurteilen.", es: " Evalúelo con la hoja de datos." });
      continue;
    }

    r.verifiering = "ej_tillampligt";
    r.verifieringsskal = pick(locale, {
      sv: "Inget angivet krav gäller den här komponenttypen. Ingen kontroll har gjorts, och ingen utsaga görs om lämpligheten.",
      en: "No stated requirement applies to this component type. No check was performed, and no claim is made about suitability.",
      de: "Keine angegebene Anforderung betrifft diesen Komponententyp. Es wurde nichts geprüft und nichts behauptet.",
      es: "Ningún requisito indicado se aplica a este tipo de componente. No se ha realizado ninguna comprobación ni se afirma nada sobre su idoneidad.",
    });
  }
}

export function deriveBomConnections(rows: BomRow[]): BomConnection[] {
  const idx = (k: BomKind) => rows.map((r, i) => ({ r, i })).filter(x => x.r.kind === k).map(x => x.i);

  const actuators = idx("actuator");
  const valves = idx("valve");
  const terminals = idx("valve_terminal");
  const frls = idx("frl");
  const motors = idx("motor");
  const drives = idx("drive");

  if (actuators.length === 0) return []; // ingen maskin att koppla ihop

  const out: BomConnection[] = [];
  const seen = new Set<string>();
  const link = (fromIndex: number, toIndex: number, relation: BomConnection["relation"]) => {
    if (fromIndex === toIndex) return;                 // bom_connections förbjuder självlänk
    const key = `${fromIndex}>${toIndex}>${relation}`; // och dubbletter
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ fromIndex, toIndex, relation });
  };

  /** Aktuatorn som komponent nr n hör till: jämn parning när antalen matchar,
   *  annars den primära (index 0). */
  const actuatorFor = (n: number, total: number) =>
    total === actuators.length ? actuators[n] : actuators[0];

  // ── Luftvägen: FRL -> ventilramp -> ventil -> aktuator ────────────────────
  // Luftberedningen kan vara FLERA moduler i serie. När katalogmatchen bara är
  // ett filter läggs en separat tryckregulator till, och den sitter NEDSTRÖMS:
  // filter -> regulator -> ventil. Ventilen ska därför ta luft från den SISTA
  // modulen i kedjan, inte från den första -- annars hamnar regulatorn utanför
  // flödet och grafen visar den som en lös nod.
  frls.forEach((f, n) => { if (n > 0) link(f, frls[n - 1], "air_supply"); });
  const sistaFrl = frls.length > 0 ? frls[frls.length - 1] : undefined;
  const airSource = terminals[0] ?? sistaFrl;
  if (terminals.length > 0 && sistaFrl !== undefined) link(terminals[0], sistaFrl, "air_supply");
  valves.forEach((v, n) => {
    if (airSource !== undefined && airSource !== v) link(v, airSource, "air_supply");
    link(actuatorFor(n, valves.length), v, "controlled_by");
  });
  // Ingen ventil alls (t.ex. ren elektrisk lösning): koppla aktuatorn direkt
  // till luftberedningen om sådan finns, annars lämna den fristående.
  if (valves.length === 0 && sistaFrl !== undefined) link(actuators[0], sistaFrl, "air_supply");

  // ── Elektrisk kedja: drivsteg styr motor, motor sitter på aktuatorn ───────
  motors.forEach((m, n) => {
    if (drives[n] !== undefined) link(m, drives[n], "controlled_by");
    else if (drives[0] !== undefined) link(m, drives[0], "controlled_by");
    link(m, actuatorFor(n, motors.length), "mounted_on");
  });

  // ── Sitter på aktuatorn ───────────────────────────────────────────────────
  // Fallskyddet (backventil, stångbroms) hör till axeln som lyfter. Har en
  // fleraxlig lösning en Z-axel sitter det där, inte på primären -- som kan
  // vara ett gripdon eller X-axeln (tredje granskningen 2026-10-14). Axelns
  // bokstav står i rollen på alla fyra språk ("Z-axel", "Z-axis", "Z-Achse",
  // "eje Z").
  const zAktuator = actuators.find(i => /\bZ-(?:axel|axis|Achse)\b|\beje Z\b/.test(rows[i].role));
  for (const k of ["rod_lock", "check_valve", "shock_absorber", "mount", "flow_control"] as const) {
    idx(k).forEach((i, n) => link(i, (k === "rod_lock" || k === "check_valve") && zAktuator !== undefined ? zAktuator : actuatorFor(n, idx(k).length), "mounted_on"));
  }
  idx("sensor").forEach((i, n) => link(i, actuatorFor(n, idx("sensor").length), "senses"));

  // ── Sitter på ventilen/rampen ─────────────────────────────────────────────
  const exhaustHost = terminals[0] ?? valves[0];
  if (exhaustHost !== undefined) idx("silencer").forEach(i => link(i, exhaustHost, "mounted_on"));

  // ── Tillbehör utan egen plats i kedjan ────────────────────────────────────
  // Slang och kopplingar hör till luftberedningen som system snarare än till
  // någon enskild komponent; kabel till drivsteget om det finns, annars motorn.
  if (frls[0] !== undefined) {
    for (const k of ["tubing", "fitting"] as const) idx(k).forEach(i => link(i, frls[0], "accessory"));
  }
  const cableHost = drives[0] ?? motors[0];
  if (cableHost !== undefined) idx("cable").forEach(i => link(i, cableHost, "accessory"));

  return out;
}

/**
 * Grupperar raderna i delsystem. Bär hierarkin maskin -> delsystem -> komponent
 * som zoomnivån bygger på.
 *
 * Håller sig medvetet grov: delad infrastruktur (luftberedning, ramp, slang)
 * mot "air_prep", varningsrader mot null eftersom de inte är komponenter, allt
 * annat mot "main". Fleraxligt får en grupp per axel via aktuatorns egen
 * axeletikett, som redan finns i `role`.
 */
export function deriveSubsystems(rows: BomRow[]): Array<string | null> {
  const AIR_PREP = new Set<BomKind>(["frl", "valve_terminal", "tubing", "fitting", "silencer"]);
  const axisOf = (role: string) => role.match(/\b([XYZ])-(?:axel|axis|Achse)\b/i)?.[1]?.toUpperCase()
    ?? (/\beje ([XYZ])\b/i.exec(role)?.[1]?.toUpperCase() ?? null);

  const actuatorAxes = rows.filter(r => r.kind === "actuator").map(r => axisOf(r.role));
  const multiAxis = actuatorAxes.filter(Boolean).length > 1;

  return rows.map(r => {
    if (r.kind === "warning") return null;      // annotation, ingen komponent
    if (AIR_PREP.has(r.kind)) return "air_prep";
    if (multiAxis) {
      const ax = axisOf(r.role);
      if (ax) return `axis_${ax.toLowerCase()}`;
    }
    return "main";
  });
}
