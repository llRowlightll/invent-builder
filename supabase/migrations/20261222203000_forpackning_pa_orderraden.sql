-- Order- och offertraden säger hur många stycken en förpackning innehåller.
-- Triggern körs på varje ny rad i rfq_items, så att offert, mejl och faktura
-- (som alla läser item_name) får samma text oavsett varifrån raden kom.
create or replace function public.rfq_item_forpackning()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_namn text;
  v_sku text;
  v_pack int;
begin
  if new.product_id is null or new.item_name is not null then
    return new;
  end if;
  select p.name, p.sku, max(sp.pack_size)
    into v_namn, v_sku, v_pack
    from public.products p
    join public.supplier_products sp on sp.product_id = p.id and sp.is_preferred
   where p.id = new.product_id
   group by p.name, p.sku;
  if coalesce(v_pack, 1) > 1
     and (new.order_code is null or upper(btrim(new.order_code)) = upper(btrim(v_sku))) then
    new.item_name := format('%s, förpackning om %s st', v_namn, v_pack);
  end if;
  return new;
end $$;

revoke all on function public.rfq_item_forpackning() from public, anon, authenticated;

drop trigger if exists rfq_items_forpackning on public.rfq_items;
create trigger rfq_items_forpackning
  before insert on public.rfq_items
  for each row execute function public.rfq_item_forpackning();
