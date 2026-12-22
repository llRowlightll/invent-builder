/**
 * /auth/callback
 * Supabase redirects here after email confirmation AND password reset.
 * The hash fragment contains either the session tokens or an error.
 */
import { oversatt } from "@/lib/oversatt";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getCookie, detectBrowserLocale } from "@/lib/i18n";
import { KeyRound, TriangleAlert } from "lucide-react";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({ meta: [{ title: "Maskinval" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: AuthCallback,
});

function AuthCallback() {
  // Servern vet inte språket (länken i mejlet saknar det): sidan börjar på
  // svenska och byter till besökarens språk när den laddats.
  const [locale, setLocale] = useState("sv");
  useEffect(() => { setLocale(getCookie("lifemap_locale") ?? detectBrowserLocale()); }, []);
  const [status, setStatus] = useState<"processing" | "error" | "recovery">("processing");
  const handled = useRef(false);
  const [fel, setFel] = useState<"utgangen" | "okand" | "session">("okand");
  const [email, setEmail] = useState("");
  const [resent, setResent] = useState(false);

  // Password reset state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.substring(1);
    const params2 = new URLSearchParams(hash);

    const errorCode = params2.get("error_code");
    const errorDesc = params2.get("error_description");
    const type = params2.get("type");

    if (errorCode) {
      setStatus("error");
      setFel(errorCode === "otp_expired" ? "utgangen" : "okand");
      console.error("auth/callback", errorCode, errorDesc);
      return;
    }

    // Let the Supabase client process the hash
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        handled.current = true;
        if (type === "recovery") {
          setStatus("recovery");
        } else {
          const locale = getCookie("lifemap_locale") ?? detectBrowserLocale();
          window.location.replace(`/${locale}/profile`);
        }
      } else {
        const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
          if (session) {
            handled.current = true;
            sub.subscription.unsubscribe();
            if (event === "PASSWORD_RECOVERY") {
              setStatus("recovery");
            } else {
              const locale = getCookie("lifemap_locale") ?? detectBrowserLocale();
              window.location.replace(`/${locale}/profile`);
            }
          }
        });
        // Only show error if nothing handled the auth within 5 s
        setTimeout(() => {
          if (!handled.current) {
            setStatus("error");
            setFel("session");
          }
        }, 5000);
      }
    });
  }, []);

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setResetError(oversatt(locale, "Lösenorden är inte lika.", "The passwords do not match."));
      return;
    }
    if (newPassword.length < 8) {
      setResetError(oversatt(locale, "Lösenordet måste ha minst 8 tecken.", "The password must have at least 8 characters."));
      return;
    }
    setResetting(true);
    setResetError(null);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setResetting(false);
    if (error) {
      console.error("auth/callback", error.message);
      setResetError(oversatt(locale, "Lösenordet kunde inte sparas. Begär en ny länk och försök igen.", "The password could not be saved. Request a new link and try again."));
    } else {
      setResetDone(true);
      const locale = getCookie("lifemap_locale") ?? detectBrowserLocale();
      setTimeout(() => window.location.replace(`/${locale}/profile`), 2000);
    }
  }

  async function resendEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    await supabase.auth.resend({ type: "signup", email });
    setResent(true);
  }

  if (status === "processing") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <div className="inline-block size-8 rounded-full border-2 border-info/30 border-t-info animate-spin" />
          <p className="text-sm text-muted-foreground">{oversatt(locale, "Bekräftar din e-post …", "Confirming your email …")}</p>
        </div>
      </div>
    );
  }

  if (status === "recovery") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-sm w-full space-y-5">
          <div className="text-center">
            <KeyRound className="size-10 mx-auto mb-3 text-muted-foreground" aria-hidden />
            <h1 className="text-xl font-semibold">{oversatt(locale, "Välj nytt lösenord", "Choose a new password")}</h1>
            <p className="text-sm text-muted-foreground mt-1">{oversatt(locale, "Skriv ditt nya lösenord.", "Enter your new password.")}</p>
          </div>

          {resetDone ? (
            <div className="rounded-xl border border-success bg-success-surface p-5 text-center space-y-2">
              <div className="text-2xl">✓</div>
              <p className="font-semibold">{oversatt(locale, "Lösenordet är sparat", "Password saved")}</p>
              <p className="text-sm text-muted-foreground">{oversatt(locale, "Du skickas till din profil …", "Taking you to your profile …")}</p>
            </div>
          ) : (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <label className="block">
                <span className="text-sm text-foreground">{oversatt(locale, "Nytt lösenord", "New password")}</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoFocus
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder={oversatt(locale, "Minst 8 tecken", "At least 8 characters")}
                  className="mt-1.5 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-sm text-foreground">{oversatt(locale, "Upprepa lösenordet", "Repeat the password")}</span>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  className="mt-1.5 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                />
              </label>
              {resetError && <p className="text-sm text-destructive">{resetError}</p>}
              <button
                type="submit"
                disabled={resetting}
                className="w-full rounded-md bg-primary text-primary-foreground py-2.5 text-sm font-medium disabled:opacity-50"
              >
                {resetting ? oversatt(locale, "Sparar …", "Saving …") : oversatt(locale, "Spara nytt lösenord", "Save new password")}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-sm w-full text-center space-y-5">
        <TriangleAlert className="mx-auto size-10 text-warning-deep" aria-hidden />
        <h1 className="text-xl font-semibold">{oversatt(locale, "Länken fungerade inte", "The link did not work")}</h1>
        <p className="text-sm text-muted-foreground">{fel === "utgangen"
            ? oversatt(locale, "Bekräftelselänken har gått ut. Begär en ny här.", "The confirmation link has expired. Request a new one here.")
            : fel === "session"
              ? oversatt(locale, "Inloggningen kunde inte bekräftas. Logga in igen.", "The sign-in could not be confirmed. Please log in again.")
              : oversatt(locale, "Något gick fel med länken. Begär en ny här.", "Something went wrong with the link. Request a new one here.")}</p>

        {!resent ? (
          <form onSubmit={resendEmail} className="space-y-3 text-left">
            <label className="block">
              <span className="text-sm text-foreground">{oversatt(locale, "Din e-post", "Your email")}</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder={oversatt(locale, "namn@foretag.se", "name@company.com")}
                className="mt-1.5 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              className="w-full rounded-md bg-info text-primary-foreground py-2.5 text-sm font-medium hover:opacity-90"
            >
              {oversatt(locale, "Skicka ny bekräftelselänk", "Send a new confirmation link")}
            </button>
          </form>
        ) : (
          <div className="rounded-lg bg-success-surface/30 border border-success px-4 py-3 text-sm text-success-deep">
            ✓ {oversatt(locale, "Ny länk skickad. Titta i inkorgen.", "New link sent. Check your inbox.")}
          </div>
        )}

        <a href={`/${locale}/login`} className="block text-sm text-muted-foreground hover:text-info underline">
          {oversatt(locale, "Tillbaka till inloggning", "Back to login")}
        </a>
      </div>
    </div>
  );
}
