-- Dagspris: RS-priset kontrolleras varje dag kl. 16 och är då priset kunden
-- betalar (ägaren 2026-12-22: "priset ska uppdateras varje dag klockan 16:00
-- automatiskt och då är det okej att det är det kunden betalar").
--
-- 1. publika_priser får två kolumner:
--      kontrollerad -- när leverantörspriset senast lästes av och stämde med
--                      inköpspriset (den föredragna leverantörsradens
--                      last_verified_at, eller när inköpspriset sattes);
--      dagspris     -- kontrollerad inom 72 timmar. Då gäller priset vid
--                      beställning, det står i Googles produktfil och i
--                      produktsidans Offer. Äldre = indikativt igen.
--    72 timmar täcker en missad körning (datorn avstängd, kvoten slut) utan att
--    ett gammalt pris blir bindande länge.
--
-- 2. rs_dagspriser(jsonb) skriver en avläsning av RS. Varje rad är
--    {rs_nr, kod, pris, lager} där pris är RS-priset för 1 st exkl. moms. En
--    rad skrivs bara om RS-numret finns hos oss OCH tillverkarens kod är samma
--    artikel. En prisändring över 25 % skrivs inte (troligen fel avläst eller
--    fel artikel) utan rapporteras; den artikeln blir indikativ efter 72 h tills
--    ägaren tittat. Marginalen rörs aldrig.
--
--    products.purchase_price skrivs bara när priset faktiskt ändrats: triggern
--    prisdatum sätter då purchase_price_set_at, och sitemapens lastmod följer.
--    Ett oförändrat pris förnyar bara last_verified_at på leverantörsraden.

begin;

drop function if exists public.publika_priser(text[]);

create function public.publika_priser(p_skus text[])
returns table(sku text, pris_exkl_moms numeric, fran boolean, prisdatum date, kontrollerad timestamptz, dagspris boolean)
language sql
stable
security definer
set search_path to 'public'
as $$
  with k as (
    select p.id, p.sku, p.purchase_price, p.margin, p.purchase_price_set_at,
           greatest(
             p.purchase_price_set_at,
             (select max(sp.last_verified_at)
                from public.supplier_products sp
               where sp.product_id = p.id
                 and sp.is_preferred
                 and sp.purchase_price = p.purchase_price)
           ) as kontrollerad
      from public.products p
     where p.sku = any(p_skus)
       and p.status = 'active'
       and p.purchase_price > 0
       and p.margin >= 1 and p.margin <= 95
       and p.purchase_price_set_at > now() - interval '365 days'
  )
  select k.sku,
         round(k.purchase_price / (1 - k.margin / 100), 0),
         (k.sku !~ '[0-9]' or not exists (select 1 from public.product_specs s where s.product_id = k.id)),
         k.purchase_price_set_at::date,
         k.kontrollerad,
         coalesce(k.kontrollerad > now() - interval '72 hours', false)
    from k
   where exists (
     select 1 from public.site_content c
      where c.key = 'priser.visa' and c.value = 'ja'
   )
   limit 500
$$;

revoke all on function public.publika_priser(text[]) from public;
grant execute on function public.publika_priser(text[]) to anon, authenticated;

comment on function public.publika_priser(text[]) is
  'Säljpris (hela kronor, exkl. moms) för aktiva artiklar med inköpspris, marginal 1–95 % och prisdatum inom 365 dagar -- bara när site_content priser.visa = ja. dagspris = leverantörspriset kontrollerat inom 72 h. Lämnar aldrig ut inköpspris eller marginal.';


create or replace function public.rs_dagspriser(p_rader jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  rs constant uuid := '5ad5f7af-cd56-493e-92e5-06115c9e7738';
  r jsonb;
  v record;
  v_pris numeric;
  v_kod text;
  v_lager text;
  v_lt_lev int;
  v_lt_kund int;
  n_kontrollerade int := 0;
  andrade jsonb := '[]'::jsonb;
  ej_hittade jsonb := '[]'::jsonb;
  avvikande jsonb := '[]'::jsonb;
  stora jsonb := '[]'::jsonb;
begin
  if p_rader is null or jsonb_typeof(p_rader) <> 'array' then
    raise exception 'rs_dagspriser: p_rader måste vara en lista';
  end if;

  for r in select value from jsonb_array_elements(p_rader) loop
    v_kod := upper(btrim(coalesce(r->>'kod', '')));
    v_lager := btrim(coalesce(r->>'lager', ''));
    v_pris := case when (r->>'pris') ~ '^\d+(\.\d+)?$' then (r->>'pris')::numeric end;

    select sp.id as sp_id, sp.purchase_price as sp_pris, sp.is_preferred,
           p.id as p_id, p.sku, p.purchase_price as p_pris
      into v
      from public.supplier_products sp
      join public.products p on p.id = sp.product_id
     where sp.supplier_id = rs
       and sp.supplier_sku = btrim(coalesce(r->>'rs_nr', ''))
     limit 1;

    if not found then
      ej_hittade := ej_hittade || to_jsonb(r->>'rs_nr');
      continue;
    end if;

    -- Samma artikel: SKU:n och tillverkarens kod, båda utan fabrikatsprefix.
    if v_kod = '' or v_pris is null or v_pris <= 0
       or regexp_replace(upper(v.sku), '^(SMC|FESTO|FE)-', '') <> regexp_replace(v_kod, '^(SMC|FESTO|FE)-', '') then
      avvikande := avvikande || jsonb_build_object('rs_nr', r->>'rs_nr', 'kod', r->>'kod', 'pris', r->>'pris', 'sku', v.sku);
      continue;
    end if;

    if v.sp_pris > 0 and abs(v_pris - v.sp_pris) / v.sp_pris > 0.25 then
      stora := stora || jsonb_build_object('sku', v.sku, 'fran', v.sp_pris, 'till', v_pris);
      continue;
    end if;

    v_lt_lev := case when v_lager ilike 'i lager%' then 5
                     when v_lager ilike '%tillverkaren%' then 42 end;
    v_lt_kund := case v_lt_lev when 5 then 7 when 42 then 45 end;

    update public.supplier_products
       set purchase_price = v_pris,
           price_valid_from = case when purchase_price is distinct from v_pris then current_date else price_valid_from end,
           last_verified_at = now(),
           lead_time_days = coalesce(v_lt_lev, lead_time_days),
           notes = format('RS webbpris (1 st, exkl. moms), kontrollerat %s. Lager: %s. Tillverkarens kod: %s',
                          to_char(now() at time zone 'Europe/Stockholm', 'YYYY-MM-DD HH24:MI'),
                          coalesce(nullif(v_lager, ''), 'okänt'), r->>'kod')
     where id = v.sp_id;

    if v.is_preferred then
      if v.p_pris is distinct from v_pris then
        update public.products set purchase_price = v_pris where id = v.p_id;
        andrade := andrade || jsonb_build_object('sku', v.sku, 'fran', v.p_pris, 'till', v_pris);
      end if;
      if v_lt_kund is not null then
        update public.products set lead_time_days = v_lt_kund
         where id = v.p_id and lead_time_days is distinct from v_lt_kund;
      end if;
    end if;

    n_kontrollerade := n_kontrollerade + 1;
  end loop;

  return jsonb_build_object(
    'kontrollerade', n_kontrollerade,
    'andrade_priser', andrade,
    'stora_andringar_ej_skrivna', stora,
    'avvikande_kod_ej_skrivna', avvikande,
    'rs_nr_finns_inte', ej_hittade
  );
end $$;

revoke all on function public.rs_dagspriser(jsonb) from public;
revoke all on function public.rs_dagspriser(jsonb) from anon, authenticated;

comment on function public.rs_dagspriser(jsonb) is
  'Dagens RS-avläsning: [{rs_nr, kod, pris (1 st exkl. moms), lager}]. Förnyar last_verified_at, skriver ändrade priser (högst ±25 %) och ledtid. Bara för ägaren/den schemalagda uppgiften.';

commit;
