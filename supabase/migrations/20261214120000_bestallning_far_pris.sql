-- En beställning från inköpslistan får katalogens pris på raderna.
--
-- Inköpslistan visar nu pris per rad (src/lib/korgpris.ts) och knappen säger
-- "Beställ" när varje rad har ett pris. Det priset ska följa med ordern, så att
-- adminens orderverktyg öppnas med samma belopp som kunden såg. Priset räknas
-- här, ur katalogen, på samma sätt som publika_priser -- aldrig ur det
-- webbläsaren skickar.
--
-- En rad får pris bara om
--   * artikeln har ett publikt pris (aktiv, inköpspris, marginal 1–95 %,
--     prisdatum inom 365 dagar, priser.visa = 'ja'),
--   * priset inte är ett "från"-pris för en serie, och
--   * raden är katalogartikeln själv: en konfigurerad orderkod under en
--     seriepost är en annan vara än SKU:n.
-- Övriga rader lämnas utan pris, som förut, och prissätts i orderverktyget.
-- En offertförfrågan (intent 'quote') får inga priser här.
--
-- Ingen frakt sätts här, med avsikt. Triggern bestallning_blir_order gör en
-- beställning till en order direkt när varje rad har pris OCH frakten är
-- satt, och då mejlar orderhandelse kunden "Vi beställer nu hos
-- tillverkaren". Det får inte hända före kreditprövningen (villkoren avsnitt
-- 6: en ny kund betalar i förskott, och vi beställer först när betalningen
-- kommit in). Standardfrakten (site_content 'frakt.standard') visas därför
-- bara i inköpslistan och fylls i i orderverktyget; ägaren granskar varje
-- beställning, sätter betalningsvillkoret och skickar orderbekräftelsen.

create or replace function public.exakt_publikt_pris(p_product_id uuid)
returns numeric
language sql
stable
security definer
set search_path to 'public'
as $$
  select round(p.purchase_price / (1 - p.margin / 100), 0)
    from public.products p
   where p.id = p_product_id
     and p.status = 'active'
     and p.purchase_price > 0
     and p.margin >= 1 and p.margin <= 95
     and p.purchase_price_set_at > now() - interval '365 days'
     and p.sku ~ '[0-9]'
     and exists (select 1 from public.product_specs s where s.product_id = p.id)
     and exists (
       select 1 from public.site_content c
        where c.key = 'priser.visa' and c.value = 'ja'
     )
$$;

-- Bara submit_rfq (security definer) använder den. Säljpriset är inte
-- hemligt, men funktionen behöver ingen egen ingång utifrån.
revoke all on function public.exakt_publikt_pris(uuid) from public;
revoke all on function public.exakt_publikt_pris(uuid) from anon, authenticated;

create or replace function public.submit_rfq(p_title text, p_contact_name text, p_contact_email text, p_contact_phone text, p_company text, p_org_number text, p_po_number text, p_message text, p_items jsonb, p_hp text DEFAULT ''::text, p_intent text DEFAULT 'quote'::text, p_checkout jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_rfq_id uuid;
  v_intent text := lower(btrim(coalesce(p_intent, 'quote')));
  v_c jsonb := coalesce(p_checkout, '{}'::jsonb);
  v_mode text := nullif(btrim(coalesce(v_c->>'delivery_mode','')), '');
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if p_hp is not null and p_hp <> '' then
    raise exception 'invalid submission';
  end if;
  if p_contact_name is null or btrim(p_contact_name) = '' then
    raise exception 'contact name is required';
  end if;
  if p_contact_email is null or btrim(p_contact_email) = '' then
    raise exception 'contact email is required';
  end if;
  if v_intent not in ('quote', 'order') then
    raise exception 'intent måste vara quote eller order';
  end if;
  if v_mode is not null and v_mode not in ('partial', 'consolidated') then
    raise exception 'leveranssätt måste vara partial eller consolidated';
  end if;

  -- En BESTÄLLNING måste veta vart den ska. En offertförfrågan behöver det
  -- inte -- den frågar bara vad det kostar.
  if v_intent = 'order' and nullif(btrim(coalesce(v_c->>'delivery_street','')), '') is null then
    raise exception 'en beställning kräver leveransadress';
  end if;

  insert into public.rfqs (
    user_id, status, intent, title, contact_name, contact_email, contact_phone,
    company, org_number, po_number, message,
    address_street, address_postal, address_city, address_country, delivery_name,
    invoice_street, invoice_postal, invoice_city, invoice_country, invoice_email,
    desired_delivery_date, delivery_instructions, delivery_mode, customer_reference
  ) values (
    auth.uid(), 'new', v_intent, p_title, btrim(p_contact_name), btrim(p_contact_email),
    nullif(btrim(coalesce(p_contact_phone, '')), ''),
    nullif(btrim(coalesce(p_company, '')), ''),
    nullif(btrim(coalesce(p_org_number, '')), ''),
    nullif(btrim(coalesce(p_po_number, '')), ''),
    nullif(btrim(coalesce(p_message, '')), ''),
    nullif(btrim(coalesce(v_c->>'delivery_street','')), ''),
    nullif(btrim(coalesce(v_c->>'delivery_postal','')), ''),
    nullif(btrim(coalesce(v_c->>'delivery_city','')), ''),
    nullif(btrim(coalesce(v_c->>'delivery_country','')), ''),
    nullif(btrim(coalesce(v_c->>'delivery_name','')), ''),
    nullif(btrim(coalesce(v_c->>'invoice_street','')), ''),
    nullif(btrim(coalesce(v_c->>'invoice_postal','')), ''),
    nullif(btrim(coalesce(v_c->>'invoice_city','')), ''),
    nullif(btrim(coalesce(v_c->>'invoice_country','')), ''),
    nullif(btrim(coalesce(v_c->>'invoice_email','')), ''),
    nullif(btrim(coalesce(v_c->>'desired_delivery_date','')), '')::date,
    nullif(btrim(coalesce(v_c->>'delivery_instructions','')), ''),
    v_mode,
    nullif(btrim(coalesce(v_c->>'customer_reference','')), '')
  )
  returning id into v_rfq_id;

  insert into public.rfq_items (rfq_id, product_id, qty, role, order_code, item_name, sort_order)
  select v_rfq_id, rad.pid, rad.antal, rad.roll, rad.kod, rad.namn,
         (row_number() over (order by rad.plats))::int
  from (
    select
      ord                                                                   as plats,
      case when btrim(coalesce(item->>'product_id','')) ~* c_uuid
           then (btrim(item->>'product_id'))::uuid end                      as pid,
      coalesce((item->>'qty')::int, 1)                                      as antal,
      coalesce(item->>'role', 'ordered')                                    as roll,
      coalesce(
        nullif(btrim(coalesce(item->>'order_code','')), ''),
        case when btrim(coalesce(item->>'product_id','')) !~* c_uuid
             then nullif(btrim(coalesce(item->>'product_id','')), '') end
      )                                                                     as kod,
      nullif(btrim(coalesce(item->>'item_name','')), '')                    as namn
    from jsonb_array_elements(p_items) with ordinality as e(item, ord)
  ) rad
  where rad.pid is not null or rad.kod is not null;

  -- Beställningen får katalogens pris på de rader som har ett (se ovan).
  if v_intent = 'order' then
    update public.rfq_items ri
       set unit_price = x.pris,
           unit_price_currency = 'SEK'
      from (
        select ri2.id, public.exakt_publikt_pris(ri2.product_id) as pris
          from public.rfq_items ri2
          join public.products p on p.id = ri2.product_id
         where ri2.rfq_id = v_rfq_id
           and (ri2.order_code is null or upper(btrim(ri2.order_code)) = upper(btrim(p.sku)))
      ) x
     where ri.id = x.id
       and x.pris is not null;
  end if;

  return v_rfq_id;
end;
$function$;
