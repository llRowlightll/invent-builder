import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Artiklarnas engelska namn per artikelnummer. Offert- och orderrader bär bara
 * det svenska namnet; översättningen till de andra språken utgår från det
 * engelska (produktnamn.ts). Svenska sidor behöver ingen uppslagning.
 */
export function useEngelskaNamn(artiklar: string[], locale: string): Record<string, string> {
  const [namn, setNamn] = useState<Record<string, string>>({});
  const nyckel = [...new Set(artiklar)].sort().join("|");
  useEffect(() => {
    if (locale === "sv" || !nyckel) return;
    let kvar = true;
    supabase
      .from("products")
      .select("sku,name_en")
      .in("sku", nyckel.split("|"))
      .then(({ data, error }) => {
        if (error) console.error("engelska namn:", error.message);
        // De genererade typerna saknar name_en; kolumnen finns i databasen.
        const rader = (data ?? []) as unknown as { sku: string; name_en: string | null }[];
        if (kvar) setNamn(Object.fromEntries(rader.flatMap((r) => (r.name_en ? [[r.sku, r.name_en]] : []))));
      });
    return () => { kvar = false; };
  }, [nyckel, locale]);
  return namn;
}
