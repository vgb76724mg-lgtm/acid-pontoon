import { useEffect, useRef, useState } from "react";
import { sfx } from "../audio/sfx";

export const REACTIONS = ["😂", "😮", "👀", "🔥", "😎", "🙈", "👍", "💸"];

/** v1.3: one small floating 😊 button; tap = instant chat-style reaction pill; tap an emoji = send + auto-close. */
export function EmojiFab({ send, enabled = true, inline = false, blindPill = null }: { send: (m: Record<string, unknown>) => void; enabled?: boolean; inline?: boolean; blindPill?: { on: boolean; onToggle: () => void } | null }) {
  const [open, setOpen] = useState(false);
  const last = useRef(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [open]);
  if (!enabled) return null;
  return (
    <div ref={ref} className={"emoji-fab-wrap" + (inline ? " inline" : "")} data-testid="emoji-fab-wrap">
      {open && (
        <div className="emoji-pill" data-testid="emoji-bar" role="menu">
          {REACTIONS.map((e) => (
            <button key={e} className="emoji-btn" data-testid="emoji-btn" role="menuitem" onClick={() => {
              setOpen(false); // auto-close immediately
              const now = Date.now(); if (now - last.current < 1000) return; last.current = now; // ~1s anti-spam
              send({ t: "emoji", emoji: e }); sfx.pop();
            }}>{e}</button>
          ))}
        </div>
      )}
      {blindPill && <button className={"go-blind-pill" + (blindPill.on ? " on" : "")} data-testid="btn-go-blind" aria-pressed={blindPill.on} title={blindPill.on ? "Peek at your cards" : "Play blind — hide your cards"} onClick={() => { sfx.unlock(); blindPill.onToggle(); }}>{blindPill.on ? "👀 Peek" : "🙈 Go Blind"}</button>}
      <button className={"emoji-fab" + (open ? " open" : "")} data-testid="emoji-fab" aria-label="Send an emoji reaction" aria-expanded={open}
        onClick={() => { sfx.unlock(); setOpen((o) => !o); }}>😊</button>
    </div>
  );
}
