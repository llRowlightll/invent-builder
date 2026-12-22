import { oversatt } from "@/lib/oversatt";
import { inloggningsfel } from "@/lib/inloggningsfel";
import { sidMeta } from "@/lib/sidmeta";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { rensaUtkast, useUtkast } from "@/lib/utkast";
import { makeT, type Locale } from "@/lib/i18n";
import { Globe, MailCheck } from "lucide-react";

// ─── Swedish org number validation ───────────────────────────────────────────
function formatOrgInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 10);
  return digits.length > 6 ? `${digits.slice(0, 6)}-${digits.slice(6)}` : digits;
}

function validateSwedishOrgNumber(orgNr: string): boolean {
  const digits = orgNr.replace(/\D/g, "");
  if (digits.length !== 10) return false;
  // Third+fourth position cannot both be 0
  if (digits[2] === "0" && digits[3] === "0") return false;
  // First two digits: valid Swedish entity types start at 20
  if (parseInt(digits.slice(0, 2)) < 20) return false;
  // Luhn mod-10 (same algorithm as Swedish personal numbers)
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let d = parseInt(digits[i]);
    if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

type OrgStatus = "idle" | "checking" | "valid" | "invalid";

export const Route = createFileRoute("/$locale/signup")({
  head: ({ params }) => sidMeta("signup", params.locale),
  component: SignupPage,
});

const INDUSTRIES = [
  { v: "automation",      l: ["Automation och robotik", "Automation & robotics"] },
  { v: "manufacturing",   l: ["Tillverkning", "Manufacturing"] },
  { v: "automotive",      l: ["Fordon", "Automotive"] },
  { v: "food",            l: ["Livsmedel", "Food & beverage"] },
  { v: "pharma",          l: ["Läkemedel och medicinteknik", "Pharma & medtech"] },
  { v: "energy",          l: ["Energi", "Energy"] },
  { v: "aerospace",       l: ["Flyg och försvar", "Aerospace & defence"] },
  { v: "marine",          l: ["Marin", "Marine"] },
  { v: "other",           l: ["Annat", "Other"] },
];
const ROLES = [
  { v: "engineer",    l: ["Konstruktör", "Engineer"] },
  { v: "buyer",       l: ["Inköp", "Purchasing"] },
  { v: "manager",     l: ["Chef", "Manager"] },
  { v: "technician",  l: ["Tekniker", "Technician"] },
  { v: "designer",    l: ["Designer", "Designer"] },
  { v: "student",     l: ["Student", "Student"] },
  { v: "other",       l: ["Annat", "Other"] },
];
const SIZES = [
  { v: "1",       l: ["Bara jag", "Just me"] },
  { v: "2-10",    l: ["2–10 anställda", "2–10 employees"] },
  { v: "11-50",   l: ["11–50 anställda", "11–50 employees"] },
  { v: "51-200",  l: ["51–200 anställda", "51–200 employees"] },
  { v: "201+",    l: ["201+ anställda", "201+ employees"] },
];
const COUNTRIES = ["SE", "DE", "NO", "DK", "FI", "NL", "GB", "AT", "CH", "FR", "ES", "IT", "PL", "OTHER"];
/** Landets namn på besökarens språk. */
function landsnamn(kod: string, locale: string): string {
  if (kod === "OTHER") return oversatt(locale, "Annat land", "Other country");
  return new Intl.DisplayNames([locale], { type: "region" }).of(kod) ?? kod;
}

function SignupPage() {
  const { locale } = Route.useParams();
  const t = makeT(locale as Locale);

  const [step, setStep] = useState<1 | 2>(1);
  // Step 1
  const [displayName, setDisplayName] = useUtkast("registrering.namn", "");
  const [email, setEmail] = useUtkast("registrering.epost", "");
  const [password, setPassword] = useState("");
  // Step 2
  const [companyName, setCompanyName] = useUtkast("registrering.foretag", "");
  const [orgNumber, setOrgNumber] = useUtkast("registrering.orgnr", "");
  const [industry, setIndustry] = useUtkast("registrering.bransch", "");
  const [role, setRole] = useUtkast("registrering.roll", "");
  const [employees, setEmployees] = useUtkast("registrering.anstallda", "");
  const [phone, setPhone] = useUtkast("registrering.telefon", "");
  const [addressStreet, setAddressStreet] = useUtkast("registrering.gata", "");
  const [addressPostal, setAddressPostal] = useUtkast("registrering.postnr", "");
  const [addressCity, setAddressCity] = useUtkast("registrering.ort", "");
  const [country, setCountry] = useState("SE");

  const [orgStatus, setOrgStatus] = useState<OrgStatus>("idle");

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendDone, setResendDone] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const handleOrgNumberChange = useCallback((raw: string) => {
    const formatted = formatOrgInput(raw);
    setOrgNumber(formatted);
    const digits = formatted.replace(/\D/g, "");
    if (digits.length === 0) { setOrgStatus("idle"); return; }
    if (digits.length < 10) { setOrgStatus("idle"); return; }
    // Full 10 digits entered — validate
    setOrgStatus("checking");
    const valid = validateSwedishOrgNumber(formatted);
    setOrgStatus(valid ? "valid" : "invalid");
  }, []);

  async function onStep1(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) { setError(t("signupPage.passwordMinLength")); return; }
    setError(null);
    setStep(2);
  }

  async function onStep2(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Validate org number if entered (required for SE)
    if (orgNumber) {
      if (orgStatus === "invalid") {
        setError(t("signupPage.invalidOrgNumber"));
        return;
      }
    }
    if (country === "SE" && !orgNumber) {
      setError(t("signupPage.orgNumberRequired"));
      return;
    }

    setLoading(true);

    // Always persist profile data to localStorage so profile page can apply it
    // after email confirmation (when no session exists yet during signup)
    const pendingProfile = {
      display_name:    displayName,
      email,
      company_name:    companyName   || null,
      org_number:      orgNumber     || null,
      industry:        industry      || null,
      role:            role          || null,
      employees:       employees     || null,
      phone:           phone         || null,
      address_street:  addressStreet || null,
      address_postal:  addressPostal || null,
      address_city:    addressCity   || null,
      address_country: country,
      locale,
      profile_complete: !!(companyName && industry && role && employees && phone),
    };
    localStorage.setItem("mv_pending_profile", JSON.stringify(pendingProfile));

    const callbackUrl = `${window.location.origin}/auth/callback`;
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName, locale },
        emailRedirectTo: callbackUrl,
      },
    });
    if (signUpError) { setError(inloggningsfel(signUpError, locale)); setLoading(false); return; }

    // If session exists (email confirmation disabled) save profile immediately
    const userId = data.user?.id;
    if (userId && data.session) {
      const { error: profilFel } = await (supabase as any).from("company_profiles").upsert({
        id: userId,
        ...pendingProfile,
      });
      // Misslyckas sparningen ligger utkastet kvar och profilsidan försöker igen.
      if (!profilFel) localStorage.removeItem("mv_pending_profile");
    }

    // Send welcome email (fire-and-forget — don't block signup flow)
    if (data.user) {
      const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";
      fetch(`${SUPABASE_URL}/functions/v1/welcome-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name: displayName, locale }),
      }).catch(() => { /* silent — email is best-effort */ });
    }

    setLoading(false);
    // Kontot finns; utkastet behövs inte längre (profilen tar över).
    rensaUtkast("registrering.");
    if (data.session) {
      window.location.href = `/${locale}/profile`;
    } else {
      setInfo(t("signupPage.checkEmailBody"));
    }
  }

  async function onResend() {
    if (resendCooldown > 0 || resendLoading) return;
    setResendLoading(true);
    setResendDone(false);
    const { error: resendError } = await supabase.auth.resend({ type: "signup", email });
    setResendLoading(false);
    if (resendError) setError(inloggningsfel(resendError, locale));
    else {
      setError(null);
      setResendDone(true);
      // 60-second cooldown so they can't spam
      setResendCooldown(60);
      const interval = setInterval(() => {
        setResendCooldown((c) => {
          if (c <= 1) { clearInterval(interval); return 0; }
          return c - 1;
        });
      }, 1000);
    }
  }

  if (info) {
    return (
      <div className="container-page py-16 max-w-md text-center space-y-5">
        <MailCheck className="size-12 mx-auto text-info" aria-hidden />
        <h1 className="text-2xl font-semibold">{t("signupPage.checkEmailTitle")}</h1>
        <p className="text-sm text-muted-foreground">{info}</p>
        <p className="text-xs text-muted-foreground">
          {t("signupPage.checkEmailNote")}
        </p>

        {/* Resend section */}
        <div className="pt-2 border-t border-border">
          {resendDone ? (
            <div className="rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 px-4 py-3 text-sm text-green-700 dark:text-green-300">
              ✓ {oversatt(locale, "Ny bekräftelselänk skickad. Titta i inkorgen och i skräpposten.", "New confirmation link sent. Check your inbox and your spam folder.")}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">{oversatt(locale, "Inget mejl? Titta i skräpposten eller skicka igen.", "No email? Check your spam folder or send it again.")}</p>
              <button
                type="button"
                onClick={onResend}
                disabled={resendLoading || resendCooldown > 0}
                className="w-full rounded-md border border-border py-2.5 text-sm font-medium text-foreground hover:border-info hover:text-info disabled:opacity-50 transition"
              >
                {resendLoading
                  ? oversatt(locale, "Skickar …", "Sending …")
                  : resendCooldown > 0
                  ? oversatt(locale, "Skicka igen om {0} s", "Send again in {0} s", [resendCooldown])
                  : oversatt(locale, "Skicka bekräftelsemejlet igen", "Send the confirmation email again")}
              </button>
            </div>
          )}
        </div>

        <a href={`/${locale}/login`} className="block text-xs text-muted-foreground hover:text-info underline">
          {oversatt(locale, "Tillbaka till inloggning", "Back to login")}
        </a>
      </div>
    );
  }

  return (
    <div className="container-page py-16 max-w-lg">
      {/* Progress bar */}
      <div className="flex items-center gap-2 mb-8">
        {[1, 2].map((s) => (
          <div key={s} className="flex items-center gap-2">
            <div className={`size-7 rounded-full flex items-center justify-center text-xs font-bold transition ${
              s === step ? "bg-info text-primary-foreground" :
              s < step  ? "bg-success text-white" :
              "bg-surface-alt text-muted-foreground border border-border"
            }`}>{s < step ? "✓" : s}</div>
            {s < 2 && <div className={`h-0.5 w-12 rounded transition ${s < step ? "bg-info" : "bg-border"}`} />}
          </div>
        ))}
        <span className="ml-2 text-xs text-muted-foreground">
          {step === 1 ? t("signupPage.step1Label") : t("signupPage.step2Label")}
        </span>
      </div>

      {step === 1 && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">{t("auth.signupTitle")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("auth.signupSubtitle")}</p>
          <form onSubmit={onStep1} className="mt-8 space-y-4">
            <Field label={t("signupPage.yourName")}>
              <input required autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Anna Lindgren"
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
            </Field>
            <Field label={t("auth.email")}>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="anna@foretag.se"
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
            </Field>
            <Field label={t("auth.password")}>
              <input type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder={t("signupPage.passwordPlaceholder")}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
            </Field>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <button type="submit"
              className="w-full rounded-md bg-info text-primary-foreground py-2.5 text-sm font-medium hover:opacity-90">
              {t("signupPage.nextStep")}
            </button>
          </form>
        </>
      )}

      {step === 2 && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">{t("signupPage.companyTitle")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("signupPage.companySubtitle")}</p>
          <form onSubmit={onStep2} className="mt-8 space-y-4">

            {/* Country first — determines org number behavior below */}
            <Field label={t("signupPage.country")}>
              <select
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  // Reset org validation when country changes
                  setOrgNumber("");
                  setOrgStatus("idle");
                }}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
              >
                {COUNTRIES.map((kod) => <option key={kod} value={kod}>{landsnamn(kod, locale)}</option>)}
              </select>
            </Field>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label={t("signupPage.companyName")}>
                <input required autoComplete="organization" value={companyName} onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Acme AB"
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
              </Field>

              {/* Org number — Swedish Luhn validation for SE, free text for others */}
              {country === "SE" ? (
                <Field label={`${t("signupPage.orgNumber")} *`}>
                  <div className="relative">
                    <input
                      value={orgNumber}
                      onChange={(e) => handleOrgNumberChange(e.target.value)}
                      placeholder="556123-4567"
                      inputMode="numeric"
                      className={`w-full rounded-md border px-3 py-2 text-sm pr-8 bg-card transition ${
                        orgStatus === "valid"   ? "border-success bg-success-surface" :
                        orgStatus === "invalid" ? "border-destructive bg-info-surface" :
                        "border-input"
                      }`}
                    />
                    {orgStatus === "checking" && (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground animate-pulse">…</span>
                    )}
                    {orgStatus === "valid" && (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-success text-sm">✓</span>
                    )}
                    {orgStatus === "invalid" && (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-destructive text-sm">✗</span>
                    )}
                  </div>
                  {orgStatus === "invalid" && (
                    <p className="text-xs text-destructive mt-1">{oversatt(locale, "Ogiltigt organisationsnummer", "Invalid company registration number")}</p>
                  )}
                  {orgStatus === "valid" && (
                    <p className="text-xs text-success mt-1">{oversatt(locale, "Giltigt organisationsnummer", "Valid company registration number")}</p>
                  )}
                </Field>
              ) : (
                <Field label={oversatt(locale, "Reg.nr / VAT (valfritt)", "Reg. no. / VAT (optional)")}>
                  <input
                    value={orgNumber}
                    onChange={(e) => setOrgNumber(e.target.value)}
                    placeholder="DE123456789 / GB123456789"
                    className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                  />
                </Field>
              )}
            </div>

            {/* Foreign company info banner */}
            {country !== "SE" && (
              <div className="flex items-start gap-3 rounded-lg border border-info/30 bg-info/5 px-4 py-3.5 text-sm">
                <Globe className="size-4 mt-0.5" aria-hidden />
                <div className="space-y-1">
                  <p className="font-medium text-foreground">{oversatt(locale, "Företag utanför Sverige", "Company outside Sweden")}</p>
                  <p className="text-muted-foreground leading-relaxed">
                    {oversatt(locale, "Du kan skapa ett konto och börja använda Maskinval direkt. För att handla mot faktura, mejla oss på", "You can create an account and start using Maskinval right away. To buy on invoice, email us at")}{" "}
                    <a
                      href={`mailto:info@maskinval.se?subject=${encodeURIComponent(oversatt(locale, "Företagsregistrering", "Company registration"))}&body=${encodeURIComponent(oversatt(locale, "Hej,\n\nJag vill registrera mitt företag på Maskinval.\n\nFöretagsnamn: \nLand: \nReg.nr: \nKontaktperson: \nTelefon: ", "Hello,\n\nI would like to register my company with Maskinval.\n\nCompany name: \nCountry: \nReg. no.: \nContact person: \nPhone: "))}`}
                      className="font-medium text-info underline underline-offset-2 hover:text-info/80"
                    >
                      info@maskinval.se
                    </a>{" "}
                    {oversatt(locale, "så sköter vi registreringen åt dig.", "and we will handle the registration for you.")}
                  </p>
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label={t("signupPage.industry")}>
                <select required value={industry} onChange={(e) => setIndustry(e.target.value)}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm">
                  <option value="">{t("signupPage.chooseIndustry")}</option>
                  {INDUSTRIES.map((i) => <option key={i.v} value={i.v}>{oversatt(locale, i.l[0], i.l[1])}</option>)}
                </select>
              </Field>
              <Field label={t("signupPage.yourRole")}>
                <select required value={role} onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm">
                  <option value="">{t("signupPage.chooseRole")}</option>
                  {ROLES.map((r) => <option key={r.v} value={r.v}>{oversatt(locale, r.l[0], r.l[1])}</option>)}
                </select>
              </Field>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label={t("signupPage.employees")}>
                <select required value={employees} onChange={(e) => setEmployees(e.target.value)}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm">
                  <option value="">{t("signupPage.choose")}</option>
                  {SIZES.map((s) => <option key={s.v} value={s.v}>{oversatt(locale, s.l[0], s.l[1])}</option>)}
                </select>
              </Field>
              <Field label={`${t("signupPage.phone")} *`}>
                <input
                  required
                  type="tel"
                  autoComplete="tel" value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+46 70 123 45 67"
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                />
              </Field>
            </div>

            <div className="border-t border-border pt-4">
              <p className="text-xs uppercase tracking-wider text-muted-foreground mb-3">{t("signupPage.billingAddress")}</p>
              <div className="space-y-3">
                <Field label={t("signupPage.streetAddress")}>
                  <input autoComplete="street-address" value={addressStreet} onChange={(e) => setAddressStreet(e.target.value)}
                    placeholder="Industrivägen 12"
                    className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("signupPage.postalCode")}>
                    <input autoComplete="postal-code" value={addressPostal} onChange={(e) => setAddressPostal(e.target.value)}
                      placeholder="12345"
                      className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
                  </Field>
                  <Field label={t("signupPage.city")}>
                    <input autoComplete="address-level2" value={addressCity} onChange={(e) => setAddressCity(e.target.value)}
                      placeholder="Stockholm"
                      className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
                  </Field>
                </div>
                {/* Country shown as read-only here — selected at top of form */}
                <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                  <span>{oversatt(locale, "Land", "Country")}:</span>
                  <span className="font-medium text-foreground">
                    {landsnamn(country, locale)}
                  </span>
                  <button
                    type="button"
                    onClick={() => document.querySelector<HTMLSelectElement>("select")?.focus()}
                    className="underline underline-offset-2 hover:text-info ml-1"
                  >
                    {oversatt(locale, "Ändra", "Change")}
                  </button>
                </div>
              </div>
            </div>

            {/* GDPR consent */}
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                required
                className="mt-0.5 shrink-0 accent-info size-4"
              />
              <span className="text-xs text-muted-foreground leading-relaxed">
                {oversatt(locale, "Jag har läst och godkänner", "I have read and accept the")}{" "}
                <Link to="/$locale/privacy" params={{ locale }} target="_blank" className="text-info hover:underline">
                  {oversatt(locale, "integritetspolicyn", "privacy policy")}
                </Link>{" "}
                {oversatt(locale, "och", "and the")}{" "}
                <Link to="/$locale/terms" params={{ locale }} target="_blank" className="text-info hover:underline">
                  {oversatt(locale, "villkoren", "terms and conditions")}
                </Link>
                .
              </span>
            </label>

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => setStep(1)}
                className="px-4 py-2.5 rounded-md border border-border text-sm text-muted-foreground hover:border-info hover:text-foreground">
                {t("signupPage.back")}
              </button>
              <button type="submit" disabled={loading}
                className="flex-1 rounded-md bg-info text-primary-foreground py-2.5 text-sm font-medium hover:opacity-90 disabled:opacity-50">
                {loading ? t("signupPage.creatingAccount") : t("signupPage.createAccount")}
              </button>
            </div>
          </form>
        </>
      )}

      <p className="text-sm text-muted-foreground mt-6">
        {t("auth.haveAccount")}{" "}
        <Link to="/$locale/login" params={{ locale }} className="underline text-foreground">
          {t("auth.loginHere")}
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
