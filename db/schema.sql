-- Metic shop database (Supabase). Run once in Supabase → SQL Editor, then run db/seed.sql.
-- Covers the shop, checkout, members, the lock switch and the admin.
-- Prices and stock live here, so nobody can change a price from their browser.
-- Stock is held while a customer is on the Stripe payment page, and released if they don't pay.

begin;

create table public.products (
  slug text primary key,
  name text not null,
  price_pence int not null check (price_pence > 0),
  active boolean not null default true
);

create table public.stock (
  slug text not null references public.products (slug) on update cascade,
  size text not null,
  quantity int not null default 0 check (quantity >= 0),
  primary key (slug, size)
);

-- Stock held for one checkout. "items" is what was held, with the price at that moment.
create table public.reservations (
  ref uuid primary key,
  session_id text unique,
  items jsonb not null,
  status text not null default 'held' check (status in ('held', 'completed', 'released')),
  created_at timestamptz not null default now()
);

create sequence public.order_number_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number int not null unique default nextval('public.order_number_seq'),
  ref uuid not null unique references public.reservations (ref),
  stripe_session_id text unique, -- empty for pop-up sales
  channel text not null default 'online' check (channel in ('online', 'popup')),
  payment text check (payment in ('card', 'cash')), -- pop-up sales only
  email text,
  customer_name text,
  phone text,
  ship_to jsonb,
  shipping_method text,
  subtotal_pence int not null,
  shipping_pence int not null default 0,
  discount_pence int not null default 0,
  total_pence int not null,
  status text not null default 'paid' check (status in ('paid', 'packed', 'shipped', 'collected', 'cancelled', 'refunded')),
  tracking text,
  -- true when stock had already been released before payment landed: check you can still fulfil it
  needs_attention boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.order_items (
  order_id uuid not null references public.orders (id) on delete cascade,
  slug text not null,
  name text not null,
  size text not null,
  qty int not null check (qty > 0),
  unit_pence int not null
);

-- Only products and stock are public (read only). Everything else is private.
alter table public.products enable row level security;
alter table public.stock enable row level security;
alter table public.reservations enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "anyone can see active products" on public.products for select using (active);
create policy "anyone can see stock" on public.stock for select using (true);

/* ---------- Release held stock ---------- */
create function public.release_reservation(p_ref uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_items jsonb;
  it jsonb;
begin
  update reservations set status = 'released' where ref = p_ref and status = 'held' returning items into v_items;
  if v_items is null then
    return; -- already completed or released
  end if;
  for it in select * from jsonb_array_elements(v_items) loop
    update stock set quantity = quantity + (it->>'qty')::int where slug = it->>'slug' and size = it->>'size';
  end loop;
end $$;

-- Safety net in case Stripe's "expired" message never arrives. Checkout sessions last 30 minutes.
create function public.release_stale() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
begin
  for r in select ref from reservations where status = 'held' and created_at < now() - interval '2 hours' loop
    perform release_reservation(r.ref);
    n := n + 1;
  end loop;
  return n;
end $$;

/* ---------- Shop settings: the lock switch ---------- */
create table public.settings (
  id int primary key default 1 check (id = 1),
  locked boolean not null default false,
  locked_headline text not null default 'The next chapter is loading.',
  locked_text text not null default 'The shop is closed while the next series comes together. Leave your email and you''ll hear first.',
  password_hash text,
  -- When set, the shop opens by itself at this moment, even with the password page on
  drop_at timestamptz
);
insert into public.settings default values;
alter table public.settings enable row level security;
create policy "anyone can see the lock" on public.settings for select using (true);

-- True when the shop is open, or when the right password is given. Passwords are stored as SHA-256, never as text.
create function public.check_access(p_password text) returns boolean
language sql stable security definer set search_path = public as $$
  select not s.locked
      or (s.drop_at is not null and now() >= s.drop_at)
      or (s.password_hash is not null and encode(sha256(convert_to(coalesce(p_password, ''), 'UTF8')), 'hex') = s.password_hash)
  from settings s where s.id = 1;
$$;

/* ---------- Hold stock for a checkout ---------- */
-- p_items: [{"slug": "...", "size": "M", "qty": 1}, ...]
-- Returns the held lines with names and prices from this database. All or nothing.
create function public.reserve_stock(p_ref uuid, p_items jsonb, p_access text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  it jsonb;
  v_qty int;
  v_price int;
  v_name text;
  v_out jsonb := '[]'::jsonb;
begin
  if not check_access(p_access) then
    raise exception 'LOCKED';
  end if;
  perform release_stale();
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 20 then
    raise exception 'BAD_BASKET';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 10 then
      raise exception 'BAD_BASKET';
    end if;
    select p.price_pence, p.name into v_price, v_name from products p where p.slug = it->>'slug' and p.active;
    if not found then
      raise exception 'SOLD_OUT:%:%', it->>'slug', it->>'size';
    end if;
    update stock set quantity = quantity - v_qty where slug = it->>'slug' and size = it->>'size' and quantity >= v_qty;
    if not found then
      raise exception 'SOLD_OUT:%:%', it->>'slug', it->>'size';
    end if;
    v_out := v_out || jsonb_build_object('slug', it->>'slug', 'size', it->>'size', 'qty', v_qty, 'name', v_name, 'unit_pence', v_price);
  end loop;
  insert into reservations (ref, items) values (p_ref, v_out);
  return v_out;
end $$;

create function public.attach_session(p_ref uuid, p_session text) returns void
language sql security definer set search_path = public as $$
  update reservations set session_id = p_session where ref = p_ref;
$$;

/* ---------- Payment landed: turn the hold into an order ---------- */
-- Safe to call twice for the same session (Stripe can resend messages): the second call returns the same order number.
create function public.complete_order(
  p_ref uuid, p_session text, p_email text, p_name text, p_phone text, p_ship_to jsonb,
  p_shipping_method text, p_shipping_pence int, p_discount_pence int, p_total_pence int
) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_res reservations;
  v_order orders;
  it jsonb;
  v_sub int := 0;
  v_attention boolean := false;
begin
  select * into v_order from orders where stripe_session_id = p_session;
  if found then
    return v_order.number;
  end if;
  select * into v_res from reservations where ref = p_ref for update;
  if not found then
    raise exception 'UNKNOWN_REF';
  end if;
  if v_res.status = 'released' then
    -- Paid after the hold ran out: take the stock again if it's there, and flag the order either way
    v_attention := true;
    for it in select * from jsonb_array_elements(v_res.items) loop
      update stock set quantity = greatest(0, quantity - (it->>'qty')::int) where slug = it->>'slug' and size = it->>'size';
    end loop;
  end if;
  update reservations set status = 'completed', session_id = coalesce(session_id, p_session) where ref = p_ref;
  select coalesce(sum((x->>'qty')::int * (x->>'unit_pence')::int), 0) into v_sub from jsonb_array_elements(v_res.items) x;
  insert into orders (ref, stripe_session_id, email, customer_name, phone, ship_to, shipping_method,
                      subtotal_pence, shipping_pence, discount_pence, total_pence, needs_attention)
  values (p_ref, p_session, p_email, p_name, p_phone, p_ship_to, p_shipping_method,
          v_sub, coalesce(p_shipping_pence, 0), coalesce(p_discount_pence, 0), p_total_pence, v_attention)
  returning * into v_order;
  insert into order_items (order_id, slug, name, size, qty, unit_pence)
  select v_order.id, x->>'slug', x->>'name', x->>'size', (x->>'qty')::int, (x->>'unit_pence')::int
  from jsonb_array_elements(v_res.items) x;
  return v_order.number;
end $$;

/* ---------- The thank-you page asks this ---------- */
-- Stripe session ids are long and random, so knowing one is proof enough to see that order's summary.
create function public.order_status(p_session text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when o.id is null then null else jsonb_build_object(
    'number', o.number,
    'status', o.status,
    'first_name', split_part(coalesce(o.customer_name, ''), ' ', 1),
    'total_pence', o.total_pence,
    'shipping_pence', o.shipping_pence,
    'city', o.ship_to->'address'->>'city',
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'size', i.size, 'qty', i.qty, 'unit_pence', i.unit_pence)), '[]'::jsonb)
              from order_items i where i.order_id = o.id)
  ) end
  from (select 1) one left join orders o on o.stripe_session_id = p_session;
$$;

-- Only the server (service_role) may hold stock or write orders. The public can only ask for an order summary.
revoke all on function public.check_access(text), public.release_reservation(uuid), public.release_stale(), public.reserve_stock(uuid, jsonb, text),
  public.attach_session(uuid, text),
  public.complete_order(uuid, text, text, text, text, jsonb, text, int, int, int),
  public.order_status(text) from public, anon, authenticated;
grant execute on function public.release_reservation(uuid), public.release_stale(), public.reserve_stock(uuid, jsonb, text),
  public.attach_session(uuid, text),
  public.complete_order(uuid, text, text, text, text, jsonb, text, int, int, int) to service_role;
grant execute on function public.order_status(text) to anon, authenticated, service_role;
grant execute on function public.check_access(text) to anon, authenticated, service_role;
revoke all on table public.settings from anon, authenticated;
grant select (id, locked, locked_headline, locked_text, drop_at) on public.settings to anon, authenticated;


/* ---------- Members: "Join the club" ---------- */
create table public.members (
  number int generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 22),
  email text not null unique check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  series text not null,
  joined_at timestamptz not null default now()
);
alter table public.members enable row level security;

-- Joining twice with the same email returns the original number. Never returns anyone's name or email.
create function public.join_club(p_name text, p_email text, p_series text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v members;
  v_email text := lower(trim(p_email));
  v_name text := left(regexp_replace(trim(p_name), '\s+', ' ', 'g'), 22);
begin
  if char_length(v_name) < 1 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'BAD_MEMBER';
  end if;
  insert into members (name, email, series) values (v_name, v_email, left(coalesce(p_series, ''), 4))
  on conflict (email) do nothing;
  select * into v from members where email = v_email;
  return jsonb_build_object('number', v.number, 'joined', v.joined_at, 'series', v.series);
end $$;

/* ---------- Admin: only people in this list can see orders and change stock ---------- */
create table public.admins (user_id uuid primary key references auth.users (id) on delete cascade);
alter table public.admins enable row level security;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

create policy "admins see themselves" on public.admins for select to authenticated using (user_id = auth.uid());
create policy "admins see orders" on public.orders for select to authenticated using (is_admin());
create policy "admins update orders" on public.orders for update to authenticated using (is_admin()) with check (is_admin());
create policy "admins see order items" on public.order_items for select to authenticated using (is_admin());
create policy "admins see all products" on public.products for select to authenticated using (is_admin());
create policy "admins update products" on public.products for update to authenticated using (is_admin()) with check (is_admin());
create policy "admins update stock" on public.stock for update to authenticated using (is_admin()) with check (is_admin());
create policy "admins see members" on public.members for select to authenticated using (is_admin());
create policy "admins update settings" on public.settings for update to authenticated using (is_admin()) with check (is_admin());

-- Even an admin can only change these columns from the app. Money and customer details stay as Stripe sent them.
revoke insert, update, delete on public.orders, public.order_items, public.products, public.stock, public.members, public.settings, public.reservations, public.admins from anon, authenticated;
grant update (status, tracking) on public.orders to authenticated;
grant update (price_pence, active) on public.products to authenticated;
grant update (quantity) on public.stock to authenticated;
grant update (locked, locked_headline, locked_text, drop_at) on public.settings to authenticated;

create function public.set_shop_password(p_password text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
  if char_length(coalesce(p_password, '')) < 4 then
    raise exception 'PASSWORD_TOO_SHORT';
  end if;
  update settings set password_hash = encode(sha256(convert_to(p_password, 'UTF8')), 'hex') where id = 1;
end $$;

revoke all on function public.join_club(text, text, text), public.is_admin(), public.set_shop_password(text) from public;
grant execute on function public.join_club(text, text, text) to anon, authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.set_shop_password(text) to authenticated;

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
