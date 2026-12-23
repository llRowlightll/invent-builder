import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { skaLaddaOm } from "@/lib/gammalflik";
import { sidtext } from "@/lib/sidmeta";

/** Språket ur adressen. Läses ur routern, så att servern och webbläsaren är överens. */
function useAdressensSprak(): Locale {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (path.match(/^\/(sv|en|de|es)(\/|$)/)?.[1] ?? "sv") as Locale;
}

const TEXT: Record<Locale, { hem: string; katalog: string; kontakt: string; fel: string; felText: string; igen: string }> = {
  sv: { hem: "Till startsidan", katalog: "Till katalogen", kontakt: "Kontakta oss", fel: "Sidan kunde inte visas", felText: "Något gick fel hos oss. Försök igen. Händer det flera gånger, mejla info@maskinval.se.", igen: "Försök igen" },
  en: { hem: "Home", katalog: "Catalogue", kontakt: "Contact us", fel: "The page could not be shown", felText: "Something went wrong on our side. Please try again. If it keeps happening, email info@maskinval.se.", igen: "Try again" },
  de: { hem: "Startseite", katalog: "Katalog", kontakt: "Kontakt", fel: "Die Seite konnte nicht angezeigt werden", felText: "Bei uns ist etwas schiefgegangen. Bitte versuchen Sie es erneut. Passiert es öfter, schreiben Sie an info@maskinval.se.", igen: "Erneut versuchen" },
  es: { hem: "Inicio", katalog: "Catálogo", kontakt: "Contacto", fel: "No se pudo mostrar la página", felText: "Algo ha fallado por nuestra parte. Inténtelo de nuevo. Si se repite, escriba a info@maskinval.se.", igen: "Reintentar" },
};

const KNAPP = "inline-flex min-h-11 items-center justify-center rounded-lg px-5 text-sm font-semibold transition";
const PRIMAR = `${KNAPP} bg-cta text-cta-foreground hover:bg-cta-hover`;
const SEKUNDAR = `${KNAPP} border border-border bg-card text-foreground hover:bg-surface-alt`;

export function SidanSaknas() {
  const locale = useAdressensSprak();
  const x = TEXT[locale];
  const [rubrik, text] = sidtext("saknas", locale);
  return (
    <div className="container-page flex min-h-[60vh] max-w-xl flex-col justify-center py-16">
      <p className="font-mono text-sm text-muted-foreground">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">{rubrik}</h1>
      <p className="mt-3 text-base text-muted-foreground">{text}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/$locale/products" params={{ locale }} className={PRIMAR}>{x.katalog}</Link>
        <Link to="/$locale" params={{ locale }} className={SEKUNDAR}>{x.hem}</Link>
        <Link to="/$locale/advisor" params={{ locale }} search={{ q: undefined }} className={SEKUNDAR}>{x.kontakt}</Link>
      </div>
    </div>
  );
}

/** Felet loggas i konsolen och visas aldrig för besökaren: det är vår text, inte deras. */
export function SidanFel({ error, reset }: { error: Error; reset: () => void }) {
  const locale = useAdressensSprak();
  const router = useRouter();
  const x = TEXT[locale];
  const [laddarOm, setLaddarOm] = useState(false);
  useEffect(() => {
    console.error(error);
    // Bara att läsa sessionStorage kastar när lagringen är spärrad.
    let lagring: Storage;
    try { lagring = sessionStorage; } catch { return; }
    if (skaLaddaOm(error?.message, location.pathname, lagring, Date.now())) {
      setLaddarOm(true);
      location.reload();
    }
  }, [error]);
  if (laddarOm) return <div className="min-h-[60vh]" aria-busy="true" />;
  return (
    <div role="alert" className="container-page flex min-h-[60vh] max-w-xl flex-col justify-center py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">{x.fel}</h1>
      <p className="mt-3 text-base text-muted-foreground">{x.felText}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className={PRIMAR} onClick={() => { router.invalidate(); reset(); }}>{x.igen}</button>
        <a href={`/${locale}`} className={SEKUNDAR}>{x.hem}</a>
      </div>
    </div>
  );
}
