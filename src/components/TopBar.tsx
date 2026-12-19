import { useEffect, useRef, useState } from "react";
import { sfx } from "../audio/sfx";
import { aoa } from "../audio/aoa";
import { setFourColour, useFourColour } from "./Card";
import type { HouseRules } from "../lib/types";

function useAudio() {
  const [, f] = useState(0);
  useEffect(() => {
    const u1 = sfx.subscribe(() => f((x) => x + 1));
    const u2 = aoa.subscribe(() => f((x) => x + 1));
    return () => { u1(); u2(); };
  }, []);
  return sfx.s;
}

/** Single compact top-right 🔊/🔇 pill that pops open volume slider + music + fairground + deck options. */
export function AudioControls() {
  const a = useAudio();
  const four = useFourColour();
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 52, left: 8 });

  const muted = !a.sfxOn || a.volume <= 0.001;
  const pct = muted ? 0 : Math.round(a.volume * 100);

  const place = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const pw = 240, ph = 220;
    const left = Math.min(vw - pw - 8, Math.max(8, r.right - pw));
    let top = r.bottom + 8;
    if (top + ph > vh - 8 && r.top - ph - 8 >= 8) top = r.top - ph - 8;
    setPos({ top: Math.round(top), left: Math.round(left) });
  };

  useEffect(() => {
    if (!open) return;
    place();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (popRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  return (
    <div className="audio" data-testid="audio-controls">
      <button
        ref={btnRef}
        type="button"
        className={"ibtn aoa-vol-pill" + (muted ? " off" : "")}
        onClick={() => { sfx.unlock(); aoa.unlock(); setOpen((o) => !o); }}
        title={muted ? "Sound muted — tap for volume" : `Volume ${pct}% — tap to adjust`}
        aria-label={muted ? "Sound muted — tap for volume" : `Volume ${pct}%`}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="btn-volume-pill"
      >
        {muted ? "🔇" : "🔊"}
      </button>
      {open && (
        <div
          ref={popRef}
          className="audio-pop aoa-vol-pop-fixed"
          role="dialog"
          aria-label="Sound & Volume"
          data-testid="volume-popover"
          style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: 10090, width: 240, maxWidth: "calc(100vw - 16px)" }}
        >
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <b style={{ color: "#ffe699" }}>🔊 Volume</b>
            <button
              type="button"
              className="mini"
              data-testid="btn-sfx"
              onClick={() => { sfx.unlock(); sfx.set({ sfxOn: !a.sfxOn }); }}
            >
              {a.sfxOn ? "Mute" : "Unmute"}
            </button>
          </div>
          <div className="row" style={{ alignItems: "center", gap: 8 }}>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={pct}
              data-testid="volume-slider"
              aria-label="Master volume"
              style={{ flex: 1, accentColor: "#ffd54f" }}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                sfx.unlock();
                sfx.set({ volume: v, sfxOn: v > 0 });
              }}
            />
            <span style={{ minWidth: 34, textAlign: "right", fontWeight: 700, color: "#ffd54f", fontSize: 12 }}>{pct}%</span>
          </div>
          <label className="row" style={{ justifyContent: "space-between" }}>
            <span>🎵 Background music</span>
            <input
              type="checkbox"
              checked={a.musicOn}
              data-testid="toggle-music"
              onChange={(e) => { sfx.unlock(); sfx.set({ musicOn: e.target.checked }); }}
            />
          </label>
          {a.musicOn && (
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className={"mini" + (a.musicStyle === "saloon" ? " on" : "")}
                style={{ flex: 1, background: a.musicStyle === "saloon" ? "#ffd54f" : undefined, color: a.musicStyle === "saloon" ? "#14120c" : undefined }}
                onClick={() => { sfx.unlock(); sfx.set({ musicStyle: "saloon" }); }}
              >
                🎹 Saloon Piano
              </button>
              <button
                type="button"
                className={"mini" + (a.musicStyle === "lounge" ? " on" : "")}
                style={{ flex: 1, background: a.musicStyle === "lounge" ? "#ffd54f" : undefined, color: a.musicStyle === "lounge" ? "#14120c" : undefined }}
                onClick={() => { sfx.unlock(); sfx.set({ musicStyle: "lounge" }); }}
              >
                🎷 Lounge
              </button>
            </div>
          )}
          <label className="row" style={{ justifyContent: "space-between" }}>
            <span>🎡 Fairground ambience</span>
            <input
              type="checkbox"
              checked={aoa.fairOn}
              data-testid="toggle-fairground"
              onChange={(e) => { aoa.unlock(); aoa.setFairground({ fairOn: e.target.checked }); }}
            />
          </label>
          <label className="row" style={{ justifyContent: "space-between" }}>
            <span>🃏 4-colour deck</span>
            <input type="checkbox" checked={four} onChange={(e) => setFourColour(e.target.checked)} />
          </label>
        </div>
      )}
    </div>
  );
}

export function HouseRulesControls({
  rules,
  onUpdate,
}: {
  rules: HouseRules;
  onUpdate: (patch: Record<string, unknown>) => void;
}) {
  return (
    <details className="tv-emoji-dials" data-testid="house-rules">
      <summary>🃏 UK Pontoon House Rules</summary>
      <div className="row">
        <span>Min Stick:</span>
        {[14, 15, 16].map((v) => (
          <button
            key={v}
            className={"preset" + (rules.minStick === v ? " on" : "")}
            data-testid={"rule-minstick-" + v}
            onClick={() => onUpdate({ minStick: v })}
          >
            {v}+
          </button>
        ))}
      </div>
      <label className="row">
        <input
          type="checkbox"
          data-testid="rule-split"
          checked={rules.allowSplit}
          onChange={(e) => onUpdate({ allowSplit: e.target.checked })}
        />
        Allow Split Pairs
      </label>
      <label className="row">
        <input
          type="checkbox"
          data-testid="rule-buy5"
          checked={rules.allowBuyFifthCard}
          onChange={(e) => onUpdate({ allowBuyFifthCard: e.target.checked })}
        />
        Allow Buy on 5th Card
      </label>
      <label className="row">
        <input
          type="checkbox"
          data-testid="rule-rotate-banker"
          checked={rules.rotateBanker}
          onChange={(e) => onUpdate({ rotateBanker: e.target.checked })}
        />
        Rotate Banker on Pontoon
      </label>
    </details>
  );
}
