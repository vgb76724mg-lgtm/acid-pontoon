import { sfx } from "../audio/sfx";

/** Background tunes only: whisper by half volume, silent at/below 35%. Voices and SFX stay linear. */
function aoaMusicCurve(v: number) {
  v = Number(v);
  if (!isFinite(v)) return 0;
  v = Math.max(0, Math.min(1, v));
  if (v <= 0.35) return 0;
  const t = (v - 0.35) / 0.65;
  return t * t;
}
// Perpoker additions (24 Dec 2026, JS47) — "Brass Rail Rag": ORIGINAL studio ragtime recording.
// Synthesised from scratch by our own script (ragtime.py: additive piano, upright bass, brushes). No samples or borrowed recordings.
// Separate layer from the browser piano loop in sfx.ts: while this layer is on, sfx.startMusic() stands down
// (flag window.__studioRagtimeOn); switching this layer off brings the browser loop back. Follows sound on/off, music on/off and volume.

const SRC = "/audio/music/brass_rail_rag.mp3";
const KEY = "pf_studio_ragtime_v1";
const LEVEL = 0.45; // background level under the voices and chips

class StudioRagtime {
  on = false; // dropped (Gavin, 27 Dec 2026): studio ragtime removed from this game entirely
  private readonly dropped = true;
  listeners = new Set<() => void>();
  private el: HTMLAudioElement | null = null;
  private unlocked = false;
  playing = false; // test hook

  constructor() {
    if (typeof window === "undefined") return;
    try { localStorage.removeItem(KEY); } catch { /* */ } // old saved "on" can never bring the dropped ragtime back
    this.flag();
    const unlock = () => { this.unlocked = true; this.sync(); };
    window.addEventListener("pointerdown", unlock, { passive: true, capture: true });
    window.addEventListener("touchend", unlock, { passive: true, capture: true });
    window.addEventListener("keydown", unlock, { capture: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.el?.pause(); else this.sync(); });
    sfx.subscribe(() => this.sync());
    window.addEventListener("aoa-music-interval", () => this.sync());
  }
  private fadePause(el: HTMLAudioElement) {
    // clean fade to 0 (~0.5 s) before pausing, so a hand starting never chops the tune
    const from = el.volume; const t0 = performance.now();
    const step = () => {
      if (el.paused) return;
      if ((window as any).__aoaMusicInterval !== false) { this.sync(); return; } // interval came back mid-fade
      const k = Math.min(1, (performance.now() - t0) / 500);
      try { el.volume = Math.max(0, from * (1 - k)); } catch { /* */ }
      if (k < 1) setTimeout(step, 40); else { el.pause(); try { el.volume = from; } catch { /* */ } }
    };
    step();
  }
  // Flag stays TRUE so the browser saloon/lounge loop keeps standing down: dropping ragtime must not bring that loop back.
  private flag() { (window as any).__studioRagtimeOn = true; sfx.stopMusic(); }
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  set(on: boolean) {
    if (this.dropped) { this.on = false; this.flag(); if (this.el && !this.el.paused) this.el.pause(); this.playing = false; return; }
    this.on = on;
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* */ }
    this.flag();
    if (!on) sfx.set({});
    this.sync();
    this.listeners.forEach((l) => l());
  }
  sync() {
    if (typeof Audio === "undefined") return;
    if (this.dropped) { if (this.el && !this.el.paused) this.el.pause(); this.playing = false; sfx.stopMusic(); return; } // ragtime dropped
    const interval = (window as any).__aoaMusicInterval !== false; // interval-only music (27 Dec 2026)
    const audible = interval && this.on && this.unlocked && sfx.s.sfxOn && sfx.s.musicOn && sfx.s.volume > 0.001 && !document.hidden;
    if (this.on && sfx.musicTimer) sfx.stopMusic();
    if (!audible) {
      if (this.el && !this.el.paused) { if (!interval && !document.hidden) this.fadePause(this.el); else this.el.pause(); }
      this.playing = false; return;
    }
    if (!this.el) { this.el = new Audio(SRC); this.el.loop = true; this.el.preload = "auto"; }
    this.el.volume = Math.max(0, Math.min(1, aoaMusicCurve(sfx.s.volume) * LEVEL));
    if (this.el.paused) this.el.play().then(() => { this.playing = true; }).catch(() => { /* autoplay blocked until next tap */ });
    else this.playing = true;
  }
}

export const studioRagtime = new StudioRagtime();
if (typeof window !== "undefined") (window as any).__studioRagtime = studioRagtime;
