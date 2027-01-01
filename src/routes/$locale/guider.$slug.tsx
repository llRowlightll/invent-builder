import { oversatt, talsprak } from "@/lib/oversatt";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getGuide, GUIDES, guidetext, type GuideCell, type GuideTabell } from "@/lib/guides";
import { SITE, hreflangLinks } from "@/lib/site";

export const Route = createFileRoute("/$locale/guider/$slug")({
  // En guide som inte finns svarar 404 (se product.$sku.tsx).
  // Titel och beskrivning går den här vägen, så att guidernas text (46 kB)
  // bara laddas av den som öppnar en guide.
  loader: async ({ params }) => {
    const { getGuide, guidetext } = await import("@/lib/guides");
    const g = getGuide(params.slug);
    if (!g) throw notFound();
    return { title: guidetext(params.locale, g.title), metaDescription: guidetext(params.locale, g.metaDescription) };
  },
  head: ({ params, loaderData: g }) => {
    const p = params as { slug: string; locale: string };
    if (!g) return { meta: [{ title: "Guide — Maskinval" }] };
    return {
      meta: [
        { title: `${g.title} — Maskinval` },
        { name: "description", content: g.metaDescription },
      ],
      links: [
        { rel: "canonical", href: `${SITE}/${p.locale}/guider/${p.slug}` },
        ...hreflangLinks(`guider/${p.slug}`),
      ],
    };
  },
  component: GuidePage,
});

function GuidePage() {
  const { locale, slug } = Route.useParams();
  const sv = locale === "sv";
  const g = getGuide(slug);

  if (!g) {
    return (
      <div className="container-page py-16 text-center">
        <p className="text-sm text-muted-foreground">{oversatt(locale, "Guiden hittades inte.", "Guide not found.")}</p>
        <Link to="/$locale/guider" params={{ locale }} className="mt-3 inline-block text-sm text-info hover:underline">
          {oversatt(locale, "← Alla guider", "← All guides")}
        </Link>
      </div>
    );
  }

  const title = guidetext(locale, g.title);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description: guidetext(locale, g.metaDescription),
    inLanguage: locale,
    author: { "@type": "Organization", name: "Maskinval", url: SITE },
    publisher: { "@type": "Organization", name: "Maskinval", url: SITE },
    mainEntityOfPage: `${SITE}/${locale}/guider/${g.slug}`,
  };
  // FAQPage schema — the structured-data type answer engines (ChatGPT, Perplexity,
  // Google AI Overviews) preferentially extract for direct-answer citation. Mirrors
  // the visible Q&A section below, not hidden-only markup.
  const faqJsonLd = g.faq?.length ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: g.faq.map((f) => ({
      "@type": "Question",
      name: guidetext(locale, f.q),
      acceptedAnswer: { "@type": "Answer", text: guidetext(locale, f.a) },
    })),
  } : null;

  return (
    <div className="container-page py-10 max-w-3xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {faqJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      )}

      <Link to="/$locale/guider" params={{ locale }} className="text-xs text-muted-foreground hover:text-info">
        ← {oversatt(locale, "Alla guider", "All guides")}
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight text-foreground">{title}</h1>
      <p className="mt-3 text-base text-foreground/80 leading-relaxed">{guidetext(locale, g.intro)}</p>
      {/* Guiderna med formler får räknaren intill: samma formler, egna tal. */}
      {(g.slug === "dimensionera-pneumatikcylinder" || g.slug === "berakna-luftforbrukning" || g.slug === "cylinder-for-vertikal-last") && (
        <Link
          to="/$locale/verktyg/cylinderkraft"
          params={{ locale }}
          className="mt-4 inline-flex items-center gap-1 rounded-md border border-info/40 bg-info-surface/40 px-3 py-1.5 text-sm font-medium text-info hover:border-info"
        >
          {oversatt(locale, "Räkna med dina egna värden i cylinderräknaren →", "Run your own numbers in the cylinder calculator →")}
        </Link>
      )}

      <div className="mt-8 space-y-8">
        {g.sections.map((s, i) => (
          <section key={i}>
            <h2 className="text-xl font-semibold tracking-tight text-foreground">{guidetext(locale, s.h)}</h2>
            {s.p.map((par, j) => (
              <p key={j} className="mt-2 text-sm text-foreground/80 leading-relaxed">{guidetext(locale, par)}</p>
            ))}
            {s.tabell && <Guidetabell tabell={s.tabell} locale={locale} />}
            {s.lankar && (
              <ul className="mt-3 space-y-1.5">
                {s.lankar.map((l) => (
                  <li key={l.till}><a href={`/${locale}${l.till}`} className="text-sm font-medium text-info hover:underline">{typeof l.text === "string" ? l.text : guidetext(locale, l.text)} →</a></li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {g.faq && g.faq.length > 0 && (
        <div className="mt-10">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            {oversatt(locale, "Vanliga frågor", "Frequently asked questions")}
          </h2>
          <div className="mt-4 space-y-4">
            {g.faq.map((f, i) => (
              <div key={i}>
                <h3 className="text-sm font-semibold text-foreground">{guidetext(locale, f.q)}</h3>
                <p className="mt-1 text-sm text-foreground/80 leading-relaxed">{guidetext(locale, f.a)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-10 rounded-xl border border-info/30 bg-info/5 p-5">
        <p className="text-sm text-foreground/90 leading-relaxed">{guidetext(locale, g.cta)}</p>
        {g.ctaTo === "advisor" ? (
          <Link to="/$locale/advisor" params={{ locale }} search={{ q: undefined }} className="mt-3 inline-block text-sm px-4 py-2 rounded-md bg-info text-primary-foreground hover:opacity-90 transition">
            {oversatt(locale, "Öppna AI-rådgivaren →", "Open the AI advisor →")}
          </Link>
        ) : (
          <Link to="/$locale/configure" params={{ locale }} className="mt-3 inline-block text-sm px-4 py-2 rounded-md bg-info text-primary-foreground hover:opacity-90 transition">
            {oversatt(locale, "Öppna konfiguratorn →", "Open the configurator →")}
          </Link>
        )}
      </div>

      <div className="mt-10 border-t border-border pt-6">
        <h2 className="text-sm font-semibold text-muted-foreground">{oversatt(locale, "Fler guider", "More guides")}</h2>
        <div className="mt-3 grid gap-2">
          {GUIDES.filter((x) => x.slug !== g.slug).map((x) => (
            <Link key={x.slug} to="/$locale/guider/$slug" params={{ locale, slug: x.slug } as never} className="text-sm text-info hover:underline">
              {guidetext(locale, x.title)}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Tal på sidans språk, länkar till serier, allt i sidans HTML. */
function Guidetabell({ tabell, locale }: { tabell: GuideTabell; locale: string }) {
  const cell = (c: GuideCell) =>
    typeof c === "number" ? c.toLocaleString(talsprak(locale))
      : typeof c === "string" ? (locale === "en" ? c.replace(/(\d),(\d)/g, "$1.$2") : c)
        : "till" in c ? <a href={`/${locale}${c.till}`} className="font-medium text-info hover:underline">{typeof c.text === "string" ? c.text : guidetext(locale, c.text)}</a>
          : guidetext(locale, c);
  const talkolumn = (i: number) => tabell.rader.every((r) => typeof r[i] === "number");
  return (
    <div className="mt-4 overflow-x-auto rounded-md border border-border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-alt/50 text-xs text-muted-foreground">
            {tabell.rubriker.map((r, i) => (
              <th key={i} scope="col" className={`p-3 font-medium ${talkolumn(i) ? "text-right" : "text-left"}`}>{typeof r === "string" ? r : guidetext(locale, r)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tabell.rader.map((r, i) => (
            <tr key={i} className="border-b border-border last:border-0 odd:bg-surface-alt/50">
              {r.map((c, j) => j === 0
                ? <th key={j} scope="row" className="p-3 text-left font-medium whitespace-nowrap">{cell(c)}</th>
                : <td key={j} className={`p-3 ${talkolumn(j) ? "text-right tabular-nums whitespace-nowrap" : ""}`}>{cell(c)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {tabell.not && <p className="border-t border-border p-3 text-xs text-muted-foreground">{guidetext(locale, tabell.not)}</p>}
    </div>
  );
}
