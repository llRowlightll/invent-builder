/**
 * Kravbildens namn och luckor på tyska och spanska, för lösningsförklaringen.
 *
 * Panelen på sajten slår upp samma texter i src/lib/oversattningar.ts. Motorn
 * kan inte läsa sajtens filer, så orden står även här;
 * tests/oversatt.test.ts faller om listorna säger olika saker.
 */
export const KRAVNAMN: Record<string, readonly [de: string, es: string]> = {
  "Speed": ["Geschwindigkeit", "Velocidad"],
  "Mass": ["Masse", "Masa"],
  "Design mass": ["Auslegungsmasse", "Masa de dimensionamiento"],
  "Dimensions": ["Abmessungen", "Dimensiones"],
  "Throughput": ["Durchsatz", "Caudal de piezas"],
  "Stroke": ["Hub", "Carrera"],
  "Required sideways travel": ["Gewünschter seitlicher Weg", "Desplazamiento lateral deseado"],
  "Force": ["Kraft", "Fuerza"],
  "Air pressure": ["Druckluft", "Aire comprimido"],
  "Voltage": ["Spannung", "Tensión"],
  "Control system": ["Steuerung", "Sistema de control"],
  "I/O": ["E/A", "E/S"],
  "PLC model": ["SPS-Modell", "Modelo de PLC"],
  "Operating time": ["Betriebszeit", "Tiempo de funcionamiento"],
  "Environment": ["Umgebung", "Entorno"],
  "IP rating": ["Schutzart", "Grado de protección"],
  "Handling": ["Handhabung", "Manipulación"],
  "Product spacing": ["Produktabstand", "Distancia entre productos"],
  "Signal": ["Signal", "Señal"],
  "Rate": ["Takt", "Cadencia"],
  "Time": ["Zeit", "Tiempo"],
  "Accuracy": ["Genauigkeit", "Precisión"],
  "Temperature": ["Temperatur", "Temperatura"],
  "Minimum gap": ["Mindestabstand", "Distancia mínima"],
  "During the push": ["Beim Ausschieben", "Durante el empuje"],
  "Consecutive rejects": ["Aufeinanderfolgende Ausschleusungen", "Rechazos consecutivos"],
  "Moving mass": ["Bewegte Masse", "Masa en movimiento"],
  "Direction": ["Bewegungsrichtung", "Dirección del movimiento"],
  "Safety": ["Sicherheit", "Seguridad"],
  "Answer": ["Antwort", "Respuesta"],
  "The machine": ["Die Maschine", "La máquina"],
  "The product": ["Das Produkt", "El producto"],
  "The conveyor": ["Das Förderband", "La cinta transportadora"],
  "The actuator": ["Der Aktuator", "El actuador"],
  "The inspection station": ["Die Prüfstation", "La estación de inspección"],
  "The receiving side": ["Die Aufnahmeseite", "El lado de recepción"],
  "The control system": ["Die Steuerung", "El sistema de control"],
  "The supply": ["Die Versorgung", "La alimentación"],
  "Pusher speed or push time": ["Geschwindigkeit oder Ausschubzeit des Ausschiebers", "Velocidad o tiempo de empuje del expulsor"],
  "Time available for push and return": ["Verfügbare Zeit für Ausschub und Rückhub", "Tiempo disponible para empuje y retorno"],
  "Motion profile (soft start, end cushioning)": ["Bewegungsprofil (Sanftanlauf, Endlagendämpfung)", "Perfil de movimiento (arranque suave, amortiguación final)"],
  "Minimum gap between boxes": ["Mindestabstand zwischen den Kartons", "Distancia mínima entre las cajas"],
  "Number of consecutive rejects": ["Anzahl aufeinanderfolgender Ausschleusungen", "Número de rechazos consecutivos"],
  "How the box is detected at the pusher": ["Wie der Karton am Ausschieber erkannt wird", "Cómo se detecta la caja en el expulsor"],
  "What happens when the receiving side is full or blocked": ["Was geschieht, wenn die Aufnahmeseite voll oder blockiert ist", "Qué ocurre cuando el lado de recepción está lleno o bloqueado"],
  "PLC model and programming environment": ["SPS-Modell und Programmierumgebung", "Modelo de PLC y entorno de programación"],
  "Signal addresses": ["Signaladressen", "Direcciones de señales"],
  "Load mass": ["Masse der Last", "Masa de la carga"],
};

/** Namnet på tyska eller spanska, eller undefined om det saknas. */
export function kravnamn(en: string, locale: string): string | undefined {
  return locale === "de" ? KRAVNAMN[en]?.[0] : locale === "es" ? KRAVNAMN[en]?.[1] : undefined;
}

/**
 * Gemen begynnelsebokstav mitt i en mening. Förkortningar och beteckningar
 * ("ATEX", "PL d", "S7-1200", "I/O") och tyska substantiv behåller versalen.
 * Till 2026-12-23 stod "miljö aTEX" och "plc-modell s7-1200" i resultatet.
 */
export function gemen(text: string, locale: string): string {
  return locale === "de" || !/^\p{Lu}\p{Ll}/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}
