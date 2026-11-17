import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./admin.css";
import { Wordmark } from "../layout";
import { formatDrop, fromLocalInput, isFuture, toLocalInput } from "../countdown";
import { addressLines, adminApi, membersCsv, pounds, shippedEmail, type InventoryItem, type MemberRow, type Order, type OrderStatus, type Settings } from "./api";

const api = adminApi();
type Tab = "orders" | "stock" | "members" | "settings";

export default function Admin() {
  const [user, setUser] = useState<string | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("orders");
  const [toPack, setToPack] = useState(0);

  useEffect(() => {
    document.title = "Admin · Metic";
    api.currentUser().then(setUser).catch(() => setUser(null));
  }, []);
  useEffect(() => {
    document.title = toPack ? `(${toPack}) Admin · Metic` : "Admin · Metic";
  }, [toPack]);

  if (user === undefined) return <div className="ad-loading">Loading…</div>;
  if (!user) return <SignIn onIn={setUser} />;

  return (
    <div className="ad">
      {api.demo && <div className="ad-demo">Demo admin with sample data. Connect Supabase to see real orders.</div>}
      <header className="ad-head">
        <a href="#/" className="ad-brand" aria-label="View the shop">
          <Wordmark size={26} />
          <span>admin</span>
        </a>
        <a className="ad-text" href="#/till">
          Pop-up till
        </a>
        <button
          className="ad-text"
          onClick={async () => {
            await api.signOut();
            setUser(null);
          }}
        >
          Sign out
        </button>
      </header>
      <nav className="ad-tabs" role="tablist">
        {(
          [
            ["orders", `Orders${toPack ? ` (${toPack})` : ""}`],
            ["stock", "Stock"],
            ["members", "Members"],
            ["settings", "Settings"],
          ] as [Tab, string][]
        ).map(([t, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </nav>
      <main className="ad-main">
        {/* Orders stays mounted so it keeps checking for new ones */}
        <div hidden={tab !== "orders"}>
          <Orders onCount={setToPack} />
        </div>
        {tab === "stock" && <Stock />}
        {tab === "members" && <Members />}
        {tab === "settings" && <SettingsTab />}
      </main>
    </div>
  );
}

function SignIn({ onIn }: { onIn: (u: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="ad-signin">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await api.signIn(email.trim(), password);
            onIn((await api.currentUser()) ?? email);
          } catch (err) {
            setError((err as Error).message);
          }
          setBusy(false);
        }}
      >
        <Wordmark size={40} />
        <h1>Admin</h1>
        {api.demo && <p className="ad-muted">Demo: any email and password will do.</p>}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required={!api.demo} />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required={!api.demo} />
        </label>
        {error && (
          <p className="ad-error" role="alert">
            {error}
          </p>
        )}
        <button className="ad-btn" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

/* ---------------- Orders ---------------- */
const FILTERS: { key: string; label: string; match: (o: Order) => boolean }[] = [
  { key: "pack", label: "To pack", match: (o) => o.status === "paid" },
  { key: "packed", label: "To ship", match: (o) => o.status === "packed" },
  { key: "shipped", label: "Shipped", match: (o) => o.status === "shipped" },
  { key: "popup", label: "Pop-up", match: (o) => o.channel === "popup" },
  { key: "all", label: "All", match: () => true },
];

function Orders({ onCount }: { onCount: (n: number) => void }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("pack");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const o = await api.orders();
      setOrders(o);
      setError(null);
      onCount(o.filter((x) => x.status === "paid").length);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [onCount]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    const vis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [load]);

  const update = async (o: Order, change: { status?: OrderStatus; tracking?: string | null }) => {
    const before = orders;
    const next = orders!.map((x) => (x.id === o.id ? { ...x, ...change } : x));
    setOrders(next);
    onCount(next.filter((x) => x.status === "paid").length);
    try {
      await api.updateOrder(o.id, change);
    } catch (e) {
      setOrders(before);
      setError(`Couldn't update order #${o.number}: ${(e as Error).message}`);
    }
  };

  if (!orders) return error ? <p className="ad-error">{error}</p> : <p className="ad-muted">Loading orders…</p>;
  const f = FILTERS.find((x) => x.key === filter)!;
  const shown = orders.filter(f.match);
  const today = orders.filter((o) => new Date(o.created_at).toDateString() === new Date().toDateString() && o.status !== "cancelled" && o.status !== "refunded");

  return (
    <section>
      <div className="ad-stats">
        <div>
          <b>{orders.filter((o) => o.status === "paid").length}</b>
          <span>to pack</span>
        </div>
        <div>
          <b>{orders.filter((o) => o.status === "packed").length}</b>
          <span>to ship</span>
        </div>
        <div>
          <b>{pounds(today.reduce((n, o) => n + o.total_pence, 0))}</b>
          <span>today</span>
        </div>
      </div>
      {error && <p className="ad-error">{error}</p>}
      <div className="ad-seg" role="group" aria-label="Show orders">
        {FILTERS.map((x) => (
          <button key={x.key} className={filter === x.key ? "on" : ""} aria-pressed={filter === x.key} onClick={() => setFilter(x.key)}>
            {x.label}
            <small>{orders.filter(x.match).length}</small>
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="ad-empty">{filter === "pack" ? "Nothing to pack. Nice." : "No orders here."}</p>}
      <ul className="ad-orders">
        {shown.map((o) => (
          <OrderCard key={o.id} o={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} onUpdate={(c) => update(o, c)} />
        ))}
      </ul>
    </section>
  );
}

const when = (iso: string) => {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

function OrderCard({ o, open, onToggle, onUpdate }: { o: Order; open: boolean; onToggle: () => void; onUpdate: (c: { status?: OrderStatus; tracking?: string | null }) => void }) {
  const [tracking, setTracking] = useState(o.tracking ?? "");
  const [copied, setCopied] = useState(false);
  const lines = addressLines(o);
  const count = o.order_items.reduce((n, i) => n + i.qty, 0);
  const popup = o.channel === "popup";
  return (
    <li className={`ad-order ${open ? "open" : ""}`}>
      <button className="ad-order-top" onClick={onToggle} aria-expanded={open}>
        <span className="ad-order-no">#{o.number}</span>
        <span className="ad-order-who">
          <b>{o.customer_name ?? "Customer"}</b>
          <small>
            {count} item{count === 1 ? "" : "s"} · {popup ? `pop-up, ${o.payment ?? "paid"}` : lines.at(-1)} · {when(o.created_at)}
          </small>
        </span>
        <span className="ad-order-right">
          <b>{pounds(o.total_pence)}</b>
          <span className={`ad-pill ${o.status}`}>{o.status === "paid" ? "to pack" : o.status === "packed" ? "to ship" : o.status === "collected" ? "in person" : o.status}</span>
        </span>
      </button>
      {o.needs_attention && <p className="ad-flag">Paid after the 30-minute hold ran out. Check you have the stock before shipping.</p>}
      {open && (
        <div className="ad-order-body">
          <ul className="ad-items">
            {o.order_items.map((i, n) => (
              <li key={n}>
                <span className="ad-qty">{i.qty}×</span>
                <span>
                  {i.name} <b>{i.size}</b>
                </span>
                <span>{pounds(i.qty * i.unit_pence)}</span>
              </li>
            ))}
          </ul>
          <dl className="ad-sums">
            {popup ? (
              <>
                <dt>Paid at the pop-up</dt>
                <dd>{o.payment === "cash" ? "Cash" : "Card"}</dd>
              </>
            ) : (
              <>
                <dt>Shipping ({o.shipping_method ?? "standard"})</dt>
                <dd>{pounds(o.shipping_pence)}</dd>
              </>
            )}
            {o.discount_pence > 0 && (
              <>
                <dt>Discount</dt>
                <dd>−{pounds(o.discount_pence)}</dd>
              </>
            )}
            <dt>Total paid</dt>
            <dd>{pounds(o.total_pence)}</dd>
          </dl>
          {popup ? (
            <p className="ad-muted">Sold in person on the till. To refund it and put the stock back, use Today on the till.</p>
          ) : (
          <div className="ad-address">
            <div>
              {lines.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </div>
            <button
              className="ad-text"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(lines.join("\n"));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                } catch {
                  // clipboard blocked: the address is on screen to copy by hand
                }
              }}
            >
              {copied ? "Copied" : "Copy address"}
            </button>
          </div>
          )}
          <p className="ad-contact">
            {o.email && <a href={`mailto:${o.email}`}>{o.email}</a>}
            {o.phone && <a href={`tel:${o.phone}`}>{o.phone}</a>}
          </p>

          {o.status === "paid" && (
            <button className="ad-btn" onClick={() => onUpdate({ status: "packed" })}>
              Mark as packed
            </button>
          )}
          {o.status === "packed" && (
            <form
              className="ad-ship"
              onSubmit={(e) => {
                e.preventDefault();
                onUpdate({ status: "shipped", tracking: tracking.trim() || null });
              }}
            >
              <label>
                Tracking number (optional)
                <input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="e.g. TT123456789GB" autoCapitalize="characters" />
              </label>
              <button className="ad-btn">Mark as shipped</button>
            </form>
          )}
          {o.status === "shipped" && (
            <div className="ad-shipped">
              <p>
                Shipped{o.tracking ? <> · tracking <b>{o.tracking}</b></> : ""}
              </p>
              {o.email && (
                <a className="ad-btn" href={shippedEmail(o)}>
                  Email "it's on its way"
                </a>
              )}
            </div>
          )}
          {!popup && (
          <details className="ad-more">
            <summary>More</summary>
            <p className="ad-muted">Change the status by hand. To give money back, refund the payment in Stripe first, then mark it refunded here.</p>
            <select value={o.status} onChange={(e) => onUpdate({ status: e.target.value as OrderStatus })} aria-label="Order status">
              <option value="paid">To pack (paid)</option>
              <option value="packed">Packed</option>
              <option value="shipped">Shipped</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </select>
          </details>
          )}
        </div>
      )}
    </li>
  );
}

/* ---------------- Stock ---------------- */
function Stock() {
  const [items, setItems] = useState<InventoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const timers = useRef<Record<string, number>>({});

  useEffect(() => {
    api.inventory().then(setItems, (e) => setError(e.message));
  }, []);

  const flash = (msg: string) => {
    setSaved(msg);
    setTimeout(() => setSaved((s) => (s === msg ? null : s)), 1500);
  };

  // Quantity changes save half a second after the last tap, so tapping + five times is one save
  const changeQty = (slug: string, size: string, quantity: number) => {
    const q = Math.max(0, Math.min(9999, Math.round(quantity || 0)));
    setItems((all) => all!.map((p) => (p.slug === slug ? { ...p, stock: p.stock.map((s) => (s.size === size ? { ...s, quantity: q } : s)) } : p)));
    const key = `${slug}:${size}`;
    clearTimeout(timers.current[key]);
    timers.current[key] = window.setTimeout(async () => {
      try {
        await api.setStock(slug, size, q);
        flash(`Saved ${size}`);
      } catch (e) {
        setError((e as Error).message);
      }
    }, 500);
  };

  const changeProduct = async (slug: string, change: { price_pence?: number; active?: boolean }) => {
    setItems((all) => all!.map((p) => (p.slug === slug ? { ...p, ...change } : p)));
    try {
      await api.setProduct(slug, change);
      flash("Saved");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!items) return error ? <p className="ad-error">{error}</p> : <p className="ad-muted">Loading stock…</p>;
  return (
    <section>
      {error && <p className="ad-error">{error}</p>}
      <p className="ad-saved" aria-live="polite">
        {saved ?? ""}
      </p>
      <ul className="ad-stock">
        {items.map((p) => {
          const total = p.stock.reduce((n, s) => n + s.quantity, 0);
          return (
            <li key={p.slug} className={p.active ? "" : "hidden-item"}>
              <div className="ad-stock-head">
                <b>{p.name}</b>
                <small>{total} in stock</small>
              </div>
              <div className="ad-stock-row">
                <label className="ad-price">
                  £
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    step="0.5"
                    defaultValue={(p.price_pence / 100).toFixed(2)}
                    onBlur={(e) => {
                      const pence = Math.round(parseFloat(e.target.value) * 100);
                      if (pence > 0 && pence !== p.price_pence) changeProduct(p.slug, { price_pence: pence });
                      else e.target.value = (p.price_pence / 100).toFixed(2);
                    }}
                    aria-label={`Price of ${p.name}`}
                  />
                </label>
                <label className="ad-switch">
                  <input type="checkbox" checked={p.active} onChange={(e) => changeProduct(p.slug, { active: e.target.checked })} />
                  <span>{p.active ? "On sale" : "Hidden"}</span>
                </label>
              </div>
              <div className="ad-sizes">
                {p.stock.map((s) => (
                  <div key={s.size} className={`ad-size ${s.quantity === 0 ? "out" : ""}`}>
                    <span>{s.size}</span>
                    <div className="ad-step">
                      <button onClick={() => changeQty(p.slug, s.size, s.quantity - 1)} aria-label={`One fewer ${s.size}`} disabled={s.quantity === 0}>
                        −
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        value={s.quantity}
                        onChange={(e) => changeQty(p.slug, s.size, parseInt(e.target.value, 10))}
                        aria-label={`${p.name} size ${s.size} stock`}
                      />
                      <button onClick={() => changeQty(p.slug, s.size, s.quantity + 1)} aria-label={`One more ${s.size}`}>
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="ad-muted small">To add a brand-new product, add it to src/catalogue.ts and db/seed.sql (ask Claude).</p>
    </section>
  );
}

/* ---------------- Members ---------------- */
function Members() {
  const [rows, setRows] = useState<MemberRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    api.members().then(setRows, (e) => setError(e.message));
  }, []);
  const shown = useMemo(() => (rows ?? []).filter((r) => `${r.name} ${r.email} ${r.number}`.toLowerCase().includes(q.trim().toLowerCase())), [rows, q]);
  if (!rows) return error ? <p className="ad-error">{error}</p> : <p className="ad-muted">Loading members…</p>;
  const week = rows.filter((r) => Date.now() - new Date(r.joined_at).getTime() < 7 * 864e5).length;
  return (
    <section>
      <div className="ad-stats">
        <div>
          <b>{rows.length}</b>
          <span>members</span>
        </div>
        <div>
          <b>{week}</b>
          <span>this week</span>
        </div>
      </div>
      <div className="ad-tools">
        <input type="search" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search members" />
        <button
          className="ad-btn ghost"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([membersCsv(rows)], { type: "text/csv" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = `metic-members-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
          }}
        >
          Export CSV
        </button>
      </div>
      <ul className="ad-members">
        {shown.map((m) => (
          <li key={m.number}>
            <span className="ad-order-no">No. {String(m.number).padStart(4, "0")}</span>
            <span>
              <b>{m.name}</b>
              <small>{m.email}</small>
            </span>
            <small>{new Date(m.joined_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</small>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="ad-empty">{rows.length ? "No match." : "No members yet. Share the join page."}</p>}
    </section>
  );
}

/* ---------------- Settings ---------------- */
function DropCard({ s, save }: { s: Settings; save: (next: Settings, note: string) => Promise<void> }) {
  const [value, setValue] = useState(toLocalInput(s.drop_at));
  const future = isFuture(s.drop_at);
  const passed = Boolean(s.drop_at) && !future;
  return (
    <form
      className="ad-card"
      onSubmit={(e) => {
        e.preventDefault();
        const iso = fromLocalInput(value);
        if (iso && Date.parse(iso) <= Date.now()) return;
        save({ ...s, drop_at: iso, locked: iso ? true : s.locked }, iso ? `Countdown set for ${formatDrop(iso)}. Password page is on.` : "Countdown cleared.");
      }}
    >
      <h2>Drop countdown</h2>
      <p className="ad-muted">Shows a countdown on the password page. At that moment the shop opens by itself; you don't need to be online.</p>
      {future && <p className="ad-pillrow">Opens {formatDrop(s.drop_at!)}</p>}
      {passed && (
        <p className="ad-pillrow done">
          Dropped {formatDrop(s.drop_at!)}. The shop is open.{" "}
          {s.locked && (
            <button type="button" className="ad-text" onClick={() => save({ ...s, locked: false, drop_at: null }, "Password page off. Ready for the next drop.")}>
              Tidy up for next time
            </button>
          )}
        </p>
      )}
      <label>
        Drop time (your local time)
        <input type="datetime-local" value={value} min={toLocalInput(new Date().toISOString())} onChange={(e) => setValue(e.target.value)} />
      </label>
      {value && Date.parse(fromLocalInput(value)!) <= Date.now() && <p className="ad-error">Pick a time in the future.</p>}
      <div className="ad-row">
        <button className="ad-btn" disabled={!value}>
          Set countdown
        </button>
        {s.drop_at && (
          <button
            type="button"
            className="ad-btn ghost"
            onClick={() => {
              setValue("");
              save({ ...s, drop_at: null }, "Countdown cleared.");
            }}
          >
            Clear
          </button>
        )}
      </div>
    </form>
  );
}

function SettingsTab() {
  const [s, setS] = useState<Settings | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  useEffect(() => {
    api.settings().then(setS, (e) => setError(e.message));
  }, []);
  if (!s) return error ? <p className="ad-error">{error}</p> : <p className="ad-muted">Loading…</p>;
  const save = async (next: Settings, note: string) => {
    setS(next);
    setError(null);
    try {
      await api.saveSettings(next);
      setMsg(note);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <section className="ad-settings">
      {error && <p className="ad-error">{error}</p>}
      {msg && <p className="ad-saved">{msg}</p>}
      <div className="ad-card">
        <label className="ad-switch big">
          <input type="checkbox" checked={s.locked} onChange={(e) => save({ ...s, locked: e.target.checked }, e.target.checked ? "Shop locked. Visitors see the password page." : "Shop open.")} />
          <span>
            <b>Password page {s.locked ? "on" : "off"}</b>
            <small>{s.locked ? "Only people with the password can shop. Everyone else can join the club." : "Anyone can shop."}</small>
          </span>
        </label>
      </div>
      <DropCard s={s} save={save} />
      <form
        className="ad-card"
        onSubmit={(e) => {
          e.preventDefault();
          save(s, "Password page text saved.");
        }}
      >
        <h2>Password page text</h2>
        <label>
          Headline
          <input value={s.locked_headline} onChange={(e) => setS({ ...s, locked_headline: e.target.value })} maxLength={80} />
        </label>
        <label>
          Message
          <textarea rows={3} value={s.locked_text} onChange={(e) => setS({ ...s, locked_text: e.target.value })} maxLength={300} />
        </label>
        <button className="ad-btn">Save text</button>
      </form>
      <form
        className="ad-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            await api.setPassword(pw);
            setPw("");
            setMsg("Shop password changed.");
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <h2>Shop password</h2>
        <p className="ad-muted">What early-access customers type to get past the password page. Share it with members before a drop.</p>
        <label>
          New password
          <input value={pw} onChange={(e) => setPw(e.target.value)} minLength={4} required autoComplete="off" />
        </label>
        <button className="ad-btn">Set password</button>
      </form>
      <a className="ad-text" href="#/" target="_blank" rel="noreferrer">
        View the shop ↗
      </a>
    </section>
  );
}
