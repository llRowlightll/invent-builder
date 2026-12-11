import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { aiVarning } from "@/lib/ai-varning";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { makeT, type Locale } from "@/lib/i18n";
import { SITE, hreflangLinks } from "@/lib/site";
import { loadCatalog } from "@/lib/catalog";
import { aiSearchProducts, aiAskKnowledge, aiExtractDimensions, aiVisionChat, type AiSearchResult, type ChatMessage } from "@/lib/ai.functions";
import { fileToBase64 } from "@/lib/document-ai";
import { computePhysics } from "@/lib/physics";
import { arKunskapsfraga } from "@/lib/fragetyp";
import { logga } from "@/lib/matning";
import { tillBubbeltext } from "@/lib/chattsvar";
import type { ProductRow } from "@/lib/types";
import { getProductImage } from "@/lib/product-images";
import { addToShoppingList } from "@/lib/cart";
import { diversifyResults } from "@/lib/search-diversity";
import { callAdvisor } from "@/lib/advisor-client";
import { categoryName } from "@/lib/categories";
import { kallor, produktnamn, specEtikett, specVarde, synligaSpecar } from "@/lib/spec-format";
import { Camera, FileText } from "lucide-react";

export const Route = createFileRoute("/$locale/chat")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : undefined,
  }),
  head: ({ params }) => {
    const locale = params.locale;
    const t = makeT(locale as Locale);
    // Kanonisk adress och språkversioner saknades (indexeringen 2026-11-19).
    const beskrivning: Record<string, string> = {
      sv: "AI-ingenjören hjälper dig hitta rätt industrikomponent. Beskriv din applikation på svenska eller engelska.",
      en: "The AI engineer helps you find the right industrial component. Describe your application in your own words.",
      de: "Der KI-Ingenieur hilft Ihnen, die richtige Industriekomponente zu finden. Beschreiben Sie Ihre Anwendung mit eigenen Worten.",
      es: "El ingeniero de IA le ayuda a encontrar el componente industrial adecuado. Describa su aplicación con sus propias palabras.",
    };
    return {
      meta: [
        { title: `${t("nav.chat")} — ${t("common.appName")}` },
        { name: "description", content: beskrivning[locale] ?? beskrivning.en },
        { property: "og:url", content: `${SITE}/${locale}/chat` },
      ],
      links: [
        { rel: "canonical", href: `${SITE}/${locale}/chat` },
        ...hreflangLinks("chat"),
      ],
    };
  },
  component: ChatPage,
});

type MsgRole = "user" | "assistant" | "products" | "advisor-options";
interface Msg {
  role: MsgRole;
  text?: string;
  imagePreview?: string;  // data URL for user-uploaded images
  products?: ProductRow[];
  aiResult?: AiSearchResult;
  sources?: string[];  // RAG source citations
  followups?: string[]; // clickable follow-up suggestion chips
  advisorOptions?: AdvisorOption[];
  advisorRequirements?: AdvisorRequirements | null;
  /** Säkerhetsrutan vid vertikal last, överst i svaret. */
  advisorSakerhet?: string;
  /** Frågan förslagen gäller; följer med till maskinbyggaren. */
  advisorFraga?: string;
}

/** One ranked option from groq-advisor's action:"options" — same shape machine-builder
 * uses. Reusing this endpoint (instead of chat's own free-text aiSystemDesign call)
 * means chat and machine-builder give the SAME answer for the same input: one AI
 * voice for product selection, not two independent pipelines that can disagree. */
interface AdvisorOption {
  sku: string;
  name: string;
  badge: string;
  bore_mm?: number | null;
  stroke_mm?: number | null;
  force_n?: number | null;
  why: string;
  pros: string[];
  cons: string[];
  /** Kraven alternativet prövats mot; "tillkommer" visas på kortet. */
  kravstatus?: Array<{ krav: string; utfall: string; text: string }>;
}
interface AdvisorRequirements {
  load_kg: number | null;
  required_force_n: number | null;
  required_stroke_mm: number | null;
  safety_factor: number;
  /** null för en elaxel: dess kraft är matningskraft, inte tryck. */
  pressure_bar: number | null;
  force_basis?: string | null;
}


/** Direct call to groq-advisor via the shared client (timeout + 503 handling). */
function advisorOptionsCall(description: string, locale: string): Promise<{
  summary: string; options: AdvisorOption[]; requirements: AdvisorRequirements | null; sakerhet?: string;
}> {
  return callAdvisor({ action: "options", description, answers: {}, locale });
}

/** Build conversation history from visible messages (last N text exchanges) */
function buildHistory(msgs: Msg[]): ChatMessage[] {
  return msgs
    .filter((m): m is Msg & { text: string } => (m.role === "user" || m.role === "assistant") && !!m.text)
    .slice(-8) // last 8 text messages
    .map(m => ({ role: m.role as "user" | "assistant", content: m.text }));
}

/** Generate smart follow-up chip suggestions based on what the AI found */
function generateFollowups(aiResult: AiSearchResult, isSv: boolean): string[] {
  const chips: string[] = [];
  if (!aiResult.brand_slug) {
    chips.push(isSv ? "Vilket märke föredrar du?" : "Which brand do you prefer?");
  }
  if (aiResult.category_slug?.includes("cylinder")) {
    chips.push(isSv ? "Behövs kapslingsklass IP67?" : "Do you need IP67 rating?");
  }
  if (aiResult.category_slug?.includes("electric") || aiResult.category_slug?.includes("servo")) {
    chips.push(isSv ? "Vilket fieldbus — PROFINET eller EtherNet/IP?" : "Which fieldbus — PROFINET or EtherNet/IP?");
  }
  if (!aiResult.category_slug?.includes("vacuum") && !aiResult.category_slug?.includes("gripper")) {
    chips.push(isSv ? "Visa relaterade tillbehör och ventiler" : "Show related accessories and valves");
  }
  return chips.slice(0, 2);
}

const EXAMPLE_QUERIES: Record<string, string[]> = {
  sv: [
    "Jag behöver en cylinder som lyfter 30 kg med 150mm slag",
    "Kompakt SMC cylinder för trånga utrymmen, 32mm kolvdiameter",
    "Pneumatisk gripper för cylindriska objekt",
    "Parker cylinder med IP67 för utomhusbruk",
    "Hur fungerar Parker P1D cylinderns kolvtätning?",
    "Vad är skillnaden mellan OSP-P och en vanlig cylinder?",
  ],
  en: [
    "I need a cylinder to lift 30 kg with 150mm stroke",
    "Compact SMC cylinder for tight spaces, 32mm bore",
    "Pneumatic gripper for cylindrical objects",
    "Parker cylinder with IP67 for outdoor use",
    "How does the Parker P1D cylinder piston seal work?",
    "What is the difference between OSP-P and a standard cylinder?",
  ],
  de: [
    "Ich brauche einen Zylinder für 30 kg Last, 150mm Hub",
    "Kompakter SMC-Zylinder für enge Räume, 32mm Kolbendurchmesser",
    "Pneumatischer Greifer für zylindrische Objekte",
    "Parker-Zylinder mit IP67 für den Außeneinsatz",
    "Wie funktioniert die Kolbendichtung beim Parker P1D?",
    "Was ist der Unterschied zwischen OSP-P und einem Normzylinder?",
  ],
  es: [
    "Necesito un cilindro para elevar 30 kg con 150mm de carrera",
    "Cilindro SMC compacto para espacios reducidos, diámetro 32mm",
    "Pinza neumática para objetos cilíndricos",
    "Cilindro Parker con IP67 para uso exterior",
    "¿Cómo funciona el sello del émbolo del Parker P1D?",
    "¿Cuál es la diferencia entre OSP-P y un cilindro estándar?",
  ],
};

function renderChatText(text: string) {
  return (
    <span className="whitespace-pre-line leading-relaxed">
      {tillBubbeltext(text).split("\n").map((line, i) => {
        // Bold: **text**
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        const rendered = parts.map((p, j) =>
          p.startsWith("**") && p.endsWith("**")
            ? <strong key={j}>{p.slice(2, -2)}</strong>
            : <span key={j}>{p}</span>
        );
        return <span key={i} className={`block ${line.startsWith("•") ? "pl-2" : ""}`}>{rendered}</span>;
      })}
    </span>
  );
}

function ChatPage() {
  const { locale } = Route.useParams();
  const { q: initialQ } = Route.useSearch();
  const t = makeT(locale as Locale);
  const navigate = useNavigate();
  const isSv = locale === "sv";
  const aiSearch = useServerFn(aiSearchProducts);
  const askKnowledge = useServerFn(aiAskKnowledge);
  const extractDims = useServerFn(aiExtractDimensions);
  const visionChat = useServerFn(aiVisionChat);

  const [catalog, setCatalog] = useState<ProductRow[] | null>(null);
  const [text, setText] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      role: "assistant",
      text: t("chatPage.greetingSv"),
    },
  ]);
  const [busy, setBusy] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sentInitialQ = useRef(false);

  useEffect(() => {
    loadCatalog().then(setCatalog).catch(console.error);
  }, []);

  useEffect(() => {
    // Only auto-scroll after user has sent at least one message — not on initial load
    if (msgs.length > 1) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [msgs]);

  // Auto-send query from ?q= param (e.g. from homepage search)
  useEffect(() => {
    if (!initialQ || !catalog || sentInitialQ.current) return;
    sentInitialQ.current = true;
    setText(initialQ);
    setTimeout(() => {
      setText("");
      sendQuery(initialQ);
    }, 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ, catalog]);

  async function sendQuery(q: string) {
    if (!q.trim() || !catalog || busy) return;
    // Capture history BEFORE adding new message (React state is still previous snapshot here)
    const history = buildHistory(msgs);
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setBusy(true);
    logga("ai_fraga", { fraga: q.trim().slice(0, 120), vag: arKunskapsfraga(q) ? "kunskap" : "motor" });

    try {
      // ── 1. Knowledge Q&A (non-product questions) ────────────────────────
      if (arKunskapsfraga(q)) {
        const result = await askKnowledge({ data: { question: q, locale, history } });
        setMsgs((m) => [...m, { role: "assistant", text: result.answer, sources: result.sources }]);
        setBusy(false);
        setTimeout(() => inputRef.current?.focus(), 100);
        return;
      }

      // ── 2. Extract physical dimensions (LLM: numbers only) ─────────────
      const dims = await extractDims({ data: { text: q, locale, history } });

      // ── 3. Physics computation (deterministic TypeScript) ───────────────
      const physics = computePhysics(dims, locale);

      // ── 4. Show physics reasoning to user ───────────────────────────────
      if (physics.reasoning.length > 0) {
        const reasoningText = [
          ({ sv: "**Teknisk analys:**", de: "**Technische Analyse:**", es: "**Análisis técnico:**" } as Record<string, string>)[locale] ?? "**Engineering analysis:**",
          ...physics.reasoning.map((r) => `• ${r}`),
          ...(physics.warnings.map((w) => `${({ sv: "Obs", de: "Hinweis", es: "Nota" } as Record<string, string>)[locale] ?? "Note"}: ${w}`)),
        ].join("\n");
        setMsgs((m) => [...m, { role: "assistant", text: reasoningText }]);
      }

      // ── 5. Build catalog filter from physics ────────────────────────────
      function physicsFilter(p: ProductRow, categorySlug: string): boolean {
        // Category must match (at least partial slug)
        if (categorySlug && !p.category.slug.includes(categorySlug.split("-")[0])) return false;

        // HARD: stroke validation — product's stroke_max must cover required distance
        if (physics.minStroke_mm != null) {
          const specStroke = p.specs["stroke_max"]?.value ?? p.specs["stroke_mm"]?.value;
          if (specStroke != null) {
            // Parse range "100-1000" or single "500"
            const parts = String(specStroke).split(/[-–,]/);
            const maxStroke = Math.max(...parts.map((s) => Number(s.trim())).filter(Number.isFinite));
            if (Number.isFinite(maxStroke) && maxStroke < physics.minStroke_mm) return false;
          }
        }

        // HARD: bore validation — product's bore must be >= minimum required
        if (physics.minBore_mm != null) {
          const boreSlugs = ["bore_mm", "bore_diameter_mm", "bore", "diameter_mm", "cylinder_bore_mm", "piston_diameter_mm"];
          let boreFound = false;
          for (const bk of boreSlugs) {
            const boreVal = p.specs[bk]?.value;
            if (boreVal != null) {
              // Parse "32,40,50,63" or "32-100" → find max available bore
              const parts = String(boreVal).split(/[,\s\-–]+/);
              const maxBore = Math.max(...parts.map((s) => Number(s.trim())).filter(Number.isFinite));
              if (Number.isFinite(maxBore) && maxBore < physics.minBore_mm) return false;
              boreFound = true;
              break;
            }
          }
          // If no bore spec key found, extract from product name (e.g. "Ø32", "Ø10", "32mm bore")
          if (!boreFound) {
            const nameAndSku = `${p.name} ${p.sku}`;
            const borePat = /[Øø](\d+)|(\d+)\s*mm\s*(?:bore|kolvdiameter|cylinder)/i;
            const m = nameAndSku.match(borePat);
            if (m) {
              const nameBore = Number(m[1] ?? m[2]);
              if (Number.isFinite(nameBore) && nameBore < physics.minBore_mm) return false;
              boreFound = true;
            }
            // If still no bore info found for a cylinder category product: exclude when bore requirement is strict
            if (!boreFound && categorySlug && categorySlug.includes("cylinder")) {
              // Unknown bore + cylinder requirement = skip (likely a tiny cylinder family)
              return false;
            }
          }
        }

        return true;
      }

      // ── 6. Brand filter from query ──────────────────────────────────────
      const aiResult = await aiSearch({ data: { query: q, locale } });
      const brandSlug = aiResult.brand_slug;

      // ── 7. Find matching products per required category ─────────────────
      // For systems (pick & place): collect gripper + linear separately
      const allMatches: ProductRow[] = [];
      const systemGroups: { label: string; products: ProductRow[] }[] = [];

      if (physics.isSystem) {
        // Pick & place — return each subsystem separately
        const systemDef = [
          { label: isSv ? "Linjäraxel (horisontell rörelse)" : "Linear axis (horizontal)", cats: ["cylinder", "rodless", "electric-actuator", "linear"] },
          { label: isSv ? "Vertikal axel / lyftcylinder" : "Vertical axis / lift cylinder", cats: ["cylinder", "compact"] },
          { label: isSv ? "Gripklo (end effector)" : "Gripper (end effector)", cats: ["gripper"] },
        ];

        for (const sys of systemDef) {
          let sysMates = catalog.filter((p) =>
            sys.cats.some((c) => p.category.slug.includes(c))
            && (brandSlug ? p.brand.slug === brandSlug : true)
          );
          if (sysMates.length === 0) {
            sysMates = catalog.filter((p) => sys.cats.some((c) => p.category.slug.includes(c)));
          }
          // Diversify: pick best from each brand (max 1 per brand for system parts)
          sysMates = diversifyResults(sysMates, aiResult, { total: 3, maxPerBrand: 1 });
          if (sysMates.length) {
            systemGroups.push({ label: sys.label, products: sysMates });
            allMatches.push(...sysMates);
          }
        }
      } else {
        // Normal single-category search
        for (const catSlug of physics.categories.slice(0, 2)) {
          let catMatches = catalog.filter(
            (p) => physicsFilter(p, catSlug) && (brandSlug ? p.brand.slug === brandSlug : true)
          );

          // Drop brand constraint if no results
          if (catMatches.length === 0) {
            catMatches = catalog.filter((p) => physicsFilter(p, catSlug));
          }

          // Keyword fallback if still empty
          if (catMatches.length === 0 && aiResult.keywords?.length) {
            catMatches = catalog.filter((p) => {
              if (!physicsFilter(p, catSlug)) return false;
              const hay = [p.sku, p.name, p.name_en ?? "", p.brand.name, p.description ?? "", p.description_en ?? ""].join(" ").toLowerCase();
              return aiResult.keywords.some((kw) => hay.includes(kw.toLowerCase()));
            });
          }

          // Diversify: max 2 per brand, up to 8 total — ensures brand mix
          catMatches = diversifyResults(catMatches, aiResult, { total: 8, maxPerBrand: 2 });
          allMatches.push(...catMatches);
          if (allMatches.length >= 8) break;
        }
      }

      // Deduplicate
      const seen = new Set<string>();
      const deduped = allMatches.filter((p) => { if (seen.has(p.sku)) return false; seen.add(p.sku); return true; });

      // ── 8. Build response messages ──────────────────────────────────────
      if (physics.isSystem && systemGroups.length > 0) {
        // System answer: show per-subsystem product cards immediately (grounded,
        // client-side), then replace an intro placeholder with ranked main-actuator
        // options from groq-advisor — the SAME hardened, catalog-grounded pipeline
        // machine-builder uses, instead of chat's own free-text design generation.
        const introText = isSv
          ? `Pick & place-system — hämtar rekommenderade komponenter...`
          : `Pick & place system — fetching recommended components...`;
        setMsgs((m) => [...m, { role: "assistant", text: introText }]);

        for (const grp of systemGroups) {
          setMsgs((m) => [
            ...m,
            { role: "assistant", text: grp.label },
            { role: "products" as MsgRole, products: grp.products },
          ]);
        }

        // Async: replace intro with ranked options from groq-advisor
        advisorOptionsCall(q, locale).then((result) => {
          setMsgs((m) => {
            let idx = -1;
            for (let i = m.length - 1; i >= 0; i--) {
              if (m[i].text === introText) { idx = i; break; }
            }
            const optMsg: Msg = {
              role: "advisor-options" as MsgRole,
              text: result.summary,
              advisorOptions: result.options,
              advisorRequirements: result.requirements,
              advisorSakerhet: result.sakerhet,
              advisorFraga: q,
            };
            if (idx === -1) return [...m, optMsg];
            return [...m.slice(0, idx), optMsg, ...m.slice(idx + 1)];
          });
        }).catch(() => {
          // On failure, leave the product cards — they are still useful. Remove
          // the "fetching..." placeholder rather than leave it stuck.
          setMsgs((m) => m.filter((msg) => msg.text !== introText));
        });
      } else {
        // Produktfrågor går genom samma härdade motor som maskinbyggaren.
        //
        // Hittat 2026-10-02 (granskning med en livsmedelsfråga): grenen här
        // visade katalogträffar under rubriken "uppfyller de tekniska kraven"
        // och bad sedan språkmodellen "förklara varför dessa produkter är rätt
        // dimensionerade för kravet". En fråga som förutsätter svaret får ett
        // svar som försvarar det: en cylinder med 10 mm slag mot ett krav på
        // 50 mm kallades "IP69K-klassad" -- katalogen har ingen IP-uppgift för
        // den -- och en extern stötdämpare skulle "realisera" de resterande
        // 40 mm. Motorn har slag-, kraft- och miljöfilter, skriver bara om det
        // som står i datat och redovisar det som inte uppfylls som nackdel.
        const vantar = isSv ? "Väljer komponenter mot kraven…" : "Selecting components against the requirements…";
        setMsgs((m) => [...m, { role: "assistant", text: vantar }]);
        const svar = await advisorOptionsCall(q, locale).catch(() => null);
        const valda = new Set((svar?.options ?? []).map((o) => o.sku));
        setMsgs((m) => {
          const utan = m.filter((msg) => msg.text !== vantar);
          if (!svar?.options?.length) return utan;
          return [...utan, {
            role: "advisor-options" as MsgRole,
            text: svar.summary,
            advisorOptions: svar.options,
            advisorRequirements: svar.requirements,
            advisorSakerhet: svar.sakerhet,
            advisorFraga: q,
          }];
        });

        // Övriga katalogträffar är ett komplement att bläddra i, inte ett
        // påstående om att de uppfyller kraven.
        const ovriga = deduped.filter((p) => !valda.has(p.sku)).slice(0, 4);
        if (ovriga.length > 0) {
          const rubrik = svar?.options?.length
            ? (isSv ? "Fler artiklar i katalogen för samma sökning:" : "More catalogue items for the same search:")
            : (isSv
              ? "Artiklar i katalogen för sökningen. Motiveringen kunde inte hämtas just nu, så de är inte prövade mot dina krav:"
              : "Catalogue items for the search. The analysis could not be fetched right now, so they have not been checked against your requirements:");
          setMsgs((m) => [
            ...m,
            { role: "assistant", text: rubrik, followups: generateFollowups(aiResult, isSv) },
            { role: "products" as MsgRole, products: ovriga, aiResult },
          ]);
        } else if (!svar?.options?.length) {
          const noMatch = isSv
            ? `Inga produkter i katalogen uppfyller de beräknade kraven (min borr ${physics.minBore_mm ?? "—"} mm, min slag ${physics.minStroke_mm ?? "—"} mm). Kontakta oss via Rådgivaren för en offert på rätt storlek.`
            : `No products in the catalog meet the calculated requirements (min bore ${physics.minBore_mm ?? "—"} mm, min stroke ${physics.minStroke_mm ?? "—"} mm). Contact us via the Advisor for a custom quote.`;
          setMsgs((m) => [...m, { role: "assistant", text: noMatch }]);
        }
      }

    } catch (e) {
      console.error(e);
      setMsgs((m) => [...m, { role: "assistant", text: t("chatPage.errorSv") }]);
    } finally {
      setBusy(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }

  async function sendWithImage(file: File, question: string) {
    if (busy) return;
    // Capture history before adding the new message
    const history = buildHistory(msgs);
    // Use the already-computed data URL (from handleImageSelect) — no objectURL to revoke
    const preview = imagePreview ?? "";
    const label = question.trim() || (isSv ? "Identifiera denna komponent" : "Identify this component");
    setMsgs((m) => [...m, { role: "user", text: label, imagePreview: preview || undefined }]);
    setBusy(true);
    setImageFile(null);
    setImagePreview(null);
    setText("");

    try {
      const { data: imageBase64, mime_type: mimeType } = await fileToBase64(file);
      const result = await visionChat({ data: { imageBase64, mimeType, question: label, locale, history } });
      setMsgs((m) => [...m, { role: "assistant", text: result.text }]);

      // If vision gave us a search query, auto-run product search
      if (result.searchQuery && catalog) {
        const aiResult = await aiSearch({ data: { query: result.searchQuery, locale } });
        if (aiResult.ranked_skus?.length || aiResult.keywords?.length) {
          let found = catalog.filter((p) =>
            aiResult.ranked_skus?.includes(p.sku) ||
            aiResult.keywords?.some((k) => `${p.name} ${p.name_en ?? ""}`.toLowerCase().includes(k.toLowerCase()) || p.sku.toLowerCase().includes(k.toLowerCase()))
          ).slice(0, 6);
          if (found.length) {
            setMsgs((m) => [...m, {
              role: "assistant",
              text: isSv ? `Hittade ${found.length} relaterade produkter:` : `Found ${found.length} related products:`,
            }, { role: "products", products: found, aiResult }]);
          }
        }
      }
    } catch (err) {
      console.error("Vision chat error:", err);
      setMsgs((m) => [...m, { role: "assistant", text: isSv ? "Bildanalys misslyckades." : "Image analysis failed." }]);
    }
    setBusy(false);
    setTimeout(() => inputRef.current?.focus(), 100);
  }

  function send() {
    if (imageFile) {
      sendWithImage(imageFile, text);
      return;
    }
    if (!text.trim()) return;
    const q = text.trim();
    setText("");
    sendQuery(q);
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function clearImage() {
    setImageFile(null);
    setImagePreview(null);
  }

  function toggleCompare(sku: string) {
    setCompare((c) => (c.includes(sku) ? c.filter((s) => s !== sku) : c.length >= 4 ? c : [...c, sku]));
  }

  // Only show messages after the initial greeting (index 0)
  const visibleMsgs = msgs.slice(1);

  return (
    <div className="container-page py-6 max-w-4xl">

      {/* Input — always at top */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {/* Image preview strip */}
        {imagePreview && (
          <div className="px-3 pt-3 flex items-start gap-2">
            <div className="relative">
              <img src={imagePreview} alt="Vald bild" className="h-16 w-16 object-cover rounded-md border border-border" />
              <button
                onClick={clearImage}
                className="absolute -top-1.5 -right-1.5 size-4 rounded-full bg-destructive text-white text-[10px] flex items-center justify-center leading-none"
              >✕</button>
            </div>
            <p className="text-xs text-muted-foreground pt-1">
              {isSv ? "Bild bifogad — skriv en fråga eller skicka direkt för identifiering" : "Image attached — add a question or send for identification"}
            </p>
          </div>
        )}
        <div className="p-3 flex gap-2">
          {/* Hidden file input */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImageSelect}
          />
          {/* Image button */}
          <button
            onClick={() => imageInputRef.current?.click()}
            disabled={busy}
            title={isSv ? "Bifoga bild på komponent eller maskin" : "Attach image of component or machine"}
            className={`px-2.5 py-2.5 rounded-md border transition flex-shrink-0 text-base ${
              imageFile
                ? "border-info bg-info/10 text-info"
                : "border-border text-muted-foreground hover:border-info hover:text-info"
            } disabled:opacity-40`}
          >
            <Camera className="size-4" aria-hidden />
          </button>
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
            placeholder={imageFile
              ? (isSv ? "Vad vill du veta om bilden? (valfritt)" : "What do you want to know about the image? (optional)")
              : t("chatPage.inputPlaceholder")}
            className="flex-1 px-3 py-2.5 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-info/50"
            autoFocus
          />
          <button
            onClick={send}
            disabled={busy || (!text.trim() && !imageFile)}
            className="px-4 py-2.5 rounded-md bg-info text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-40 transition flex items-center gap-1.5"
          >
            {busy
              ? <span className="size-3 rounded-full border-2 border-primary-foreground/40 border-t-primary-foreground animate-spin" />
              : <span>↑</span>}
            {t("chatPage.sendButton")}
          </button>
        </div>
        <p className="px-3 pb-2 -mt-1 text-[11px] text-muted-foreground">{aiVarning(locale)}</p>

        {/* Compare bar */}
        {compare.length > 0 && (
          <div className="px-3 pb-2 flex items-center justify-between border-t border-border pt-2">
            <span className="text-xs text-muted-foreground">{compare.length} {t("chatPage.compareCount")}</span>
            <Link
              to="/$locale/compare"
              params={{ locale }}
              search={{ skus: compare.join(",") }}
              className="text-xs px-3 py-1 rounded-md bg-info text-primary-foreground hover:opacity-90"
            >
              {t("chatPage.compareCount")} {compare.length} →
            </Link>
          </div>
        )}

        {/* Example chips — only before first search */}
        {visibleMsgs.length === 0 && (
          <div className="px-3 pb-3 border-t border-border pt-2">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground mb-2">
              {t("chatPage.tryExample")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(EXAMPLE_QUERIES[locale] ?? EXAMPLE_QUERIES.en).map((q) => (
                <button
                  key={q}
                  onClick={() => { setText(q); inputRef.current?.focus(); }}
                  className="text-[11px] px-2.5 py-1 rounded-full border border-border text-muted-foreground hover:border-info hover:text-info transition"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Loading indicator */}
      {busy && (
        <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <span className="size-5 rounded-full bg-info/15 text-info text-xs flex items-center justify-center shrink-0">✦</span>
          <span className="size-3 rounded-full border-2 border-info/40 border-t-info animate-spin" />
          {t("chatPage.analyzingSv")}
        </div>
      )}

      {/* Results — flow directly below input */}
      {visibleMsgs.length > 0 && (
        <div className="mt-4 space-y-4">
          {visibleMsgs.map((m, i) => {
            if (m.role === "products" && m.products) {
              return (
                <div key={i}>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {m.products.map((p) => (
                      <ProductCard
                        key={p.id}
                        p={p}
                        locale={locale}
                        inCompare={compare.includes(p.sku)}
                        onCompare={() => toggleCompare(p.sku)}
                      />
                    ))}
                  </div>
                </div>
              );
            }
            if (m.role === "advisor-options" && m.advisorOptions) {
              return (
                <div key={i} className="flex items-start gap-2">
                  <span className="size-6 rounded-full bg-info/15 text-info text-xs flex items-center justify-center shrink-0 mt-0.5">✦</span>
                  <div className="space-y-2 max-w-2xl w-full">
                    {/* Säkerheten först: vid vertikal last står kravet på broms
                        här, före sammanfattningen och alternativen. */}
                    {m.advisorSakerhet && (
                      <div role="note" className="rounded-xl px-4 py-3 text-sm bg-warning-surface border border-warning-deep text-warning-deep font-medium">
                        {m.advisorSakerhet}
                      </div>
                    )}
                    {m.text && (
                      <div className="rounded-xl px-4 py-3 text-sm bg-surface-alt border border-border text-foreground">
                        {m.text}
                      </div>
                    )}
                    <div className="space-y-2">
                      {m.advisorOptions.map((opt) => (
                        <AdvisorOptionCard key={opt.sku} opt={opt} requirements={m.advisorRequirements ?? null} isSv={isSv} locale={locale} fraga={m.advisorFraga ?? ""} />
                      ))}
                    </div>
                  </div>
                </div>
              );
            }
            if (m.role === "assistant") {
              return (
                <div key={i} className="flex items-start gap-2">
                  <span className="size-6 rounded-full bg-info/15 text-info text-xs flex items-center justify-center shrink-0 mt-0.5">✦</span>
                  <div className="space-y-2 max-w-2xl w-full">
                    {(m.text || m.sources) && (
                      <div className="rounded-xl px-4 py-3 text-sm bg-surface-alt border border-border text-foreground">
                        {m.text && renderChatText(m.text)}
                        {m.sources && m.sources.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-border/50 flex flex-wrap gap-1">
                            {m.sources.map((s, si) => (
                              <span key={si} className="text-[10px] px-1.5 py-0.5 rounded bg-info/10 text-info/80 font-mono">
                                <FileText className="size-3 inline -mt-0.5 mr-0.5" aria-hidden />{s}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {m.followups && m.followups.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pl-1">
                        {m.followups.map((q) => (
                          <button
                            key={q}
                            onClick={() => { setText(q); inputRef.current?.focus(); }}
                            className="text-[11px] px-3 py-1.5 rounded-full border border-info/40 text-info hover:bg-info/10 transition bg-info/5"
                          >
                            {q} →
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            }
            if (m.role === "user") {
              return (
                <div key={i} className="flex justify-end">
                  <div className="rounded-xl px-4 py-2.5 text-sm bg-primary text-primary-foreground max-w-[80%] space-y-2">
                    {m.imagePreview && (
                      <img src={m.imagePreview} alt="" className="rounded-lg max-h-40 object-contain" />
                    )}
                    {m.text && <div>{m.text}</div>}
                  </div>
                </div>
              );
            }
            return null;
          })}
          <div ref={bottomRef} />
        </div>
      )}
    </div>
  );
}

// ── Advisor option card — mirrors machine-builder's option cards so the "same AI
// voice" is also visually consistent, not just backed by the same data. ──────────
const ADVISOR_BADGE_COLORS: Record<string, string> = {
  "Bästa valet": "bg-success-surface text-success-deep",
  "Best choice": "bg-success-surface text-success-deep",
  "Alternativ": "bg-muted text-muted-foreground",
  "Alternative": "bg-muted text-muted-foreground",
  "Alternativa": "bg-muted text-muted-foreground",
};

function AdvisorOptionCard({ opt, requirements, isSv, locale, fraga }: {
  opt: AdvisorOption; requirements: AdvisorRequirements | null; isSv: boolean; locale: string; fraga: string;
}) {
  // Det som måste läggas till för att alternativet ska hålla, t.ex. bromsen
  // när personal står under lasten. Det får inte bara stå i rutan överst.
  const tillkommer = (opt.kravstatus ?? []).filter((k) => k.utfall === "tillkommer");
  const showForce = requirements?.required_force_n != null && opt.force_n != null;
  const showStroke = requirements?.required_stroke_mm != null && opt.stroke_mm != null;
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${ADVISOR_BADGE_COLORS[opt.badge] ?? "bg-muted text-muted-foreground"}`}>
            {opt.badge}
          </span>
          <span className="font-semibold text-sm text-foreground">{opt.name}</span>
          <span className="font-mono text-xs text-muted-foreground">{opt.sku}</span>
        </div>
        {/* Frågan följer med (granskningen 2026-12-04: maskinbyggaren
            öppnades tom). Samma nyckel som startsidan använder. */}
        <a
          href={`/${locale}/machine-builder`}
          onClick={() => { try { if (fraga.trim()) sessionStorage.setItem("mv_starta", fraga); } catch { /* blockerad lagring */ } }}
          className="text-info text-xs font-medium shrink-0 hover:underline"
        >
          {isSv ? "Fullständig stycklista →" : "Full BOM →"}
        </a>
      </div>
      {tillkommer.map((k, i) => (
        <p key={i} role="note" className="mt-2 rounded-lg border border-warning-deep/40 bg-warning-surface px-3 py-2 text-xs text-warning-deep">
          <span className="font-semibold">⚠️ {k.krav}</span>{k.text ? `: ${k.text}` : ""}
        </p>
      ))}
      {opt.why && <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{opt.why}</p>}
      {/* Motorns för- och nackdelar, som i maskinbyggaren. Utan dem visade
          chatten bara motiveringen -- och tappade just det som är ärligt:
          "IP67, ej IP69K som krävs". */}
      {(opt.pros?.length > 0 || opt.cons?.length > 0) && (
        <div className="mt-2 grid sm:grid-cols-2 gap-x-3">
          <div>
            {opt.pros?.map((p, i) => (
              <div key={i} className="text-xs text-success-deep flex items-start gap-1 mt-1">
                <span className="text-success">✓</span> {p}
              </div>
            ))}
          </div>
          <div>
            {opt.cons?.map((c, i) => (
              <div key={i} className="text-xs text-muted-foreground flex items-start gap-1 mt-1">
                <span>—</span> {c}
              </div>
            ))}
          </div>
        </div>
      )}
      {(showForce || showStroke) && (
        <div className="mt-3 pt-3 border-t border-border/60 flex flex-wrap gap-4">
          {showForce && (
            <AdvisorDimBar
              label={requirements!.pressure_bar
                ? (isSv ? `Kraft @ ${requirements!.pressure_bar} bar` : `Force @ ${requirements!.pressure_bar} bar`)
                : (isSv ? "Matningskraft" : "Feed force")}
              required={requirements!.required_force_n!} available={opt.force_n!} unit="N"
              requiredLabel={isSv ? "Krävs" : "Required"} availableLabel={isSv ? "Ger" : "Delivers"}
            />
          )}
          {showStroke && (
            <AdvisorDimBar
              label={isSv ? "Slaglängd" : "Stroke"}
              required={requirements!.required_stroke_mm!} available={opt.stroke_mm!} unit="mm"
              requiredLabel={isSv ? "Krävs" : "Required"} availableLabel={isSv ? "Klarar" : "Rated"}
            />
          )}
        </div>
      )}
    </div>
  );
}

function AdvisorDimBar({ label, required, available, unit, requiredLabel, availableLabel }: {
  label: string; required: number; available: number; unit: string; requiredLabel: string; availableLabel: string;
}) {
  const max = Math.max(required, available, 1) * 1.05;
  const availPct = Math.min((available / max) * 100, 100);
  const reqPct = Math.min((required / max) * 100, 100);
  const meets = available >= required;
  const margin = required > 0 ? available / required : null;
  return (
    <div className="min-w-[140px] flex-1">
      <div className="flex items-baseline justify-between text-[11px] mb-1">
        <span className="text-muted-foreground">{label}</span>
        <span className={`font-semibold ${meets ? "text-success-deep" : "text-destructive"}`}>
          {margin != null ? `${margin.toFixed(1)}×` : meets ? "✓" : "⚠"}
        </span>
      </div>
      <div className="relative h-2 rounded-full bg-muted overflow-hidden">
        <div className={`absolute inset-y-0 left-0 rounded-full ${meets ? "bg-success" : "bg-destructive/70"}`} style={{ width: `${availPct}%` }} />
        <div className="absolute inset-y-0 w-[2px] bg-foreground/50" style={{ left: `${reqPct}%` }} />
      </div>
      <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-0.5">
        <span>{requiredLabel} {required.toLocaleString()} {unit}</span>
        <span>{availableLabel} {available.toLocaleString()} {unit}</span>
      </div>
    </div>
  );
}

function ProductCard({
  p,
  locale,
  inCompare,
  onCompare,
}: {
  p: ProductRow;
  locale: string;
  inCompare: boolean;
  onCompare: () => void;
}) {
  const tCard = makeT(locale as Locale);
  const [added, setAdded] = useState(false);

  function handleAddToCart() {
    addToShoppingList({ id: p.id, sku: p.sku, name: produktnamn(p, locale) });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  }

  return (
    <div
      className={`rounded-lg border bg-background flex flex-col transition overflow-hidden ${
        inCompare ? "border-info shadow-sm" : "border-border hover:border-info"
      }`}
    >
      <div className="h-28 bg-[#f8f9fb] flex items-center justify-center overflow-hidden">
        <img
          src={getProductImage(p, true)}
          alt={categoryName(p.category.slug, locale, p.category.name)}
          className="w-full h-full object-contain"
          loading="lazy"
        />
      </div>
      <div className="p-3 flex flex-col flex-1">
      <div className="flex justify-between items-start gap-1">
        <div className="text-[10px] text-info font-medium uppercase tracking-wider">{p.brand.name}</div>
        <button
          onClick={onCompare}
          title={tCard("productsPage.compareLink")}
          className={`text-[10px] px-1.5 py-0.5 rounded border transition ${
            inCompare
              ? "border-info bg-info/10 text-info"
              : "border-border text-muted-foreground hover:border-info hover:text-info"
          }`}
        >
          {inCompare ? "✓" : "+"}
        </button>
      </div>
      <Link
        to="/$locale/product/$sku"
        params={{ locale, sku: p.sku } as never}
        className="mt-1 font-medium text-sm text-foreground hover:text-info line-clamp-2 transition"
      >
        {produktnamn(p, locale)}
      </Link>
      <div className="mt-1 text-xs text-muted-foreground">{categoryName(p.category.slug, locale, p.category.name)}</div>

      {Object.keys(p.specs).length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {synligaSpecar(p.specs).slice(0, 2).map(([k, v]) => (
            <span key={k} className="text-[10px] bg-surface-alt px-1.5 py-0.5 rounded text-muted-foreground">
              {specEtikett(k, locale)}: {specVarde(k, v, locale)}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto pt-3 flex items-center justify-end gap-2 border-t border-border mt-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAddToCart}
            className={`text-[11px] font-medium transition ${added ? "text-success-deep" : "text-muted-foreground hover:text-info"}`}
          >
            {added ? "✓" : "+"}
          </button>
          <Link
            to="/$locale/product/$sku"
            params={{ locale, sku: p.sku } as never}
            className="text-xs text-info hover:underline"
          >
            {tCard("chatPage.datasheet")}
          </Link>
        </div>
      </div>
      </div>
    </div>
  );
}
