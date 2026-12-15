import { useEffect, useState } from "react";
import { money, resolveCart } from "./cart";
import { CheckoutButton } from "./Checkout";
import { products } from "./catalogue";
import { site } from "./config";
import { loadMember } from "./membership";
import { liveSeries } from "./series";
import { useCart } from "./store";

export function Wordmark({ size = 30 }: { size?: number }) {
  return (
    <span className="wm" style={{ fontSize: size }}>
      metic
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M10 0 C10.8 6.5 13.5 9.2 20 10 C13.5 10.8 10.8 13.5 10 20 C9.2 13.5 6.5 10.8 0 10 C6.5 9.2 9.2 6.5 10 0Z" />
      </svg>
    </span>
  );
}

export function Header() {
  const { lines, setOpen } = useCart();
  const count = resolveCart(lines, products).count;
  const [hash, setHash] = useState(location.hash);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const on = () => (setHash(location.hash), setMenu(false));
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const on = (h: string) => (hash.startsWith(h) ? "on" : "");
  return (
    <header className="hd" style={{ borderTopColor: liveSeries.colour }}>
      <div className="hd-top">
        <button className="hd-menu" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-controls="main-nav" aria-label="Menu">
          <span />
          <span />
        </button>
        <a href={`#/series/${liveSeries.slug}`} className="hd-note">
          World Series {liveSeries.number} · {liveSeries.name}
        </a>
        <a href="#/" className="hd-logo" aria-label="Metic home">
          <Wordmark size={32} />
        </a>
        <button className="hd-bag" onClick={() => setOpen(true)} aria-label={`Bag, ${count} items`}>
          Bag <span>({count})</span>
        </button>
      </div>
      <nav id="main-nav" className={`hd-nav ${menu ? "open" : ""}`}>
        <a href="#/shop" className={on("#/shop") || on("#/products")}>
          Shop
        </a>
        <a href="#/series" className={on("#/series")}>
          The Series
        </a>
        <a href="#/world" className={on("#/world")}>
          The World
        </a>
        <a href="#/join" className={on("#/join")}>
          Join the club
        </a>
      </nav>
    </header>
  );
}

export function Bag() {
  const { lines, setQty, open, setOpen } = useCart();
  const { rows, subtotal } = resolveCart(lines, products);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!open) setNotice(null);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", key);
      document.body.style.overflow = "";
    };
  }, [open, setOpen]);
  if (!open) return null;
  return (
    <div className="bag-wrap" onClick={() => setOpen(false)}>
      <aside className="bag" role="dialog" aria-modal="true" aria-label="Your bag" onClick={(e) => e.stopPropagation()}>
        <div className="bag-head">
          <h2>Bag ({rows.reduce((n, r) => n + r.qty, 0)})</h2>
          <button className="text-btn" onClick={() => setOpen(false)}>
            Close
          </button>
        </div>
        {notice && (
          <p className="bag-notice" role="alert">
            {notice}
          </p>
        )}
        {rows.length === 0 ? (
          <div className="bag-empty">
            <p>Your bag is empty.</p>
            <a href="#/shop" className="btn" onClick={() => setOpen(false)}>
              Shop
            </a>
          </div>
        ) : (
          <>
            <ul className="bag-lines">
              {rows.map((r) => (
                <li key={r.slug + r.size}>
                  <img src={r.product.images[0]} alt="" />
                  <div>
                    <a href={`#/products/${r.slug}`} onClick={() => setOpen(false)}>
                      {r.product.name}
                    </a>
                    <small>Size {r.size}</small>
                    <div className="qty">
                      <button onClick={() => setQty(r.slug, r.size, r.qty - 1)} aria-label={`One fewer ${r.product.name}`}>
                        −
                      </button>
                      <span>{r.qty}</span>
                      <button onClick={() => setQty(r.slug, r.size, r.qty + 1)} aria-label={`One more ${r.product.name}`}>
                        +
                      </button>
                    </div>
                  </div>
                  <span>{money(r.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="bag-foot">
              <p className="row">
                <span>Subtotal</span>
                <span>{money(subtotal)}</span>
              </p>
              <p className="muted small">Shipping is worked out at checkout.</p>
              <CheckoutButton onNotice={setNotice} />
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

export function Footer({ hideJoin = false }: { hideJoin?: boolean }) {
  return (
    <footer className="ft">
      {!hideJoin && (
      <div className="ft-join">
        <h2>Join the club</h2>
        <p>First access to every series, and your own numbered member card.</p>
        <a href="#/join" className="btn">
          {loadMember() ? "View my member card" : "Get my member card"}
        </a>
      </div>
      )}
      <div className="ft-cols">
        <div>
          <h3>Shop</h3>
          <a href="#/shop">Shop all</a>
          <a href="#/series">The Series</a>
        </div>
        <div>
          <h3>Metic</h3>
          <a href="#/world">The World</a>
          <a href="#/deuce" className="ft-deuce">
            Meet Deuce ✦
          </a>
          {site.instagram && (
            <a href={site.instagram} target="_blank" rel="noreferrer">
              Instagram
            </a>
          )}
        </div>
        <div>
          <h3>Help</h3>
          <a href="#/shipping">Shipping &amp; returns</a>
          {site.email && <a href={`mailto:${site.email}`}>Contact</a>}
        </div>
      </div>
      <div className="ft-base">
        <Wordmark size={84} />
        <small>
          © {new Date().getFullYear()} Metic Apparel · {site.tagline}
        </small>
      </div>
    </footer>
  );
}
