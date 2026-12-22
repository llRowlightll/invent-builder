import { oversatt } from "@/lib/oversatt";
import { sidMeta } from "@/lib/sidmeta";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fetchCompanySettings } from "@/lib/company-settings";
import { makeT, type Locale } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { rensaUtkast, useUtkast } from "@/lib/utkast";

export const Route = createFileRoute("/$locale/talk")({
  head: ({ params }) => sidMeta("talk", params.locale),
  // ?till=manniska öppnar fliken för ett meddelande till en människa, och q
  // fyller i meddelandet (PLC-modulens "Hjälp av automationsingenjör").
  validateSearch: (s: Record<string, unknown>): { till?: "manniska"; q?: string } => ({
    till: s.till === "manniska" ? "manniska" : undefined,
    q: typeof s.q === "string" ? s.q.slice(0, 2000) : undefined,
  }),
  component: TalkPage,
});

function TalkPage() {
  const { locale } = Route.useParams();
  const t = makeT(locale as Locale);
  const sok = Route.useSearch();
  const [tab, setTab] = useState<"ai" | "human">(sok.till === "manniska" ? "human" : "ai");
  // Utkastet överlever en omladdning; en fråga i adressen (?q=) får ett eget.
  const [form, setForm] = useUtkast(sok.q ? "kontakt.fraga" : "kontakt", { name: "", email: "", message: sok.q ?? "" });
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  // Telefonnumret står i bolagsinställningarna (admin), inte i koden.
  const [telefon, setTelefon] = useState("");
  useEffect(() => { fetchCompanySettings().then((b) => setTelefon(b.phone)).catch(() => setTelefon("")); }, []);

  async function submit() {
    setErr(null);
    const rad = { name: form.name.trim(), email: form.email.trim(), message: form.message.trim() };
    if (!rad.name) return setErr(oversatt(locale, "Skriv ditt namn.", "Please enter your name."));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rad.email)) return setErr(oversatt(locale, "Kontrollera e-postadressen.", "Please check the email address."));
    if (rad.message.length < 5) return setErr(oversatt(locale, "Skriv ett meddelande.", "Please write a message."));
    setStatus("sending");
    const { error } = await supabase.from("inquiries").insert({ ...rad, locale });
    if (error) {
      console.error("inquiries", error.message);
      setErr(oversatt(locale, "Meddelandet kunde inte skickas. Försök igen eller mejla info@maskinval.se.", "The message could not be sent. Try again or email info@maskinval.se."));
      setStatus("error");
    } else {
      setStatus("sent");
      // Namn och e-post står kvar till nästa meddelande; texten töms.
      setForm({ name: form.name, email: form.email, message: "" });
    }
  }

  return (
    <div className="container-page py-10 max-w-2xl">
      <h1 className="text-3xl font-semibold tracking-tight">{t("talk.title")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("talk.lead")}</p>

      <div className="mt-6 inline-flex rounded-md border border-border overflow-hidden text-sm">
        <button
          onClick={() => setTab("ai")}
          className={`px-4 py-2 ${tab === "ai" ? "bg-foreground text-background" : "bg-card hover:bg-accent"}`}
        >
          {t("talk.tabAi")}
        </button>
        <button
          onClick={() => setTab("human")}
          className={`px-4 py-2 ${tab === "human" ? "bg-foreground text-background" : "bg-card hover:bg-accent"}`}
        >
          {t("talk.tabHuman")}
        </button>
      </div>

      {tab === "ai" ? (
        <div className="mt-6 rounded-lg border border-border bg-card p-6">
          <p className="text-sm text-muted-foreground">
            {t("talkPage.aiEngineerBody")}
          </p>
          <Link
            to="/$locale/machine-builder"
            params={{ locale }}
            className="mt-4 inline-block text-sm rounded-md bg-primary text-primary-foreground px-4 py-2"
          >
            {t("talkPage.aiEngineerProject")}
          </Link>
        </div>
      ) : (
        <div className="mt-6 rounded-lg border border-border bg-card p-6 space-y-3">
          {/* Numret står på kontaktsidan (noindex, ägaren 2026-12-22). */}
          {telefon && (
            <p className="text-sm text-foreground">
              {t("talk.ringOss")}{" "}
              <Link to="/$locale/kontakt" params={{ locale }} className="font-medium text-info hover:underline">
                {oversatt(locale, "numret står på kontaktsidan", "the number is on the contact page")}
              </Link>
            </p>
          )}
          {status === "sent" ? (
            <p className="text-sm text-foreground">{t("talk.sent")}</p>
          ) : (
            <>
              <label className="block text-sm">
                <span className="text-muted-foreground">{t("talk.name")}</span>
                <input
                  autoComplete="name" value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  maxLength={100}
                  className="mt-1 w-full px-3 py-2 rounded-md border border-input bg-background text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="text-muted-foreground">{t("talk.email")}</span>
                <input
                  type="email"
                  autoComplete="email" value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  maxLength={255}
                  className="mt-1 w-full px-3 py-2 rounded-md border border-input bg-background text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="text-muted-foreground">{t("talk.message")}</span>
                <textarea
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  rows={5}
                  maxLength={2000}
                  className="mt-1 w-full px-3 py-2 rounded-md border border-input bg-background text-sm"
                />
              </label>
              {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
              <button
                onClick={submit}
                disabled={status === "sending"}
                className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm"
              >
                {status === "sending" ? t("common.loading") : t("talk.submit")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
