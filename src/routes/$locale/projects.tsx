import { oversatt } from "@/lib/oversatt";
import { talsprak } from "@/lib/oversatt";
import { sidMeta } from "@/lib/sidmeta";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { makeT, type Locale } from "@/lib/i18n";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { addToShoppingList } from "@/lib/cart";
import { antalForpackningar } from "@/lib/priser";
import { hamtaPublikaPriser } from "@/lib/priser-hamta";
import { FileText, Ruler } from "lucide-react";

export const Route = createFileRoute("/$locale/projects")({
  head: ({ params }) => sidMeta("projects", params.locale),
  component: ProjectsPage,
});

interface ProjectRow {
  id: string;
  name: string;
  description: string | null;
  locale: string;
  answers: Record<string, string>;
  bom_lines: BomLineSaved[];
  typ?: string;
  created_at: string;
  updated_at: string;
}

interface BomLineSaved {
  sku: string;
  role: string;
  qty: number;
  unit_price?: number;
}

function ProjectsPage() {
  const { locale } = Route.useParams();
  const t = makeT(locale as Locale);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  // Track which SKUs have been added to the offert list in this session
  const [addedSkus, setAddedSkus] = useState<Set<string>>(new Set());
  const addedTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    if (!user) return;
    supabase
      .from("projects")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .then(({ data }) => {
        setProjects((data as unknown as ProjectRow[]) ?? []);
        setLoading(false);
      });
  }, [user]);

  async function deleteProject(id: string) {
    if (!window.confirm(t("projects.confirmDelete"))) return;
    setDeleting(id);
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) {
      setDeleting(null);
      window.alert(`${t("projects.deleteFailed")} (${error.message})`);
      return;
    }
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setDeleting(null);
  }

  function openProject(project: ProjectRow) {
    try {
      sessionStorage.setItem("mv_load_project", JSON.stringify({
        id: project.id,
        name: project.name,
        description: project.description,
        answers: project.answers,
        bom_lines: project.bom_lines,
        locale: project.locale,
      }));
    } catch {
      // sessionStorage kan vara blockerat i privat läge
    }
    navigate({ to: "/$locale/machine-builder" as never, params: { locale } as never });
  }

  /**
   * En sparad stycklista bär bara SKU -- inget produkt-id. Raden skickade
   * därför SKU:n som id, och submit_rfq dog på uuid-casten: hela
   * offertförfrågan föll på en enda rad. Slå upp produkten i stället, och
   * lägg raden som en kodrad när SKU:n inte finns i katalogen (SPECIFY,
   * CUSTOM-SOLUTION och varningsrader har ingen produkt).
   */
  async function addLineToOffert(line: BomLineSaved) {
    const { data: produkt } = await supabase
      .from("products")
      .select("id, name")
      .eq("sku", line.sku)
      .maybeSingle();
    addToShoppingList(
      produkt
        ? { id: produkt.id, sku: line.sku, name: produkt.name || line.role || line.sku }
        : { id: null, sku: line.sku, name: line.role || line.sku, order_code: line.sku },
      // Stycklistan räknar stycken; det som säljs i förpackning räknas om.
      antalForpackningar(line.qty, (await hamtaPublikaPriser([line.sku]))[line.sku]?.forpackning ?? 1),
    );
    setAddedSkus((prev) => new Set(prev).add(line.sku));
    if (addedTimers.current[line.sku]) clearTimeout(addedTimers.current[line.sku]);
    addedTimers.current[line.sku] = setTimeout(() => {
      setAddedSkus((prev) => { const s = new Set(prev); s.delete(line.sku); return s; });
    }, 2000);
  }

  async function addAllToOffert(lines: BomLineSaved[]) {
    // I tur och ordning: varje rad slår upp sin produkt, och listan läses och
    // skrivs i localStorage -- parallella anrop skulle skriva över varandra.
    for (const l of lines) await addLineToOffert(l);
  }

  if (!user) {
    return (
      <div className="container-page py-20 text-center">
        <p className="text-muted-foreground mb-4">{t("projects.notLoggedIn")}</p>
        <Link to="/$locale/login" params={{ locale }}
          className="inline-flex h-10 items-center px-6 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors">
          {t("auth.submitLogin")}
        </Link>
      </div>
    );
  }

  return (
    <div className="container-page py-10 max-w-4xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-primary">{t("projects.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("projects.subtitle")}</p>
        </div>
        <Link to="/$locale/machine-builder" params={{ locale }}
          className="inline-flex h-10 items-center gap-2 px-4 rounded-lg bg-cta text-cta-foreground text-sm font-semibold shadow-xs hover:bg-cta-hover active:translate-y-px transition-[background-color,transform]">
          ✦ {t("nav.machineBuilder")}
        </Link>
      </div>

      {/* Portal tabs */}
      <div className="flex gap-1 mb-8 border-b border-line">
        {[
          { to: "/$locale/projects", label: t("projects.title") },
          { to: "/$locale/orders",   label: t("ordersPage.myOrders") },
          { to: "/$locale/profile",  label: t("profilePage.title") },
        ].map((tab) => (
          <Link key={tab.to} to={tab.to as never} params={{ locale } as never}
            className="px-4 py-2 text-sm font-medium border-b-2 -mb-px transition"
            activeProps={{ className: "border-primary text-foreground" }}
            inactiveProps={{ className: "border-transparent text-muted-foreground hover:text-foreground" }}>
            {tab.label}
          </Link>
        ))}
      </div>

      {/* Project list */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="kort h-28 animate-pulse bg-muted/60" />)}
        </div>
      ) : projects.length === 0 ? (
        <div className="kort text-center py-16 px-6">
          <Ruler className="size-10 mx-auto mb-3 text-muted-foreground" aria-hidden />
          <p className="text-muted-foreground text-sm">{t("projects.empty")}</p>
          <Link to="/$locale/machine-builder" params={{ locale }}
            className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-cta px-4 text-sm font-semibold text-cta-foreground shadow-xs hover:bg-cta-hover active:translate-y-px transition-[background-color,transform]">
            ✦ {t("nav.machineBuilder")}
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {projects.map((project) => {
            const lines = Array.isArray(project.bom_lines) ? project.bom_lines : [];
            const isExpanded = expandedId === project.id;

            return (
              <div key={project.id} className="kort overflow-hidden transition-shadow hover:shadow-md">
                {/* Header row */}
                <div className="p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-foreground break-words">{project.name}</span>
                        <span className="text-xs text-muted-foreground">{lines.length} {t("projects.bomLines")}</span>
                      </div>
                      {project.description && (
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{project.description}</p>
                      )}
                      <p className="text-xs text-muted-foreground mt-1">
                        {t("projects.createdAt")}{" "}
                        {new Date(project.updated_at).toLocaleDateString(talsprak(locale), {
                          year: "numeric", month: "short", day: "numeric",
                        })}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {/* Expand BOM */}
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : project.id)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-surface text-foreground/80 hover:text-foreground hover:border-primary/40 transition-colors"
                      >
                        {isExpanded ? `▲ ${oversatt(locale, "Dölj", "Hide")}` : `▼ ${t("nav.products")} (${lines.length})`}
                      </button>
                      {project.typ === "befintlig_maskin" ? (
                        // En befintlig maskin har ingen stycklista att bygga vidare på
                        // i maskinbyggaren; den öppnas i PLC-modulen.
                        <Link
                          to="/$locale/plc/$projektId"
                          params={{ locale, projektId: project.id }}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                        >
                          {/* Den öppnas i PLC-modulen, inte i maskinbyggaren. */}
                          {t("nav.plc")}
                        </Link>
                      ) : (
                        <>
                          <button
                            onClick={() => openProject(project)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                          >
                            {t("projects.loadProject")}
                          </button>
                          <Link
                            to="/$locale/plc/$projektId"
                            params={{ locale, projektId: project.id }}
                            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-surface text-foreground/80 hover:text-foreground hover:border-primary/40 transition-colors"
                          >
                            {t("nav.plc")}
                          </Link>
                        </>
                      )}
                      <button
                        onClick={() => deleteProject(project.id)}
                        disabled={deleting === project.id}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-surface text-muted-foreground hover:text-danger-deep hover:border-danger-deep/40 transition-colors disabled:opacity-40"
                      >
                        {deleting === project.id ? "..." : t("projects.deleteProject")}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expandable BOM panel */}
                {isExpanded && (
                  <div className="border-t border-line bg-surface-alt/60 px-5 py-4 rorelse-fram">
                    {lines.length > 0 ? (
                      <>
                        <div className="space-y-2 mb-4">
                          {lines.map((line, i) => {
                            const added = addedSkus.has(line.sku);
                            return (
                              <div key={i} className="flex items-center justify-between gap-3 text-sm py-1.5 border-b border-line last:border-0">
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="text-xs text-muted-foreground shrink-0 w-6 text-right">{line.qty}×</span>
                                  <div className="min-w-0">
                                    <Link
                                      to="/$locale/product/$sku"
                                      params={{ locale, sku: line.sku } as never}
                                      className="font-mono text-xs text-info hover:underline block"
                                    >
                                      {line.sku}
                                    </Link>
                                    <span className="text-xs text-muted-foreground truncate block">{line.role}</span>
                                  </div>
                                </div>
                                <button
                                  onClick={() => addLineToOffert(line)}
                                  className={`shrink-0 text-xs px-3 py-1 rounded-md font-medium transition ${
                                    added
                                      ? "bg-success/15 text-success-deep"
                                      : "border border-border hover:border-info hover:text-info text-muted-foreground"
                                  }`}
                                >
                                  {added ? `✓ ${oversatt(locale, "Tillagd", "Added")}` : `+ ${t("nav.shoppingList")}`}
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            onClick={() => addAllToOffert(lines)}
                            className="text-xs px-3 py-1.5 rounded-lg bg-cta text-cta-foreground hover:bg-cta-hover transition-colors font-semibold"
                          >
                            <FileText className="size-4 inline -mt-0.5 mr-1" aria-hidden />{oversatt(locale, "Lägg alla i korgen", "Add all to cart")}
                          </button>
                          <Link
                            to="/$locale/products"
                            params={{ locale }}
                            className="text-xs px-3 py-1.5 rounded-md border border-border text-muted-foreground hover:border-info hover:text-info transition"
                          >
                            + {oversatt(locale, "Lägg till fler från katalogen", "Add more from the catalogue")} →
                          </Link>
                        </div>
                      </>
                    ) : (
                      /* Empty BOM — guide user to catalog */
                      <div className="text-center py-6">
                        <p className="text-sm text-muted-foreground mb-3">{oversatt(locale, "Inga produkter i projektet än.", "No products in this project yet.")}</p>
                        <div className="flex flex-wrap gap-2 justify-center">
                          <button
                            onClick={() => openProject(project)}
                            className="text-xs px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition"
                          >
                            ✦ {t("nav.machineBuilder")}
                          </button>
                          <Link
                            to="/$locale/products"
                            params={{ locale }}
                            className="text-xs px-3 py-1.5 rounded-md border border-border text-muted-foreground hover:border-info hover:text-info transition"
                          >
                            {oversatt(locale, "Bläddra i katalogen", "Browse the catalogue")} →
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
