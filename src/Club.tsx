import { useEffect, useRef, useState } from "react";
import { Wordmark } from "./layout";
import { forgetMember, formatJoined, formatNumber, loadMember, makeMember, saveMember, shareStory, validEmail, type Member } from "./membership";
import { allSeries, liveSeries } from "./series";
import { joinClub, live } from "./shop-api";

/** The card itself. It tilts towards your finger or cursor. */
export function MemberCard({ m, still = false }: { m: Member; still?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const s = allSeries.find((x) => x.number === m.series) ?? liveSeries;
  useEffect(() => {
    const el = ref.current;
    if (!el || still || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--rx", `${(-y * 14).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(x * 18).toFixed(2)}deg`);
      el.style.setProperty("--gx", `${(x + 0.5) * 100}%`);
      el.style.setProperty("--gy", `${(y + 0.5) * 100}%`);
    };
    const reset = () => {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", reset);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", reset);
    };
  }, [still]);
  if (m.edition === "deuce")
    return (
      <div className="mcard-stage">
        <div className="mcard dcard" ref={ref} role="img" aria-label={`Metic Deuce edition member card for ${m.name}, ${formatNumber(m.number)}`}>
          <div className="mcard-top">
            <Wordmark size={30} />
            <span>Off Court Club</span>
          </div>
          <img className="dcard-face" src="img/deuce-face.jpg" alt="" />
          <p className="mcard-name">{m.name}</p>
          <div className="mcard-base">
            <span>
              Deuce edition
              <br />
              Since {formatJoined(m.joined)}
            </span>
            <b>{formatNumber(m.number)}</b>
          </div>
          <div className="mcard-shine" aria-hidden="true" />
        </div>
      </div>
    );
  return (
    <div className="mcard-stage">
      <div className="mcard" ref={ref} style={{ "--series": s.colour } as React.CSSProperties} role="img" aria-label={`Metic member card for ${m.name}, ${formatNumber(m.number)}, World Series ${s.number}`}>
        <div className="mcard-top">
          <Wordmark size={34} />
          <span>Member</span>
        </div>
        <div className="mcard-court" aria-hidden="true" />
        <p className="mcard-name">{m.name}</p>
        <div className="mcard-base">
          <span>
            World Series {s.number} · {s.name}
            <br />
            Since {formatJoined(m.joined)}
          </span>
          <b>{formatNumber(m.number)}</b>
        </div>
        <div className="mcard-shine" aria-hidden="true" />
      </div>
    </div>
  );
}

/** Join form → card. Used on the join page, the footer and the password page. */
export function JoinClub({ compact = false, onJoined }: { compact?: boolean; onJoined?: (m: Member) => void }) {
  const [member, setMember] = useState<Member | null>(loadMember);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [tried, setTried] = useState(false);
  const [sharing, setSharing] = useState<"idle" | "busy" | "done">("idle");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (member) {
    return (
      <div className={`joined ${compact ? "compact" : ""}`}>
        <MemberCard m={member} />
        <div className="joined-actions">
          <button
            className="btn"
            disabled={sharing === "busy"}
            onClick={async () => {
              setSharing("busy");
              const r = await shareStory(member, (allSeries.find((x) => x.number === member.series) ?? liveSeries).colour, (allSeries.find((x) => x.number === member.series) ?? liveSeries).name);
              setSharing(r === "cancelled" ? "idle" : "done");
            }}
          >
            {sharing === "busy" ? "Making your card…" : "Save card for your story"}
          </button>
          {sharing === "done" && <p className="muted small">Saved. Post it and tag @meticapparel.</p>}
          {!compact && (
            <button
              className="text-btn"
              onClick={() => {
                forgetMember();
                setMember(null);
                setSharing("idle");
              }}
            >
              Not you? Start again
            </button>
          )}
        </div>
      </div>
    );
  }

  const nameOk = name.trim().length >= 2;
  const emailOk = validEmail(email);
  return (
    <form
      className={`join-form ${compact ? "compact" : ""}`}
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setTried(true);
        if (!nameOk || !emailOk || busy) return;
        let m = makeMember(name, email);
        if (live) {
          // Real member numbers, in the order people join
          setBusy(true);
          setFailed(false);
          try {
            const r = await joinClub(m.name, m.email, m.series);
            m = { ...m, number: r.number, joined: r.joined, series: r.series || m.series };
          } catch {
            setBusy(false);
            setFailed(true);
            return;
          }
          setBusy(false);
        }
        saveMember(m);
        setMember(m);
        onJoined?.(m);
      }}
    >
      <label>
        <span>First name, as it should appear on your card</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" maxLength={22} aria-invalid={tried && !nameOk} />
      </label>
      <label>
        <span>Email</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-invalid={tried && !emailOk} />
      </label>
      {tried && (!nameOk || !emailOk) && <p className="warn small">{!nameOk ? "Add your name for the card." : "That email doesn't look right."}</p>}
      {failed && <p className="warn small">Couldn't join just now. Check your connection and try again.</p>}
      <button className="btn wide" disabled={busy}>
        {busy ? "Making your card…" : "Get my member card"}
      </button>
      <p className="muted small">First access to every series. No spam, just the drop.</p>
    </form>
  );
}

export function JoinPage() {
  useEffect(() => {
    document.title = "Join the club · Metic";
  }, []);
  const [m, setM] = useState(loadMember);
  return (
    <section className="join-page" style={{ borderTopColor: liveSeries.colour }}>
      <div className="join-copy">
        <p className="kicker">Membership · World Series {liveSeries.number}</p>
        <h1>{m ? `Welcome to the club, ${m.name}.` : "Join the club."}</h1>
        <p className="lede">
          {m
            ? "This is your card. Save it, post it, keep it. Members hear about every series first and get in before it opens to everyone."
            : "Members get first access to every series before it's public. Join and you'll get your own numbered Metic member card to keep and share."}
        </p>
      </div>
      <div className="join-body">
        <JoinClub onJoined={setM} />
      </div>
    </section>
  );
}
