import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./till.css";
import { Wordmark } from "../layout";
import { pounds } from "../admin/api";
import { available, friendly, resetPractice, takings, tillApi, type Payment, type Sale, type SaleLine, type TillItem } from "./api";
import { barRects, buildIndex, codeFor } from "./barcode";
import { changeBreakdown, parseAmount, quickAmounts } from "./cash";

const api = tillApi();

// #/till          the till
// #/till/labels   barcode stickers to print
const onLabels = () => location.hash.startsWith("#/till/labels");

export default function TillApp() {
  const [user, setUser] = useState<string | null | undefined>(undefined);
  const [labels, setLabels] = useState(onLabels);
  useEffect(() => {
    api.currentUser().then(setUser).catch(() => setUser(null));
    const on = () => setLabels(onLabels());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  useEffect(() => {
    document.title = labels ? "Labels · Metic" : "Till · Metic";
  }, [labels]);

  if (user === undefined) return <div className="tl-loading">Loading…</div>;
  if (!user) return <SignIn onIn={setUser} />;
  return labels ? <Labels /> : <Register onSignOut={() => setUser(null)} />;
}

function SignIn({ onIn }: { onIn: (u: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="tl-signin">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            await api.signIn(email.trim(), password);
            onIn(email.trim());
          } catch (x) {
            setErr((x as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Wordmark size={34} />
        <p className="tl-muted">Pop-up till. Sign in with your admin account.</p>
        <label>
          Email
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {err && <p className="tl-err">{err}</p>}
        <button className="tl-btn dark" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

/* ---------------- Sounds ---------------- */
let audio: AudioContext | null = null;
function beep(ok = true) {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = ok ? 1760 : 220;
    g.gain.setValueAtTime(0.12, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + (ok ? 0.12 : 0.3));
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + (ok ? 0.12 : 0.3));
  } catch {
    // no sound on this device
  }
}

/** A USB or Bluetooth barcode scanner types the number very fast and presses Enter. */
function useScannerKeys(onCode: (code: string) => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    let buf = "";
    let last = 0;
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return;
      const now = Date.now();
      if (now - last > 80) buf = "";
      last = now;
      if (e.key === "Enter") {
        if (buf.length >= 8) {
          e.preventDefault();
          onCode(buf);
        }
        buf = "";
      } else if (/^\d$/.test(e.key)) buf += e.key;
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onCode, active]);
}

/* ---------------- The till ---------------- */
type Step = null | "card" | "cash" | { done: { number: number; total: number; payment: Payment; change: number } };

function Register({ onSignOut }: { onSignOut: () => void }) {
  const [items, setItems] = useState<TillItem[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [basket, setBasket] = useState<SaleLine[]>([]);
  const [picking, setPicking] = useState<TillItem | null>(null);
  const [step, setStep] = useState<Step>(null);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [camera, setCamera] = useState(false);
  const [showToday, setShowToday] = useState(false);
  const [basketOpen, setBasketOpen] = useState(false);
  const [sales, setSales] = useState<Sale[]>([]);
  // One reference per sale: a retried payment is recognised and not counted twice
  const saleRef = useRef<string>(crypto.randomUUID());

  const load = useCallback(async () => {
    try {
      setItems(await api.items());
      setLoadErr(null);
    } catch (e) {
      setLoadErr(friendly((e as Error).message));
    }
    api.today().then(setSales).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    // Online orders take stock too, so check every minute
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const index = useMemo(() => buildIndex(items ?? []), [items]);
  const find = (slug: string) => items?.find((i) => i.slug === slug);
  const total = basket.reduce((n, l) => n + l.qty * (find(l.slug)?.price_pence ?? 0), 0);
  const count = basket.reduce((n, l) => n + l.qty, 0);

  const say = (text: string, bad = false) => {
    setNotice({ text, bad });
    beep(!bad);
  };
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const add = (item: TillItem, size: string) => {
    if (available(item, size, basket) <= 0) return say(`${item.name} in ${size}: none left`, true);
    setBasket((b) => {
      const i = b.findIndex((l) => l.slug === item.slug && l.size === size);
      if (i < 0) return [...b, { slug: item.slug, size, qty: 1 }];
      return b.map((l, n) => (n === i ? { ...l, qty: l.qty + 1 } : l));
    });
    say(`Added ${item.name} · ${size}`);
  };
  const setQty = (line: SaleLine, qty: number) => setBasket((b) => (qty <= 0 ? b.filter((l) => l !== line) : b.map((l) => (l === line ? { ...l, qty } : l))));

  const scanned = useCallback(
    (code: string) => {
      const hit = index.get(code);
      const item = hit && items?.find((i) => i.slug === hit.slug);
      if (!hit || !item) return say(`That barcode isn't a Metic piece (${code})`, true);
      add(item, hit.size);
    },
    // add and say only read state through the basket, which is current on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, items, basket],
  );
  useScannerKeys(scanned, !step && !picking && !showToday);

  const record = async (payment: Payment, change = 0) => {
    const done = await api.sell(saleRef.current, basket, payment);
    setStep({ done: { number: done.number, total: done.total_pence, payment, change } });
  };
  const nextCustomer = () => {
    setBasket([]);
    setStep(null);
    setBasketOpen(false);
    saleRef.current = crypto.randomUUID();
    load();
  };

  const day = takings(sales);
  const signOut = async () => {
    await api.signOut();
    onSignOut();
  };

  return (
    <div className="tl">
      {api.demo && (
        <div className="tl-demo">
          Practice till: sales are saved in this browser only.{" "}
          <button
            onClick={() => {
              resetPractice();
              nextCustomer();
            }}
          >
            Reset practice stock
          </button>
        </div>
      )}
      <header className="tl-head">
        <a href="#/admin" className="tl-brand" aria-label="Open the admin">
          <Wordmark size={24} />
          <span>till</span>
        </a>
        <div className="tl-head-actions">
          <button className="tl-chip" onClick={() => setCamera(true)}>
            Scan
          </button>
          <button className="tl-chip" onClick={() => (setShowToday(true), api.today().then(setSales).catch(() => {}))}>
            Today <b>{pounds(day.total)}</b>
          </button>
          <a className="tl-chip" href="#/till/labels">
            Labels
          </a>
          <button className="tl-chip ghost tl-signout" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <div className="tl-body">
        <section className="tl-grid" aria-label="Pieces">
          {loadErr && (
            <p className="tl-err">
              {loadErr} <button onClick={load}>Try again</button>
            </p>
          )}
          {!items && !loadErr && <p className="tl-muted">Loading pieces…</p>}
          {items?.map((it) => {
            const left = it.sizes.reduce((n, s) => n + Math.max(0, available(it, s.size, basket)), 0);
            return (
              <button key={it.slug} className={`tl-tile ${left ? "" : "out"}`} onClick={() => setPicking(it)}>
                <span className="tl-tile-img">{it.image ? <img src={it.image} alt="" /> : <span>{it.name[0]}</span>}</span>
                <span className="tl-tile-name">{it.name}</span>
                <span className="tl-tile-meta">
                  <b>{pounds(it.price_pence)}</b>
                  <small>{left ? `${left} left` : "Sold out"}</small>
                </span>
              </button>
            );
          })}
        </section>

        <aside className={`tl-basket ${basketOpen ? "open" : ""}`} aria-label="Basket">
          <div className="tl-basket-head">
            <h2>Basket</h2>
            {basket.length > 0 && (
              <button className="tl-text" onClick={() => setBasket([])}>
                Clear
              </button>
            )}
            <button className="tl-text tl-only-phone" onClick={() => setBasketOpen(false)}>
              Close
            </button>
          </div>
          <div className={`tl-notice ${notice?.bad ? "bad" : ""}`} role="status" aria-live="polite">
            {notice?.text}
          </div>
          {basket.length === 0 ? (
            <p className="tl-empty">Tap a piece, or scan its label.</p>
          ) : (
            <ul className="tl-lines">
              {basket.map((l) => {
                const it = find(l.slug);
                if (!it) return null;
                return (
                  <li key={`${l.slug}|${l.size}`}>
                    <span className="tl-line-name">
                      {it.name}
                      <small>
                        Size {l.size} · {pounds(it.price_pence)}
                      </small>
                    </span>
                    <span className="tl-qty">
                      <button aria-label={`One less ${it.name} ${l.size}`} onClick={() => setQty(l, l.qty - 1)}>
                        −
                      </button>
                      <b>{l.qty}</b>
                      <button aria-label={`One more ${it.name} ${l.size}`} disabled={available(it, l.size, basket) <= 0} onClick={() => setQty(l, l.qty + 1)}>
                        +
                      </button>
                    </span>
                    <span className="tl-line-total">{pounds(l.qty * it.price_pence)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="tl-pay">
            <p className="tl-total">
              <span>
                Total{count ? ` · ${count} piece${count === 1 ? "" : "s"}` : ""}
              </span>
              <b>{pounds(total)}</b>
            </p>
            <div className="tl-pay-btns">
              <button className="tl-btn" disabled={!basket.length} onClick={() => setStep("cash")}>
                Cash
              </button>
              <button className="tl-btn dark" disabled={!basket.length} onClick={() => setStep("card")}>
                Card
              </button>
            </div>
          </div>
        </aside>

        <button className="tl-phone-bar" onClick={() => setBasketOpen(true)} disabled={!basket.length}>
          <span>{count ? `${count} piece${count === 1 ? "" : "s"}` : "Basket empty"}</span>
          <b>{pounds(total)}</b>
          <span>Pay →</span>
        </button>
      </div>

      {notice && !basketOpen && <div className={`tl-toast ${notice.bad ? "bad" : ""}`}>{notice.text}</div>}

      {picking && (
        <SizePicker
          item={picking}
          basket={basket}
          onPick={(size) => {
            add(picking, size);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
      {step === "card" && <CardPay due={total} onBack={() => setStep(null)} onApproved={() => record("card")} items={items ?? []} />}
      {step === "cash" && <CashPay due={total} onBack={() => setStep(null)} onPaid={(given) => record("cash", given - total)} items={items ?? []} />}
      {step && typeof step === "object" && <Done {...step.done} onNext={nextCustomer} />}
      {showToday && <Today sales={sales} onClose={() => setShowToday(false)} onChanged={load} onSignOut={signOut} />}
      {camera && <Camera onCode={scanned} onClose={() => setCamera(false)} notice={notice} />}
    </div>
  );
}

function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!onClose) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="tl-overlay" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`tl-modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="tl-modal-head">
          <h2>{title}</h2>
          {onClose && (
            <button className="tl-text" onClick={onClose}>
              Close
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

function SizePicker({ item, basket, onPick, onClose }: { item: TillItem; basket: SaleLine[]; onPick: (size: string) => void; onClose: () => void }) {
  return (
    <Modal title={item.name} onClose={onClose}>
      <p className="tl-muted">{pounds(item.price_pence)} · pick a size</p>
      <div className="tl-sizes">
        {item.sizes.map((s) => {
          const left = available(item, s.size, basket);
          return (
            <button key={s.size} disabled={left <= 0} onClick={() => onPick(s.size)}>
              <b>{s.size}</b>
              <small>{left > 0 ? `${left} left` : "None left"}</small>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

/** Shows the error from recording a sale, and lets them press again (it won't be counted twice). */
function useRecord(items: TillItem[]) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(friendly((e as Error).message, items));
      beep(false);
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, run };
}

function CardPay({ due, onBack, onApproved, items }: { due: number; onBack: () => void; onApproved: () => Promise<void>; items: TillItem[] }) {
  const { busy, err, run } = useRecord(items);
  return (
    <Modal title="Card" onClose={busy ? undefined : onBack}>
      <div className="tl-due">
        <span>Take this on your card reader</span>
        <b>{pounds(due)}</b>
      </div>
      <p className="tl-muted">When the reader says approved, press the button below to record the sale and take the pieces off stock.</p>
      {err && <p className="tl-err">{err}{/sold out/.test(err) ? " If the card was already charged, refund it on your reader." : ""}</p>}
      <div className="tl-row">
        <button className="tl-btn" onClick={onBack} disabled={busy}>
          Back
        </button>
        <button className="tl-btn dark" autoFocus disabled={busy} onClick={() => run(onApproved)}>
          {busy ? "Recording…" : err ? "Try again" : "Payment approved"}
        </button>
      </div>
    </Modal>
  );
}

function Keypad({ value, onChange, onEnter }: { value: string; onChange: (v: string) => void; onEnter: () => void }) {
  const press = (k: string) => {
    if (k === "⌫") return onChange(value.slice(0, -1));
    if (k === "." && value.includes(".")) return;
    if (/\.\d\d$/.test(value)) return;
    onChange((value + k).replace(/^0+(?=\d)/, ""));
  };
  return (
    <div className="tl-keypad">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((k) => (
        <button key={k} onClick={() => press(k)} aria-label={k === "⌫" ? "Delete" : k}>
          {k}
        </button>
      ))}
      <button className="enter" onClick={onEnter}>
        Enter amount
      </button>
    </div>
  );
}

function CashPay({ due, onBack, onPaid, items }: { due: number; onBack: () => void; onPaid: (given: number) => Promise<void>; items: TillItem[] }) {
  const [v, setV] = useState("");
  const [confirm, setConfirm] = useState<number | null>(null);
  const [typeErr, setTypeErr] = useState<string | null>(null);
  const { busy, err, run } = useRecord(items);
  const check = (pence: number | null) => {
    if (pence === null) return setTypeErr("Type the amount, like 40 or 40.50");
    if (pence < due) return setTypeErr(`That's ${pounds(due - pence)} short.`);
    setTypeErr(null);
    setConfirm(pence);
  };
  return (
    <Modal title="Cash" onClose={busy ? undefined : onBack} wide>
      <div className="tl-cash">
        <div>
          <div className="tl-due">
            <span>To pay</span>
            <b>{pounds(due)}</b>
          </div>
          <div className="tl-entry">{v ? `£${v}` : <span className="tl-muted">Cash received</span>}</div>
          {typeErr && <p className="tl-err">{typeErr}</p>}
          <Keypad value={v} onChange={(x) => (setV(x), setTypeErr(null))} onEnter={() => check(parseAmount(v))} />
        </div>
        <div className="tl-quick">
          <small>Quick amounts</small>
          {quickAmounts(due).map((a, i) => (
            <button key={a} className="tl-btn" onClick={() => check(a)}>
              {pounds(a)}
              {i === 0 && <em>Exact</em>}
            </button>
          ))}
        </div>
      </div>
      {confirm !== null && (
        <div className="tl-confirm-wrap">
          <div className="tl-confirm">
            <small>Confirm cash</small>
            <p>
              <span>Received</span>
              <b>{pounds(confirm)}</b>
            </p>
            <p className="big">
              <span>Change to give</span>
              <b>{pounds(confirm - due)}</b>
            </p>
            {confirm > due && <p className="tl-muted">{changeBreakdown(confirm - due).join(" · ")}</p>}
            {err && <p className="tl-err">{err}</p>}
            <div className="tl-row">
              <button className="tl-btn" disabled={busy} onClick={() => setConfirm(null)}>
                Edit amount
              </button>
              <button className="tl-btn dark" autoFocus disabled={busy} onClick={() => run(() => onPaid(confirm))}>
                {busy ? "Recording…" : err ? "Try again" : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Done({ number, total, payment, change, onNext }: { number: number; total: number; payment: Payment; change: number; onNext: () => void }) {
  return (
    <Modal title="Sale done">
      <div className="tl-done">
        <span className="tl-tick" aria-hidden="true" />
        <p className="tl-muted">
          Sale #{number} · {payment === "cash" ? "Cash" : "Card"} · {pounds(total)}
        </p>
        {payment === "cash" && change > 0 ? (
          <div className="tl-due">
            <span>Change to give</span>
            <b>{pounds(change)}</b>
            <small>{changeBreakdown(change).join(" · ")}</small>
          </div>
        ) : (
          <h3>Thank you</h3>
        )}
        <button className="tl-btn dark wide" autoFocus onClick={onNext}>
          Next customer
        </button>
      </div>
    </Modal>
  );
}

function Today({ sales, onClose, onChanged, onSignOut }: { sales: Sale[]; onClose: () => void; onChanged: () => void; onSignOut: () => void }) {
  const [asking, setAsking] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = takings(sales);
  return (
    <Modal title="Today at the pop-up" onClose={onClose} wide>
      <div className="tl-stats">
        <div>
          <b>{pounds(t.total)}</b>
          <span>taken</span>
        </div>
        <div>
          <b>{pounds(t.card)}</b>
          <span>card</span>
        </div>
        <div>
          <b>{pounds(t.cash)}</b>
          <span>cash (in the tin)</span>
        </div>
        <div>
          <b>{t.pieces}</b>
          <span>
            pieces · {t.count} sale{t.count === 1 ? "" : "s"}
          </span>
        </div>
      </div>
      {err && <p className="tl-err">{err}</p>}
      {sales.length === 0 ? (
        <p className="tl-empty">No sales yet today.</p>
      ) : (
        <ul className="tl-sales">
          {sales.map((s) => (
            <li key={s.number} className={s.status === "refunded" ? "refunded" : ""}>
              <div className="tl-sale-top">
                <b>#{s.number}</b>
                <span>
                  {new Date(s.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · {s.payment === "cash" ? "Cash" : "Card"}
                </span>
                <b>{s.status === "refunded" ? "Refunded" : pounds(s.total_pence)}</b>
              </div>
              <small>{s.order_items.map((i) => `${i.qty > 1 ? `${i.qty}× ` : ""}${i.name} (${i.size})`).join(", ")}</small>
              {s.status === "collected" &&
                (asking === s.number ? (
                  <div className="tl-refund-ask">
                    <p>
                      Give back {pounds(s.total_pence)} {s.payment === "cash" ? "from the cash tin" : "on your card reader"} first. This puts the pieces back in stock.
                    </p>
                    <div className="tl-row">
                      <button className="tl-btn" onClick={() => setAsking(null)} disabled={busy}>
                        Keep the sale
                      </button>
                      <button
                        className="tl-btn dark"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setErr(null);
                          try {
                            await api.refund(s.number);
                            setAsking(null);
                            onChanged();
                          } catch (e) {
                            setErr(friendly((e as Error).message));
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        {busy ? "Refunding…" : "Refund it"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button className="tl-text" onClick={() => setAsking(s.number)}>
                    Refund
                  </button>
                ))}
            </li>
          ))}
        </ul>
      )}
      <p className="tl-today-foot">
        <a className="tl-text" href="#/admin">
          Open the admin
        </a>
        <button className="tl-text" onClick={onSignOut}>
          Sign out of the till
        </button>
      </p>
    </Modal>
  );
}

/** The phone or iPad camera as a scanner. Stays open so you can scan several labels in a row. */
function Camera({ onCode, onClose, notice }: { onCode: (code: string) => void; onClose: () => void; notice: { text: string; bad?: boolean } | null }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  useEffect(() => {
    let stop: (() => void) | null = null;
    let cancelled = false;
    const recent = { code: "", at: 0 };
    (async () => {
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]);
        const reader = new BrowserMultiFormatReader(hints);
        const controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, video.current!, (result) => {
          if (!result) return;
          const code = result.getText();
          const now = Date.now();
          // The camera sees the same label many times a second: count it once every 2 seconds
          if (code === recent.code && now - recent.at < 2000) return;
          recent.code = code;
          recent.at = now;
          onCodeRef.current(code);
        });
        if (cancelled) controls.stop();
        else stop = () => controls.stop();
      } catch (e) {
        setError(
          (e as Error).name === "NotAllowedError"
            ? "Camera permission was refused. Allow camera access for this site in Settings, then try again."
            : !window.isSecureContext
              ? "The camera only works on a secure (https) address. Use the online version of the site."
              : "Couldn't start the camera on this device.",
        );
      }
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);
  return (
    <Modal title="Scan labels" onClose={onClose}>
      <div className="tl-cam">
        <video ref={video} playsInline muted />
        <span className="tl-aim" aria-hidden="true" />
      </div>
      {error && <p className="tl-err">{error}</p>}
      <p className={`tl-notice ${notice?.bad ? "bad" : ""}`} role="status">
        {notice?.text ?? "Hold a label inside the box."}
      </p>
      <button className="tl-btn dark wide" onClick={onClose}>
        Done scanning
      </button>
    </Modal>
  );
}

/* ---------------- Barcode labels ---------------- */
export function Barcode({ code }: { code: string }) {
  const q = 11; // space on the left, where the first digit sits
  return (
    <svg className="tl-barcode" viewBox={`0 0 ${q + 95 + 7} 54`} role="img" aria-label={`Barcode ${code}`} shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="#fff" />
      {barRects(code).map((r) => (
        <rect key={r.x} x={q + r.x} y={0} width={r.w} height={r.guard ? 46 : 41} fill="#000" />
      ))}
      <g fontSize="8.5" fontFamily="DM Sans, system-ui, sans-serif" textAnchor="middle" fill="#000">
        <text x={q - 4} y={51}>
          {code[0]}
        </text>
        {[...code.slice(1)].map((d, i) => (
          // Each digit sits under its own 7 stripes
          <text key={i} x={q + (i < 6 ? 3 : 8) + i * 7 + 3.5} y={51}>
            {d}
          </text>
        ))}
      </g>
    </svg>
  );
}

const PER_SHEET = 21;

function Labels() {
  const [items, setItems] = useState<TillItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [skip, setSkip] = useState(0);
  useEffect(() => {
    api
      .items()
      .then((list) => {
        setItems(list);
        // One label for every piece in stock, to start with
        setCounts(Object.fromEntries(list.flatMap((p) => p.sizes.map((s) => [`${p.slug}|${s.size}`, Math.max(0, s.quantity)]))));
      })
      .catch((e) => setErr(friendly((e as Error).message)));
  }, []);
  const labels = (items ?? []).flatMap((p) => p.sizes.flatMap((s) => Array.from({ length: counts[`${p.slug}|${s.size}`] ?? 0 }, () => ({ p, size: s.size }))));
  const cells = [...Array.from({ length: skip }, () => null), ...labels];
  const sheets = Math.ceil(cells.length / PER_SHEET);
  const setAll = (fn: (q: number) => number) =>
    setCounts(Object.fromEntries((items ?? []).flatMap((p) => p.sizes.map((s) => [`${p.slug}|${s.size}`, fn(Math.max(0, s.quantity))]))));

  return (
    <div className="tl tl-labels">
      <header className="tl-head tl-noprint">
        <a href="#/till" className="tl-brand">
          <Wordmark size={24} />
          <span>labels</span>
        </a>
        <div className="tl-head-actions">
          <a className="tl-chip ghost" href="#/till">
            Back to till
          </a>
          <button className="tl-chip" disabled={!labels.length} onClick={() => window.print()}>
            Print {labels.length} label{labels.length === 1 ? "" : "s"}
          </button>
        </div>
      </header>
      <div className="tl-labels-body tl-noprint">
        <p className="tl-muted">
          Each piece in each size has its own barcode. Stick one on the swing tag or bag and the till can scan it. Prints on A4 sticker sheets with 21 labels (63.5 × 38.1 mm, like Avery L7160). Print at
          100% (actual size), not "fit to page".
        </p>
        {err && <p className="tl-err">{err}</p>}
        {!items && !err && <p className="tl-muted">Loading…</p>}
        {items && (
          <>
            <div className="tl-row tl-left">
              <button className="tl-btn small" onClick={() => setAll((q) => q)}>
                One per piece in stock
              </button>
              <button className="tl-btn small" onClick={() => setAll(() => 1)}>
                One of each
              </button>
              <button className="tl-btn small" onClick={() => setAll(() => 0)}>
                None
              </button>
              <label className="tl-skip">
                Skip the first
                <input type="number" min={0} max={PER_SHEET - 1} value={skip} onChange={(e) => setSkip(Math.max(0, Math.min(PER_SHEET - 1, Number(e.target.value) || 0)))} />
                labels (for a part-used sheet)
              </label>
            </div>
            <table className="tl-count-table">
              <thead>
                <tr>
                  <th>Piece</th>
                  {[...new Set(items.flatMap((p) => p.sizes.map((s) => s.size)))].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.slug}>
                    <td>{p.name}</td>
                    {[...new Set(items.flatMap((x) => x.sizes.map((s) => s.size)))].map((size) =>
                      p.sizes.some((s) => s.size === size) ? (
                        <td key={size}>
                          <input
                            type="number"
                            min={0}
                            max={200}
                            inputMode="numeric"
                            aria-label={`${p.name} ${size} labels`}
                            value={counts[`${p.slug}|${size}`] ?? 0}
                            onChange={(e) => setCounts((c) => ({ ...c, [`${p.slug}|${size}`]: Math.max(0, Math.min(200, Number(e.target.value) || 0)) }))}
                          />
                        </td>
                      ) : (
                        <td key={size} />
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="tl-muted">
              {labels.length} label{labels.length === 1 ? "" : "s"} on {sheets} sheet{sheets === 1 ? "" : "s"}. Preview below.
            </p>
          </>
        )}
      </div>
      <div className="tl-sheets">
        {Array.from({ length: sheets }, (_, n) => (
          <div className="tl-sheet" key={n}>
            {cells.slice(n * PER_SHEET, (n + 1) * PER_SHEET).map((c, i) =>
              c ? (
                <div className="tl-label" key={i}>
                  <div className="tl-label-top">
                    <span className="tl-label-wm">metic</span>
                    <b>{c.size}</b>
                  </div>
                  <div className="tl-label-name">
                    {c.p.name}
                    <span>{pounds(c.p.price_pence)}</span>
                  </div>
                  <Barcode code={codeFor(c.p.slug, c.size)} />
                </div>
              ) : (
                <div className="tl-label blank" key={i} />
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
