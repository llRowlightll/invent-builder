/**
 * Den gemensamma ramen runt kundens mejl: sidhuvud, sidfot och knapp.
 * Tre funktioner hade var sin kopia, alla på svenska, och två av dem skrev
 * "Maskinval AB" fast firman inte är ett aktiebolag.
 */
import type { Sprak } from "./sprak.ts";

export const SITE = "https://maskinval.se";
const EPOST = "info@maskinval.se";

const FOT: Record<Sprak, { fraga: [string, string]; policy: string }> = {
  sv: { fraga: ["Frågor? Svara på det här mejlet eller skriv till ", "."], policy: "Integritetspolicy" },
  en: { fraga: ["Questions? Reply to this email or write to ", "."], policy: "Privacy policy" },
  de: { fraga: ["Fragen? Antworten Sie auf diese E-Mail oder schreiben Sie an ", ". Wir antworten auf Englisch oder Schwedisch."], policy: "Datenschutz" },
  es: { fraga: ["¿Preguntas? Responda a este correo o escriba a ", ". Respondemos en inglés o sueco."], policy: "Política de privacidad" },
};

export function knapp(href: string, text: string, farg = "#1d3a6e"): string {
  return `<a href="${href}" style="display:inline-block;background:${farg};color:#fff;padding:11px 18px;border-radius:6px;font-size:14px;font-weight:600;text-decoration:none;margin:0 8px 8px 0;">${text}</a>`;
}

export function mejlram(innehall: string, sprak: Sprak): string {
  const f = FOT[sprak];
  return `<!DOCTYPE html><html lang="${sprak}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Maskinval</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px;"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
  <tr><td style="background:#1e293b;padding:20px 24px;border-radius:12px 12px 0 0;">
    <span style="color:#f59e0b;font-size:22px;font-weight:700;">M</span>
    <span style="color:#fff;font-size:18px;font-weight:600;margin-left:8px;">Maskinval</span>
  </td></tr>
  <tr><td style="background:#fff;padding:28px 24px;border-radius:0 0 12px 12px;color:#1e293b;font-size:15px;line-height:1.55;">${innehall}
    <p style="margin:24px 0 0;font-size:13px;color:#64748b;">${f.fraga[0]}<a href="mailto:${EPOST}" style="color:#1d3a6e;">${EPOST}</a>${f.fraga[1]}</p>
  </td></tr>
  <tr><td style="padding:18px;text-align:center;"><p style="color:#64748b;font-size:11px;margin:0;">Maskinval · <a href="${SITE}/${sprak}" style="color:#64748b;">maskinval.se</a> · <a href="${SITE}/${sprak}/privacy" style="color:#64748b;">${f.policy}</a></p></td></tr>
</table></td></tr></table></body></html>`;
}
