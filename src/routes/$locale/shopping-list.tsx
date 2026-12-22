import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { makeT, type Locale } from "@/lib/i18n";
import { useAuth } from "@/lib/auth-context";
import { loadCatalog } from "@/lib/catalog";
import { produktnamn } from "@/lib/spec-format";
import { supabase } from "@/integrations/supabase/client";
import type { ProductRow } from "@/lib/types";
import { CheckSquare, Minus, Plus, Search, ShoppingCart, Trash2, X } from "lucide-react";
import { Kassa } from "@/components/Kassa";
import { kassatexter } from "@/lib/kassatexter";
import { Snabborder } from "@/components/Snabborder";
import { hamtaPublikaPriser } from "@/lib/priser-hamta";
import { forpackningsText, formatBelopp, type PubliktPris } from "@/lib/priser";
import { momsSumma, summeraKorg, tolkaFrakt } from "@/lib/korgpris";
import {
  type CartItem as ListItem,
  cartKey,
  getCartItems,
  mergeCartItem,
  saveCartItems,
} from "@/lib/cart";

export const Route = createFileRoute("/$locale/shopping-list")({
  head: ({ params }) => ({
    meta: [{ name: "robots", content: "noindex,follow" }, { title: `${makeT(params.locale as Locale)("shoppingList.title")} — ${makeT(params.locale as Locale)("common.appName")}` }],
  }),
  component: ShoppingListPage,
});

function ShoppingListPage() {
  const { locale } = Route.useParams();
  const t = makeT(locale as Locale);
  const { user } = useAuth();

  const [catalog, setCatalog] = useState<ProductRow[]>([]);
  const [items, setItems] = useState<ListItem[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductRow[]>([]);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const [kassa, setKassa] = useState<null | "quote" | "order">(null);
  const [compareSelected, setCompareSelected] = useState<Set<string>>(new Set());
  /**
   * Vad kunden bad om: ett pris eller en beställning. Sätts när kunden trycker
   * och går inte att härleda i efterhand, så kvittot läser det härifrån.
   */
  const [skickad, setSkickad] = useState<{ typ: "quote" | "order"; id: string; utanKonto: boolean } | null>(null);

  useEffect(() => {
    loadCatalog().then(setCatalog).catch(() => {});
  }, []);

  // Listan sparas först när den har lästs in. Förut skrev sparningen nedan den
  // tomma startlistan till lagringen redan vid monteringen; monterades sidan om
  // direkt (det gör den vid en länk till korgen) läste den andra monteringen
  // en tom lista, och kundens korg var borta.
  const [lastIn, setLastIn] = useState(false);
  useEffect(() => {
    setItems(getCartItems());
    setLastIn(true);
  }, []);

  // Priset på listan (korgpris.ts). Samma publika priser som produktsidan; en
  // rad utan pris prissätts i orderbekräftelsen som förut. Standardfrakten är
  // ägarens inställning i admin -- vi ger aldrig fri frakt, så utan den står
  // "Frakt tillkommer".
  const [priser, setPriser] = useState<Record<string, PubliktPris>>({});
  const [frakt, setFrakt] = useState<number | null>(null);
  const skuNyckel = [...new Set(items.map((i) => i.sku))].sort().join("|");
  useEffect(() => {
    if (!skuNyckel) { setPriser({}); return; }
    let aktuell = true;
    hamtaPublikaPriser(skuNyckel.split("|")).then((p) => { if (aktuell) setPriser(p); });
    return () => { aktuell = false; };
  }, [skuNyckel]);
  useEffect(() => {
    supabase.from("site_content").select("value").eq("key", "frakt.standard").maybeSingle()
      .then(({ data }) => setFrakt(tolkaFrakt(data?.value ?? null)));
  }, []);
  const summa = summeraKorg(items, priser);
  // Rader vars pris inte kontrollerats de senaste 72 timmarna: priset bekräftas
  // i orderbekräftelsen (villkoren avsnitt 3). Övriga är dagspris.
  const indikativa = items.filter((i, n) => summa.rader[n]?.styck != null && !priser[i.sku]?.dagspris).length;
  const total = summa.allaHarPris && frakt != null ? momsSumma(summa.varor + frakt) : null;
  const kr = (n: number) => formatBelopp(n, locale as Locale);
  /** "/st", eller "/förpackning om 10 st" för det som säljs i förpackning. */
  const enhet = (sku: string) => {
    const n = priser[sku]?.forpackning ?? 1;
    return n > 1 ? ` / ${forpackningsText(n, locale as Locale)}` : t("shoppingList.perUnit");
  };

  // Persist list + broadcast count for nav badge
  useEffect(() => {
    if (lastIn) saveCartItems(items);
  }, [items, lastIn]);

  // Click outside search dropdown
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setShowResults(false);
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  // Filter catalog as user types
  useEffect(() => {
    const q = query.trim().toLowerCase();
    if (!q) { setResults([]); setShowResults(false); return; }
    const found = catalog
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.name_en ?? "").toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.description ?? "").toLowerCase().includes(q),
      )
      .slice(0, 8);
    setResults(found);
    setShowResults(found.length > 0);
  }, [query, catalog]);

  // Rader som går att jämföra: jämförelsen slår upp PRODUKTER i katalogen, och
  // en konfigurerad artikel vars familj saknar katalogpost har ingen.
  const jamforbara = items.filter(
    (i): i is ListItem & { product_id: string } => typeof i.product_id === "string" && i.product_id.length > 0,
  );

  function addProduct(p: ProductRow) {
    setItems((prev) => mergeCartItem(prev, { product_id: p.id, sku: p.sku, name: produktnamn(p, locale), qty: 1 }));
    setQuery("");
    setShowResults(false);
  }

  // RADENS IDENTITET är cartKey(), inte product_id: två konfigurationer av
  // samma familj delar produkt men är olika varor, och en konfigurerad artikel
  // vars familj saknar katalogpost har inget product_id alls. Med product_id
  // som nyckel bytte "ta bort" och "antal" på fel rad -- eller på båda.
  function removeItem(key: string) {
    setItems((prev) => {
      const kvar = prev.filter((i) => cartKey(i) !== key);
      // Jämförelsen väljer PRODUKTER, inte rader. Behåll bara de id:n som
      // fortfarande har en rad -- annars jämförs en produkt kunden tagit bort.
      const kvarvarandeIds = new Set(kvar.map((i) => i.product_id).filter((id): id is string => !!id));
      setCompareSelected((valda) => new Set([...valda].filter((id) => kvarvarandeIds.has(id))));
      return kvar;
    });
  }

  function setQty(key: string, qty: number) {
    if (qty < 1) return;
    setItems((prev) => prev.map((i) => (cartKey(i) === key ? { ...i, qty } : i)));
  }

  function toggleCompare(id: string, checked: boolean) {
    setCompareSelected((prev) => {
      const next = new Set(prev);
      if (checked && next.size < 4) next.add(id);
      else if (!checked) next.delete(id);
      return next;
    });
  }

  function openCompare() {
    const ids = compareSelected.size >= 2 ? [...compareSelected] : jamforbara.slice(0, 4).map((i) => i.product_id);
    localStorage.setItem("mv_compare", JSON.stringify(ids));
    window.open(`/${locale}/compare`, "_blank");
  }

  const totalQty = items.reduce((s, i) => s + i.qty, 0);

  return (
    <div className="container-page py-10 max-w-3xl">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <ShoppingCart className="size-5" aria-hidden />
          <h1 className="text-2xl font-semibold tracking-tight">{t("shoppingList.title")}</h1>
        </div>
        <p className="text-sm text-muted-foreground">{t("shoppingList.subtitle")}</p>
      </div>

      {/* Search / add products */}
      <div className="relative" ref={searchRef}>
        <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-3 shadow-sm focus-within:ring-2 focus-within:ring-info/30 transition">
          <Search className="size-4 text-muted-foreground" aria-hidden />
          <input
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            type="search"
            aria-label={t("shoppingList.searchPlaceholder")}
            placeholder={t("shoppingList.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => results.length > 0 && setShowResults(true)}
          />
          {query && (
            <button
              onClick={() => { setQuery(""); setShowResults(false); }}
              aria-label={t("shoppingList.clearSearch")}
              className="flex size-8 items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>

        {showResults && (
          <div className="absolute top-full left-0 right-0 z-30 mt-1.5 rounded-xl border border-border bg-card shadow-xl overflow-hidden">
            {results.map((p) => (
              <button
                key={p.id}
                onClick={() => addProduct(p)}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-surface-alt text-left transition group"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate group-hover:text-info transition">{produktnamn(p, locale)}</div>
                  <div className="font-mono text-[10px] text-muted-foreground mt-0.5">{p.sku} · {p.brand.name}</div>
                </div>
                <span className="text-xs text-info opacity-0 group-hover:opacity-100 transition shrink-0 font-medium">
                  + {t("shoppingList.add")}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Snabborder: klistra in artikelnummer och antal (snabborder.ts) */}
      <Snabborder
        locale={locale as Locale}
        katalog={catalog}
        onLagg={(rader) => setItems((prev) => rader.reduce(mergeCartItem, prev))}
      />

      {/* Cart */}
      <div className="mt-5">
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center">
            <ShoppingCart className="size-10 mx-auto mb-3 text-muted-foreground" aria-hidden />
            <p className="text-sm text-muted-foreground">{t("shoppingList.empty")}</p>
            <Link
              to="/$locale/products"
              params={{ locale }}
              className="mt-4 inline-block text-sm text-info hover:opacity-80 font-medium"
            >
              {t("shoppingList.browseProducts")} →
            </Link>
          </div>
        ) : (
          <>
            {/* Table */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-surface-alt/40 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {t("shoppingList.listTitle")}
                  </span>
                  <span className="inline-flex items-center justify-center rounded bg-info/15 text-info text-xs font-bold px-1.5 py-0.5">
                    {totalQty} {t("shoppingList.units")}
                  </span>
                </div>
                <button
                  onClick={() => setItems([])}
                  className="text-xs text-muted-foreground hover:text-destructive transition"
                >
                  {t("shoppingList.clearAll")}
                </button>
              </div>

              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground bg-surface-alt/20">
                    <th className="w-10 p-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={t("shoppingList.selectAll")}
                        title={t("shoppingList.selectAll")}
                        checked={compareSelected.size === jamforbara.length && jamforbara.length > 0}
                        onChange={(e) =>
                          setCompareSelected(
                            e.target.checked ? new Set(jamforbara.slice(0, 4).map((i) => i.product_id)) : new Set(),
                          )
                        }
                        className="rounded accent-info"
                      />
                    </th>
                    <th className="text-left p-3 font-medium">{t("shoppingList.product")}</th>
                    <th className="text-center p-3 font-medium w-32">{t("shoppingList.qty")}</th>
                    <th className="hidden sm:table-cell text-right p-3 font-medium w-28">{t("shoppingList.price")}</th>
                    <th className="w-10 p-3" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, radIndex) => {
                    const nyckel = cartKey(item);
                    const radSumma = summa.rader[radIndex];
                    const product = catalog.find((p) => p.id === item.product_id);
                    const isChecked = !!item.product_id && compareSelected.has(item.product_id);
                    return (
                      <tr
                        key={nyckel}
                        className={`border-b border-border last:border-0 transition ${isChecked ? "bg-info/5" : "odd:bg-surface-alt/20"}`}
                      >
                        <td className="p-3 text-center">
                          {/* Utan katalogpost finns ingen produkt att jämföra med. */}
                          {item.product_id && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => toggleCompare(item.product_id!, e.target.checked)}
                              disabled={!isChecked && compareSelected.size >= 4}
                              className="rounded accent-info"
                              aria-label={`${t("shoppingList.selectForCompare")}: ${item.name}`}
                              title={t("shoppingList.selectForCompare")}
                            />
                          )}
                        </td>
                        <td className="p-3">
                          {product ? (
                            <Link
                              to="/$locale/product/$sku"
                              params={{ locale, sku: product.sku }}
                              className="font-medium hover:text-info transition"
                            >
                              {item.name}
                            </Link>
                          ) : (
                            <span className="font-medium">{item.name}</span>
                          )}
                          {/* Kundens exakta orderkod (konfigurator, snabborder) är det som
                              ska beställas -- seriens SKU står efter som referens. */}
                          {item.order_code && item.order_code.toUpperCase() !== item.sku.toUpperCase() ? (
                            <div className="font-mono text-xs text-foreground mt-0.5 break-all">
                              {item.order_code} <span className="text-muted-foreground">· {item.sku}</span>
                            </div>
                          ) : (
                            <div className="font-mono text-xs text-muted-foreground mt-0.5 break-all">{item.sku}</div>
                          )}
                          {/* Smal skärm: priskolumnen är dold, priset står under namnet. */}
                          {radSumma?.radpris != null && (
                            <div className="sm:hidden mt-1 text-xs font-medium">
                              {kr(radSumma.radpris)}
                              {(item.qty > 1 || (priser[item.sku]?.forpackning ?? 1) > 1) && radSumma.styck != null && (
                                <span className="ml-1 font-normal text-muted-foreground">({kr(radSumma.styck)}{enhet(item.sku)})</span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => setQty(nyckel, item.qty - 1)}
                              disabled={item.qty <= 1}
                              aria-label={`${t("shoppingList.decrease")}: ${item.name}`}
                              className="flex size-8 items-center justify-center rounded-lg border border-border transition hover:bg-surface-alt disabled:opacity-40"
                            >
                              <Minus className="size-3.5" aria-hidden />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={9999}
                              inputMode="numeric"
                              aria-label={`${t("shoppingList.qty")}: ${item.name}`}
                              value={item.qty}
                              onChange={(e) => setQty(nyckel, Math.min(9999, Math.floor(Number(e.target.value))))}
                              className="w-11 rounded border-0 bg-transparent text-center font-mono text-base outline-none focus:ring-2 focus:ring-info/30 sm:text-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                            />
                            <button
                              type="button"
                              onClick={() => setQty(nyckel, item.qty + 1)}
                              aria-label={`${t("shoppingList.increase")}: ${item.name}`}
                              className="flex size-8 items-center justify-center rounded-lg border border-border transition hover:bg-surface-alt"
                            >
                              <Plus className="size-3.5" aria-hidden />
                            </button>
                          </div>
                          {(priser[item.sku]?.forpackning ?? 1) > 1 && (
                            <p className="mt-1 text-center text-xs text-muted-foreground">
                              = {item.qty * priser[item.sku].forpackning} {t("shoppingList.units")}
                            </p>
                          )}
                        </td>
                        <td className="hidden sm:table-cell p-3 text-right whitespace-nowrap">
                          {radSumma?.radpris != null ? (
                            <>
                              <div className="font-medium">{kr(radSumma.radpris)}</div>
                              {(item.qty > 1 || (priser[item.sku]?.forpackning ?? 1) > 1) && radSumma.styck != null && (
                                <div className="text-xs text-muted-foreground">{kr(radSumma.styck)}{enhet(item.sku)}</div>
                              )}
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground" title={t("shoppingList.noPrice")}>—</span>
                          )}
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => removeItem(nyckel)}
                            aria-label={`${t("shoppingList.remove")}: ${item.name}`}
                            className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-surface-alt hover:text-destructive"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Summan. Visas bara när minst en rad har pris -- annars är
                listan en ren offertförfrågan som förut. */}
            {summa.varor > 0 && (
              <div className="mt-3 ml-auto max-w-sm rounded-lg border border-border bg-card p-3 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">{t("shoppingList.goods")}</span>
                  <span className="font-medium">{kr(summa.varor)}</span>
                </div>
                <div className="flex justify-between gap-4 mt-1">
                  <span className="text-muted-foreground">{t("shoppingList.freight")}</span>
                  <span className={frakt ? "font-medium" : "text-xs text-muted-foreground text-right"}>
                    {frakt ? kr(frakt) : t("shoppingList.freightLater")}
                  </span>
                </div>
                {/* Momsen på summan och beloppet att betala inklusive moms
                    (ägaren 2026-12-22): samma belopp som produktsidans pris
                    inkl. moms plus frakten inkl. moms. */}
                {total && (
                  <>
                    <div className="flex justify-between gap-4 mt-2 pt-2 border-t border-border">
                      <span className="text-muted-foreground">{t("shoppingList.sumExVat")}</span>
                      <span className="font-medium">{kr(total.exkl)}</span>
                    </div>
                    <div className="flex justify-between gap-4 mt-1">
                      <span className="text-muted-foreground">{t("shoppingList.vat")}</span>
                      <span className="font-medium">{kr(total.moms)}</span>
                    </div>
                    <div className="flex justify-between gap-4 mt-2 pt-2 border-t border-border font-semibold">
                      <span>{t("shoppingList.totalIncVat")}</span>
                      <span>{kr(total.inkl)}</span>
                    </div>
                  </>
                )}
                {indikativa > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("shoppingList.rowsIndicative").replace("{n}", String(indikativa))}
                  </p>
                )}
                {summa.utanPris > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("shoppingList.rowsWithoutPrice").replace("{n}", String(summa.utanPris))}
                  </p>
                )}
                {summa.allaHarPris && (
                  <p className="mt-2 text-xs text-foreground">{t("shoppingList.orderNowNote")}</p>
                )}
                <p className="mt-2 text-xs text-muted-foreground">{t("shoppingList.exVatNote")}</p>
              </div>
            )}

            {/* Compare hint */}
            {items.length >= 2 && (
              <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground px-1">
                <CheckSquare className="size-4" aria-hidden />
                <span>{t("shoppingList.compareHint")}</span>
                {compareSelected.size >= 2 && (
                  <span className="ml-auto text-info font-medium">{compareSelected.size} {t("shoppingList.selected")}</span>
                )}
              </div>
            )}

            {/* Action bar */}
            <div className="mt-4 flex flex-wrap items-center gap-3 justify-between">
              <div className="flex items-center gap-2">
                {compareSelected.size >= 2 && (
                  <button
                    onClick={openCompare}
                    className="flex items-center gap-1.5 text-sm px-4 py-2 rounded-lg border border-info text-info hover:bg-info/10 transition font-medium"
                  >
                    ⇄ {t("shoppingList.compareSelected")} ({compareSelected.size})
                  </button>
                )}
                {compareSelected.size === 1 && (
                  <p className="text-xs text-muted-foreground">{t("shoppingList.selectMoreForCompare")}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Offerten är huvudvägen så länge katalogen saknar priser. En
                    beställning går också, men knappen säger vad den innebär:
                    priset bekräftas innan ordern läggs (granskning 2026-10-02). */}
                {/* När varje rad har pris är beställningen huvudvägen och knappen
                    säger bara "Beställ": priset står redan på listan. */}
                <button
                  onClick={() => setKassa("quote")}
                  className={summa.allaHarPris
                    ? "px-5 py-2.5 rounded-lg border border-info text-info text-sm font-semibold hover:bg-info/10 transition"
                    : "px-5 py-2.5 rounded-lg bg-info text-primary-foreground text-sm font-semibold hover:opacity-90 transition shadow-sm"}
                >
                  {t("shoppingList.requestQuote")}
                </button>
                <button
                  onClick={() => setKassa("order")}
                  className={summa.allaHarPris
                    ? "px-5 py-2.5 rounded-lg bg-info text-primary-foreground text-sm font-semibold hover:opacity-90 transition shadow-sm"
                    : "px-5 py-2.5 rounded-lg border border-info text-info text-sm font-semibold hover:bg-info/10 transition"}
                >
                  {summa.allaHarPris ? t("shoppingList.orderNow") : t("shoppingList.sendOrder")}
                </button>
              </div>
            </div>

            {/* Login nudge (shown when not logged in) */}
            {!user && (
              <p className="mt-3 text-xs text-muted-foreground text-right">
                {t("shoppingList.loginToQuote")}{" "}
                <Link
                  to="/$locale/login"
                  params={{ locale }}
                  search={{ redirect: `/${locale}/shopping-list` } as never}
                  className="text-info hover:underline font-medium"
                >
                  {t("nav.login")}
                </Link>
              </p>
            )}
          </>
        )}
      </div>

      {kassa && (
        <Kassa
          avsikt={kassa}
          items={items}
          summa={summa}
          frakt={frakt}
          indikativa={indikativa}
          locale={locale as Locale}
          onStang={() => setKassa(null)}
          onSkickad={(id, utanKonto) => { setSkickad({ typ: kassa, id, utanKonto }); setKassa(null); setItems([]); }}
        />
      )}

      {/* ── Success overlay ── */}
      {skickad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="skickad-rubrik" className="w-full max-w-sm bg-card rounded-2xl shadow-2xl p-8 text-center border border-border">
            <div className="size-16 rounded-full bg-success/15 flex items-center justify-center mx-auto mb-4 text-3xl" aria-hidden>
              ✓
            </div>
            <h2 id="skickad-rubrik" className="text-xl font-semibold">
              {t(skickad.typ === "order" ? "shoppingList.sentTitleOrder" : "shoppingList.sentTitle")}
            </h2>
            <p className="text-sm text-muted-foreground mt-2">
              {t(skickad.typ === "order" ? "shoppingList.sentBodyOrder" : "shoppingList.sentBody")}
              {!skickad.utanKonto && ` ${t("shoppingList.sentBodyTrack")}`}
            </p>
            {/* Utan konto finns ingen sida att följa ordern på: då räcker referensen. */}
            <p className="mt-4 text-sm text-muted-foreground">
              {kassatexter(locale).referensnr}: <span className="font-mono font-semibold text-foreground">{skickad.id.slice(0, 8).toUpperCase()}</span>
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {!skickad.utanKonto && (
                <>
                  <Link
                    to="/$locale/rfq/$rfqId"
                    params={{ locale, rfqId: skickad.id }}
                    className="inline-block px-5 py-2.5 rounded-lg bg-info text-primary-foreground text-sm font-semibold hover:opacity-90 transition"
                  >
                    {t("shoppingList.viewRfq")} →
                  </Link>
                  <Link
                    to="/$locale/orders"
                    params={{ locale }}
                    className="inline-block px-5 py-2.5 rounded-lg border border-border text-sm hover:bg-surface-alt transition"
                  >
                    {t("shoppingList.viewOrders")}
                  </Link>
                </>
              )}
              <button type="button" autoFocus onClick={() => setSkickad(null)}
                className="px-5 py-2.5 rounded-lg border border-border text-sm hover:bg-surface-alt transition">
                {kassatexter(locale).stang}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
