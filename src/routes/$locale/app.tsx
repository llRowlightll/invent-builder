import { sidMeta, sidtext, type Sidnamn } from "@/lib/sidmeta";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { makeT, type Locale } from "@/lib/i18n";
import { useAuth } from "@/lib/auth-context";
import { oversatt } from "@/lib/oversatt";

export const Route = createFileRoute("/$locale/app")({
  head: ({ params }) => sidMeta("app", params.locale),
  component: Kontosida,
});

/**
 * Sidan efter inloggning. Rubrik och beskrivning kommer ur sidmeta.ts, så att
 * kortet säger samma sak som sidan det leder till, på alla fyra språken.
 */
const KONTO: { sida: Sidnamn; to: string; emoji: string }[] = [
  { sida: "orders", to: "/$locale/orders", emoji: "📦" },
  { sida: "projects", to: "/$locale/projects", emoji: "🗂️" },
  { sida: "shopping-list", to: "/$locale/shopping-list", emoji: "🛒" },
  { sida: "profile", to: "/$locale/profile", emoji: "🏢" },
  { sida: "claims", to: "/$locale/claims", emoji: "🔧" },
];

function Kontosida() {
  const { locale } = Route.useParams();
  const t = makeT(locale as Locale);
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/$locale/login", params: { locale }, replace: true });
  }, [loading, user, navigate, locale]);

  if (loading || !user)
    return <div className="container-page py-16 text-sm text-muted-foreground">{t("common.loading")}</div>;

  return (
    <div className="container-page py-12">
      <h1 className="text-3xl font-semibold tracking-tight">{t("app.welcome")}!</h1>
      <p className="mt-1 text-sm text-muted-foreground break-all">
        {oversatt(locale, "Inloggad som {0}", "Signed in as {0}", [user.email ?? ""])}
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Link to="/$locale/machine-builder" params={{ locale }}
          className="rounded-xl bg-primary p-6 text-primary-foreground transition hover:opacity-95">
          <h2 className="text-lg font-semibold">✨ {t("nav.machineBuilder")}</h2>
          <p className="mt-1 text-sm text-primary-foreground/80">{sidtext("machine-builder", locale)[1]}</p>
        </Link>
        <Link to="/$locale/products" params={{ locale }}
          className="rounded-xl border border-border bg-card p-6 transition hover:border-info">
          <h2 className="text-lg font-semibold">🔎 {t("nav.products")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("app.tileProductsBody")}</p>
        </Link>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {KONTO.map(({ sida, to, emoji }) => {
          const [titel, text] = sidtext(sida, locale);
          return (
            <Link key={sida} to={to as never} params={{ locale } as never}
              className="group rounded-xl border border-border bg-card p-5 transition hover:border-info">
              <h2 className="font-semibold text-foreground group-hover:underline">{emoji} {titel}</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
