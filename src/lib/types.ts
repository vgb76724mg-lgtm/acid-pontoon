export type Phase = "waiting" | "staking" | "player_turns" | "showdown";
export type HandStatus = "staking" | "playing" | "stick" | "bust" | "pontoon" | "five_card";
export type OutcomeKind = "pontoon_win" | "five_card_win" | "win" | "bust" | "lose" | "tie_loss";

export interface PublicCard {
  card: string | null;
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
  evalLabel: string | null;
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
  isBlind?: boolean; // OLL-354: this player is playing blind (synced by the server)
  waitingNext?: boolean;
}

export interface HouseRules {
  minStick: number;
  allowSplit: boolean;
  allowBuyFifthCard: boolean;
  rotateBanker: boolean;
  minStake: number;
  maxStake: number;
}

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

export interface RoundSummary {
  bankerName: string;
  bankerLabel: string;
  bankerTotal: number;
  bankerBust: boolean;
  bankerPontoon: boolean;
  bankerFiveCard: boolean;
  winners: { seat: number; name: string; amount: number; label: string }[];
  outcomes: { seat: number; handIndex: number; name: string; outcome: OutcomeKind; net: number; payout: number; label: string }[];
  banner: "PONTOON!" | "FIVE CARD TRICK!" | "BANKER PONTOON!" | "BANKER BUST!" | null;
  nextBankerName?: string;
}

export interface TableState {
  roundNo: number;
  phase: Phase;
  startingStack: number;
  rules: HouseRules;
  bankerSeat: number;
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

export interface RoomInfo {
  waitingNextRound?: boolean;
  code: string;
  mode: "solo" | "tv";
  autoDeal: boolean;
  freeSeats: number;
  bots: number;
  emojiOn?: boolean;
  emojiMax?: 1 | 2;
  pubBots?: number;
  pubCap?: number;
  pubPace?: "snappy" | "pub" | "chill";
  pubBanterOn?: boolean;
  pubPending?: boolean;
}

export interface ChatItem {
  from: string;
  text: string;
  at: number;
  emote?: boolean;
}

export interface PubBanterItem {
  id: string;
  seat: number;
  botKey: string;
  name: string;
  text: string;
}

export interface BanterItem {
  id: string;
  botKey: string;
  name: string;
  avatar: string;
  text: string;
  kind?: string;
}

export interface SeatEmoji {
  id: string;
  seat: number;
  name: string;
  emoji: string;
}

export type Banter = BanterItem;
export type ChatMsg = ChatItem;
