// Acid Pontoon additions (24 Dec 2026, JS47) — "Seventeen!" and "Tired of Winning!" voice lines.
// Same clips and rules as the Perpoker Face additions layer: 100% original parody TTS (no real person's recording).
// Triggers in Pontoon:
//   Seventeen!        -> a 17 lands at showdown: the Banker's final hand is 17, or YOUR hand is 17 (and you didn't bust).
//   Tired of Winning! -> YOU win a big hand: a Pontoon / Five-Card Trick win, or +200 Acid Chips or more in one round.
// Anti-spam: >= 45 s between any two parody lines, never two in the same round, "Seventeen!" at most once every
// 2 rounds, "Tired of Winning!" at most once every 3 rounds, shuffle-bag for the 3 tired lines.
// Follows sound on/off + volume, own on/off switch (ap_parody_voices_v1), and shows a small caption pill.
import { sfx } from "../audio/sfx";
import type { TableState } from "../lib/types";

const BASE = "/audio/parody/";
const SEVENTEEN = BASE + "seventeen.mp3";
const TIRED = [BASE + "tired_winning_1.mp3", BASE + "tired_winning_2.mp3", BASE + "tired_winning_3.mp3"];
export const PARODY_COOLDOWN_MS = 45000;
const KEY = "ap_parody_voices_v1";
export const BIG_WIN_CHIPS = 200;

class ParodyVoices {
  on = true;
  unlocked = false;
  lastAt = 0;
  lastRound = -1;
  lastSeventeenRound = -99;
  lastTiredRound = -99;
  bag: string[] = [];
  played: string[] = []; // test hook
  caption: { text: string; at: number } | null = null;
  listeners = new Set<() => void>();
  private pool = new Map<string, HTMLAudioElement>();
  private checkedShowdown = -1;

  constructor() {
    if (typeof window === "undefined") return;
    try { if (localStorage.getItem(KEY) === "0") this.on = false; } catch { /* */ }
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      try { for (const src of [SEVENTEEN, ...TIRED]) { const a = new Audio(src); a.preload = "auto"; this.pool.set(src, a); } } catch { /* */ }
    };
    window.addEventListener("pointerdown", unlock, { passive: true, capture: true });
    window.addEventListener("touchend", unlock, { passive: true, capture: true });
  }
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  set(on: boolean) { this.on = on; try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* */ } this.listeners.forEach((l) => l()); }

  private drawTired(): string {
    if (!this.bag.length) { this.bag = TIRED.slice(); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } }
    return this.bag.shift() as string;
  }

  private play(src: string, roundNo: number, caption: string): boolean {
    try {
      if (!this.on || !this.unlocked) return false;
      if (!sfx.s.sfxOn || sfx.s.volume <= 0.001) return false;
      const now = Date.now();
      if (now - this.lastAt < PARODY_COOLDOWN_MS || roundNo === this.lastRound) return false;
      const a = this.pool.get(src) || new Audio(src);
      this.pool.set(src, a);
      this.lastAt = now; this.lastRound = roundNo;
      a.volume = Math.max(0, Math.min(1, sfx.s.volume));
      try { a.currentTime = 0; } catch { /* */ }
      const p = a.play();
      this.played.push(src);
      if (p && typeof p.then === "function") p.catch(() => { /* blocked */ });
      this.caption = { text: caption, at: now };
      this.listeners.forEach((l) => l());
      window.setTimeout(() => { if (this.caption && this.caption.at === now) { this.caption = null; this.listeners.forEach((l) => l()); } }, 3800);
      return true;
    } catch { return false; }
  }

  /** Call on every table state update. */
  onState(s: TableState) {
    try {
      if (s.phase !== "showdown" || !s.summary || this.checkedShowdown === s.roundNo) return;
      this.checkedShowdown = s.roundNo;
      const sm = s.summary;
      const me = s.youSeat >= 0 ? s.seats[s.youSeat] : null;
      const myWins = sm.winners.filter((w) => w.seat === s.youSeat);
      const myProfit = myWins.reduce((n, w) => n + w.amount, 0);
      const bigMine = myWins.some((w) => w.amount >= BIG_WIN_CHIPS || /PONTOON|FIVE CARD/i.test(w.label)) || myProfit >= BIG_WIN_CHIPS;
      if (bigMine && s.roundNo - this.lastTiredRound >= 3) {
        if (this.play(this.drawTired(), s.roundNo, "🗣️ “Tired of Winning!”")) { this.lastTiredRound = s.roundNo; return; }
      }
      const mySeventeen = !!me && me.hands.some((h) => h.total === 17 && h.status !== "bust");
      const bankerSeventeen = sm.bankerTotal === 17 && !sm.bankerBust;
      if ((mySeventeen || bankerSeventeen) && s.roundNo - this.lastSeventeenRound >= 2) {
        if (this.play(SEVENTEEN, s.roundNo, "🗣️ “Seventeen!”")) this.lastSeventeenRound = s.roundNo;
      }
    } catch { /* never break the game */ }
  }
}

export const parodyVoices = new ParodyVoices();
if (typeof window !== "undefined") (window as any).__parodyVoices = parodyVoices;
