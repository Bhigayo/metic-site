import { useEffect, useRef, useState } from "react";
import { dropIcs, formatDrop, timeLeft } from "./countdown";
import { liveSeries } from "./series";

/** One scoreboard tile. The number flips when it changes. */
function Tile({ value, label }: { value: number; label: string }) {
  const text = String(value).padStart(2, "0");
  const prev = useRef(text);
  const [flip, setFlip] = useState(false);
  useEffect(() => {
    if (prev.current !== text) {
      prev.current = text;
      setFlip(true);
      const t = setTimeout(() => setFlip(false), 400);
      return () => clearTimeout(t);
    }
  }, [text]);
  return (
    <div className="sb-tile">
      <span className={`sb-num ${flip ? "flip" : ""}`}>{text}</span>
      <small>{label}</small>
    </div>
  );
}

/** The drop scoreboard. Calls onZero once when the time comes. */
export function Countdown({ dropAt, onZero }: { dropAt: string; onZero: () => void }) {
  const [now, setNow] = useState(Date.now());
  const fired = useRef(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = timeLeft(dropAt, now);
  useEffect(() => {
    if (left.done && !fired.current) {
      fired.current = true;
      onZero();
    }
  }, [left.done, onZero]);

  const saveCalendar = () => {
    const ics = dropIcs(dropAt, `Metic World Series drop`, location.origin + location.pathname);
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "metic-drop.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div className="sb" style={{ "--series": liveSeries.colour } as React.CSSProperties}>
      <div className="sb-board" role="timer" aria-live="off" aria-label={`Opens in ${left.days} days, ${left.hours} hours, ${left.minutes} minutes`}>
        <div className="sb-head">
          <span>Doors open</span>
          <span className="sb-live">
            <i aria-hidden="true" /> Live
          </span>
        </div>
        <div className="sb-tiles">
          <Tile value={left.days} label="Days" />
          <Tile value={left.hours} label="Hrs" />
          <Tile value={left.minutes} label="Min" />
          <Tile value={left.seconds} label="Sec" />
        </div>
      </div>
      <div className="sb-when">
        <span>{formatDrop(dropAt)}</span>
        <button className="text-btn" onClick={saveCalendar}>
          Add to calendar
        </button>
      </div>
    </div>
  );
}
