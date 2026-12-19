import { useEffect, useState } from "react";
import { aoa } from "../audio/aoa";

/** 🎡 Fairground: subtle seaside fairground ambience on/off (own switch, OFF by default, starts only after a tap). */
export function FairgroundButton() {
  const [, f] = useState(0);
  useEffect(() => aoa.subscribe(() => f((x) => x + 1)), []);
  const on = aoa.fairOn;
  return (
    <button
      className={"ibtn fair-btn" + (on ? "" : " off")}
      onClick={() => { aoa.unlock(); aoa.toggleFairground(); }}
      title={on ? "Subtle seaside fairground ambience: on" : "Subtle seaside fairground ambience: off"}
      aria-label={on ? "Fairground ambience: on" : "Fairground ambience: off"}
      aria-pressed={on}
      data-testid="btn-fairground"
    >🎡</button>
  );
}
