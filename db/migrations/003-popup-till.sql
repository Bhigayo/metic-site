-- Adds the pop-up till to a database set up before it existed.
-- Run once in Supabase → SQL Editor. Safe to run again.

begin;

-- In-person sales have no Stripe session, and are "collected" rather than shipped
alter table public.orders alter column stripe_session_id drop not null;
alter table public.orders add column if not exists channel text not null default 'online';
alter table public.orders add column if not exists payment text;
alter table public.orders drop constraint if exists orders_channel_check;
alter table public.orders add constraint orders_channel_check check (channel in ('online', 'popup'));
alter table public.orders drop constraint if exists orders_payment_check;
alter table public.orders add constraint orders_payment_check check (payment in ('card', 'cash'));
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (status in ('paid', 'packed', 'shipped', 'collected', 'cancelled', 'refunded'));

/* ---------- Pop-up till: selling in person from the same stock ---------- */
-- Only an admin (you, signed in on the till) can sell. Prices come from this database, not the till.
-- p_ref is made by the till for each sale, so if the connection drops and it sends the sale again, it only counts once.
create or replace function public.popup_sale(p_ref uuid, p_items jsonb, p_payment text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_order orders;
  it jsonb;
  v_out jsonb := '[]'::jsonb;
  v_price int;
  v_name text;
  v_qty int;
  v_total int := 0;
begin
  if not is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
  select * into v_order from orders where ref = p_ref;
  if found then
    return jsonb_build_object('number', v_order.number, 'total_pence', v_order.total_pence, 'repeat', true);
  end if;
  if p_payment is null or p_payment not in ('card', 'cash') or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'BAD_BASKET';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 20 then
      raise exception 'BAD_BASKET';
    end if;
    select price_pence, name into v_price, v_name from products where slug = it->>'slug';
    if not found then
      raise exception 'SOLD_OUT:%:%', it->>'slug', it->>'size';
    end if;
    -- Takes the stock only if there's enough; otherwise the whole sale is undone
    update stock set quantity = quantity - v_qty where slug = it->>'slug' and size = it->>'size' and quantity >= v_qty;
    if not found then
      raise exception 'SOLD_OUT:%:%', it->>'slug', it->>'size';
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('slug', it->>'slug', 'size', it->>'size', 'qty', v_qty, 'name', v_name, 'unit_pence', v_price));
    v_total := v_total + v_qty * v_price;
  end loop;
  insert into reservations (ref, items, status) values (p_ref, v_out, 'completed');
  insert into orders (ref, channel, payment, customer_name, shipping_method, subtotal_pence, shipping_pence, total_pence, status)
  values (p_ref, 'popup', p_payment, 'In person', 'Pop-up', v_total, 0, v_total, 'collected')
  returning * into v_order;
  insert into order_items (order_id, slug, name, size, qty, unit_pence)
  select v_order.id, x->>'slug', x->>'name', x->>'size', (x->>'qty')::int, (x->>'unit_pence')::int
  from jsonb_array_elements(v_out) x;
  return jsonb_build_object('number', v_order.number, 'total_pence', v_total, 'items', v_out);
end $$;

-- Refund a pop-up sale: marks it refunded and puts the pieces back in stock. Only once.
create or replace function public.popup_refund(p_number int) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_order orders;
begin
  if not is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
  select * into v_order from orders where number = p_number and channel = 'popup' for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_order.status <> 'collected' then
    raise exception 'ALREADY_REFUNDED';
  end if;
  update orders set status = 'refunded' where id = v_order.id;
  update stock s set quantity = s.quantity + i.qty
  from order_items i where i.order_id = v_order.id and s.slug = i.slug and s.size = i.size;
end $$;

revoke all on function public.popup_sale(uuid, jsonb, text), public.popup_refund(int) from public, anon;
grant execute on function public.popup_sale(uuid, jsonb, text), public.popup_refund(int) to authenticated, service_role;

commit;
