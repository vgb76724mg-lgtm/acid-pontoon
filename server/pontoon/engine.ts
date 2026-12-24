// Acid Pontoon — UK Pontoon (British 21) engine. FREE PLAY-MONEY ACID CHIPS ONLY — no real money.
import { randomInt } from "node:crypto";

export const MAX_SEATS = 6;
export const DEFAULT_STACK = 5000;
export const STACK_PRESETS = [1000, 5000, 10000] as const;
export const HOUSE_BANKER_START = 100000;

const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"] as const;
const SUITS = ["s", "h", "d", "c"] as const;

export type Phase = "waiting" | "staking" | "player_turns" | "showdown";
export type ActionType = "twist" | "buy" | "stick" | "split";
export type HandStatus = "staking" | "playing" | "stick" | "bust" | "pontoon" | "five_card";
export type OutcomeKind = "pontoon_win" | "five_card_win" | "win" | "bust" | "lose" | "tie_loss";

export interface DealtCard {
  card: string;
  faceUp: boolean;
}

export interface HandEval {
  total: number;
  soft: boolean;
  isBust: boolean;
  isPontoon: boolean;
  isFiveCardTrick: boolean;
  rank: number; // 0 = bust, 100+total = normal, 200 = 5-card trick, 300 = Pontoon
  label: string;
}

export interface PlayerHand {
  cards: DealtCard[];
  stake: number;
  originalStake: number;
  hasTwisted: boolean;
  fromSplit: boolean;
  status: HandStatus;
  settled: boolean;
  outcome?: OutcomeKind;
  payout: number; // total chips returned to player (0 if lost)
  net: number;    // profit/loss relative to stake
}

export interface SeatPlayer {
  id: string;
  name: string;
  seat: number;
  stack: number;
  isBot: boolean;
  botKey?: string;
  avatar?: string;
  hands: PlayerHand[];
  staked: boolean;
  lastAction: string;
  busted: boolean; // out of chips
}

export interface HouseRules {
  minStick: number;          // default 15
  allowSplit: boolean;       // default true
  allowBuyFifthCard: boolean;// default false
  rotateBanker: boolean;     // default false (fixed cast Banker)
  minStake: number;          // default 25
  maxStake: number;          // default 500
}

export const DEFAULT_RULES: HouseRules = {
  minStick: 15,
  allowSplit: true,
  allowBuyFifthCard: false,
  rotateBanker: false,
  minStake: 25,
  maxStake: 500,
};

export interface LegalActions {
  canTwist: boolean;
  canStick: boolean;
  canBuy: boolean;
  minBuy: number;
  maxBuy: number;
  canSplit: boolean;
  handIndex: number;
}

export interface StakeLimits {
  minStake: number;
  maxStake: number;
}

export interface RoundOutcome {
  seat: number;
  handIndex: number;
  name: string;
  outcome: OutcomeKind;
  net: number;
  payout: number;
  label: string;
}

export interface RoundSummary {
  bankerName: string;
  bankerLabel: string;
  bankerTotal: number;
  bankerBust: boolean;
  bankerPontoon: boolean;
  bankerFiveCard: boolean;
  winners: { seat: number; name: string; amount: number; label: string }[];
  outcomes: RoundOutcome[];
  banner: "PONTOON!" | "FIVE CARD TRICK!" | "BANKER PONTOON!" | "BANKER BUST!" | null;
  nextBankerName?: string;
}

export interface PublicCard {
  card: string | null; // null when face-down and hidden from viewer
  faceUp: boolean;
}

export interface PublicHand {
  cards: PublicCard[];
  stake: number;
  originalStake: number;
  hasTwisted: boolean;
  status: HandStatus;
  outcome?: OutcomeKind;
  net: number;
  evalLabel: string | null; // only populated when viewer can see all cards in this hand
  total: number | null;
}

export interface PublicSeat {
  id: string;
  name: string;
  seat: number;
  stack: number;
  isBot: boolean;
  botKey?: string;
  avatar?: string;
  isBanker: boolean;
  staked: boolean;
  lastAction: string;
  busted: boolean;
  hands: PublicHand[];
}

export interface PublicState {
  roundNo: number;
  phase: Phase;
  startingStack: number;
  rules: HouseRules;
  bankerSeat: number; // -1 = house banker character
  banker: {
    name: string;
    botKey?: string;
    avatar?: string;
    stack: number;
    cards: PublicCard[];
    evalLabel: string | null;
    total: number | null;
  };
  actingSeat: number;
  actingHandIndex: number;
  youSeat: number;
  seats: (PublicSeat | null)[];
  stakeLimits: StakeLimits | null;
  legal: LegalActions | null;
  summary: RoundSummary | null;
  hint: string;
}

export function cardValue(card: string): number {
  const r = card[0];
  if (r === "A") return 11;
  if (r === "T" || r === "J" || r === "Q" || r === "K") return 10;
  return Number(r);
}

export function evalHand(cards: string[]): HandEval {
  let total = 0;
  let acesAs11 = 0;
  for (const c of cards) {
    const v = cardValue(c);
    total += v;
    if (c[0] === "A") acesAs11++;
  }
  while (total > 21 && acesAs11 > 0) {
    total -= 10;
    acesAs11--;
  }
  const soft = acesAs11 > 0 && total <= 21;
  const isBust = total > 21;
  const isPontoon = cards.length === 2 && total === 21;
  const isFiveCardTrick = !isBust && cards.length >= 5;
  const rank = isBust ? 0 : isPontoon ? 300 : isFiveCardTrick ? 200 : 100 + total;
  const label = isPontoon
    ? "PONTOON! (21)"
    : isFiveCardTrick
      ? "FIVE CARD TRICK! (" + total + ")"
      : isBust
        ? "BUST (" + total + ")"
        : soft
          ? "Soft " + total
          : String(total);
  return { total, soft, isBust, isPontoon, isFiveCardTrick, rank, label };
}

export function makeDeck(rng: (n: number) => number = randomInt): string[] {
  const d: string[] = [];
  for (const r of RANKS) for (const s of SUITS) d.push(r + s);
  for (let i = d.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    const tmp = d[i];
    d[i] = d[j];
    d[j] = tmp;
  }
  return d;
}

export function newPlayer(
  id: string,
  name: string,
  seat: number,
  stack = DEFAULT_STACK,
  isBot = false,
  botKey?: string,
  avatar?: string,
): SeatPlayer {
  return {
    id,
    name,
    seat,
    stack,
    isBot,
    botKey,
    avatar,
    hands: [],
    staked: false,
    lastAction: "",
    busted: false,
  };
}

export class PontoonTable {
  seats: (SeatPlayer | null)[] = Array(MAX_SEATS).fill(null);
  startingStack = DEFAULT_STACK;
  rules: HouseRules = { ...DEFAULT_RULES };
  roundNo = 0;
  phase: Phase = "waiting";
  deck: string[] = [];
  private lastRoundCards: Set<string> = new Set();

  // Banker state (-1 = fixed house character Old Bo)
  houseBanker = {
    name: "Old Bo",
    botKey: "oldbo",
    stack: HOUSE_BANKER_START,
  };
  bankerSeat = -1;
  nextBankerSeat = -1;
  bankerCards: DealtCard[] = [];

  actingSeat = -1;
  actingHandIndex = 0;
  summary: RoundSummary | null = null;
  totalMinted = HOUSE_BANKER_START;

  private rng: (n: number) => number;
  private fixedDeck: string[] | null = null;

  constructor(rng: (n: number) => number = randomInt) {
    this.rng = rng;
  }

  /** For deterministic tests: inject a custom deck (top of deck = first element popped from end, or shift). */
  setFixedDeck(cardsTopFirst: string[]) {
    this.fixedDeck = [...cardsTopFirst].reverse();
  }

  private makeFreshDeckAvoidingLastRound(): string[] {
    const fresh = makeDeck(this.rng);
    if (this.lastRoundCards.size === 0) return fresh;
    // deck.pop() draws from the END of the array: put lastRoundCards at the start (bottom) and unseen cards at the end (top)
    const bottom: string[] = [];
    const top: string[] = [];
    for (const c of fresh) {
      if (this.lastRoundCards.has(c)) bottom.push(c);
      else top.push(c);
    }
    return [...bottom, ...top];
  }

  private drawCard(): string {
    if (this.deck.length === 0) {
      this.deck = this.makeFreshDeckAvoidingLastRound();
    }
    return this.deck.pop()!;
  }

  seatPlayer(p: SeatPlayer): boolean {
    if (p.seat < 0 || p.seat >= MAX_SEATS || this.seats[p.seat]) return false;
    this.seats[p.seat] = p;
    this.totalMinted += p.stack;
    return true;
  }

  removeSeat(seat: number) {
    const p = this.seats[seat];
    if (!p) return;
    // Return any active stakes to house banker so chip accounting stays exact
    for (const h of p.hands) {
      if (h.stake > 0) {
        this.addBankerStack(h.stake);
        h.stake = 0;
      }
    }
    this.totalMinted -= p.stack;
    this.seats[seat] = null;
    if (this.bankerSeat === seat) this.bankerSeat = -1;
    if (this.nextBankerSeat === seat) this.nextBankerSeat = -1;
    if (this.phase === "staking") this.checkAllStaked();
    else if (this.phase === "player_turns" && this.actingSeat === seat) this.advanceTurn();
  }

  rebuy(seat: number): boolean {
    const p = this.seats[seat];
    if (!p || p.stack > 0) return false;
    p.stack = this.startingStack;
    p.busted = false;
    p.lastAction = "REBUY";
    this.totalMinted += this.startingStack;
    return true;
  }

  resetAllStacks(stack: number) {
    this.startingStack = stack;
    for (const p of this.seats) {
      if (!p) continue;
      for (const h of p.hands) h.stake = 0;
      p.stack = stack;
      p.busted = false;
      p.hands = [];
      p.staked = false;
      p.lastAction = "";
    }
    this.houseBanker.stack = HOUSE_BANKER_START;
    this.bankerSeat = -1;
    this.nextBankerSeat = -1;
    this.bankerCards = [];
    this.deck = [];
    this.lastRoundCards.clear();
    this.phase = "waiting";
    this.actingSeat = -1;
    this.actingHandIndex = 0;
    this.summary = null;
    this.recomputeMinted();
  }

  private recomputeMinted() {
    let sum = this.houseBanker.stack;
    for (const p of this.seats) {
      if (!p) continue;
      sum += p.stack;
      for (const h of p.hands) sum += h.stake;
    }
    this.totalMinted = sum;
  }

  totalChipsInSystem(): number {
    let sum = this.houseBanker.stack;
    for (const p of this.seats) {
      if (!p) continue;
      sum += p.stack;
      for (const h of p.hands) sum += h.stake;
    }
    return sum;
  }

  private getBankerStack(): number {
    if (this.bankerSeat >= 0 && this.seats[this.bankerSeat]) return this.seats[this.bankerSeat]!.stack;
    return this.houseBanker.stack;
  }

  private addBankerStack(delta: number) {
    if (this.bankerSeat >= 0 && this.seats[this.bankerSeat]) {
      this.seats[this.bankerSeat]!.stack += delta;
    } else {
      this.houseBanker.stack += delta;
    }
  }

  private bankerName(): string {
    if (this.bankerSeat >= 0 && this.seats[this.bankerSeat]) return this.seats[this.bankerSeat]!.name;
    return this.houseBanker.name;
  }

  canStartRound(): boolean {
    if (this.phase !== "waiting" && this.phase !== "showdown") return false;
    const punters = this.seats.filter((p, i) => p && p.stack > 0 && i !== this.resolveNextBanker());
    return punters.length >= 1;
  }

  private resolveNextBanker(): number {
    if (!this.rules.rotateBanker) return -1;
    if (this.nextBankerSeat >= 0) {
      const cand = this.seats[this.nextBankerSeat];
      if (cand && cand.stack >= this.rules.minStake) return this.nextBankerSeat;
    }
    return -1;
  }

  startRound(): boolean {
    if (!this.canStartRound()) return false;
    // Ensure fixed house banker always has plenty of chips
    if (this.houseBanker.stack < 20000) {
      this.houseBanker.stack += HOUSE_BANKER_START;
      this.totalMinted += HOUSE_BANKER_START;
    }

    this.bankerSeat = this.resolveNextBanker();
    this.nextBankerSeat = this.bankerSeat;
    this.roundNo++;
    const hadPontoonLastRound = Boolean(
      this.summary && (this.summary.bankerPontoon || this.summary.winners.some((w) => w.label.toUpperCase().includes("PONTOON")))
    );
    this.summary = null;
    this.actingSeat = -1;
    this.actingHandIndex = 0;
    const prevCards = new Set<string>();
    for (const c of this.bankerCards) prevCards.add(c.card);
    for (const p of this.seats) {
      if (!p) continue;
      for (const h of p.hands) for (const c of h.cards) prevCards.add(c.card);
    }
    if (prevCards.size > 0) this.lastRoundCards = prevCards;

    if (this.fixedDeck) {
      this.deck = this.fixedDeck;
      this.fixedDeck = null;
    } else if (this.deck.length < 14 || hadPontoonLastRound) {
      this.deck = this.makeFreshDeckAvoidingLastRound();
    }

    // Reset seats and deal 1st card face down to each active punter
    for (const p of this.seats) {
      if (!p) continue;
      p.hands = [];
      p.staked = false;
      p.lastAction = "";
      p.busted = p.stack <= 0;
      if (p.seat === this.bankerSeat) {
        p.lastAction = "BANKER";
        continue;
      }
      if (p.stack > 0) {
        const c1 = this.drawCard();
        p.hands = [{
          cards: [{ card: c1, faceUp: false }],
          stake: 0,
          originalStake: 0,
          hasTwisted: false,
          fromSplit: false,
          status: "staking",
          settled: false,
          payout: 0,
          net: 0,
        }];
      }
    }

    // Deal 1st card face down to Banker
    this.bankerCards = [{ card: this.drawCard(), faceUp: false }];
    this.phase = "staking";
    return true;
  }

  stakeLimits(seat: number): StakeLimits | null {
    if (this.phase !== "staking") return null;
    const p = this.seats[seat];
    if (!p || p.seat === this.bankerSeat || p.staked || p.hands.length === 0 || p.stack <= 0) return null;
    const maxStake = Math.min(this.rules.maxStake, p.stack);
    const minStake = Math.min(this.rules.minStake, maxStake);
    return { minStake, maxStake };
  }

  placeStake(seat: number, rawAmount: number): { ok: boolean; error?: string } {
    const lim = this.stakeLimits(seat);
    if (!lim) return { ok: false, error: "Not waiting for your stake" };
    const p = this.seats[seat]!;
    const amt = Math.floor(Number(rawAmount));
    if (!Number.isFinite(amt) || amt < lim.minStake || amt > lim.maxStake) {
      return { ok: false, error: `Stake must be between ${lim.minStake} and ${lim.maxStake}` };
    }
    p.stack -= amt;
    p.hands[0].stake = amt;
    p.hands[0].originalStake = amt;
    p.hands[0].status = "playing";
    p.staked = true;
    p.lastAction = "STAKE " + amt;
    this.checkAllStaked();
    return { ok: true };
  }

  private checkAllStaked() {
    if (this.phase !== "staking") return;
    const waiting = this.seats.some((p) => p && p.seat !== this.bankerSeat && p.hands.length > 0 && !p.staked);
    if (waiting) return;
    this.dealSecondCards();
  }

  private dealSecondCards() {
    // Deal 2nd card face down to each staked player, then Banker
    for (const p of this.seats) {
      if (!p || p.seat === this.bankerSeat || p.hands.length === 0) continue;
      const h = p.hands[0];
      h.cards.push({ card: this.drawCard(), faceUp: false });
      const ev = evalHand(h.cards.map((c) => c.card));
      if (ev.isPontoon) {
        h.status = "pontoon";
        for (const c of h.cards) c.faceUp = true;
        p.lastAction = "PONTOON!";
      }
    }
    this.bankerCards.push({ card: this.drawCard(), faceUp: false });
    this.phase = "player_turns";
    this.actingSeat = -1;
    this.actingHandIndex = 0;
    this.advanceTurn();
  }

  legalActions(seat: number): LegalActions | null {
    if (this.phase !== "player_turns" || seat !== this.actingSeat) return null;
    const p = this.seats[seat];
    if (!p) return null;
    const h = p.hands[this.actingHandIndex];
    if (!h || h.status !== "playing") return null;

    const ev = evalHand(h.cards.map((c) => c.card));
    const canTwist = !ev.isBust && h.cards.length < 5 && ev.total <= 21;
    const canStick = !ev.isBust && ev.total >= this.rules.minStick;
    const fifthOk = h.cards.length < 4 || this.rules.allowBuyFifthCard;
    const maxBuy = Math.min(h.originalStake, p.stack);
    const minBuy = Math.min(this.rules.minStake, maxBuy);
    const canBuy = !ev.isBust && !h.hasTwisted && fifthOk && h.cards.length < 5 && ev.total < 21 && maxBuy >= 1;
    const canSplit =
      this.rules.allowSplit &&
      p.hands.length === 1 &&
      h.cards.length === 2 &&
      h.cards[0].card[0] === h.cards[1].card[0] &&
      p.stack >= h.stake;

    return {
      canTwist,
      canStick,
      canBuy,
      minBuy: canBuy ? minBuy : 0,
      maxBuy: canBuy ? maxBuy : 0,
      canSplit,
      handIndex: this.actingHandIndex,
    };
  }

  act(seat: number, action: ActionType, amount?: number): { ok: boolean; error?: string; event?: string } {
    const leg = this.legalActions(seat);
    if (!leg) return { ok: false, error: "Not your turn" };
    const p = this.seats[seat]!;
    const h = p.hands[this.actingHandIndex];

    if (action === "twist") {
      if (!leg.canTwist) return { ok: false, error: "Cannot twist" };
      h.hasTwisted = true;
      h.cards.push({ card: this.drawCard(), faceUp: true });
      const ev = evalHand(h.cards.map((c) => c.card));
      if (ev.isBust) {
        this.settleBust(p, h);
        p.lastAction = "BUST!";
        this.advanceTurn();
        return { ok: true, event: "bust" };
      }
      if (ev.isFiveCardTrick) {
        h.status = "five_card";
        for (const c of h.cards) c.faceUp = true;
        p.lastAction = "FIVE CARD TRICK!";
        this.advanceTurn();
        return { ok: true, event: "five_card" };
      }
      if (ev.total === 21 && !ev.soft) {
        h.status = "stick";
        p.lastAction = "TWIST · 21";
        this.advanceTurn();
        return { ok: true, event: "twentyone" };
      }
      p.lastAction = "TWIST";
      return { ok: true, event: "twist" };
    }

    if (action === "buy") {
      if (!leg.canBuy) return { ok: false, error: "Cannot buy" };
      const buyAmt = Math.floor(Number(amount ?? leg.maxBuy));
      if (!Number.isFinite(buyAmt) || buyAmt < leg.minBuy || buyAmt > leg.maxBuy) {
        return { ok: false, error: `Buy stake must be between ${leg.minBuy} and ${leg.maxBuy}` };
      }
      p.stack -= buyAmt;
      h.stake += buyAmt;
      h.cards.push({ card: this.drawCard(), faceUp: false });
      const ev = evalHand(h.cards.map((c) => c.card));
      if (ev.isBust) {
        this.settleBust(p, h);
        p.lastAction = "BUY · BUST!";
        this.advanceTurn();
        return { ok: true, event: "bust" };
      }
      if (ev.isFiveCardTrick) {
        h.status = "five_card";
        for (const c of h.cards) c.faceUp = true;
        p.lastAction = "FIVE CARD TRICK!";
        this.advanceTurn();
        return { ok: true, event: "five_card" };
      }
      if (ev.total === 21 && !ev.soft) {
        h.status = "stick";
        p.lastAction = "BUY +" + buyAmt + " · 21";
        this.advanceTurn();
        return { ok: true, event: "twentyone" };
      }
      p.lastAction = "BUY +" + buyAmt;
      return { ok: true, event: "buy" };
    }

    if (action === "stick") {
      if (!leg.canStick) return { ok: false, error: `Must have at least ${this.rules.minStick} to stick` };
      h.status = "stick";
      p.lastAction = "STICK";
      this.advanceTurn();
      return { ok: true, event: "stick" };
    }

    if (action === "split") {
      if (!leg.canSplit) return { ok: false, error: "Cannot split" };
      const s = h.stake;
      p.stack -= s;
      const cA = h.cards[0].card;
      const cB = h.cards[1].card;
      const h1: PlayerHand = {
        cards: [{ card: cA, faceUp: false }, { card: this.drawCard(), faceUp: false }],
        stake: s,
        originalStake: s,
        hasTwisted: false,
        fromSplit: true,
        status: "playing",
        settled: false,
        payout: 0,
        net: 0,
      };
      const h2: PlayerHand = {
        cards: [{ card: cB, faceUp: false }, { card: this.drawCard(), faceUp: false }],
        stake: s,
        originalStake: s,
        hasTwisted: false,
        fromSplit: true,
        status: "playing",
        settled: false,
        payout: 0,
        net: 0,
      };
      for (const sh of [h1, h2]) {
        const ev = evalHand(sh.cards.map((c) => c.card));
        if (ev.isPontoon) {
          sh.status = "pontoon";
          for (const c of sh.cards) c.faceUp = true;
        }
      }
      p.hands = [h1, h2];
      p.lastAction = "SPLIT";
      this.actingHandIndex = 0;
      if (h1.status !== "playing") this.advanceTurn();
      return { ok: true, event: "split" };
    }

    return { ok: false, error: "Unknown action" };
  }

  /** Additions 24 Dec 2026: "Bum Deal" — refund every stake from the current round (including stakes already lost on busts) and reset to waiting. */
  voidRound(): boolean {
    if (this.phase !== "staking" && this.phase !== "player_turns") return false;
    for (const p of this.seats) {
      if (!p || p.seat === this.bankerSeat) continue;
      for (const h of p.hands) {
        if (h.settled) {
          // busted mid-round: the stake already went to the Banker — give it back
          const lost = h.net < 0 ? -h.net : 0;
          if (lost > 0) { p.stack += lost; this.addBankerStack(-lost); }
        } else if (h.stake > 0) {
          p.stack += h.stake;
        }
      }
      p.hands = [];
      p.staked = false;
      p.lastAction = "";
      p.busted = p.stack <= 0;
    }
    this.bankerCards = [];
    this.summary = null;
    this.actingSeat = -1;
    this.actingHandIndex = 0;
    this.phase = "waiting";
    if (this.roundNo > 0) this.roundNo--; // the spoiled round doesn't count
    return true;
  }

  private settleBust(p: SeatPlayer, h: PlayerHand) {
    h.status = "bust";
    for (const c of h.cards) c.faceUp = true;
    this.addBankerStack(h.stake);
    h.net = -h.stake;
    h.payout = 0;
    h.stake = 0;
    h.settled = true;
    h.outcome = "bust";
    if (p.stack <= 0 && p.hands.every((x) => x.settled)) p.busted = true;
  }

  private advanceTurn() {
    // Check remaining hands for current seat first
    if (this.actingSeat >= 0) {
      const cur = this.seats[this.actingSeat];
      if (cur) {
        for (let hi = this.actingHandIndex; hi < cur.hands.length; hi++) {
          if (cur.hands[hi].status === "playing") {
            this.actingHandIndex = hi;
            return;
          }
        }
      }
    }
    // Find next seat with a playing hand
    for (let s = this.actingSeat + 1; s < MAX_SEATS; s++) {
      const p = this.seats[s];
      if (!p || p.seat === this.bankerSeat) continue;
      for (let hi = 0; hi < p.hands.length; hi++) {
        if (p.hands[hi].status === "playing") {
          this.actingSeat = s;
          this.actingHandIndex = hi;
          return;
        }
      }
    }
    // All player turns done -> Banker plays & showdown
    this.actingSeat = -1;
    this.actingHandIndex = 0;
    this.resolveBanker();
  }

  private resolveBanker() {
    // Reveal Banker's initial cards
    for (const c of this.bankerCards) c.faceUp = true;

    const liveHands: { p: SeatPlayer; h: PlayerHand; hi: number }[] = [];
    for (const p of this.seats) {
      if (!p || p.seat === this.bankerSeat) continue;
      p.hands.forEach((h, hi) => {
        if (!h.settled && h.status !== "bust") liveHands.push({ p, h, hi });
      });
    }

    let bEval = evalHand(this.bankerCards.map((c) => c.card));
    const hasNonPontoonLive = liveHands.some((x) => x.h.status !== "pontoon");

    // Banker draws if there are live non-Pontoon hands and Banker doesn't have Pontoon
    if (liveHands.length > 0 && !bEval.isPontoon && hasNonPontoonLive) {
      while (!bEval.isBust && !bEval.isFiveCardTrick && bEval.total < 17) {
        this.bankerCards.push({ card: this.drawCard(), faceUp: true });
        bEval = evalHand(this.bankerCards.map((c) => c.card));
      }
    }

    const outcomes: RoundOutcome[] = [];
    const winners: { seat: number; name: string; amount: number; label: string }[] = [];
    let pontoonWinnerSeat = -1;
    let anyPlayerPontoonWin = false;
    let anyPlayerFiveCardWin = false;

    for (const p of this.seats) {
      if (!p || p.seat === this.bankerSeat) continue;
      p.hands.forEach((h, hi) => {
        for (const c of h.cards) c.faceUp = true;
        const pEval = evalHand(h.cards.map((c) => c.card));

        if (h.settled) {
          // Already busted
          outcomes.push({
            seat: p.seat,
            handIndex: hi,
            name: p.name,
            outcome: "bust",
            net: h.net,
            payout: 0,
            label: pEval.label,
          });
          return;
        }

        const stake = h.stake;
        let playerWins = false;
        let multiplier = 1; // 1 = 1:1, 2 = 2:1
        let outcome: OutcomeKind = "lose";

        if (bEval.isPontoon) {
          // Banker's Pontoon beats everything (including player Pontoon — Banker wins ties)
          playerWins = false;
          outcome = pEval.isPontoon ? "tie_loss" : "lose";
        } else if (pEval.isPontoon) {
          playerWins = true;
          multiplier = 2;
          outcome = "pontoon_win";
          anyPlayerPontoonWin = true;
          if (pontoonWinnerSeat < 0) pontoonWinnerSeat = p.seat;
        } else if (bEval.isBust) {
          playerWins = true;
          multiplier = pEval.isFiveCardTrick ? 2 : 1;
          outcome = pEval.isFiveCardTrick ? "five_card_win" : "win";
          if (pEval.isFiveCardTrick) anyPlayerFiveCardWin = true;
        } else if (pEval.rank > bEval.rank) {
          playerWins = true;
          multiplier = pEval.isFiveCardTrick ? 2 : 1;
          outcome = pEval.isFiveCardTrick ? "five_card_win" : "win";
          if (pEval.isFiveCardTrick) anyPlayerFiveCardWin = true;
        } else {
          // Banker wins ties (pEval.rank <= bEval.rank)
          playerWins = false;
          outcome = pEval.rank === bEval.rank ? "tie_loss" : "lose";
        }

        if (playerWins) {
          const wantedProfit = stake * multiplier;
          const actualProfit = Math.min(wantedProfit, this.getBankerStack());
          this.addBankerStack(-actualProfit);
          p.stack += stake + actualProfit;
          h.payout = stake + actualProfit;
          h.net = actualProfit;
          h.stake = 0;
          h.settled = true;
          h.outcome = outcome;
          winners.push({ seat: p.seat, name: p.name, amount: actualProfit, label: pEval.label });
        } else {
          this.addBankerStack(stake);
          h.payout = 0;
          h.net = -stake;
          h.stake = 0;
          h.settled = true;
          h.outcome = outcome;
        }

        outcomes.push({
          seat: p.seat,
          handIndex: hi,
          name: p.name,
          outcome,
          net: h.net,
          payout: h.payout,
          label: pEval.label,
        });
      });

      p.busted = p.stack <= 0;
    }

    let nextBankerName: string | undefined;
    if (this.rules.rotateBanker && pontoonWinnerSeat >= 0) {
      this.nextBankerSeat = pontoonWinnerSeat;
      nextBankerName = this.seats[pontoonWinnerSeat]?.name;
    }

    const banner: RoundSummary["banner"] = bEval.isPontoon
      ? "BANKER PONTOON!"
      : anyPlayerPontoonWin
        ? "PONTOON!"
        : anyPlayerFiveCardWin
          ? "FIVE CARD TRICK!"
          : bEval.isBust && liveHands.length > 0
            ? "BANKER BUST!"
            : null;

    this.summary = {
      bankerName: this.bankerName(),
      bankerLabel: bEval.label,
      bankerTotal: bEval.total,
      bankerBust: bEval.isBust,
      bankerPontoon: bEval.isPontoon,
      bankerFiveCard: bEval.isFiveCardTrick,
      winners,
      outcomes,
      banner,
      nextBankerName,
    };
    this.phase = "showdown";
  }

  /** Build a privacy-safe state view for viewerSeat (-1 for TV / spectator). */
  viewFor(viewerSeat: number): PublicState {
    const isShowdown = this.phase === "showdown";
    const viewerIsBanker = viewerSeat >= 0 && viewerSeat === this.bankerSeat;

    const bCards: PublicCard[] = this.bankerCards.map((c) => {
      const visible = c.faceUp || isShowdown || viewerIsBanker;
      return { card: visible ? c.card : null, faceUp: c.faceUp };
    });
    const allBankerVisible = this.bankerCards.length > 0 && bCards.every((c) => c.card !== null);
    const bEval = allBankerVisible ? evalHand(this.bankerCards.map((c) => c.card)) : null;

    const bSeatPlayer = this.bankerSeat >= 0 ? this.seats[this.bankerSeat] : null;
    const banker = {
      name: bSeatPlayer ? bSeatPlayer.name : this.houseBanker.name,
      botKey: bSeatPlayer ? bSeatPlayer.botKey : this.houseBanker.botKey,
      avatar: bSeatPlayer ? bSeatPlayer.avatar : undefined,
      stack: bSeatPlayer ? bSeatPlayer.stack : this.houseBanker.stack,
      cards: bCards,
      evalLabel: bEval ? bEval.label : null,
      total: bEval ? bEval.total : null,
    };

    const seats: (PublicSeat | null)[] = this.seats.map((p) => {
      if (!p) return null;
      const isOwner = p.seat === viewerSeat;
      const hands: PublicHand[] = p.hands.map((h) => {
        const cards: PublicCard[] = h.cards.map((c) => {
          const visible = c.faceUp || isOwner || isShowdown;
          return { card: visible ? c.card : null, faceUp: c.faceUp };
        });
        const allVis = h.cards.length > 0 && cards.every((c) => c.card !== null);
        const ev = allVis ? evalHand(h.cards.map((c) => c.card)) : null;
        return {
          cards,
          stake: h.stake,
          originalStake: h.originalStake,
          hasTwisted: h.hasTwisted,
          status: h.status,
          outcome: h.outcome,
          net: h.net,
          evalLabel: ev ? ev.label : null,
          total: ev ? ev.total : null,
        };
      });
      return {
        id: p.id,
        name: p.name,
        seat: p.seat,
        stack: p.stack,
        isBot: p.isBot,
        botKey: p.botKey,
        avatar: p.avatar,
        isBanker: p.seat === this.bankerSeat,
        staked: p.staked,
        lastAction: p.lastAction,
        busted: p.busted,
        hands,
      };
    });

    let hint = "";
    if (viewerSeat >= 0 && this.seats[viewerSeat]) {
      const me = this.seats[viewerSeat]!;
      const hi = viewerSeat === this.actingSeat ? this.actingHandIndex : 0;
      const mh = me.hands[hi];
      if (mh && mh.cards.length > 0) {
        hint = evalHand(mh.cards.map((c) => c.card)).label;
      }
    }

    return {
      roundNo: this.roundNo,
      phase: this.phase,
      startingStack: this.startingStack,
      rules: { ...this.rules },
      bankerSeat: this.bankerSeat,
      banker,
      actingSeat: this.actingSeat,
      actingHandIndex: this.actingHandIndex,
      youSeat: viewerSeat,
      seats,
      stakeLimits: viewerSeat >= 0 ? this.stakeLimits(viewerSeat) : null,
      legal: viewerSeat >= 0 ? this.legalActions(viewerSeat) : null,
      summary: this.summary,
      hint,
    };
  }
}
