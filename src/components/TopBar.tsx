import { useEffect, useState } from "react";
import { sfx } from "../audio/sfx";
import { aoa } from "../audio/aoa";
import { FairgroundButton } from "./FairgroundButton";
import { setFourColour, useFourColour } from "./Card";
import type { HouseRules } from "../lib/types";

function useAudio() {
  const [, f] = useState(0);
  useEffect(() => sfx.subscribe(() => f((x) => x + 1)), []);
  return sfx.s;
}

export function AudioControls() {
  const a = useAudio();
  const four = useFourColour();
  const [open, setOpen] = useState(false);
  return (
    <div className="audio" data-testid="audio-controls">
      <button
        className={"ibtn" + (a.sfxOn ? "" : " off")}
        onClick={() => { sfx.unlock(); sfx.set({ sfxOn: !a.sfxOn }); }}
        title="Sound effects"
        data-testid="btn-sfx"
      >
        {a.sfxOn ? "🔊" : "🔇"}
      </button>
      <button
        className={"ibtn" + (a.musicOn ? "" : " off")}
        onClick={() => { sfx.unlock(); sfx.set({ musicOn: !a.musicOn }); }}
        title="Lounge music"
        data-testid="btn-music"
      >
        🎵
      </button>
      <input
        className="vol"
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={a.volume}
        onChange={(e) => sfx.set({ volume: Number(e.target.value) })}
        aria-label="Volume"
      />
      <FairgroundButton />
      <button className="ibtn" title="Deck & audio options" onClick={() => setOpen((o) => !o)}>⚙️</button>
      {open && (
        <div className="audio-pop" data-testid="audio-panel">
          <label className="row"><input type="checkbox" checked={a.sfxOn} onChange={(e) => { sfx.unlock(); sfx.set({ sfxOn: e.target.checked }); }} /> Card &amp; chip SFX</label>
          <label className="row"><input type="checkbox" checked={a.musicOn} onChange={(e) => { sfx.unlock(); sfx.set({ musicOn: e.target.checked }); }} /> Lounge music</label>
          <label className="row"><input type="checkbox" checked={aoa.fairOn} onChange={(e) => { aoa.unlock(); aoa.setFairground({ fairOn: e.target.checked }); }} data-testid="set-fairground" /> 🎡 Subtle fairground ambience</label>
          <label className="row">🎡 Fairground volume <input type="range" min={0} max={1} step={0.05} value={aoa.fairVol} onChange={(e) => aoa.setFairground({ fairVol: Number(e.target.value) })} aria-label="Fairground volume" /></label>
          <label className="row"><input type="checkbox" checked={four} onChange={(e) => setFourColour(e.target.checked)} /> 4-colour deck</label>
          <button className="mini" onClick={() => setOpen(false)}>Close</button>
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
