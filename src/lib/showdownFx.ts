// Round-end spotlight helpers (Gavin 19 Dec 2026): which side won each hand and the bold winning callout.
import type { PublicHand, TableState } from "./types";

const WIN = new Set(["pontoon_win", "five_card_win", "win"]);

export interface PontoonFx {
  active: boolean;
  winSeats: Set<number>;                 // player seats that won at least one hand
  bankerWon: boolean;                    // Banker beat at least one player hand
  won: Map<number, number>;              // seat -> profit
  handWon: (seat: number, handIndex: number) => boolean;
  handLost: (seat: number, handIndex: number) => boolean;
}

export function pontoonFx(s: TableState): PontoonFx {
  const active = s.phase === "showdown" && !!s.summary;
  const winSeats = new Set<number>();
  const won = new Map<number, number>();
  const res = new Map<string, boolean>();
  let bankerWon = false;
  if (active && s.summary) {
    for (const w of s.summary.winners) { winSeats.add(w.seat); won.set(w.seat, (won.get(w.seat) || 0) + w.amount); }
    for (const o of s.summary.outcomes) {
      const w = WIN.has(o.outcome);
      res.set(o.seat + ":" + o.handIndex, w);
      if (!w && !s.summary.bankerBust) bankerWon = true; // a bust Banker never wins
    }
  }
  return {
    active, winSeats, bankerWon, won,
    handWon: (seat, hi) => active && res.get(seat + ":" + hi) === true,
    handLost: (seat, hi) => active && res.get(seat + ":" + hi) === false,
  };
}

/** Short hand label: "PONTOON! (21)" -> "PONTOON", "FIVE CARD TRICK! (18)" -> "FIVE-CARD TRICK", "Soft 19" -> "19". */
export function shortLabel(label: string): string {
  if (/PONTOON/i.test(label)) return "PONTOON";
  if (/FIVE CARD/i.test(label)) return "FIVE-CARD TRICK";
  return label.replace(/^Soft\s+/i, "").replace(/^BUST.*$/i, "BUST");
}

function joinNames(n: string[]): string { return n.length <= 1 ? n[0] || "" : n.slice(0, -1).join(", ") + " & " + n[n.length - 1]; }

/** Bold callout lines, e.g. "🏆 PONTOON! — Old Bo +200", "🏆 WINNER — You (20)", "🏆 BANKER WINS — 19". */
export function pontoonCallouts(s: TableState, heroSeat = -1): string[] {
  const sm = s.summary;
  if (!sm) return [];
  const you = (seat: number, name: string) => (heroSeat >= 0 && seat === heroSeat ? "You" : name);
  const lines: string[] = [];
  if (sm.winners.length) {
    // group by kind of win
    const kind = (l: string) => { const k = shortLabel(l); return k === "PONTOON" || k === "FIVE-CARD TRICK" ? k : "WIN"; };
    const groups = new Map<string, typeof sm.winners>();
    for (const w of sm.winners) { const k = kind(w.label); const g = groups.get(k) || []; g.push(w); groups.set(k, g); }
    for (const [k, g] of groups) {
      const names = joinNames(g.map((w) => you(w.seat, w.name)));
      const amt = g.map((w) => "+" + w.amount.toLocaleString()).join(" / ");
      if (k === "PONTOON") lines.push("🏆 PONTOON! — " + names + " " + amt);
      else if (k === "FIVE-CARD TRICK") lines.push("🏆 FIVE-CARD TRICK! — " + names + " " + amt);
      else lines.push("🏆 WINNER — " + g.map((w) => you(w.seat, w.name) + " (" + shortLabel(w.label) + ") +" + w.amount.toLocaleString()).join(" · "));
    }
  }
  const fx = pontoonFx(s);
  if (fx.bankerWon || !sm.winners.length) {
    lines.push("🏆 " + (sm.bankerPontoon ? "BANKER PONTOON!" : "BANKER WINS") + " — " + (sm.bankerName || "Banker") + " (" + shortLabel(sm.bankerLabel) + ")");
  }
  return lines;
}

export function seatPill(fx: PontoonFx, seat: number): string {
  const a = fx.won.get(seat);
  return "🏆 WINNER" + (a ? " +" + a.toLocaleString() : "");
}

export function handIsBust(h: PublicHand): boolean { return h.status === "bust"; }
