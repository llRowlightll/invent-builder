-- Förpackningar och slutsålda artiklar (granskning 2026-12-22).
--
-- 1. SMC:s kopplingar KQ2 säljs i förpackning om 5 eller 10. Inköpspriset hos
--    leverantören gäller förpackningen, men sajten visade säljpriset som ett
--    styckpris: 221 kr för "en" koppling som kostar 24 kr styck. Priset är rätt,
--    enheten var fel. publika_priser lämnar nu ut `forpackning` och sidan
--    skriver ut den. Antalet på en order är antal förpackningar, som inköps-
--    ordern (skapa_inkopsordrar) redan räknar.
--
-- 2. En artikel som leverantören inte kan leverera får inget bindande pris.
--    rs_dagspriser skrev förut priset även för "Tillfälligt slut" och
--    "inte tillgänglig", och lät ledtiden stå kvar. Nu töms ledtiden, och
--    dagspris kräver en känd ledtid. När artikeln finns igen skrivs den på nytt.
--
-- 3. rs_dagspriser tar emot `forpackning` (antal i leverantörens enhet, 1 om
--    fältet saknas). Stämmer den inte med pack_size skrivs inget: ett styckpris
--    på en förpackning, eller tvärtom, är fel med en faktor 5 eller 10.

begin;

update public.supplier_products sp
   set pack_size = v.antal
  from (values
    ('SMC-KQ2H04-M5A', 5), ('SMC-KQ2L06-01AS', 5),
    ('SMC-KQ2H06-00A', 10), ('SMC-KQ2H06-01AS', 10),
    ('SMC-KQ2H08-00A', 10), ('SMC-KQ2H08-02AS', 10),
    ('SMC-KQ2L06-01A', 10), ('SMC-KQ2L08-02A', 10),
    ('SMC-KQ2T06-00A', 10)
  ) as v(sku, antal)
  join public.products p on p.sku = v.sku
 where sp.product_id = p.id
   and sp.is_preferred;

drop function if exists public.publika_priser(text[]);

create function public.publika_priser(p_skus text[])
returns table(sku text, pris_exkl_moms numeric, fran boolean, prisdatum date, kontrollerad timestamptz, dagspris boolean, forpackning integer)
language sql
stable
security definer
set search_path to 'public'
as $$
  with k as (
    select p.id, p.sku, p.purchase_price, p.margin, p.purchase_price_set_at, p.lead_time_days,
           greatest(
             p.purchase_price_set_at,
             (select max(sp.last_verified_at)
                from public.supplier_products sp
               where sp.product_id = p.id
                 and sp.is_preferred
                 and sp.purchase_price = p.purchase_price)
           ) as kontrollerad,
           (select max(sp.pack_size)
              from public.supplier_products sp
             where sp.product_id = p.id
               and sp.is_preferred) as pack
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
         coalesce(k.kontrollerad > now() - interval '72 hours' and k.lead_time_days is not null, false),
         greatest(coalesce(k.pack, 1), 1)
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
  'Säljpris (hela kronor, exkl. moms) för aktiva artiklar med inköpspris, marginal 1–95 % och prisdatum inom 365 dagar -- bara när site_content priser.visa = ja. Priset gäller `forpackning` stycken. dagspris = leverantörspriset kontrollerat inom 72 h och känd ledtid. Lämnar aldrig ut inköpspris eller marginal.';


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
  v_forp int;
  v_lt_lev int;
  v_lt_kund int;
  n_kontrollerade int := 0;
  andrade jsonb := '[]'::jsonb;
  ej_hittade jsonb := '[]'::jsonb;
  avvikande jsonb := '[]'::jsonb;
  stora jsonb := '[]'::jsonb;
  slut jsonb := '[]'::jsonb;
  okant_lager jsonb := '[]'::jsonb;
  fel_forp jsonb := '[]'::jsonb;
begin
  if p_rader is null or jsonb_typeof(p_rader) <> 'array' then
    raise exception 'rs_dagspriser: p_rader måste vara en lista';
  end if;

  for r in select value from jsonb_array_elements(p_rader) loop
    v_kod := upper(btrim(coalesce(r->>'kod', '')));
    v_lager := btrim(coalesce(r->>'lager', ''));
    v_pris := case when (r->>'pris') ~ '^\d+(\.\d+)?$' then (r->>'pris')::numeric end;
    v_forp := case when (r->>'forpackning') ~ '^[1-9]\d{0,3}$' then (r->>'forpackning')::int else 1 end;

    select sp.id as sp_id, sp.purchase_price as sp_pris, sp.is_preferred, coalesce(sp.pack_size, 1) as pack,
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

    if v_forp <> v.pack then
      fel_forp := fel_forp || jsonb_build_object('sku', v.sku, 'hos_oss', v.pack, 'avlast', v_forp);
      continue;
    end if;

    -- Leverantören kan inte leverera: inget bindande pris och ingen ledtid.
    if v_lager ilike '%slut%' or v_lager ilike '%inte tillgänglig%' then
      update public.supplier_products
         set lead_time_days = null,
             last_verified_at = now(),
             notes = format('RS webbpris, kontrollerat %s. Lager: %s. Tillverkarens kod: %s',
                            to_char(now() at time zone 'Europe/Stockholm', 'YYYY-MM-DD HH24:MI'), v_lager, r->>'kod')
       where id = v.sp_id;
      if v.is_preferred then
        update public.products set lead_time_days = null where id = v.p_id and lead_time_days is not null;
      end if;
      slut := slut || to_jsonb(v.sku);
      continue;
    end if;

    v_lt_lev := case when v_lager ilike 'i lager%' or v_lager ilike 'begränsat lager%' or v_lager ilike 'sista rs lager%' then 5
                     when v_lager ilike '%tillverkaren%' then 42 end;
    v_lt_kund := case v_lt_lev when 5 then 7 when 42 then 45 end;

    -- Ett okänt lagerläge gör inte priset bindande.
    if v_lt_kund is null then
      okant_lager := okant_lager || jsonb_build_object('sku', v.sku, 'lager', v_lager);
      continue;
    end if;

    if v.sp_pris > 0 and abs(v_pris - v.sp_pris) / v.sp_pris > 0.25 then
      stora := stora || jsonb_build_object('sku', v.sku, 'fran', v.sp_pris, 'till', v_pris);
      continue;
    end if;

    update public.supplier_products
       set purchase_price = v_pris,
           price_valid_from = case when purchase_price is distinct from v_pris then current_date else price_valid_from end,
           last_verified_at = now(),
           lead_time_days = v_lt_lev,
           notes = format('RS webbpris (%s, exkl. moms), kontrollerat %s. Lager: %s. Tillverkarens kod: %s',
                          case when v.pack > 1 then format('förpackning om %s st', v.pack) else '1 st' end,
                          to_char(now() at time zone 'Europe/Stockholm', 'YYYY-MM-DD HH24:MI'), v_lager, r->>'kod')
     where id = v.sp_id;

    if v.is_preferred then
      if v.p_pris is distinct from v_pris then
        update public.products set purchase_price = v_pris where id = v.p_id;
        andrade := andrade || jsonb_build_object('sku', v.sku, 'fran', v.p_pris, 'till', v_pris);
      end if;
      update public.products set lead_time_days = v_lt_kund
       where id = v.p_id and lead_time_days is distinct from v_lt_kund;
    end if;

    n_kontrollerade := n_kontrollerade + 1;
  end loop;

  return jsonb_build_object(
    'kontrollerade', n_kontrollerade,
    'andrade_priser', andrade,
    'slut_hos_leverantoren', slut,
    'stora_andringar_ej_skrivna', stora,
    'avvikande_kod_ej_skrivna', avvikande,
    'fel_forpackning_ej_skrivna', fel_forp,
    'okant_lager_ej_skrivna', okant_lager,
    'rs_nr_finns_inte', ej_hittade
  );
end $$;

revoke all on function public.rs_dagspriser(jsonb) from public;
revoke all on function public.rs_dagspriser(jsonb) from anon, authenticated;

comment on function public.rs_dagspriser(jsonb) is
  'Dagens RS-avläsning: [{rs_nr, kod, pris (per leverantörens enhet, exkl. moms), forpackning (antal i enheten, 1 om fältet saknas), lager}]. Förnyar last_verified_at, skriver ändrade priser (högst ±25 %) och ledtid. En slutsåld artikel tappar ledtiden och därmed dagspriset. Bara för ägaren/den schemalagda uppgiften.';

commit;
