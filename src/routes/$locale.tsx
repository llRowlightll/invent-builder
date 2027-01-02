import {
  createFileRoute,
  Outlet,
  Link,
  useNavigate,
  useRouterState,
  redirect,
} from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { isLocale, laddaSprak, makeT, setLocaleCookie, getCookie, sprakfil, type Locale } from "@/lib/i18n";
import { useAuth, useIsAdmin } from "@/lib/auth-context";
import { useEditMode } from "@/lib/edit-mode-context";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { ShoppingCart } from "lucide-react";
import { Snabbsok } from "@/components/Snabbsok";
import { SidanSaknas } from "@/components/Felsidor";
import { delningsmeta, sidtext } from "@/lib/sidmeta";
import { delningsbildMeta } from "@/lib/site";
import { besoksKalla, lasInternFranAdressen, logga, markeraIntern } from "@/lib/matning";
import { fetchCompanySettings, visningsnamn, type CompanySettings } from "@/lib/company-settings";

export const Route = createFileRoute("/$locale")({
  parseParams: (params) => {
    if (!isLocale(params.locale)) {
      throw redirect({ to: "/$locale", params: { locale: "sv" } } as never);
    }
    return { locale: params.locale };
  },
  // Byter besökaren språk hämtas det nya innan sidan ritas.
  beforeLoad: ({ params }) => laddaSprak(params.locale),
  // Rotens meta kan inte se vilket språk sidan är på, så og:locale sattes
  // hårdkodat till en_US -- även på svenska sidor. Här finns parametern.
  head: ({ params, matches }) => {
    const karta: Record<string, string> = {
      sv: "sv_SE", en: "en_US", de: "de_DE", es: "es_ES",
    };
    const denna = karta[params.locale as string] ?? "en_US";
    // Standardtiteln på sidans språk; varje sida sätter sin egen ovanpå. Sidor
    // utan egen titel, som 404-sidan, fick rotens engelska (kritikerrundan
    // 2026-11-18).
    const t = makeT(params.locale as Locale);
    // Startsidan har en egen rutt, så två träffar (rot och språk) betyder att
    // adressen inte finns.
    const saknas = matches.length <= 2;
    const titel = saknas
      ? `${sidtext("saknas", params.locale)[0]} — Maskinval`
      : `${t("common.appName")} — ${t("index.metaTitleSuffix")}`;
    const beskrivning = saknas ? sidtext("saknas", params.locale)[1] : t("common.tagline");
    return {
      meta: [
        ...delningsmeta(titel, beskrivning),
        ...(saknas ? [{ name: "robots", content: "noindex" }] : []),
        { property: "og:locale", content: denna },
        ...Object.values(karta)
          .filter((l) => l !== denna)
          .map((l) => ({ property: "og:locale:alternate", content: l })),
        ...delningsbildMeta(params.locale as string),
      ],
      links: [
        // Låg prioritet: den behövs först när skripten är klara. Annars tog den
        // plats från stilmallen, och sidan syntes 0,1–0,2 s senare (2027-01-02).
        { rel: "preload", as: "fetch", type: "application/json", crossOrigin: "anonymous", href: sprakfil(params.locale as Locale), fetchPriority: "low" },
      ],
    };
  },
  component: LocaleLayout,
  // Sidan saknas -- på besökarens språk, inte "Not found / Home" på engelska
  // på en svensk sajt.
  notFoundComponent: () => <SidanSaknas />,
});

const LOCALE_META: Record<Locale, { flag: string; label: string }> = {
  sv: { flag: "🇸🇪", label: "SV" },
  en: { flag: "🇬🇧", label: "EN" },
  de: { flag: "🇩🇪", label: "DE" },
  es: { flag: "🇪🇸", label: "ES" },
};

const SPRAKNAMN: Record<Locale, string> = { sv: "Svenska", en: "English", de: "Deutsch", es: "Español" };

/** Ägarens sidor. De låg som fyra knappar i sidhuvudet och trängde ut resten. */
const ADMINSIDOR = [
  ["dashboard", "Admin"], ["rfq", "Offertförfrågningar"], ["orders", "Ordrar"],
  ["claims", "Reklamationer"], ["products", "Produkter"], ["crm", "CRM"],
] as const;

function useShoppingListCount() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    function read() {
      setCount(Number(localStorage.getItem("mv_shopping_list_count") || 0));
    }
    read();
    window.addEventListener("shopping-list-updated", read);
    return () => window.removeEventListener("shopping-list-updated", read);
  }, []);
  return count;
}

function LocaleLayout() {
  const { locale } = Route.useParams();
  const t = makeT(locale as Locale);
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [kontoOpen, setKontoOpen] = useState(false);
  // undefined = inte läst än. Kakan läses först i webbläsaren, och tills dess
  // visas ingen banner. Förut var startläget null ("inget val"), så servern
  // ritade alltid bannern och den blinkade till vid varje sidladdning även för
  // den som redan valt (granskning 2026-10-02).
  const [cookieConsent, setCookieConsent] = useState<string | null | undefined>(undefined);
  const langRef = useRef<HTMLDivElement>(null);
  const kontoRef = useRef<HTMLDivElement>(null);
  const listCount = useShoppingListCount();

  // Egen mätning: varifrån besöket kom (LinkedIn, Google, direkt). En gång per
  // sidladdning; navigering inom sajten laddar inte om layouten.
  useEffect(() => {
    lasInternFranAdressen();
    const kalla = besoksKalla();
    if (kalla.fran !== "intern") logga("besok", kalla);
  }, []);

  // GA4: inject script when user accepts all cookies
  useEffect(() => {
    const GA_ID = import.meta.env.VITE_GA_ID as string | undefined;
    if (!GA_ID || cookieConsent !== "all") return;
    // Leverantörslänken bär en hemlig token i sökvägen; den ska inte till Google.
    if (window.location.pathname.includes("/leverantor/")) return;
    if (document.getElementById("ga4-script")) return; // already loaded
    const script1 = document.createElement("script");
    script1.id = "ga4-script";
    script1.async = true;
    script1.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.appendChild(script1);
    const script2 = document.createElement("script");
    script2.id = "ga4-init";
    script2.textContent = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');`;
    document.head.appendChild(script2);
  }, [cookieConsent]);

  useEffect(() => {
    setCookieConsent(getCookie("mv_cookie_consent"));
    function onClickOutside(e: MouseEvent) {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
      if (kontoRef.current && !kontoRef.current.contains(e.target as Node)) {
        setKontoOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // Kontomenyn stängs när man byter sida.
  useEffect(() => setKontoOpen(false), [path]);

  // Bekräftelse när något läggs i korgen. Förut var den enda signalen en
  // siffra vid korgikonen, och det var lätt att tro att klicket inte gjort
  // något.
  useEffect(() => {
    function onAdded(e: Event) {
      const namn = (e as CustomEvent<{ name: string }>).detail?.name ?? "";
      toast(t("nav.addedToCart"), {
        description: namn,
        action: { label: t("nav.viewCart"), onClick: () => navigate({ to: "/$locale/shopping-list", params: { locale } as never }) },
      });
    }
    window.addEventListener("shopping-list-added", onAdded);
    return () => window.removeEventListener("shopping-list-added", onAdded);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, navigate]);

  function acceptCookies(type: "all" | "necessary") {
    const oneYear = 60 * 60 * 24 * 365;
    document.cookie = `mv_cookie_consent=${type}; Max-Age=${oneYear}; Path=/; SameSite=Lax`;
    setCookieConsent(type);
  }

  function switchLocale(next: Locale) {
    setLocaleCookie(next);
    setLangOpen(false);
    const rest = path.replace(/^\/(en|sv|de|es)/, "");
    // Frågan följer med: den som filtrerat på cylindrar ska inte landa i hela
    // katalogen för att hen bytte språk.
    navigate({ to: `/${next}${rest || ""}` as never, search: ((p: unknown) => p) as never, replace: true });
  }

  // En AI-ingång i menyn: Bygg maskin (knappen till höger). Menyn hade förut
  // både AI-ingenjören och Rådgivaren bredvid den, plus AI-sökningen i
  // katalogen -- fyra vägar som överlappade och höll olika kvalitet
  // (granskning 2026-10-02). AI-ingenjören finns kvar i sidfoten och tar emot
  // frågor från startsidans sökruta. Rådgivaren är kontaktsidan och heter så.
  const navLinks = [
    { to: "/$locale/products", label: t("nav.products") },
    { to: "/$locale/replace", label: t("nav.replace") },
    { to: "/$locale/configure", label: t("nav.configurator") },
    { to: "/$locale/plc", label: t("nav.plcKort") },
    { to: "/$locale/advisor", label: t("nav.advisor") },
    { to: "/$locale/guider", label: t("nav.guides") },
    { to: "/$locale/compare", label: t("nav.compare") },
  ];


  const isAdmin = useIsAdmin();
  // En enhet där en admin loggat in är ägarens: dess besök räknas inte längre.
  useEffect(() => { if (isAdmin) markeraIntern(true); }, [isAdmin]);
  const { isEditMode, toggleEditMode } = useEditMode();

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#innehall"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-foreground focus:shadow-lg"
      >
        {t("nav.skipToContent")}
      </a>
      <header className="bg-primary text-primary-foreground sticky top-0 z-30 shadow-sm">
        <div className="container-page flex items-center gap-4 h-16">
          {/* Logo */}
          <Link
            to="/$locale"
            params={{ locale }}
            aria-label={t("common.appName")}
            className="font-bold tracking-tight flex min-h-10 items-center gap-2 text-primary-foreground shrink-0"
          >
            <span
              className="inline-flex items-center justify-center size-6 rounded bg-gold text-primary text-xs font-black"
              aria-hidden
            >
              M
            </span>
            <span className="hidden sm:inline">{t("common.appName")}</span>
          </Link>

          {/* Desktop nav */}
          <nav aria-label={t("nav.menu")} className="hidden xl:flex items-center text-[13px] text-primary-foreground/75 ml-1">
            {navLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to as never}
                params={{ locale } as never}
                activeProps={{ className: "bg-primary-foreground/15 text-primary-foreground" }}
                className="whitespace-nowrap px-2 py-1.5 rounded-md hover:bg-primary-foreground/10 hover:text-primary-foreground transition"
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            {/* Sökförslag medan man skriver, från varje sida (snabbsok.ts) */}
            <Snabbsok locale={locale} />

            {/* Build machine CTA */}
            <Link
              to="/$locale/machine-builder"
              params={{ locale }}
              className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap text-xs px-3 py-1.5 rounded-md bg-gold text-primary font-semibold hover:opacity-90 transition"
            >
              ✦ {t("nav.machineBuilder")}
            </Link>

            {/* Cart icon with badge — visible to everyone */}
            <Link
              to="/$locale/shopping-list"
              params={{ locale }}
              className="relative flex items-center justify-center size-10 rounded-md hover:bg-primary-foreground/10 transition"
              title={t("nav.shoppingList")}
              aria-label={listCount > 0 ? `${t("nav.shoppingList")} (${listCount})` : t("nav.shoppingList")}
            >
              <ShoppingCart className="size-5 text-primary-foreground/90" aria-hidden />
              {listCount > 0 && (
                <span aria-hidden className="absolute right-0 top-0 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-xs font-bold leading-none text-primary">
                  {listCount > 99 ? "99+" : listCount}
                </span>
              )}
            </Link>

            {/* Language dropdown */}
            <div className="relative" ref={langRef}>
              <button
                type="button"
                onClick={() => setLangOpen((o) => !o)}
                onKeyDown={(e) => { if (e.key === "Escape") setLangOpen(false); }}
                aria-label={`${t("nav.language")}: ${SPRAKNAMN[locale as Locale] ?? locale}`}
                aria-expanded={langOpen}
                aria-controls="sprakmeny"
                className="flex min-h-9 items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-primary-foreground/25 text-xs text-primary-foreground/90 hover:text-primary-foreground hover:bg-primary-foreground/10 transition"
              >
                <span aria-hidden>{LOCALE_META[locale as Locale]?.flag ?? "🌐"}</span>
                <span className="font-medium">{LOCALE_META[locale as Locale]?.label ?? locale.toUpperCase()}</span>
                <span className="text-primary-foreground/60" aria-hidden>▾</span>
              </button>
              {langOpen && (
                <div id="sprakmeny" onKeyDown={(e) => { if (e.key === "Escape") setLangOpen(false); }}
                  className="absolute right-0 top-full mt-1 z-50 rounded-lg border border-border bg-card shadow-lg py-1 min-w-[150px]">
                  {(["sv", "en", "de", "es"] as Locale[]).map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      lang={loc}
                      aria-current={loc === locale ? "true" : undefined}
                      onClick={() => switchLocale(loc)}
                      className={`w-full flex min-h-10 items-center gap-2 px-3 py-1.5 text-sm text-left hover:bg-surface-alt transition ${
                        loc === locale ? "text-info font-medium" : "text-foreground"
                      }`}
                    >
                      <span aria-hidden>{LOCALE_META[loc].flag}</span>
                      <span>{SPRAKNAMN[loc]}</span>
                      {loc === locale && <span className="ml-auto text-info text-xs" aria-hidden>✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Auth */}
            {user ? (
              <div className="hidden sm:flex items-center gap-2">
                {/* Redigeringsläget syns i sidhuvudet bara när det är på. */}
                {isAdmin && isEditMode && (
                  <button type="button" onClick={toggleEditMode}
                    className="whitespace-nowrap rounded-md border border-gold bg-gold px-2.5 py-1.5 text-xs font-medium text-primary">
                    ✎ Avsluta redigering
                  </button>
                )}
                {/* Projekt, ordrar, profil och utloggning i en meny: som fyra
                    knappar tog de så mycket plats att sidhuvudet flödade över
                    när menyraden fick sitt sjunde val. */}
                <div className="relative" ref={kontoRef}>
                  <button
                    type="button"
                    onClick={() => setKontoOpen((o) => !o)}
                    onKeyDown={(e) => { if (e.key === "Escape") setKontoOpen(false); }}
                    aria-expanded={kontoOpen}
                    aria-controls="kontomeny"
                    className="flex items-center gap-1.5 whitespace-nowrap text-sm px-3 py-1.5 rounded-md border border-primary-foreground/25 hover:bg-primary-foreground/10"
                  >
                    {t("nav.konto")}
                    <span className="text-primary-foreground/50" aria-hidden>▾</span>
                  </button>
                  {kontoOpen && (
                    <div
                      id="kontomeny"
                      onKeyDown={(e) => { if (e.key === "Escape") setKontoOpen(false); }}
                      className="absolute right-0 top-full mt-1 z-50 rounded-lg border border-border bg-card shadow-lg py-1 min-w-[180px]"
                    >
                      <Link to={"/$locale/projects" as never} params={{ locale } as never}
                        className="block px-3 py-1.5 text-sm text-foreground hover:bg-surface-alt">
                        {t("projects.title")}
                      </Link>
                      <Link to={"/$locale/orders" as never} params={{ locale } as never}
                        className="block px-3 py-1.5 text-sm text-foreground hover:bg-surface-alt">
                        {t("ordersPage.myOrders")}
                      </Link>
                      <Link to={"/$locale/profile" as never} params={{ locale } as never}
                        className="block px-3 py-1.5 text-sm text-foreground hover:bg-surface-alt">
                        {t("nav.profile")}
                      </Link>
                      {isAdmin && (
                        <>
                          <div className="my-1 border-t border-border" />
                          {ADMINSIDOR.map(([sida, namn]) => (
                            <Link key={sida} to={`/$locale/admin/${sida}` as never} params={{ locale } as never}
                              className="block px-3 py-1.5 text-sm text-foreground hover:bg-surface-alt">
                              {namn}
                            </Link>
                          ))}
                          {!isEditMode && (
                            <button type="button" onClick={() => { setKontoOpen(false); toggleEditMode(); }}
                              className="w-full px-3 py-1.5 text-left text-sm text-foreground hover:bg-surface-alt">
                              ✎ Redigera sidan
                            </button>
                          )}
                        </>
                      )}
                      <div className="my-1 border-t border-border" />
                      <button
                        type="button"
                        onClick={async () => { setKontoOpen(false); await signOut(); navigate({ to: "/$locale", params: { locale } }); }}
                        className="w-full text-left px-3 py-1.5 text-sm text-foreground hover:bg-surface-alt"
                      >
                        {t("common.signOut")}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <Link
                to="/$locale/login"
                params={{ locale }}
                className="hidden sm:block whitespace-nowrap text-sm px-3 py-1.5 rounded-md border border-primary-foreground/25 hover:bg-primary-foreground/10"
              >
                {t("auth.submitLogin")}
              </Link>
            )}

            {/* Mobile hamburger */}
            <button
              type="button"
              className="xl:hidden flex size-10 flex-col items-center justify-center rounded-md hover:bg-primary-foreground/10"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={t("nav.menu")}
              aria-expanded={menuOpen}
              aria-controls="mobilmeny"
            >
              <span className="mb-1 block h-0.5 w-5 bg-primary-foreground" aria-hidden />
              <span className="mb-1 block h-0.5 w-5 bg-primary-foreground" aria-hidden />
              <span className="block h-0.5 w-5 bg-primary-foreground" aria-hidden />
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <nav id="mobilmeny" aria-label={t("nav.menu")} className="xl:hidden max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-primary-foreground/15 bg-primary px-4 py-3 space-y-1">
            {navLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to as never}
                params={{ locale } as never}
                onClick={() => setMenuOpen(false)}
                className="block px-3 py-2.5 rounded-md text-base text-primary-foreground/80 hover:bg-primary-foreground/10 hover:text-primary-foreground"
              >
                {l.label}
              </Link>
            ))}
            <Link
              to="/$locale/machine-builder"
              params={{ locale }}
              onClick={() => setMenuOpen(false)}
              className="block px-3 py-2.5 rounded-md text-base font-semibold text-gold hover:bg-primary-foreground/10"
            >
              ✦ {t("nav.machineBuilder")}
            </Link>
            <Link
              to="/$locale/shopping-list"
              params={{ locale }}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-md text-base text-primary-foreground/80 hover:bg-primary-foreground/10 hover:text-primary-foreground"
            >
              <ShoppingCart className="size-4 inline -mt-0.5 mr-1.5" aria-hidden />{t("nav.shoppingList")}
              {listCount > 0 && (
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-gold text-primary text-xs font-bold">
                  {listCount}
                </span>
              )}
            </Link>
            <div className="pt-2 border-t border-primary-foreground/15">
              {user ? (
                <>
                  {/* På telefon syns inte kontomenyn i sidhuvudet; projekten och
                      ordrarna nås härifrån. */}
                  <Link to={"/$locale/projects" as never} params={{ locale } as never} onClick={() => setMenuOpen(false)}
                    className="block px-3 py-2 text-sm text-primary-foreground/80 hover:text-primary-foreground">
                    {t("projects.title")}
                  </Link>
                  <Link to={"/$locale/orders" as never} params={{ locale } as never} onClick={() => setMenuOpen(false)}
                    className="block px-3 py-2 text-sm text-primary-foreground/80 hover:text-primary-foreground">
                    {t("ordersPage.myOrders")}
                  </Link>
                  <Link to={"/$locale/profile" as never} params={{ locale } as never} onClick={() => setMenuOpen(false)}
                    className="block px-3 py-2 text-sm text-primary-foreground/80 hover:text-primary-foreground">
                    {t("nav.profile")}
                  </Link>
                  <Link to={"/$locale/claims" as never} params={{ locale } as never} onClick={() => setMenuOpen(false)}
                    className="block px-3 py-2 text-sm text-primary-foreground/80 hover:text-primary-foreground">
                    {t("claimsPage.title")}
                  </Link>
                  {isAdmin && ADMINSIDOR.map(([sida, namn]) => (
                    <Link key={sida} to={`/$locale/admin/${sida}` as never} params={{ locale } as never} onClick={() => setMenuOpen(false)}
                      className="block px-3 py-2 text-sm text-primary-foreground/80 hover:text-primary-foreground">
                      {namn}
                    </Link>
                  ))}
                  <button onClick={async () => { await signOut(); navigate({ to: "/$locale", params: { locale } }); setMenuOpen(false); }}
                    className="block w-full text-left px-3 py-2 text-sm text-primary-foreground/80 hover:text-primary-foreground">
                    {t("common.signOut")}
                  </button>
                </>
              ) : (
                <Link to="/$locale/login" params={{ locale }} onClick={() => setMenuOpen(false)}
                  className="block px-3 py-2 text-sm text-primary-foreground/80 hover:text-primary-foreground">
                  {t("auth.submitLogin")}
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="innehall" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>

      {/* Cookie consent banner — GDPR: both options equally prominent */}
      {cookieConsent === null && (
        <div role="region" aria-label={t("cookies.policy")} className="fixed bottom-0 inset-x-0 z-40 bg-card border-t border-border shadow-lg">
          <div className="container-page py-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm text-muted-foreground">{t("cookies.message")}</p>
              <Link
                to="/$locale/privacy"
                params={{ locale }}
                className="text-xs text-info hover:underline mt-1 inline-block"
              >
                {t("cookies.policy")} →
              </Link>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => acceptCookies("necessary")}
                className="min-h-10 text-sm px-4 py-2 rounded-md border border-border text-foreground hover:border-info hover:text-info transition font-medium"
              >
                {t("cookies.necessary")}
              </button>
              <button
                onClick={() => acceptCookies("all")}
                className="min-h-10 text-sm px-4 py-2 rounded-md border border-info bg-info text-primary-foreground hover:opacity-90 transition font-medium"
              >
                {t("cookies.accept")}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-border py-8">
        <div className="container-page grid sm:grid-cols-3 gap-6 text-xs text-muted-foreground">
          <div>
            <div className="font-semibold text-foreground mb-2">{t("common.appName")}</div>
            <p className="leading-relaxed">{t("common.tagline")}</p>
          </div>
          <div>
            <div className="font-medium text-foreground mb-2">{t("footer.tools")}</div>
            <ul className="space-y-1">
              <li><Link to="/$locale/products" params={{ locale }} className="hover:text-info">{t("nav.products")}</Link></li>
              <li><Link to="/$locale/configure" params={{ locale }} className="hover:text-info">{t("nav.configurator")}</Link></li>
              <li><Link to="/$locale/chat" params={{ locale }} search={{} as never} className="hover:text-info">{t("nav.chat")}</Link></li>
              <li><Link to="/$locale/compare" params={{ locale }} className="hover:text-info">{t("nav.compare")}</Link></li>
              <li><Link to="/$locale/replace" params={{ locale }} className="hover:text-info">{t("nav.replace")}</Link></li>
              <li><Link to="/$locale/machine-builder" params={{ locale }} className="hover:text-info">{t("nav.machineBuilder")}</Link></li>
              <li><Link to="/$locale/plc" params={{ locale }} className="hover:text-info">{t("nav.plc")}</Link></li>
              <li><Link to="/$locale/guider" params={{ locale }} className="hover:text-info">{t("nav.guides")}</Link></li>
              {isAdmin && <li><Link to="/$locale/admin/import" params={{ locale }} className="hover:text-info">{t("footer.importAdmin")}</Link></li>}
            </ul>
          </div>
          <div>
            <div className="font-medium text-foreground mb-2">{t("footer.brands")}</div>
            <p className="leading-relaxed">Festo · SMC · Parker · AVENTICS · Bosch Rexroth · Norgren · Metal Work · Camozzi</p>
            <p className="mt-2">{t("footer.productTypes")}</p>
          </div>
        </div>
        <Bolagsrad locale={locale} />
        <div className="container-page mt-4 pt-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} {t("common.appName")} — {t("footer.copyright")}</span>
          <div className="flex flex-wrap gap-4 justify-center sm:justify-end">
            <Link to="/$locale/om-oss" params={{ locale }} className="hover:text-info transition">{t("footer.about")}</Link>
            <Link to="/$locale/privacy" params={{ locale }} className="hover:text-info transition">{t("footer.privacy")}</Link>
            <Link to="/$locale/terms" params={{ locale }} className="hover:text-info transition">{t("footer.terms")}</Link>
            {user && <Link to="/$locale/claims" params={{ locale }} className="hover:text-info transition">{t("claimsPage.title")}</Link>}
            <button
              onClick={() => { document.cookie = "mv_cookie_consent=; Max-Age=0; Path=/"; setCookieConsent(null); }}
              className="hover:text-info transition cursor-pointer"
            >
              {t("cookies.manage")}
            </button>
            <Link to="/$locale/advisor" params={{ locale }} search={{ q: undefined }} className="hover:text-info transition">{t("footer.contact")}</Link>
          </div>
        </div>
      </footer>
      <Toaster position="bottom-right" />
    </div>
  );
}

/**
 * Vem som säljer, i sidfoten på varje sida. Kundgranskningen 2026-11-13: tolv
 * av tjugo kunder hittade inget organisationsnummer, ingen adress och ingen
 * telefon. Sedan 2026-12-22 står de på kontaktsidan (noindex) och sidfoten
 * länkar dit: ägaren vill inte att adressen eller telefonnumret går att söka
 * fram tillsammans med Maskinval, och sidfoten finns på varje indexerad sida.
 */
function Bolagsrad({ locale }: { locale: Locale }) {
  const [b, setB] = useState<CompanySettings | null>(null);
  useEffect(() => { fetchCompanySettings().then(setB).catch(() => setB(null)); }, []);
  const epost = b?.email || "info@maskinval.se";
  const text = locale === "sv" ? "Kontakt och företagsuppgifter" : locale === "de" ? "Kontakt und Firmenangaben" : locale === "es" ? "Contacto y datos de la empresa" : "Contact and company details";
  return (
    <div className="container-page mt-6 text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>{visningsnamn(b)}</span>
      <a href={`mailto:${epost}`} className="hover:text-info transition">{epost}</a>
      <Link to="/$locale/kontakt" params={{ locale }} className="hover:text-info transition">{text}</Link>
    </div>
  );
}
