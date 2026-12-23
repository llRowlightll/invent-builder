/**
 * Systemschemats uppställning i maskinbyggaren: vilka rader som hör till
 * flödet, vilka som är givare och vilka som är tillbehör, och var rutorna står.
 *
 * Egen fil sedan 2026-12-23. Schemat sa "9 komponenter" och ritade 8, för att
 * strypback- och backventilen fanns som nodtyper men inte i någon rad. Här
 * hamnar allt som inte hör till flödet eller givarna bland tillbehören, så en
 * ny nodtyp kan inte längre försvinna.
 */
export type NodeType = "supply" | "frl" | "valve" | "check_valve" | "flow_control" | "actuator" | "sensor" | "fitting" | "drive" | "psu" | "cable" | "mount" | "gripper" | "vacuum" | "other";

export const NODE_META: Record<NodeType, { label: [sv: string, en: string]; color: string; fill: string; icon: string }> = {
  supply:   { label: ["Lufttillförsel", "Air supply"], color: "#64748b", fill: "#f1f5f9", icon: "◎" },
  frl:      { label: ["FRL-enhet", "Air preparation (FRL)"], color: "#0ea5e9", fill: "#e0f2fe", icon: "⧖" },
  valve:    { label: ["Styrventil", "Directional valve"], color: "#6366f1", fill: "#eef2ff", icon: "⇌" },
  check_valve:  { label: ["Backslagsventil", "Check valve"], color: "#b45309", fill: "#fef3c7", icon: "⊣" },
  flow_control: { label: ["Strypbackventil", "Speed controller"], color: "#0d9488", fill: "#ccfbf1", icon: "⧗" },
  actuator: { label: ["Aktuator", "Actuator"], color: "#0284c7", fill: "#dbeafe", icon: "⇒" },
  sensor:   { label: ["Sensor", "Sensor"], color: "#16a34a", fill: "#dcfce7", icon: "◈" },
  fitting:  { label: ["Anslutning/Slang", "Fitting/tubing"], color: "#94a3b8", fill: "#f8fafc", icon: "⊕" },
  drive:    { label: ["Servostyrning", "Servo drive"], color: "#7c3aed", fill: "#f5f3ff", icon: "⟲" },
  psu:      { label: ["Nätaggregat", "Power supply"], color: "#d97706", fill: "#fef9c3", icon: "⏚" },
  cable:    { label: ["Kabel", "Cable"], color: "#94a3b8", fill: "#f8fafc", icon: "∿" },
  mount:    { label: ["Fäste/Montering", "Mounting"], color: "#78716c", fill: "#fafaf9", icon: "⬡" },
  gripper:  { label: ["Gripdon", "Gripper"], color: "#0891b2", fill: "#e0f9ff", icon: "⋔" },
  vacuum:   { label: ["Vakuumsystem", "Vacuum system"], color: "#7e22ce", fill: "#faf5ff", icon: "○" },
  other:    { label: ["Tillbehör", "Accessory"], color: "#94a3b8", fill: "#f8fafc", icon: "·" },
};

const FLODE_LUFT: NodeType[] = ["supply", "frl", "valve", "actuator", "gripper", "vacuum"];
const FLODE_EL: NodeType[] = ["psu", "drive", "actuator"];
/** Ordningen bland tillbehören: det som styr rörelsen först. */
const TILLBEHORSORDNING: NodeType[] = ["check_valve", "flow_control", "fitting", "cable", "mount", "other"];

export function delaSchemat<T extends { nodeType: NodeType }>(rader: T[], isElectric: boolean): {
  flode: { type: NodeType; lines: T[] }[]; givare: T[]; tillbehor: T[];
} {
  const ordning = isElectric ? FLODE_EL : FLODE_LUFT;
  const flode = ordning
    .map((type) => ({ type, lines: rader.filter((r) => r.nodeType === type) }))
    .filter((f) => f.lines.length > 0);
  const plats = (t: NodeType) => { const i = TILLBEHORSORDNING.indexOf(t); return i < 0 ? -1 : i; };
  return {
    flode,
    givare: rader.filter((r) => r.nodeType === "sensor"),
    tillbehor: rader
      .filter((r) => r.nodeType !== "sensor" && !ordning.includes(r.nodeType))
      .sort((a, b) => plats(a.nodeType) - plats(b.nodeType)),
  };
}

/** Rutornas mått i schemats egna enheter. `etikett` är bredden typnamnet får. */
export const RUTA = { w: 140, h: 76, mellan: 60, etikett: 128 };
export const TILLBEHOR = { w: 136, h: 52, mellan: 14, etikett: 108 };
export const VANSTERKANT = 40;
export const MINSTA_BREDD = 660;

/** Tillbehörsruta nr `i`: bryter till ny rad när bilden är slut i bredd. */
export function rutplats(i: number, bredd: number): { x: number; rad: number } {
  const steg = TILLBEHOR.w + TILLBEHOR.mellan;
  const perRad = Math.max(1, Math.floor((bredd - VANSTERKANT - 16 + TILLBEHOR.mellan) / steg));
  return { x: VANSTERKANT + (i % perRad) * steg, rad: Math.floor(i / perRad) };
}

/** Största textstorlek (högst `max`) där typnamnet ryms på en rad. */
export function etikettstorlek(text: string, bredd: number, max: number): number {
  return Math.min(max, Math.floor((bredd / (text.length * 0.54)) * 10) / 10);
}
