import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/standard.css";
import "@fontsource-variable/archivo/standard-italic.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/shrikhand/400.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/700.css";
import "./styles.css";
import { addLine, setLineQty, type CartLine } from "./cart";
import { site } from "./config";
import { JoinPage } from "./Club";
import { ThanksPage } from "./Checkout";
import { products } from "./catalogue";
import { applyLive, loadLive } from "./shop-api";
import { Bag, Footer, Header } from "./layout";
import { Deuce } from "./Deuce";
import { Home, NotFound, PasswordPage, ProductPage, SeriesIndex, SeriesPage, Shipping, Shop, World } from "./pages";
import { CartContext, type Cart } from "./store";

// The admin only loads for you, so shoppers never download it
const Admin = lazy(() => import("./admin/Admin"));
const Till = lazy(() => import("./till/Till"));

// Routes after the # so it works on GitHub Pages with your own domain:
//   #/admin and #/till are for you (sign in); they work even while the shop is locked
//   #/ · #/deuce · #/shop · #/products/<slug> · #/series · #/series/<slug> · #/world · #/shipping · #/join · #/thanks
type Route =
  | { page: "home" | "shop" | "world" | "series" | "shipping" | "join" | "thanks" | "deuce" | "missing" }
  | { page: "product"; slug: string }
  | { page: "one-series"; slug: string };

function readRoute(): Route {
  const [, a, b] = location.hash.replace(/^#/, "").split("/");
  if (!a) return { page: "home" };
  if (a === "products" && b) return { page: "product", slug: decodeURIComponent(b) };
  if (a === "series" && b) return { page: "one-series", slug: decodeURIComponent(b) };
  if (a === "shop" || a === "deuce" || a === "world" || a === "series" || a === "shipping" || a === "join" || a === "thanks") return { page: a };
  return { page: "missing" };
}

const loadCart = (): CartLine[] => {
  try {
    return JSON.parse(localStorage.getItem("metic:cart") ?? "[]");
  } catch {
    return [];
  }
};

function App() {
  const [route, setRoute] = useState(readRoute);
  const [lines, setLines] = useState<CartLine[]>(loadCart);
  const [open, setOpen] = useState(false);
  const [, setStockVersion] = useState(0);
  useEffect(() => {
    const on = () => setStockVersion((v) => v + 1);
    addEventListener("metic:stock", on);
    return () => removeEventListener("metic:stock", on);
  }, []);
  const [unlocked, setUnlocked] = useState(() => {
    try {
      return sessionStorage.getItem("metic:unlocked") === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const on = () => {
      setRoute(readRoute());
      setOpen(false);
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("metic:cart", JSON.stringify(lines));
    } catch {
      // fine without it
    }
  }, [lines]);

  if (location.hash.startsWith("#/admin"))
    return (
      <Suspense fallback={<div className="admin-loading">Loading…</div>}>
        <Admin />
      </Suspense>
    );
  if (location.hash.startsWith("#/till"))
    return (
      <Suspense fallback={<div className="admin-loading">Loading…</div>}>
        <Till />
      </Suspense>
    );
  if (site.locked && !unlocked) return <PasswordPage onUnlock={() => setUnlocked(true)} />;

  const cart: Cart = {
    lines,
    add: (slug, size, qty) => {
      setLines((l) => addLine(l, slug, size, qty));
      setOpen(true);
    },
    setQty: (slug, size, qty) => setLines((l) => setLineQty(l, slug, size, qty)),
    clear: () => setLines([]),
    open,
    setOpen,
  };

  if (route.page === "deuce")
    return (
      <CartContext.Provider value={cart}>
        <Deuce />
        <Bag />
      </CartContext.Provider>
    );

  return (
    <CartContext.Provider value={cart}>
      <Header />
      <main>
        {route.page === "home" && <Home />}
        {route.page === "shop" && <Shop />}
        {route.page === "world" && <World />}
        {route.page === "series" && <SeriesIndex />}
        {route.page === "shipping" && <Shipping />}
        {route.page === "join" && <JoinPage />}
        {route.page === "thanks" && <ThanksPage />}
        {route.page === "product" && <ProductPage key={route.slug} slug={route.slug} />}
        {route.page === "one-series" && <SeriesPage key={route.slug} slug={route.slug} />}
        {route.page === "missing" && <NotFound />}
      </main>
      <Footer hideJoin={route.page === "home"} />
      <Bag />
    </CartContext.Provider>
  );
}

// Live prices and stock load before the first draw, so nothing jumps. If the database is slow, carry on after 4 seconds.
async function boot() {
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), 4000));
  const data = await Promise.race([loadLive().catch(() => null), timeout]);
  if (data) {
    applyLive(products, data);
    if (data.settings) {
      site.locked = data.settings.locked;
      site.lockedHeadline = data.settings.locked_headline;
      site.lockedText = data.settings.locked_text;
      site.dropAt = data.settings.drop_at;
    }
  }
  // Past the drop time the shop is open, whatever the switch says (the server agrees)
  if (site.dropAt && Date.parse(site.dropAt) <= Date.now()) site.locked = false;
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
boot();
