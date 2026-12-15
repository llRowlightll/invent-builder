/**
 * Ett värde som hämtas en gång och sparas i minnet en begränsad tid.
 *
 * 2026-12-15: katalogen sparades i Workerns minne utan tidsgräns. När 344
 * prissatta cylindrar aktiverades syntes de på sina egna produktsidor, men
 * kategorisidan och sitemapen visade den gamla katalogen tills Cloudflare
 * råkade starta om instansen. Ett misslyckat anrop låg dessutom kvar för
 * gott: varje senare anrop fick samma fel.
 *
 * - Inom tidsgränsen: det sparade värdet.
 * - Samtidiga anrop delar på en hämtning.
 * - Ett fel när ett tidigare värde finns: det gamla värdet, och nästa anrop
 *   försöker igen. Utan tidigare värde kastas felet, och nästa anrop försöker igen.
 */
export function tidsbegransad<T>(
  hamta: () => Promise<T>,
  ttlMs: number,
  nu: () => number = Date.now,
): (() => Promise<T>) & { rensa: () => void } {
  let sparat: { varde: T; tid: number } | null = null;
  let pagaende: Promise<T> | null = null;

  const fn = (): Promise<T> => {
    if (sparat && nu() - sparat.tid < ttlMs) return Promise.resolve(sparat.varde);
    if (pagaende) return pagaende;
    const gammalt = sparat;
    const p = hamta().then(
      (varde) => {
        sparat = { varde, tid: nu() };
        return varde;
      },
      (fel) => {
        if (gammalt) return gammalt.varde;
        throw fel;
      },
    );
    pagaende = p;
    const slapp = () => {
      if (pagaende === p) pagaende = null;
    };
    p.then(slapp, slapp);
    return p;
  };
  return Object.assign(fn, {
    rensa: () => {
      sparat = null;
      pagaende = null;
    },
  });
}
