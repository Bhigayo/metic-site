import { useEffect, useState } from "react";
import { JoinClub } from "./Club";
import { unlockDeuce } from "./membership";
import { resolveCart } from "./cart";
import { products } from "./catalogue";
import { useCart } from "./store";

// Deuce's world: the loud side of Metic. It has its own rules (cobalt, cream, yellow, bubble type, 3D and comic art)
// and its own header, with doors back to the quiet site at the top and bottom.
export function Deuce() {
  const { lines, setOpen } = useCart();
  const count = resolveCart(lines, products).count;
  // Being here unlocks the Deuce edition card (and upgrades an existing card). Read once, before the first draw.
  const [ready] = useState(() => (unlockDeuce(), true));
  useEffect(() => {
    document.title = "Deuce · Metic";
  }, []);
  return (
    <div className="dz">
      <header className="dz-hd">
        <a href="#/">← Back to Metic</a>
        <a href="#/deuce" className="dz-logo" aria-label="Deuce by Metic">
          <span className="dz-wm">metic</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z" />
          </svg>
          <span className="dz-bubble">Deuce</span>
        </a>
        <button onClick={() => setOpen(true)} aria-label={`Bag, ${count} items`}>
          Bag ({count})
        </button>
      </header>

      <section className="dz-hero">
        <div>
          <span className="dz-sticker">The loud side of Metic</span>
          <h1>Deuce</h1>
          <p className="dz-sub">The Off Court Kid.</p>
          <p className="dz-copy">Every match has someone who never plays but is always courtside. Rainbow visor down, star on the headband, and zero rush.</p>
        </div>
        <img src="img/deuce-red.jpg" alt="Three Deuce faces stacked, rainbow visors and blue star headbands, on red" />
      </section>

      <div className="dz-ticker" aria-hidden="true">
        Deuce ✦ Off court ✦ Always courtside ✦ Deuce ✦ Off court ✦ Always courtside ✦ Deuce ✦ Off court ✦ Always courtside ✦
      </div>

      <section className="dz-kid">
        <div className="dz-card">
          <img src="img/deuce-cream.jpg" alt="Deuce leaning back on a folding chair with a racket and a metic bag" />
          <div className="dz-card-top">
            <b>Deuce</b>
            <span>No. 001</span>
          </div>
          <dl>
            <div>
              <dt>Position</dt>
              <dd>Off court</dd>
            </div>
            <div>
              <dt>Signature</dt>
              <dd>Rainbow visor</dd>
            </div>
            <div>
              <dt>Headband</dt>
              <dd>Blue, one star</dd>
            </div>
            <div>
              <dt>First seen</dt>
              <dd>World Series 01</dd>
            </div>
          </dl>
        </div>
        <div>
          <h2>
            Meet <span>the kid</span>
          </h2>
          <p className="dz-copy">Metic is quiet souls with loud visions. Deuce is the loud vision. He turns up on boxes, insoles and swing tags, and this is where he lives online.</p>
        </div>
      </section>

      <section className="dz-wall">
        <h2>The poster wall</h2>
        <div>
          <img src="img/deuce-cream.jpg" alt="Deuce poster: The Off Court Kid" loading="lazy" />
          <img src="img/deuce-red.jpg" alt="Deuce poster: three faces on red" loading="lazy" />
          <img src="img/comic.jpg" alt="Comic poster: a kid in burgundy mules floating in blue sky" loading="lazy" />
        </div>
      </section>

      <section className="dz-drops">
        <p className="dz-eyebrow">Off Court Club</p>
        <h2>
          Get the <span>Deuce card</span>
        </h2>
        <p className="dz-copy">Join from here and your numbered member card comes in the Deuce edition. First word on Deuce drops too.</p>
        <div className="dz-join">{ready && <JoinClub compact />}</div>
      </section>

      <a href="#/" className="dz-back">
        <span>
          Back to the quiet side. <i>Quiet Souls. Loud Visions.</i>
        </span>
        <span>metic ✦ →</span>
      </a>
    </div>
  );
}
