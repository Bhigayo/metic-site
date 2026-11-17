-- Your products, prices and stock. Run after schema.sql. Change the numbers to your real stock.
-- Later, the admin will let you change these from your phone. For now: Supabase → Table Editor → stock.
-- Slugs must match the ones in src/catalogue.ts.

insert into public.products (slug, name, price_pence) values
  ('metic-oversized-tee', 'METIC Oversized Tee', 3000),
  ('metic-tank-top-rally', 'Metic Tank Top - Rally', 3000),
  ('the-ace-metic-baby-tee', 'The Ace - Metic Baby Tee', 3000),
  ('the-drop-shot-metic-baby-tee', 'The Drop Shot - Metic Baby Tee', 3000);

-- PLACEHOLDER quantities: 5 of every size. Put in your real counts before going live.
insert into public.stock (slug, size, quantity)
select p.slug, s.size, 5
from public.products p
cross join (values ('S'), ('M'), ('L'), ('XL')) as s(size);
