import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
const seed = readFileSync(new URL("./seed.sql", import.meta.url), "utf8");
const migration2 = readFileSync(new URL("./migrations/002-countdown.sql", import.meta.url), "utf8");
const migration3 = readFileSync(new URL("./migrations/003-popup-till.sql", import.meta.url), "utf8");
// The schema as it was before the pop-up till, to check the migration upgrades it
const beforePopup = schema
  .replace(/  stripe_session_id text unique,.*\n  channel .*\n  payment .*\n/, "  stripe_session_id text not null unique,\n")
  .replace("'shipped', 'collected',", "'shipped',")
  .replace(/\/\* ---------- Pop-up till[\s\S]*(?=\ncommit;\s*$)/, "");
const standIn = `
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

let db: PGlite;
const R1 = "00000000-0000-0000-0000-000000000001";
const R2 = "00000000-0000-0000-0000-000000000002";
const qty = async (slug: string, size: string) =>
  (await db.query<{ quantity: number }>("select quantity from stock where slug=$1 and size=$2", [slug, size])).rows[0].quantity;
const as = async <T>(role: string, sql: string, params: unknown[] = [], user?: string) =>
  db.transaction(async (tx) => {
    if (user) await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user]);
    await tx.query(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
const ADMIN = "aaaaaaaa-0000-0000-0000-000000000001";
const STRANGER = "bbbbbbbb-0000-0000-0000-000000000002";
const asAdmin = <T>(sql: string, params: unknown[] = []) => as<T>("authenticated", sql, params, ADMIN);
const asStranger = <T>(sql: string, params: unknown[] = []) => as<T>("authenticated", sql, params, STRANGER);
const reserve = (ref: string, items: unknown) => as<{ r: unknown }>("service_role", "select reserve_stock($1, $2) as r", [ref, JSON.stringify(items)]);
const complete = (ref: string, session: string) =>
  as<{ n: number }>("service_role", "select complete_order($1,$2,'a@b.co','Ada Lovelace','07700',$3,'Tracked 48',395,0,6395) as n", [
    ref,
    session,
    JSON.stringify({ name: "Ada Lovelace", address: { city: "Reading" } }),
  ]);

beforeEach(async () => {
  db = new PGlite();
  await db.exec(standIn);
  await db.exec(schema);
  await db.exec(seed);
  await db.query("insert into auth.users values ($1, 'me@metic.test'), ($2, 'someone@else.test')", [ADMIN, STRANGER]);
  await db.query("insert into admins values ($1)", [ADMIN]);
});

describe("metic shop database", () => {
  it("holds stock and returns the database's own prices", async () => {
    const [{ r }] = await reserve(R1, [{ slug: "the-ace-metic-baby-tee", size: "M", qty: 2 }]);
    expect(r).toEqual([{ slug: "the-ace-metic-baby-tee", size: "M", qty: 2, name: "The Ace - Metic Baby Tee", unit_pence: 3000 }]);
    expect(await qty("the-ace-metic-baby-tee", "M")).toBe(3);
  });

  it("is all or nothing when one size is sold out", async () => {
    await db.query("update stock set quantity = 0 where slug='metic-oversized-tee' and size='L'");
    await expect(
      reserve(R1, [
        { slug: "the-ace-metic-baby-tee", size: "M", qty: 1 },
        { slug: "metic-oversized-tee", size: "L", qty: 1 },
      ]),
    ).rejects.toThrow(/SOLD_OUT:metic-oversized-tee:L/);
    expect(await qty("the-ace-metic-baby-tee", "M")).toBe(5);
  });

  it("refuses silly baskets", async () => {
    await expect(reserve(R1, [])).rejects.toThrow(/BAD_BASKET/);
    await expect(reserve(R1, [{ slug: "the-ace-metic-baby-tee", size: "M", qty: 0 }])).rejects.toThrow(/BAD_BASKET/);
    await expect(reserve(R1, [{ slug: "the-ace-metic-baby-tee", size: "M", qty: 50 }])).rejects.toThrow(/BAD_BASKET/);
    await expect(reserve(R1, [{ slug: "nope", size: "M", qty: 1 }])).rejects.toThrow(/SOLD_OUT/);
  });

  it("gives stock back when a checkout expires, only once", async () => {
    await reserve(R1, [{ slug: "metic-tank-top-rally", size: "S", qty: 2 }]);
    await as("service_role", "select release_reservation($1)", [R1]);
    await as("service_role", "select release_reservation($1)", [R1]);
    expect(await qty("metic-tank-top-rally", "S")).toBe(5);
  });

  it("turns a paid checkout into an order, and a resent message doesn't duplicate it", async () => {
    await reserve(R1, [{ slug: "the-ace-metic-baby-tee", size: "S", qty: 2 }]);
    const [{ n }] = await complete(R1, "cs_test_1");
    const [{ n: again }] = await complete(R1, "cs_test_1");
    expect(n).toBe(1001);
    expect(again).toBe(1001);
    const orders = (await db.query<{ subtotal_pence: number; total_pence: number; needs_attention: boolean }>("select * from orders")).rows;
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ subtotal_pence: 6000, total_pence: 6395, needs_attention: false });
    // Completed holds are not given back
    await as("service_role", "select release_reservation($1)", [R1]);
    expect(await qty("the-ace-metic-baby-tee", "S")).toBe(3);
  });

  it("flags an order paid after its hold ran out", async () => {
    await reserve(R1, [{ slug: "the-ace-metic-baby-tee", size: "L", qty: 1 }]);
    await as("service_role", "select release_reservation($1)", [R1]);
    await complete(R1, "cs_late");
    const o = (await db.query<{ needs_attention: boolean }>("select needs_attention from orders")).rows[0];
    expect(o.needs_attention).toBe(true);
    expect(await qty("the-ace-metic-baby-tee", "L")).toBe(4);
  });

  it("releases holds older than two hours", async () => {
    await reserve(R1, [{ slug: "the-ace-metic-baby-tee", size: "XL", qty: 3 }]);
    await db.query("update reservations set created_at = now() - interval '3 hours' where ref=$1", [R1]);
    await reserve(R2, [{ slug: "metic-oversized-tee", size: "M", qty: 1 }]);
    expect(await qty("the-ace-metic-baby-tee", "XL")).toBe(5);
  });

  it("lets the public read products, stock and an order summary, and nothing else", async () => {
    await reserve(R1, [{ slug: "the-ace-metic-baby-tee", size: "S", qty: 1 }]);
    await complete(R1, "cs_test_9");
    expect((await as("anon", "select * from products")).length).toBe(4);
    expect((await as("anon", "select * from stock")).length).toBe(16);
    expect(await as("anon", "select * from orders")).toEqual([]);
    expect(await as("anon", "select * from reservations")).toEqual([]);
    await expect(as("anon", "select reserve_stock($1, '[]'::jsonb)", [R2])).rejects.toThrow(/permission denied/);
    await expect(as("anon", "update stock set quantity = 99")).rejects.toThrow(/permission denied/);
    expect(await qty("the-ace-metic-baby-tee", "M")).toBe(5);
    const [{ s }] = await as<{ s: Record<string, unknown> }>("anon", "select order_status('cs_test_9') as s");
    expect(s).toMatchObject({ number: 1001, first_name: "Ada", city: "Reading", total_pence: 6395 });
    expect(JSON.stringify(s)).not.toContain("a@b.co");
    const [{ s: none }] = await as<{ s: unknown }>("anon", "select order_status('cs_nope') as s");
    expect(none).toBeNull();
  });

  it("blocks checkout while the shop is locked, unless the password is right", async () => {
    await asAdmin("update settings set locked = true");
    await asAdmin("select set_shop_password('serve02')");
    await expect(reserve(R1, [{ slug: "the-ace-metic-baby-tee", size: "M", qty: 1 }])).rejects.toThrow(/LOCKED/);
    await expect(as("service_role", "select reserve_stock($1, $2, 'wrong')", [R1, JSON.stringify([{ slug: "the-ace-metic-baby-tee", size: "M", qty: 1 }])])).rejects.toThrow(/LOCKED/);
    await as("service_role", "select reserve_stock($1, $2, 'serve02')", [R1, JSON.stringify([{ slug: "the-ace-metic-baby-tee", size: "M", qty: 1 }])]);
    expect(await qty("the-ace-metic-baby-tee", "M")).toBe(4);
    const [{ ok }] = await as<{ ok: boolean }>("anon", "select check_access('serve02') as ok");
    expect(ok).toBe(true);
    // The password hash is never readable from the browser
    await expect(as("anon", "select password_hash from settings")).rejects.toThrow(/permission denied/);
    const [pub] = await as<{ locked: boolean }>("anon", "select locked, locked_headline from settings");
    expect(pub.locked).toBe(true);
  });

  it("numbers members in join order, once per email, without leaking anyone's details", async () => {
    const [{ m: a }] = await as<{ m: { number: number } }>("anon", "select join_club('Ada', 'Ada@Example.com ', '02') as m");
    const [{ m: b }] = await as<{ m: { number: number } }>("anon", "select join_club('Tobi', 'tobi@example.com', '02') as m");
    const [{ m: again }] = await as<{ m: Record<string, unknown> }>("anon", "select join_club('Someone', 'ada@example.com', '02') as m");
    expect([a.number, b.number, again.number]).toEqual([1, 2, 1]);
    expect(JSON.stringify(again)).not.toMatch(/Ada|example/);
    await expect(as("anon", "select join_club('', 'x@y.co', '02')")).rejects.toThrow(/BAD_MEMBER/);
    await expect(as("anon", "select join_club('Bo', 'not-an-email', '02')")).rejects.toThrow(/BAD_MEMBER/);
    expect(await as("anon", "select * from members")).toEqual([]);
    expect((await asAdmin("select * from members")).length).toBe(2);
  });

  it("lets only the admin see orders, and only change status and tracking", async () => {
    await reserve(R1, [{ slug: "the-ace-metic-baby-tee", size: "S", qty: 1 }]);
    await complete(R1, "cs_admin");
    expect(await asStranger("select * from orders")).toEqual([]);
    expect(await asStranger("select * from members")).toEqual([]);
    const rows = await asAdmin<{ number: number }>("select o.number, (select count(*) from order_items i where i.order_id = o.id) as n from orders o");
    expect(rows).toEqual([{ number: 1001, n: 1 }]);
    await asAdmin("update orders set status = 'shipped', tracking = 'RM123' where number = 1001");
    const [o] = await asAdmin<{ status: string; tracking: string }>("select status, tracking from orders");
    expect(o).toEqual({ status: "shipped", tracking: "RM123" });
    await expect(asAdmin("update orders set total_pence = 1")).rejects.toThrow(/permission denied/);
    await expect(asAdmin("delete from orders")).rejects.toThrow(/permission denied/);
    // A signed-in stranger's update touches nothing
    await asStranger("update orders set status = 'cancelled'");
    const [still] = await asAdmin<{ status: string }>("select status from orders");
    expect(still.status).toBe("shipped");
  });

  it("lets the admin change stock, price and the lock, and nobody else", async () => {
    await asAdmin("update stock set quantity = 12 where slug = 'metic-oversized-tee' and size = 'L'");
    await asAdmin("update products set price_pence = 3500 where slug = 'metic-oversized-tee'");
    expect(await qty("metic-oversized-tee", "L")).toBe(12);
    await asStranger("update stock set quantity = 0");
    await asStranger("update settings set locked = true");
    expect(await qty("metic-oversized-tee", "L")).toBe(12);
    expect((await db.query<{ locked: boolean }>("select locked from settings")).rows[0].locked).toBe(false);
    await expect(asStranger("select set_shop_password('hack')")).rejects.toThrow(/NOT_ADMIN/);
    await expect(asAdmin("select set_shop_password('ab')")).rejects.toThrow(/PASSWORD_TOO_SHORT/);
    // Hidden products disappear from the public shop but not the admin
    await asAdmin("update products set active = false where slug = 'metic-oversized-tee'");
    expect((await as("anon", "select * from products")).length).toBe(3);
    expect((await asAdmin("select * from products")).length).toBe(4);
  });

  it("opens the shop by itself at the drop time", async () => {
    const item = JSON.stringify([{ slug: "the-ace-metic-baby-tee", size: "M", qty: 1 }]);
    await asAdmin("update settings set locked = true, drop_at = now() + interval '1 hour'");
    await expect(as("service_role", "select reserve_stock($1, $2)", [R1, item])).rejects.toThrow(/LOCKED/);
    await asAdmin("update settings set drop_at = now() - interval '1 second'");
    await as("service_role", "select reserve_stock($1, $2)", [R1, item]);
    const [pub] = await as<{ drop_at: string }>("anon", "select drop_at from settings");
    expect(pub.drop_at).toBeTruthy();
    await asStranger("update settings set drop_at = null");
    expect((await db.query<{ drop_at: string | null }>("select drop_at from settings")).rows[0].drop_at).not.toBeNull();
  });

  it("can run the countdown migration on an existing database, twice", async () => {
    await db.exec(migration2);
    await db.exec(migration2);
    await asAdmin("update settings set locked = true, drop_at = now() - interval '1 minute'");
    const [{ ok }] = await as<{ ok: boolean }>("anon", "select check_access(null) as ok");
    expect(ok).toBe(true);
  });

  describe("pop-up till", () => {
    const P1 = "00000000-0000-0000-0000-0000000000a1";
    const P2 = "00000000-0000-0000-0000-0000000000a2";
    const sale = (ref: string, items: unknown, payment = "card") =>
      asAdmin<{ r: { number: number; total_pence: number; repeat?: boolean } }>("select popup_sale($1, $2, $3) as r", [ref, JSON.stringify(items), payment]);
    const ace = (qty: number, size = "M") => ({ slug: "the-ace-metic-baby-tee", size, qty });

    it("sells from the same stock as the website, at the database's price", async () => {
      const [{ r }] = await sale(P1, [ace(2), { slug: "metic-oversized-tee", size: "L", qty: 1, unit_pence: 1 }], "cash");
      expect(r.total_pence).toBe(9000);
      expect(await qty("the-ace-metic-baby-tee", "M")).toBe(3);
      expect(await qty("metic-oversized-tee", "L")).toBe(4);
      const [o] = await asAdmin<{ channel: string; payment: string; status: string; stripe_session_id: string | null }>(
        "select channel, payment, status, stripe_session_id from orders where number = $1",
        [r.number],
      );
      expect(o).toEqual({ channel: "popup", payment: "cash", status: "collected", stripe_session_id: null });
    });

    it("counts a resent sale once", async () => {
      const [{ r: a }] = await sale(P1, [ace(1)]);
      const [{ r: b }] = await sale(P1, [ace(1)]);
      expect(b.number).toBe(a.number);
      expect(b.repeat).toBe(true);
      expect(await qty("the-ace-metic-baby-tee", "M")).toBe(4);
    });

    it("won't sell what isn't there, and takes nothing when one piece is missing", async () => {
      await db.query("update stock set quantity = 1 where slug='metic-oversized-tee' and size='S'");
      await expect(sale(P1, [ace(1), { slug: "metic-oversized-tee", size: "S", qty: 2 }])).rejects.toThrow(/SOLD_OUT:metic-oversized-tee:S/);
      expect(await qty("the-ace-metic-baby-tee", "M")).toBe(5);
      await expect(sale(P1, [ace(0)])).rejects.toThrow(/BAD_BASKET/);
      await expect(sale(P1, [ace(1)], "cheque")).rejects.toThrow(/BAD_BASKET/);
    });

    it("only lets an admin sell or refund", async () => {
      await expect(asStranger("select popup_sale($1, $2, 'card')", [P1, JSON.stringify([ace(1)])])).rejects.toThrow(/NOT_ADMIN/);
      await expect(as("anon", "select popup_sale($1, $2, 'card')", [P1, JSON.stringify([ace(1)])])).rejects.toThrow(/permission denied/);
      const [{ r }] = await sale(P1, [ace(1)]);
      await expect(asStranger("select popup_refund($1)", [r.number])).rejects.toThrow(/NOT_ADMIN/);
    });

    it("refunds once and puts the stock back", async () => {
      const [{ r }] = await sale(P1, [ace(2)]);
      await sale(P2, [ace(1, "S")]);
      await asAdmin("select popup_refund($1)", [r.number]);
      expect(await qty("the-ace-metic-baby-tee", "M")).toBe(5);
      expect(await qty("the-ace-metic-baby-tee", "S")).toBe(4);
      await expect(asAdmin("select popup_refund($1)", [r.number])).rejects.toThrow(/ALREADY_REFUNDED/);
      expect(await qty("the-ace-metic-baby-tee", "M")).toBe(5);
    });

    it("upgrades an existing database, twice, without touching online orders", async () => {
      db = new PGlite();
      await db.exec(standIn);
      await db.exec(beforePopup);
      await db.exec(seed);
      await db.query("insert into auth.users values ($1, 'me@metic.test')", [ADMIN]);
      await db.query("insert into admins values ($1)", [ADMIN]);
      await expect(db.query("select popup_sale(null, null, null)")).rejects.toThrow(/does not exist/);
      await reserve(R1, [ace(1)]);
      await as("service_role", "select attach_session($1, 'cs_1')", [R1]);
      await complete(R1, "cs_1");
      await db.exec(migration2);
      await db.exec(migration3);
      await db.exec(migration3);
      const [{ r }] = await sale(P1, [ace(1)], "cash");
      const rows = await asAdmin<{ number: number; channel: string }>("select number, channel from orders order by number");
      expect(rows).toEqual([
        { number: 1001, channel: "online" },
        { number: r.number, channel: "popup" },
      ]);
    });
  });
});
