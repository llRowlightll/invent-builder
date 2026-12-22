-- Hela katalogen i ett svar. Servern läste den i 18 anrop efter varandra
-- (API:t lämnar ut 1 000 rader åt gången), 1,4–2,9 s när instansen var ny.
-- SECURITY INVOKER: samma rader och kolumner som anon redan får läsa.
create or replace function public.katalog_json()
returns jsonb
language sql
stable
security invoker
set search_path to 'public'
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'sku', p.sku, 'name', p.name, 'name_en', p.name_en,
    'description', p.description, 'description_en', p.description_en,
    'description_de', p.description_de, 'description_es', p.description_es,
    'family', p.family, 'lead_time_days', p.lead_time_days, 'availability', p.availability,
    'ip_rating', p.ip_rating, 'fieldbus', p.fieldbus, 'voltage', p.voltage, 'image_url', p.image_url,
    'weight_kg', p.weight_kg, 'length_mm', p.length_mm, 'width_mm', p.width_mm, 'height_mm', p.height_mm,
    'brand', jsonb_build_object('slug', b.slug, 'name', b.name),
    'category', jsonb_build_object('slug', c.slug, 'name', c.name),
    'specs', coalesce(s.specs, '{}'::jsonb)
  ) order by p.id), '[]'::jsonb)
  from public.products p
  join public.brands b on b.id = p.brand_id
  join public.categories c on c.id = p.category_id
  left join (
    select product_id, jsonb_object_agg(key, jsonb_build_object('value', value, 'unit', unit)) as specs
      from public.product_specs
     group by product_id
  ) s on s.product_id = p.id
  where p.status = 'active'
$$;
revoke all on function public.katalog_json() from public;
grant execute on function public.katalog_json() to anon, authenticated;
comment on function public.katalog_json() is 'Alla aktiva artiklar med specifikationer i ett svar, för sajtens server (src/lib/catalog.ts). Läser med anroparens rättigheter.';
