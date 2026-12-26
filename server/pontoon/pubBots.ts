// Acid Pontoon — 1-tap Pub Table House Bots: the same 6 British pub regulars as Per'poker Face (JS47).
// Free play-money Acid Chips only. No real money, no deposits, no cash-outs.
import { randomInt } from "node:crypto";
import { PontoonTable, evalHand, cardValue, ActionType } from "./engine.js";

/** Names no house bot may ever take (case-insensitive, plain). */
export const RESERVED_BOT_NAMES = ["gav", "gavin"];
export function isReservedBotName(name: string): boolean {
  return RESERVED_BOT_NAMES.includes(String(name || "").trim().toLowerCase());
}

export type PubPace = "snappy" | "pub" | "chill";
export const PUB_PACE_MS: Record<PubPace, number> = { snappy: 650, pub: 1500, chill: 2900 };
export const PUB_BANTER_MS = 2600; // short 2–3s seat bubbles
export const OWNER_PIN = "4444";

export type PubLineKind = "stake" | "twist" | "stick" | "buy" | "split" | "win" | "lose" | "bust" | "tut";

export interface PubRegular {
  key: string;
  name: string;
  color: string;
  tagline: string;
  lines: Record<PubLineKind, string[]>;
}

const L = (o: Partial<Record<PubLineKind, string[]>>): Record<PubLineKind, string[]> => ({
  stake: [], twist: [], stick: [], buy: [], split: [], win: [], lose: [], bust: [], tut: [], ...o,
});

export const PUB_REGULARS: PubRegular[] = [
  { key: "pub_kev", name: "Big Kev", color: "#2e7d32", tagline: "Steady, sensible Pontoon player",
    lines: L({
      stake: ["Steady stake, nice and sensible.", "Right then, chips down."],
      twist: ["Go on, one more. Twist.", "Steady twist."],
      stick: ["Stick. That's plenty.", "I'll stick there, ta."],
      buy: ["Strong hand — I'll buy.", "Buying this one, steady."],
      split: ["Split 'em, nice and steady."],
      win: ["Lovely. Steady wins it.", "Get that down you!"],
      lose: ["Ah well, next round."],
      bust: ["Bust. Ah well, steady on."],
      tut: ["Unlucky, mate."],
    }) },
  { key: "pub_brenda", name: "Brenda", color: "#d81b60", tagline: "Cheeky, upbeat, likes a twist on 16",
    lines: L({
      stake: ["Cheeky little stake, love!", "Ooh, chips on, chuck!"],
      twist: ["Cheeky twist on that!", "Go on, twist it, love!"],
      stick: ["I'll stick, cheeky!", "Stick, and pass the crisps."],
      buy: ["Cheeky buy, why not!"],
      split: ["Ooh, split 'em, love!"],
      win: ["Get in! Told ya!", "Ooh, lovely jubbly!"],
      lose: ["Well I never!"],
      bust: ["Bust! Cheeky cards!"],
      tut: ["Ooh, lucky thing!"],
    }) },
  { key: "pub_dave", name: "Dodgy Dave", color: "#6d4c41", tagline: "Loose, brave, chases 5-Card Tricks",
    lines: L({
      stake: ["Big stake, totally legit.", "Trust me, mate. Chips down."],
      twist: ["One more, nothing dodgy.", "Twist. I've got a feeling."],
      stick: ["Stick. Playing it safe… for once."],
      buy: ["Buying it. Honest, mate.", "Double up, totally legit."],
      split: ["Split? Don't mind if I do."],
      win: ["Told you it was legit!", "Pleasure doing business."],
      lose: ["Somebody's been peeking…"],
      bust: ["Bust?! Rigged, I tell ya."],
      tut: ["Hmm. Very convenient."],
    }) },
  { key: "pub_nigel", name: "Posh Nigel", color: "#3949ab", tagline: "Tight, grumpy, sticks early",
    lines: L({
      stake: ["A modest stake. Sensible.", "Minimum, naturally."],
      twist: ["I suppose I must twist.", "Twist. Reluctantly."],
      stick: ["Stick. Obviously.", "I shall stick, thank you."],
      buy: ["A buy? How vulgar. Fine."],
      split: ["Split. If I must."],
      win: ["As expected. Quite.", "Standards, people."],
      lose: ["Outrageous. Simply outrageous."],
      bust: ["Bust? Preposterous!"],
      tut: ["Tut. Beginner's luck.", "Tut tut. Hardly sporting."],
    }) },
  { key: "pub_pat", name: "Auntie Pat", color: "#8e24aa", tagline: "Fearless, bold bets, calls everyone duck",
    lines: L({
      stake: ["Bold stake, duck!", "Auntie's in big, poppet!"],
      twist: ["Twist, duck!", "Go on, twist it, love!"],
      stick: ["Stick, duck.", "I'll stick, pet."],
      buy: ["Buying, duck — never rattled!"],
      split: ["Split 'em, duck!"],
      win: ["Ooh, get Auntie!", "Lovely, poppet!"],
      lose: ["Cheeky beggars!"],
      bust: ["Bust? Never mind, duck!"],
      tut: ["Well played, duck!"],
    }) },
  { key: "pub_sid", name: "Sparky Sid", color: "#f9a825", tagline: "Unpredictable wildcard",
    lines: L({
      stake: ["Spark it up — chips down!", "Live wire stake!"],
      twist: ["Twist! Mind the sparks!", "Zappy twist!"],
      stick: ["Stick. Circuit stable."],
      buy: ["Buy! Fully charged!"],
      split: ["Split the current!"],
      win: ["Fully charged!", "Lit up like Blackpool!"],
      lose: ["Short circuit!"],
      bust: ["Bust! Fuse blown!"],
      tut: ["Ooh, sparks flying!"],
    }) },
];

export const PUB_KEYS = new Set(PUB_REGULARS.map((p) => p.key));
export function isPubBotKey(k: string | undefined | null): boolean { return !!k && PUB_KEYS.has(k); }
export function pubRegular(key: string | undefined | null): PubRegular | undefined { return PUB_REGULARS.find((p) => p.key === key); }

/** Roster with reserved names stripped, so a bot can never sit down as plain Gav / Gavin. */
export function safePubRoster(): PubRegular[] {
  return PUB_REGULARS.filter((p) => !isReservedBotName(p.name));
}

const lastLine = new Map<string, string>();
export function pickPubLine(key: string, kind: PubLineKind): string {
  const p = pubRegular(key);
  const list = (p && p.lines[kind].length ? p.lines[kind] : p?.lines.twist) || ["…"];
  const prev = lastLine.get(key);
  const pool = list.filter((l) => l !== prev);
  const use = pool.length ? pool : list;
  const chosen = use[randomInt(use.length)];
  lastLine.set(key, chosen);
  return chosen;
}

function clampStake(lim: { minStake: number; maxStake: number }, v: number) {
  return Math.max(lim.minStake, Math.min(lim.maxStake, Math.round(v / 25) * 25 || lim.minStake));
}

/** Fun-chip stake on the face-down 1st card, by personality. */
export function decidePubStake(table: PontoonTable, seat: number): number {
  const lim = table.stakeLimits(seat);
  if (!lim) return 0;
  const p = table.seats[seat]!;
  const key = p.botKey || "";
  const c1 = p.hands[0]?.cards[0]?.card;
  const v = c1 ? cardValue(c1) : 5;
  const strong = v >= 10;
  const min = lim.minStake;
  let target = min;
  switch (key) {
    case "pub_kev": target = strong ? Math.max(min, 100) : Math.max(min, 50); break;
    case "pub_brenda": target = Math.max(min, strong ? 100 : 50) + (randomInt(100) < 30 ? 25 : 0); break;
    case "pub_dave": target = Math.max(min, strong ? 200 : 100 + randomInt(3) * 25); break;
    case "pub_nigel": target = min; break;
    case "pub_pat": target = Math.max(min, 150 + randomInt(3) * 50); break; // bold bets
    case "pub_sid": target = [min, 50, 100, 150, 250][randomInt(5)]; break;
    default: target = min;
  }
  return clampStake(lim, target);
}

type Move = { action: ActionType; amount?: number };

function legalFallback(leg: NonNullable<ReturnType<PontoonTable["legalActions"]>>): Move {
  if (leg.canTwist) return { action: "twist" };
  if (leg.canStick) return { action: "stick" };
  if (leg.canBuy) return { action: "buy", amount: leg.maxBuy };
  return { action: "twist" };
}

function pick(leg: NonNullable<ReturnType<PontoonTable["legalActions"]>>, want: Move): Move {
  if (want.action === "twist" && leg.canTwist) return want;
  if (want.action === "stick" && leg.canStick) return want;
  if (want.action === "buy" && leg.canBuy) return { action: "buy", amount: Math.max(leg.minBuy, Math.min(leg.maxBuy, want.amount ?? leg.maxBuy)) };
  if (want.action === "split" && leg.canSplit) return want;
  // Wanted stick but can't (below min stick) -> twist; wanted twist but can't -> stick.
  if (want.action === "stick" && leg.canTwist) return { action: "twist" };
  if (want.action === "twist" && leg.canStick) return { action: "stick" };
  return legalFallback(leg);
}

/** Personality-driven UK Pontoon decisions. Always returns a legal action when it is this seat's turn. */
export function decidePubAction(table: PontoonTable, seat: number): Move | null {
  const leg = table.legalActions(seat);
  if (!leg) return null;
  const p = table.seats[seat]!;
  const h = p.hands[leg.handIndex];
  const ev = evalHand(h.cards.map((c) => c.card));
  const n = h.cards.length;
  const t = ev.total;
  const key = p.botKey || "";
  const r = () => randomInt(100);

  if (leg.canSplit) {
    const rank = h.cards[0].card[0];
    if (rank === "A" || rank === "8") return { action: "split" };
    if ((key === "pub_dave" || key === "pub_pat") && (rank === "9" || rank === "7") && r() < 50) return { action: "split" };
    if (key === "pub_sid" && r() < 40) return { action: "split" };
  }

  const stick: Move = { action: "stick" };
  const twist: Move = { action: "twist" };
  const buy: Move = { action: "buy", amount: leg.maxBuy };

  switch (key) {
    case "pub_kev": {
      // Steady: sticks at 17+, twists safely below, buys only on strong doubles (10–11, two cards).
      if (ev.soft && t >= 18) return pick(leg, stick);
      if (t >= 17) return pick(leg, stick);
      if (n === 2 && (t === 10 || t === 11) && leg.canBuy && r() < 80) return pick(leg, buy);
      return pick(leg, twist);
    }
    case "pub_brenda": {
      // Cheeky: likes a twist on 16, sticks 17+.
      if (ev.soft && t >= 18) return pick(leg, stick);
      if (t >= 17) return pick(leg, stick);
      if (n === 2 && t >= 9 && t <= 11 && leg.canBuy && r() < 45) return pick(leg, buy);
      if (t === 16) return pick(leg, r() < 70 ? twist : stick);
      return pick(leg, twist);
    }
    case "pub_dave": {
      // Loose & brave: buys aggressively, twists chasing 5-Card Tricks.
      if (n === 4 && t <= 17 && leg.canTwist) return pick(leg, twist); // chase the 5-Card Trick
      if (leg.canBuy && t <= 13 && r() < 75) return pick(leg, buy);
      if (ev.soft && t >= 19) return pick(leg, stick);
      if (t >= 18) return pick(leg, stick);
      if (t === 17 && r() < 35 && leg.canTwist) return pick(leg, twist);
      return pick(leg, twist);
    }
    case "pub_nigel": {
      // Tight & grumpy: sticks early at 15–16, hardly ever buys.
      if (t >= 15) return pick(leg, stick);
      if (n === 2 && t === 11 && leg.canBuy && r() < 20) return pick(leg, buy);
      return pick(leg, twist);
    }
    case "pub_pat": {
      // Fearless: bold buys on good doubles, sticks 17+.
      if (leg.canBuy && n === 2 && t >= 9 && t <= 11 && r() < 70) return pick(leg, buy);
      if (ev.soft && t >= 18) return pick(leg, stick);
      if (t >= 17) return pick(leg, stick);
      return pick(leg, twist);
    }
    case "pub_sid": {
      // Wildcard: mixes cautious and wild.
      if (leg.canBuy && r() < 35) return pick(leg, buy);
      if (t >= 18) return pick(leg, r() < 80 ? stick : twist);
      if (t >= 15 && t <= 17) return pick(leg, r() < 50 ? stick : twist);
      return pick(leg, twist);
    }
    default:
      if (t >= 16) return pick(leg, stick);
      return pick(leg, twist);
  }
}
