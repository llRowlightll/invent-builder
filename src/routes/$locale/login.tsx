import { oversatt } from "@/lib/oversatt";
import { inloggningsfel, internAdress } from "@/lib/inloggningsfel";
import { sidMeta } from "@/lib/sidmeta";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { makeT, type Locale } from "@/lib/i18n";
import { MailCheck } from "lucide-react";
import { textparametrar } from "@/lib/sokparam";

// Utanför rutten: skriven på plats tappar TypeScript parametrarnas namn.
const lasAdressen = textparametrar("redirect");

export const Route = createFileRoute("/$locale/login")({
  validateSearch: lasAdressen,
  head: ({ params }) => sidMeta("login", params.locale),
  component: LoginPage,
});

function LoginPage() {
  const { locale } = Route.useParams();
  const { redirect } = Route.useSearch();
  const t = makeT(locale as Locale);
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forgot password state
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError(inloggningsfel(error, locale));
      return;
    }
    const tillbaka = internAdress(redirect);
    if (tillbaka) {
      navigate({ to: tillbaka as never });
    } else {
      navigate({ to: "/$locale/app", params: { locale } });
    }
  }

  async function onForgot(e: React.FormEvent) {
    e.preventDefault();
    setForgotLoading(true);
    await supabase.auth.resetPasswordForEmail(forgotEmail, {
      redirectTo: `${window.location.origin}/auth/callback`,
    });
    setForgotLoading(false);
    setForgotSent(true);
  }

  if (showForgot) {
    return (
      <div className="container-page py-16 max-w-md">
        <button
          onClick={() => { setShowForgot(false); setForgotSent(false); }}
          className="text-xs text-muted-foreground hover:text-info mb-6 flex items-center gap-1"
        >
          ← {oversatt(locale, "Tillbaka till inloggning", "Back to login")}
        </button>
        <h1 className="text-2xl font-semibold tracking-tight">
          {oversatt(locale, "Återställ lösenord", "Reset password")}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {oversatt(locale, "Ange din e-post så skickar vi en återställningslänk.", "Enter your email and we'll send you a reset link.")}
        </p>

        {forgotSent ? (
          <div className="mt-8 rounded-xl border border-success bg-success-surface p-5 text-center space-y-2">
            <MailCheck className="size-8 mx-auto text-info" aria-hidden />
            <p className="font-semibold text-foreground">
              {oversatt(locale, "Kolla din inkorg!", "Check your inbox!")}
            </p>
            <p className="text-sm text-muted-foreground">
              {oversatt(locale, "Vi har skickat en återställningslänk till {0}", "We've sent a reset link to {0}", [forgotEmail])}
            </p>
          </div>
        ) : (
          <form onSubmit={onForgot} className="mt-8 space-y-4">
            <Field label={t("auth.email")}>
              <input
                type="email"
                required
                autoFocus
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                autoComplete="email"
                placeholder={oversatt(locale, "namn@foretag.se", "name@company.com")}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
              />
            </Field>
            <button
              type="submit"
              disabled={forgotLoading}
              className="w-full rounded-md bg-primary text-primary-foreground py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {forgotLoading
                ? t("common.loading")
                : oversatt(locale, "Skicka återställningslänk", "Send reset link")}
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="container-page py-16 max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight">{t("auth.loginTitle")}</h1>
      <p className="text-sm text-muted-foreground mt-1">{t("auth.loginSubtitle")}</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <Field label={t("auth.email")}>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
          />
        </Field>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="losenord" className="text-xs uppercase tracking-wider text-muted-foreground">{t("auth.password")}</label>
            <button
              type="button"
              onClick={() => { setShowForgot(true); setForgotEmail(email); }}
              className="text-xs text-info hover:underline"
            >
              {oversatt(locale, "Glömt lösenordet?", "Forgot password?")}
            </button>
          </div>
          <input
            id="losenord"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
          />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-primary text-primary-foreground py-2.5 text-sm font-medium disabled:opacity-50"
        >
          {loading ? t("common.loading") : t("auth.submitLogin")}
        </button>
      </form>
      <p className="text-sm text-muted-foreground mt-6">
        {t("auth.noAccount")}{" "}
        <Link to="/$locale/signup" params={{ locale }} className="underline text-foreground">
          {t("auth.signupHere")}
        </Link>
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}
