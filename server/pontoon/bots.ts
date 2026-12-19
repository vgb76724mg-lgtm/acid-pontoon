// Acid Pontoon — High Rollers cast, sensible UK Pontoon bot strategy & sparing trademark-clean quips.
import { randomInt } from "node:crypto";
import { PontoonTable, evalHand, cardValue, ActionType } from "./engine.js";

export interface BotProfile {
  key: string;
  name: string;
  avatar: string;
  color: string;
  tagline: string;
}

// Same 6 beloved Perp Boy caricature portraits (Old Bo is default Banker; others fill player seats)
export const HIGH_ROLLERS: BotProfile[] = [
  { key: "kim", name: "Kim", avatar: "🚀", color: "#c62828", tagline: "Big buy-in energy" },
  { key: "macron", name: "Macron", avatar: "🥐", color: "#1565c0", tagline: "Tres smooth 21" },
  { key: "prichard", name: "Prichard", avatar: "💼", color: "#2e7d32", tagline: "Counts every chip" },
  { key: "karen", name: "Karen", avatar: "📣", color: "#ad1457", tagline: "Demands a recount" },
  { key: "tinfoil", name: "Tinfoil Guy", avatar: "🛸", color: "#6a1b9a", tagline: "The deck is a psyop" },
  { key: "oldbo", name: "Old Bo", avatar: "🕶️", color: "#37474f", tagline: "The House Banker" },
];

export const BANKER_QUIPS: Record<string, string[]> = {
  deal: [
    "Place your stakes, folks — nobody leaves empty-handed!",
    "One down, eyes peeled. Don't blink!",
    "Fresh cards! Let's see who's feeling brave.",
  ],
  banker_pontoon: [
    "PONTOON for the Banker! House takes the lot!",
    "Twenty-one in two — beat that!",
    "Banker's Pontoon! Better luck next deal.",
  ],
  player_pontoon: [
    "Blimey — a Pontoon! Double Acid Chips coming your way.",
    "Fair play, can't argue with twenty-one in two!",
    "Oof, right in the bankroll!",
  ],
  five_card: [
    "Five Card Trick! Now that's proper British 21.",
    "Five under twenty-one — take a bow!",
  ],
  banker_bust: [
    "Ah, over the top! Banker's bust — collect your chips!",
    "Too greedy! Come on, take my Acid Chips.",
    "Oops — counted right past twenty-one!",
  ],
  banker_sweep: [
    "Banker wins ties — and everything else this round!",
    "House holds firm. Same again?",
    "Nice try, mates — the Bank stays open!",
  ],
};

let lastQuip = "";
export function pickBankerQuip(event: keyof typeof BANKER_QUIPS): string {
  const list = BANKER_QUIPS[event] || BANKER_QUIPS.deal;
  const filtered = list.filter((l) => l !== lastQuip);
  const pool = filtered.length ? filtered : list;
  const chosen = pool[randomInt(pool.length)];
  lastQuip = chosen;
  return chosen;
}

/** Decide how much a bot stakes after seeing their 1st face-down card. */
export function decideBotStake(table: PontoonTable, seat: number): number {
  const lim = table.stakeLimits(seat);
  if (!lim) return 0;
  const p = table.seats[seat];
  const c1 = p?.hands[0]?.cards[0]?.card;
  const v = c1 ? cardValue(c1) : 5;
  // Strong 1st card (Ace or 10-value): stake bigger!
  let target = lim.minStake;
  if (v === 11) target = Math.min(lim.maxStake, Math.max(lim.minStake, 150));
  else if (v === 10) target = Math.min(lim.maxStake, Math.max(lim.minStake, 100));
  else if (v >= 8) target = Math.min(lim.maxStake, Math.max(lim.minStake, 50));
  else target = lim.minStake;
  // Slight randomness
  const choices = [lim.minStake, target, Math.min(lim.maxStake, target + 25)];
  const pick = choices[randomInt(choices.length)];
  return Math.max(lim.minStake, Math.min(lim.maxStake, pick));
}

/** Sensible UK Pontoon bot strategy: stick on 16+, twist under 15, occasional Buy on 9-11, split Aces/8s. */
export function decideBotAction(
  table: PontoonTable,
  seat: number,
): { action: ActionType; amount?: number } | null {
  const leg = table.legalActions(seat);
  if (!leg) return null;
  const p = table.seats[seat]!;
  const h = p.hands[leg.handIndex];
  const ev = evalHand(h.cards.map((c) => c.card));

  // Split Aces or 8s if allowed
  if (leg.canSplit) {
    const r = h.cards[0].card[0];
    if (r === "A" || r === "8") return { action: "split" };
  }

  // Soft 18+: stick; Soft 16-17: twist if 4 cards (chasing 5-card trick!) or 40% twist
  if (ev.soft) {
    if (ev.total >= 18 && leg.canStick) return { action: "stick" };
    if (h.cards.length === 4 && ev.total <= 17 && leg.canTwist) return { action: "twist" };
    if (ev.total >= 17 && leg.canStick) return { action: "stick" };
  }

  // Hard 16+ -> Stick (unless 4 cards with total <= 14 chasing 5-card trick)
  if (ev.total >= 16 && leg.canStick) return { action: "stick" };

  // Hard 15 -> Stick 60% of the time if allowed, else twist
  if (ev.total === 15 && leg.canStick && randomInt(100) < 60) return { action: "stick" };

  // Strong Buy spot: 9, 10, 11 on 2 cards (or 3 cards <= 11)
  if (leg.canBuy && ev.total >= 9 && ev.total <= 11 && randomInt(100) < 65) {
    return { action: "buy", amount: leg.maxBuy };
  }

  // Occasional cheeky Buy on 4 cards? No, 5th card buy is disabled by default; otherwise twist!
  if (leg.canTwist) return { action: "twist" };
  if (leg.canStick) return { action: "stick" };
  return null;
}
