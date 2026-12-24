import { useEffect, useMemo, useState } from "react";
import { money } from "./cart";
import { findProduct, products, type Product } from "./catalogue";
import { site } from "./config";
import { JoinClub, MemberCard } from "./Club";
import { Countdown } from "./Scoreboard";
import { isFuture } from "./countdown";
import { Wordmark } from "./layout";
import { loadMember } from "./membership";
import { allSeries, findSeries, liveSeries } from "./series";
import { checkAccess, live } from "./shop-api";
import { useCart } from "./store";

function useTitle(t?: string) {
  useEffect(() => {
    document.title = t ? `${t} · Metic` : "Metic · Quiet Souls. Loud Visions.";
  }, [t]);
}

const seriesOf = (p: Product) => allSeries.find((s) => s.number === p.series);

/* ---------- Home ---------- */
// One question runs the whole page: what keeps you grounded? Each section answers part of it.
export function Home() {
  useTitle();
  const ordered = [...products].sort((x, y) => (x.series === liveSeries.number ? 0 : 1) - (y.series === liveSeries.number ? 0 : 1));
  return (
    <>
      <section className="h-hero">
        <div className="h-hero-text">
          <p className="kicker">Est. Reading, UK</p>
          <div>
            <h1>
              What keeps you <i>grounded?</i>
            </h1>
            <p className="h-lede">For us it is three things: two homes, a tennis court, and ambition we keep quiet. Everything Metic makes starts there.</p>
            <div className="h-ctas">
              <a href="#/shop" className="btn">
                Shop {liveSeries.name}
              </a>
              <a href="#/world" className="btn ghost">
                Read our story
              </a>
            </div>
          </div>
          <p className="h-sign">Quiet Souls. Loud Visions.</p>
        </div>
        <figure className="h-hero-img">
          <img src="img/phone.jpg" alt="Burgundy mules and brown trousers on a patchwork carpet beside an orange rotary phone" />
        </figure>
      </section>

      <section className="h-sec h-story">
        <p className="kicker">01 · The ground we stand on</p>
        <p className="h-statement">Metic is dual heritage filtered through tennis culture. We make clothes in small runs and release them as chapters, so every piece belongs to a story.</p>
        <div className="h-pillars">
          <div>
            <h3>Two homes</h3>
            <p>Two cultures in one wardrobe, carried in the details more than the logo.</p>
          </div>
          <div>
            <h3>One court</h3>
            <p>Every piece is named for the game: The Rally, The Ace, The Drop Shot, The Baseline.</p>
          </div>
          <div>
            <h3>Quiet ambition</h3>
            <p>No noise, no shouting. Small runs, made with intention, for the ones paying attention.</p>
          </div>
        </div>
      </section>

      <section className="h-shop">
        <div className="h-sec">
          <div className="h-head">
            <div>
              <p className="kicker">02 · The current chapter</p>
              <h2 className="h-title">
                World Series {liveSeries.number} <i>{liveSeries.name}</i>
              </h2>
              <p className="h-lede">{liveSeries.intro}</p>
            </div>
            <a href="#/shop" className="u-link">
              Shop all
            </a>
          </div>
          <Grid items={ordered} />
        </div>
      </section>

      <section className="h-sec">
        <p className="kicker">03 · Every chapter so far</p>
        <div className="h-chapters">
          {allSeries.map((s) => {
            const inner = (
              <>
                <span className="h-ch-num">{s.number}</span>
                <span className="h-ch-name">{s.name}</span>
                <span className="h-ch-intro">{s.status === "studio" ? "The next chapter is being made. Members hear first." : s.intro}</span>
                <span className={`h-ch-state ${s.status}`}>{s.status === "live" ? "● Live" : s.status === "archived" ? "Archive" : "Soon"}</span>
              </>
            );
            return s.status === "studio" ? (
              <div key={s.slug} className="h-ch soon">
                {inner}
              </div>
            ) : (
              <a key={s.slug} href={`#/series/${s.slug}`} className="h-ch">
                {inner}
              </a>
            );
          })}
        </div>
      </section>

      <section className="h-next">
        <figure>
          <img src="img/box-spread.jpg" alt="Cream moulded case opened to show burgundy mules" loading="lazy" />
        </figure>
        <div>
          <p className="kicker">04 · What comes next</p>
          <h2>
            Grounded, <i>literally.</i>
          </h2>
          <p>The Footwear Division begins with The Baseline 001 Mule: a modern mule for everyday movement, deep burgundy with a star on the heel.</p>
          <a className="h-pill" href="baseline/">Take it apart in 3D</a>
        </div>
      </section>

      <MembersTeaser />
    </>
  );
}

function MembersTeaser() {
  const m = loadMember();
  const sample = m ?? { name: "Your name", email: "", number: 1, joined: new Date().toISOString(), series: liveSeries.number };
  return (
    <section className="members">
      <div className="members-text">
        <p className="kicker">05 · Your seat</p>
        <h2>{m ? `You're member ${String(m.number).padStart(4, "0")}.` : "Stay grounded. Join the club."}</h2>
        <p>{m ? "Your card lives here. Save it for your story any time." : "Get your own numbered member card, and first access to every series before it's public."}</p>
        <a href="#/join" className="btn">
          {m ? "View my card" : "Get my member card"}
        </a>
      </div>
      <MemberCard m={sample} />
    </section>
  );
}

function SeriesTiles() {
  return (
    <div className="tiles">
      {allSeries.map((s) =>
        s.status === "studio" ? (
          <div key={s.slug} className="tile soon">
            <span>
              <small>{s.number}</small> {s.name}
            </span>
          </div>
        ) : (
          <a key={s.slug} href={`#/series/${s.slug}`} className="tile">
            <img src={s.status === "archived" ? "img/the-ace.jpg" : s.image} alt="" />
            <span>
              <small>{s.number}</small> {s.name}
            </span>
          </a>
        ),
      )}
    </div>
  );
}

/* ---------- Product grid ---------- */
function Grid({ items }: { items: Product[] }) {
  return (
    <div className="grid">
      {items.map((p) => (
        <Tile key={p.slug} p={p} />
      ))}
    </div>
  );
}

function Tile({ p }: { p: Product }) {
  const { add } = useCart();
  const allOut = p.sizes.every((s) => p.soldOut?.includes(s));
  return (
    <article className="item">
      <div className="item-media">
        <a href={`#/products/${p.slug}`} className="item-img">
          <img src={p.images[0]} alt={p.name} loading="lazy" />
          {allOut && <span className="flag">Sold out</span>}
        </a>
        {!allOut && (
          <div className="quick" role="group" aria-label={`Quick add ${p.name}`}>
            {p.sizes.map((s) => (
              <button key={s} onClick={() => add(p.slug, s)} disabled={p.soldOut?.includes(s)} aria-label={`Add ${p.name}, size ${s}`}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      <a href={`#/products/${p.slug}`} className="item-meta">
        <span>{p.name}</span>
        <span>{money(p.price)}</span>
      </a>
    </article>
  );
}

/* ---------- Shop ---------- */
type Sort = "featured" | "low" | "high" | "az";

export function Shop() {
  useTitle("Shop");
  const [sort, setSort] = useState<Sort>("featured");
  const [filter, setFilter] = useState("all");
  const list = useMemo(() => {
    const l = products.filter((p) => filter === "all" || p.series === filter);
    if (sort === "low") l.sort((a, b) => a.price - b.price);
    if (sort === "high") l.sort((a, b) => b.price - a.price);
    if (sort === "az") l.sort((a, b) => a.name.localeCompare(b.name));
    return l;
  }, [sort, filter]);
  const used = allSeries.filter((s) => products.some((p) => p.series === s.number));
  return (
    <section className="block page">
      <h1 className="page-title">Shop</h1>
      <div className="shop-bar">
        <div className="filters" role="group" aria-label="Filter by series">
          <button className={filter === "all" ? "on" : ""} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            All
          </button>
          {used.map((s) => (
            <button key={s.number} className={filter === s.number ? "on" : ""} aria-pressed={filter === s.number} onClick={() => setFilter(s.number)}>
              Series {s.number}
            </button>
          ))}
        </div>
        <label className="sort">
          <span className="muted">{list.length} pieces · Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="featured">Featured</option>
            <option value="low">Price, low to high</option>
            <option value="high">Price, high to low</option>
            <option value="az">A to Z</option>
          </select>
        </label>
      </div>
      <Grid items={list} />
    </section>
  );
}

/* ---------- Product ---------- */
export function ProductPage({ slug }: { slug: string }) {
  const p = findProduct(slug);
  useTitle(p?.name ?? "Not found");
  const { add } = useCart();
  const [size, setSize] = useState<string | null>(null);
  const [nudge, setNudge] = useState(false);
  if (!p) return <NotFound />;
  const s = seriesOf(p);
  const more = products.filter((x) => x.slug !== p.slug).slice(0, 4);
  return (
    <>
      <section className="pdp">
        <div className="pdp-gallery">
          {p.images.map((src, i) => (
            <img key={src} src={src} alt={i === 0 ? p.name : ""} />
          ))}
        </div>
        <div className="pdp-info">
          <div className="pdp-sticky">
            {s && (
              <a href={`#/series/${s.slug}`} className="kicker">
                World Series {s.number} · {s.name}
              </a>
            )}
            <h1>{p.name}</h1>
            <p className="pdp-price">{money(p.price)}</p>

            <div className="sizes-head">
              <span>Size</span>
              {nudge && <span className="warn">Choose a size</span>}
            </div>
            <div className={`sizes ${nudge ? "nudge" : ""}`} role="radiogroup" aria-label="Size">
              {p.sizes.map((sz) => {
                const out = p.soldOut?.includes(sz);
                return (
                  <button key={sz} role="radio" aria-checked={size === sz} disabled={out} className={size === sz ? "on" : ""} onClick={() => (setSize(sz), setNudge(false))}>
                    {sz}
                  </button>
                );
              })}
            </div>
            <button className="btn wide" onClick={() => (size ? add(p.slug, size) : setNudge(true))}>
              {size ? `Add to bag · ${money(p.price)}` : "Add to bag"}
            </button>

            <p className="pdp-desc">{p.description}</p>
            <details open>
              <summary>Details</summary>
              <ul>
                {p.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </details>
            <details>
              <summary>Fit</summary>
              <p>{p.fit}</p>
            </details>
            <details>
              <summary>Shipping &amp; returns</summary>
              <p>
                Ships from the UK. See <a href="#/shipping">shipping &amp; returns</a> for times and costs.
              </p>
            </details>
          </div>
        </div>
      </section>
      {s && (
        <section className="pdp-chapter">
          <p className="kicker">From chapter {s.number}</p>
          <div>
            <p className="h-statement">{s.intro}</p>
            <a href={`#/series/${s.slug}`} className="u-link">
              Read the chapter
            </a>
          </div>
        </section>
      )}
      <section className="block">
        <div className="block-head">
          <h2>More from Metic</h2>
        </div>
        <Grid items={more} />
      </section>
    </>
  );
}

/* ---------- Series ---------- */
export function SeriesIndex() {
  useTitle("The Series");
  return (
    <section className="block page">
      <h1 className="page-title">The Series</h1>
      <p className="lede">Every Metic release is a numbered chapter. Each one has its own colour, its own story and a small run of pieces. When a series is gone, it's gone.</p>
      <SeriesTiles />
    </section>
  );
}

export function SeriesPage({ slug }: { slug: string }) {
  const s = findSeries(slug);
  useTitle(s ? `World Series ${s.number}` : "Not found");
  if (!s || s.status === "studio") return <NotFound />;
  const pieces = products.filter((p) => p.series === s.number);
  return (
    <>
      <section className="series-hero" style={{ borderTopColor: s.colour }}>
        {s.image && <img src={s.image} alt="" />}
        <div className="series-hero-text">
          <p className="kicker">
            World Series {s.number} · {s.status === "live" ? "Now available" : "Archive"}
          </p>
          <h1>{s.name}</h1>
          <p>{s.intro}</p>
        </div>
      </section>
      {s.story.length > 0 && (
        <section className="series-story">
          {s.story.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </section>
      )}
      <section className="block">
        <div className="block-head">
          <h2>The pieces</h2>
          <span className="muted">{pieces.length} pieces</span>
        </div>
        {pieces.length ? <Grid items={pieces} /> : <p className="muted">Pieces coming soon.</p>}
      </section>
    </>
  );
}

/* ---------- World ---------- */
const FREQUENCY = ["Discipline", "Movement", "Quiet confidence", "Intentional living", "Solitude", "Understated", "Self-construction", "Youth culture"];

export function World() {
  useTitle("The World");
  return (
    <div className="world">
      <section className="w-open">
        <p className="kicker">The World</p>
        <h1>This is not a brand.</h1>
        <p className="lede">This is a way of moving. Built for those who already know who they are.</p>
      </section>
      <figure className="w-wide">
        <img src="img/street.jpg" alt="" />
      </figure>

      <section className="w-text">
        <blockquote>Metic exists for the ones who move quietly. Not because they have nothing to say, but because they're too busy building to announce it.</blockquote>
        <div className="w-cols">
          <p>Disciplined. Self-directed. Unbothered by noise. Living with intention before it became a caption.</p>
          <p>There's a type of person that doesn't need a crowd to validate the path they're on. They wake up with a plan. They move through the world with a kind of calm certainty that other people can't quite place.</p>
          <p>They're not cold. They're clear.</p>
          <p>Metic is built for that person. The uniform of quiet ambition. Of mornings before anyone else is awake. Of visions so big they stay private until they become real.</p>
        </div>
      </section>

      <section className="w-freq">
        <p className="kicker">The frequency</p>
        <ol>
          {FREQUENCY.map((f, i) => (
            <li key={f}>
              <small>{String(i + 1).padStart(2, "0")}</small>
              {f}
            </li>
          ))}
        </ol>
      </section>

      <section className="w-pair">
        <figure>
          <img src="img/car-park-1.jpg" alt="" />
        </figure>
        <div>
          <h2>We don't dress for rooms. We dress for ourselves.</h2>
          <p>Quiet is not passive. It's focused. Every piece is made for someone who already knows who they are. No hype. No performance. Just intention.</p>
        </div>
      </section>
      <section className="w-pair flip">
        <figure>
          <img src="img/car-park-2.jpg" alt="" />
        </figure>
        <div>
          <h2>The vision is loud. The person wearing it doesn't have to be.</h2>
          <p>Wear it like you already know. The uniform of quiet ambition, for mornings before anyone else is awake, and for the visions too big to say out loud.</p>
        </div>
      </section>

      <section className="w-close">
        <h2>
          Quiet mind.
          <br />
          Loud vision.
        </h2>
        <a href="#/shop" className="btn">
          Shop the pieces
        </a>
      </section>
    </div>
  );
}

/* ---------- Shipping & returns ---------- */
export function Shipping() {
  useTitle("Shipping & returns");
  return (
    <section className="block page prose">
      <h1 className="page-title">Shipping &amp; returns</h1>
      {site.policies.map((p) => (
        <div key={p.title} className="policy">
          <h2>{p.title}</h2>
          {p.body.map((b) => (
            <p key={b}>{b}</p>
          ))}
        </div>
      ))}
    </section>
  );
}

/* ---------- Password page ---------- */
async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function PasswordPage({ onUnlock }: { onUnlock: () => void }) {
  useTitle("Opening soon");
  const [mode, setMode] = useState<"join" | "password">("join");
  const [opening, setOpening] = useState(false);
  const [pw, setPw] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <div className="locked" style={{ borderTopColor: liveSeries.colour }}>
      <figure className="locked-img">
        <img src={liveSeries.image} alt="" />
      </figure>
      <div className="locked-panel">
        <Wordmark size={46} />
        {mode === "join" ? (
          <>
            <h1>{site.lockedHeadline}</h1>
            <p>{site.lockedText}</p>
            {isFuture(site.dropAt) && !opening && (
              <Countdown
                dropAt={site.dropAt!}
                onZero={() => {
                  setOpening(true);
                  setTimeout(onUnlock, 1800);
                }}
              />
            )}
            {opening && (
              <p className="sb-open" role="status">
                Doors open. Walking you in…
              </p>
            )}
            <JoinClub compact />
            <button className="text-btn" onClick={() => setMode("password")}>
              Enter using password
            </button>
          </>
        ) : (
          <>
            <h1>Enter store</h1>
            <form
              className="line-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = live ? await checkAccess(pw.trim()).catch(() => false) : (await sha256(pw.trim())) === site.passwordHash;
                if (ok) {
                  try {
                    sessionStorage.setItem("metic:unlocked", "1");
                  } catch {
                    // fine
                  }
                  onUnlock();
                } else setWrong(true);
              }}
            >
              <input type="password" required placeholder="Password" value={pw} onChange={(e) => (setPw(e.target.value), setWrong(false))} aria-label="Password" autoFocus />
              <button>Enter</button>
            </form>
            {wrong && <p className="warn">That password isn't right.</p>}
            <button className="text-btn" onClick={() => setMode("join")}>
              Back
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function NotFound() {
  useTitle("Not found");
  return (
    <section className="block page notfound">
      <h1 className="page-title">Out of bounds.</h1>
      <p className="lede">That page doesn't exist.</p>
      <a href="#/shop" className="btn">
        Back to the shop
      </a>
    </section>
  );
}
