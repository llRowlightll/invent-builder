import { sidMeta } from "@/lib/sidmeta";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { makeT, type Locale } from "@/lib/i18n";
import { loadCatalog } from "@/lib/catalog";
import type { ProductRow } from "@/lib/types";
import { getProductImage } from "@/lib/product-images";
import { addToShoppingList } from "@/lib/cart";
import { categoryName } from "@/lib/categories";
import { cylinderstandard } from "@/lib/likvardiga";
import { oversatt } from "@/lib/oversatt";
import { hamtaPublikaPriser } from "@/lib/priser-hamta";
import type { PubliktPris } from "@/lib/priser";
import { Prisrad } from "@/components/Prisrad";
import { ArrowLeft, Check, Download, Plus, Search, ShoppingCart, X } from "lucide-react";
import { produktnamn } from "@/lib/produktnamn";
import { arKalla, specEtikett, specVarde } from "@/lib/spec-format";
import { textparametrar } from "@/lib/sokparam";

// Utanför rutten: skriven på plats tappar TypeScript parametrarnas namn.
const lasAdressen = textparametrar("skus");

export const Route = createFileRoute("/$locale/compare")({
  validateSearch: lasAdressen,
  head: ({ params }) => sidMeta("compare", params.locale),
  component: ComparePage,
});

// ─── Spec grouping ──────────────────────────────────────────────────────────
type SpecGroup = { label: string; icon: string; rows: SpecRowDef[] };
type SpecRowDef =
  | { kind: "flat"; label: string; get: (p: ProductRow) => string }
  | { kind: "spec"; label: string; key: string };

function mm(v: number | null) { return v != null ? `${v} mm` : "—"; }

// All labels come from locale files — no hardcoded Swedish
function makeSpecGroups(t: ReturnType<typeof makeT>, locale: string): SpecGroup[] {
  return [
    {
      label: t("comparePage.group_logistics"),
      icon: "",
      rows: [
        { kind: "flat", label: t("comparePage.label_brand"),        get: (p) => p.brand.name },
        { kind: "flat", label: t("comparePage.label_category"),     get: (p) => categoryName(p.category.slug, locale, p.category.name) },
        { kind: "spec", label: t("comparePage.label_type"),         key: "type" },
        { kind: "spec", label: t("comparePage.label_cylinder_type"),key: "cylinder_type" },
        { kind: "spec", label: t("comparePage.label_actuator_type"),key: "actuator_type" },
        { kind: "spec", label: t("comparePage.label_gripper_type"), key: "gripper_type" },
        { kind: "spec", label: t("comparePage.label_series"),       key: "series" },
        { kind: "spec", label: t("comparePage.label_application"),  key: "application" },
        { kind: "flat", label: t("comparePage.label_availability"),
            get: (p) => p.availability === "stock" ? t("comparePage.label_in_stock") : p.availability === "order" ? t("comparePage.label_order") : p.availability ?? "—" },
        { kind: "flat", label: t("comparePage.label_weight"),       get: (p) => p.weight_kg != null ? `${p.weight_kg} kg` : "—" },
        { kind: "spec", label: t("comparePage.label_weight"),       key: "weight" },
      ],
    },
    {
      label: t("comparePage.group_dimensions"),
      icon: "",
      rows: [
        { kind: "spec", label: t("comparePage.label_bore"),        key: "bore_mm" },
        { kind: "spec", label: t("comparePage.label_bore"),        key: "bore_diameter_mm" },
        { kind: "spec", label: t("comparePage.label_bore"),        key: "bore_diameter" },
        { kind: "spec", label: t("comparePage.label_inner_dia"),   key: "inner_diameter_mm" },
        { kind: "spec", label: t("comparePage.label_outer_dia"),   key: "outer_diameter_mm" },
        { kind: "spec", label: t("comparePage.label_tube_dia"),    key: "tube_od_mm" },
        { kind: "spec", label: t("comparePage.label_max_stroke"),  key: "stroke_max" },
        { kind: "spec", label: t("comparePage.label_max_stroke"),  key: "max_stroke" },
        { kind: "spec", label: t("comparePage.label_max_stroke"),  key: "stroke_mm" },
        { kind: "spec", label: t("comparePage.label_stroke_range"),key: "stroke_range" },
        { kind: "spec", label: t("comparePage.label_bore_range"),  key: "bore_range" },
        { kind: "flat", label: t("comparePage.label_length"),      get: (p) => mm(p.length_mm) },
        { kind: "flat", label: t("comparePage.label_width"),       get: (p) => mm(p.width_mm) },
        { kind: "flat", label: t("comparePage.label_height"),      get: (p) => mm(p.height_mm) },
        { kind: "spec", label: t("comparePage.label_length_m"),    key: "length_m" },
        { kind: "spec", label: t("comparePage.label_body_red"),    key: "body_length_reduction_pct" },
        { kind: "spec", label: t("comparePage.label_jaw_width"),   key: "jaw_width_mm" },
        { kind: "spec", label: t("comparePage.label_jaw_stroke"),  key: "jaw_stroke_per_side" },
        { kind: "spec", label: t("comparePage.label_jaw_angle"),   key: "jaw_opening_angle" },
        { kind: "spec", label: t("comparePage.label_rot_angle"),   key: "rotation_angle" },
        { kind: "spec", label: t("comparePage.label_repeat"),      key: "repeatability_mm" },
      ],
    },
    {
      label: t("comparePage.group_performance"),
      icon: "",
      rows: [
        { kind: "spec", label: t("comparePage.label_max_pressure"), key: "max_pressure" },
        { kind: "spec", label: t("comparePage.label_max_pressure"), key: "max_pressure_bar" },
        { kind: "spec", label: t("comparePage.label_op_pressure"),  key: "operating_pressure" },
        { kind: "spec", label: t("comparePage.label_supply_pres"),  key: "supply_pressure" },
        { kind: "spec", label: t("comparePage.label_piston_force"), key: "piston_force_6bar_N" },
        { kind: "spec", label: t("comparePage.label_grip_force"),   key: "gripping_force_N" },
        { kind: "spec", label: t("comparePage.label_clamp_force"),  key: "clamping_force" },
        { kind: "spec", label: t("comparePage.label_thrust"),       key: "thrust_force" },
        { kind: "spec", label: t("comparePage.label_torque"),       key: "torque" },
        { kind: "spec", label: t("comparePage.label_max_speed"),    key: "max_speed" },
        { kind: "spec", label: t("comparePage.label_flow_rate"),    key: "flow_rate_l_min" },
        { kind: "spec", label: t("comparePage.label_vacuum"),       key: "vacuum_level" },
        { kind: "spec", label: t("comparePage.label_num_jaws"),     key: "number_of_jaws" },
      ],
    },
    {
      label: t("comparePage.group_valve"),
      icon: "",
      rows: [
        { kind: "spec", label: t("comparePage.label_valve_fn"),     key: "function" },
        { kind: "spec", label: t("comparePage.label_valve_std"),    key: "valve_standard" },
        { kind: "spec", label: t("comparePage.label_stations"),     key: "stations" },
        { kind: "spec", label: t("comparePage.label_valve_slices"), key: "valve_slices" },
        { kind: "spec", label: t("comparePage.label_port_size"),    key: "port_size" },
        { kind: "spec", label: t("comparePage.label_connection"),   key: "connection" },
        { kind: "spec", label: t("comparePage.label_thread"),       key: "thread" },
        { kind: "spec", label: t("comparePage.label_flow_dir"),     key: "flow_direction" },
        { kind: "spec", label: t("comparePage.label_filter_grade"), key: "filter_grade" },
        { kind: "spec", label: t("comparePage.label_sealed_bore"),  key: "sealed_bore" },
        { kind: "spec", label: t("comparePage.label_solenoid_v"),   key: "solenoid_voltage" },
        { kind: "spec", label: t("comparePage.label_actuation"),    key: "actuation" },
        { kind: "spec", label: t("comparePage.label_drive"),        key: "drive" },
        { kind: "spec", label: t("comparePage.label_slide_type"),   key: "slide_type" },
      ],
    },
    {
      label: t("comparePage.group_environment"),
      icon: "",
      rows: [
        { kind: "flat", label: t("comparePage.label_ip_rating"),   get: (p) => p.ip_rating ?? "—" },
        { kind: "spec", label: t("comparePage.label_ip_rating"),   key: "ip_rating" },
        { kind: "spec", label: t("comparePage.label_temp_range"),  key: "temp_range" },
        { kind: "spec", label: t("comparePage.label_medium"),      key: "medium" },
        { kind: "spec", label: t("comparePage.label_clean_room"),  key: "clean_room_compatible" },
      ],
    },
    {
      label: t("comparePage.group_construction"),
      icon: "",
      rows: [
        { kind: "spec", label: t("comparePage.label_standard"),      key: "standard" },
        { kind: "spec", label: t("comparePage.label_mode_of_op"),  key: "mode_of_operation" },
        { kind: "spec", label: t("comparePage.label_material"),    key: "material" },
        { kind: "spec", label: t("comparePage.label_material"),    key: "body_material" },
        { kind: "spec", label: t("comparePage.label_guide_type"),  key: "guide_type" },
        { kind: "spec", label: t("comparePage.label_cushioning"),  key: "cushioning_types" },
        { kind: "spec", label: t("comparePage.label_pos_sensing"), key: "position_sensing" },
        { kind: "spec", label: t("comparePage.label_pos_output"),  key: "position_output" },
        { kind: "spec", label: t("comparePage.label_special"),     key: "special_features" },
        { kind: "spec", label: t("comparePage.label_note"),        key: "note" },
      ],
    },
    {
      label: t("comparePage.group_electrical"),
      icon: "",
      rows: [
        { kind: "flat", label: t("comparePage.label_voltage"),    get: (p) => p.voltage ?? "—" },
        { kind: "flat", label: t("comparePage.label_fieldbus"),   get: (p) => p.fieldbus ?? "—" },
        { kind: "spec", label: t("comparePage.label_voltage"),    key: "voltage" },
        { kind: "spec", label: t("comparePage.label_fieldbus"),   key: "fieldbus" },
      ],
    },
  ];
}

// Build a unique list of rows (merge rows with same label, remove rows where all products return "—")
function buildRows(group: SpecGroup, compared: ProductRow[], locale?: string): Array<{ label: string; cells: string[]; isDifferent: boolean }> {
  // Group rows by label so e.g. bore_mm + bore_diameter_mm + bore_diameter all merge into one "Borrdiameter" row
  type RowDef = SpecRowDef & { _label: string };
  const byLabel = new Map<string, RowDef[]>();

  for (const row of group.rows) {
    // Samma etikett är samma rad, oavsett om värdet kommer ur en kolumn
    // (ip_rating på produkten) eller en spec. Prefixet "flat:" gav två rader
    // som båda hette "IP-klass".
    const label = row.label;
    if (!byLabel.has(label)) byLabel.set(label, []);
    byLabel.get(label)!.push({ ...row, _label: label });
  }

  const result: Array<{ label: string; cells: string[]; isDifferent: boolean }> = [];

  for (const [, defs] of byLabel) {
    const displayLabel = defs[0].label;

    // For each product, pick the first non-"—" value across all keys for this label
    const cells = compared.map((p) => {
      for (const def of defs) {
        if (def.kind === "flat") {
          const v = def.get(p);
          if (v && v !== "—") return v;
        } else {
          const s = p.specs[def.key];
          if (s) return specVarde(def.key, s, locale);
        }
      }
      return "—";
    });

    const allDash = cells.every((c) => c === "—");
    if (allDash) continue;

    const isDifferent = new Set(cells).size > 1;
    result.push({ label: displayLabel, cells, isDifferent });
  }
  return result;
}

// Extra specs not covered by any group
function extraRows(compared: ProductRow[], groupedKeys: Set<string>, locale: string): Array<{ label: string; cells: string[]; isDifferent: boolean }> {
  const allKeys = new Set<string>();
  compared.forEach((p) => Object.keys(p.specs).forEach((k) => allKeys.add(k)));
  const result: Array<{ label: string; cells: string[]; isDifferent: boolean }> = [];
  Array.from(allKeys).sort().forEach((k) => {
    // Källanteckningar är inga egenskaper: "Standard kalla" stod som en egen rad.
    if (groupedKeys.has(k) || arKalla(k)) return;
    const cells = compared.map((p) => {
      const s = p.specs[k];
      return s ? specVarde(k, s, locale) : "—";
    });
    if (cells.every((c) => c === "—")) return;
    const isDifferent = new Set(cells).size > 1;
    result.push({ label: specEtikett(k, locale), cells, isDifferent });
  });
  return result;
}

function makeGroupedKeys(groups: SpecGroup[]): Set<string> {
  return new Set(
    groups.flatMap((g) => g.rows.filter((r) => r.kind === "spec").map((r) => (r as { kind: "spec"; label: string; key: string }).key))
  );
}

// ─── Component ───────────────────────────────────────────────────────────────

function ComparePage() {
  const { locale } = Route.useParams();
  const { skus } = Route.useSearch();
  const t = makeT(locale as Locale);
  const SPEC_GROUPS = makeSpecGroups(t, locale);
  const GROUPED_SPEC_KEYS = makeGroupedKeys(SPEC_GROUPS);
  const navigate = useNavigate();

  const [items, setItems] = useState<ProductRow[] | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [selected, setSelected] = useState<string[]>(() =>
    skus ? skus.split(",").filter(Boolean) : []
  );
  const [diffOnly, setDiffOnly] = useState(false);
  const [priser, setPriser] = useState<Record<string, PubliktPris>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [addedSku, setAddedSku] = useState<string | null>(null);

  useEffect(() => { loadCatalog().then(setItems); }, []);

  useEffect(() => {
    navigate({
      to: "/$locale/compare", params: { locale },
      search: selected.length ? { skus: selected.join(",") } : {},
      replace: true,
    } as never);
  }, [selected]);

  const compared = useMemo(() => {
    if (!items || !selected.length) return [];
    return selected.map((s) => items.find((p) => p.sku === s)).filter(Boolean) as ProductRow[];
  }, [items, selected]);

  const valda = compared.map((p) => p.sku).join(",");
  useEffect(() => {
    if (valda) void hamtaPublikaPriser(valda.split(",")).then((nya) => setPriser((gamla) => ({ ...gamla, ...nya })));
  }, [valda]);

  // Ett färdigt exempel för den som öppnar sidan från menyn: samma standard
  // och borrning från olika fabrikat, alltså cylindrar som kan byta plats.
  const exempel = useMemo(() => {
    const perMarke = new Map<string, ProductRow>();
    for (const p of items ?? []) {
      const std = cylinderstandard(String(p.specs.standard?.value ?? ""));
      if (std === "ISO 15552" && String(p.specs.bore_mm?.value) === "50" && !perMarke.has(p.brand.slug)) perMarke.set(p.brand.slug, p);
    }
    return [...perMarke.values()].slice(0, 4);
  }, [items]);

  const lockedCategory = compared[0]?.category ?? null;

  const pickerItems = useMemo(() => {
    if (!items) return [];
    const q = pickerSearch.toLowerCase();
    return items
      .filter((p) => {
        if (lockedCategory && p.category.slug !== lockedCategory.slug) return false;
        if (q && !`${p.sku} ${p.name} ${p.brand.name}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.brand.name.localeCompare(b.brand.name))
      .slice(0, 80);
  }, [items, pickerSearch, lockedCategory]);

  function toggle(sku: string) {
    setSelected((prev) =>
      prev.includes(sku)
        ? prev.filter((s) => s !== sku)
        : prev.length >= 4 ? prev : [...prev, sku]
    );
  }

  function quickAdd(p: ProductRow) {
    addToShoppingList({ id: p.id, sku: p.sku, name: produktnamn(p, locale) });
    setAddedSku(p.sku);
    setTimeout(() => setAddedSku(null), 1800);
  }

  // Stats
  const diffCount = useMemo(() => {
    if (!compared.length) return 0;
    let n = 0;
    SPEC_GROUPS.forEach((g) => {
      buildRows(g, compared, locale).forEach((r) => { if (r.isDifferent) n++; });
    });
    extraRows(compared, GROUPED_SPEC_KEYS, locale).forEach((r) => { if (r.isDifferent) n++; });
    return n;
  }, [compared]);

  // Download comparison as CSV
  function downloadCSV() {
    if (!compared.length) return;
    const allRows: Array<{ label: string; cells: string[] }> = [];
    SPEC_GROUPS.forEach((g) => buildRows(g, compared, locale).forEach((r) => allRows.push(r)));
    extraRows(compared, GROUPED_SPEC_KEYS, locale).forEach((r) => allRows.push(r));

    const header = [oversatt(locale, "Specifikation", "Specification"), ...compared.map((p) => `${p.brand.name} – ${p.name} (${p.sku})`)];
    const lines = [header, ...allRows.map((r) => [r.label, ...r.cells])];
    const csv = lines.map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = oversatt(locale, "jamforelse.csv", "comparison.csv"); a.click();
    URL.revokeObjectURL(url);
  }

  const cols = compared.length;

  // Jämförelser via länk kan blanda produktgrupper.
  const isMixedCategories = new Set(compared.map((p) => p.category.slug)).size > 1;
  const visas = (r: { isDifferent: boolean }) => r.isDifferent || !diffOnly;

  return (
    <div className="container-page py-8 max-w-6xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("comparePage.title")}</h1>
          <p className="mt-1.5 max-w-prose text-sm text-muted-foreground">
            {oversatt(locale, "Välj upp till fyra produkter ur samma produktgrupp. Skillnaderna markeras.", "Choose up to four products from the same product group. The differences are highlighted.")}
          </p>
        </div>
        <Link to="/$locale/products" params={{ locale }} className="inline-flex min-h-10 items-center gap-1.5 text-sm text-info hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> {t("comparePage.browseProducts")}
        </Link>
      </div>

      {isMixedCategories && (
        <div role="status" className="mb-5 rounded-lg border border-warning-deep/25 bg-warning-surface px-4 py-3 text-sm text-warning-deep">
          <strong>{t("comparePage.mixedWarning")}</strong>{" "}
          ({compared.map((p) => `${p.brand.name}: ${categoryName(p.category.slug, locale, p.category.name)}`).join(", ")}).{" "}
          {t("comparePage.specsNotComp")}.
        </div>
      )}

      {!items ? (
        <p className="py-16 text-center text-sm text-muted-foreground" role="status">{t("common.loading")}</p>
      ) : (
      <>
      {(compared.length > 0 || pickerOpen) && (
        <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          {compared.length >= 2 && (
            <label className="flex min-h-10 cursor-pointer select-none items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 rounded border-border accent-info" checked={diffOnly} onChange={(e) => setDiffOnly(e.target.checked)} />
              {t("comparePage.onlyDiffs")} ({diffCount})
            </label>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-4">
            {compared.length >= 2 && (
              <button type="button" onClick={downloadCSV} className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                <Download className="size-4" aria-hidden /> {oversatt(locale, "Ladda ner (CSV)", "Download (CSV)")}
              </button>
            )}
            {compared.length > 0 && (
              <button type="button" onClick={() => { setSelected([]); setPickerOpen(false); }} className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground hover:text-destructive">
                <X className="size-4" aria-hidden /> {oversatt(locale, "Rensa alla", "Clear all")}
              </button>
            )}
            <button type="button" onClick={() => setPickerOpen((v) => !v)} aria-expanded={pickerOpen} aria-controls="produktval"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium hover:border-info hover:text-info">
              <Plus className="size-4" aria-hidden /> {t("comparePage.addProduct")} ({selected.length}/4)
            </button>
          </div>
        </div>
      )}

      {pickerOpen && (
        <section id="produktval" aria-labelledby="produktval-rubrik" className="mb-6 overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-alt/40 px-4 py-2">
            <h2 id="produktval-rubrik" className="text-sm font-semibold">
              {t("comparePage.addProduct")}
              {lockedCategory && <span className="ml-2 font-normal text-muted-foreground">{categoryName(lockedCategory.slug, locale, lockedCategory.name)}</span>}
            </h2>
            <button type="button" onClick={() => setPickerOpen(false)} aria-label={t("common.close")} className="grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-surface-alt hover:text-foreground">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <div className="border-b border-border px-3 py-2">
            <label className="relative block">
              <span className="sr-only">{oversatt(locale, "Sök artikelnummer, namn eller fabrikat", "Search part number, name or brand")}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder={oversatt(locale, "Sök artikelnummer, namn eller fabrikat", "Search part number, name or brand")}
                className="h-11 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-base focus:outline-none focus:ring-2 focus:ring-info sm:text-sm"
                autoFocus
              />
            </label>
          </div>
          {pickerItems.length === 0 && <p className="px-4 py-6 text-sm text-muted-foreground">{oversatt(locale, "Ingen produkt matchar sökningen.", "No product matches the search.")}</p>}
          <ul className="grid max-h-80 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {pickerItems.map((p) => {
              const isOn = selected.includes(p.sku);
              const disabled = !isOn && selected.length >= 4;
              return (
                <li key={p.sku} className="border-b border-border">
                  <button
                    type="button"
                    onClick={() => toggle(p.sku)}
                    disabled={disabled}
                    aria-pressed={isOn}
                    className={`flex h-full w-full items-center gap-3 px-4 py-2.5 text-left transition ${isOn ? "bg-info/10" : disabled ? "cursor-not-allowed opacity-40" : "hover:bg-surface-alt"}`}
                  >
                    <img src={getProductImage(p)} alt="" className="size-8 shrink-0 object-contain" loading="lazy" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{produktnamn(p, locale)}</span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">{p.sku}</span>
                    </span>
                    {isOn && <Check className="size-4 shrink-0 text-info" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {compared.length === 0 && !pickerOpen && (
        <div className="rounded-xl border border-border bg-card px-6 py-12 text-center sm:py-16">
          <p className="text-lg font-semibold text-foreground">{t("comparePage.emptyTitle")}</p>
          <p className="mx-auto mt-1.5 max-w-prose text-sm text-muted-foreground">
            {oversatt(locale, "Börja med att välja en produkt. Sedan visas bara produkter ur samma grupp, så att uppgifterna går att jämföra.", "Start by choosing one product. After that only products from the same group are shown, so the data can be compared.")}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => setPickerOpen(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-cta px-5 text-sm font-semibold text-white hover:bg-cta-hover">
              <Plus className="size-4" aria-hidden /> {t("comparePage.addProduct")}
            </button>
            {exempel.length >= 2 && (
              <button type="button" onClick={() => setSelected(exempel.map((p) => p.sku))} className="inline-flex min-h-11 items-center rounded-lg border border-border px-5 text-sm font-medium hover:border-info hover:text-info">
                {oversatt(locale, "Visa ett exempel: ISO 15552, Ø50, {0} fabrikat", "Show an example: ISO 15552, Ø50, {0} brands", [exempel.length])}
              </button>
            )}
          </div>
        </div>
      )}

      {compared.length > 0 && (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("comparePage.title")}>
          <div style={{ minWidth: `calc(9rem + ${cols} * 12rem)` }}>
            <div className="grid" style={{ gridTemplateColumns: KOLUMNER(cols) }}>
              <div />
              {compared.map((p) => {
                const isAdded = addedSku === p.sku;
                return (
                  <div key={p.sku} className="relative mx-1 mb-4 flex flex-col rounded-xl border border-border bg-card p-3">
                    <button type="button" onClick={() => toggle(p.sku)} aria-label={`${t("comparePage.remove")}: ${p.sku}`}
                      className="absolute right-1 top-1 grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-surface-alt hover:text-foreground">
                      <X className="size-4" aria-hidden />
                    </button>
                    <div className="mb-3 flex h-24 items-center justify-center">
                      <img src={getProductImage(p)} alt="" className="h-20 object-contain" />
                    </div>
                    <Link to="/$locale/product/$sku" params={{ locale, sku: p.sku }} className="text-sm font-semibold leading-snug text-foreground hover:text-info">
                      {produktnamn(p, locale)}
                    </Link>
                    <div className="mb-2 mt-0.5 break-all font-mono text-xs text-muted-foreground">{p.sku}</div>
                    <div className="mt-auto">
                      <Prisrad pris={priser[p.sku]} leveransdagar={p.lead_time_days} locale={locale as Locale} />
                      <button type="button" onClick={() => quickAdd(p)}
                        className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-info px-3 text-sm font-medium text-info transition hover:bg-info hover:text-white">
                        {isAdded ? <><Check className="size-4" aria-hidden /> {t("nav.addedToCart")}</> : <><ShoppingCart className="size-4" aria-hidden /> {t("comparePage.addToList")}</>}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {SPEC_GROUPS.map((group) => {
              const rows = buildRows(group, compared, locale).filter(visas);
              return rows.length ? <GroupSection key={group.label} label={group.label} rows={rows} cols={cols} /> : null;
            })}
            {(() => {
              const extras = extraRows(compared, GROUPED_SPEC_KEYS, locale).filter(visas);
              return extras.length ? <GroupSection label={t("comparePage.otherSpecs")} rows={extras} cols={cols} /> : null;
            })()}
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}

const KOLUMNER = (cols: number) => `minmax(9rem, 13rem) repeat(${cols}, minmax(12rem, 1fr))`;

function GroupSection({ label, rows, cols }: {
  label: string;
  rows: Array<{ label: string; cells: string[]; isDifferent: boolean }>;
  cols: number;
}) {
  return (
    <section aria-label={label} className="mb-4 overflow-hidden rounded-lg border border-border">
      <h2 className="bg-surface-alt px-4 py-2 text-sm font-semibold text-foreground">{label}</h2>
      {rows.map((row, i) => (
        <div key={`${row.label}-${i}`} className={`grid border-t border-border ${row.isDifferent ? "bg-info/[0.07]" : "bg-card"}`} style={{ gridTemplateColumns: KOLUMNER(cols) }}>
          <div className="border-r border-border px-3 py-2.5 text-sm font-medium leading-snug text-foreground sm:px-4">{row.label}</div>
          {row.cells.map((cell, ci) => (
            <div key={ci} className={`min-w-0 break-words border-r border-border px-3 py-2.5 text-sm last:border-r-0 sm:px-4 ${cell === "—" ? "text-muted-foreground" : "text-foreground"}`}>
              {cell}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
