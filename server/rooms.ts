// Acid Pontoon — rooms, sockets, bot scheduling, emoji pop-ups & profile pics. FREE PLAY-MONEY ONLY.
import type { WebSocket } from "ws";
import { randomInt, randomUUID } from "node:crypto";
import { aoaLinkFrom, aoaOpen, aoaSync, aoaClose, aoaBeat, aoaTopup, aoaAdjust, AOA_TABLE_SYNC_MS, AOA_TABLE_BEAT_MS } from "./aoaTableWallet.js";
import { aoaHouseReport } from "./aoaHouseBank.js"; // House Bank reporter (JS47)
import { PontoonTable, newPlayer, MAX_SEATS, STACK_PRESETS, ActionType } from "./pontoon/engine.js";
import { HIGH_ROLLERS, decideBotStake, decideBotAction, pickBankerQuip } from "./pontoon/bots.js";
import {
  safePubRoster, isPubBotKey, isReservedBotName, pubRegular, pickPubLine, decidePubStake, decidePubAction,
  PUB_PACE_MS, PUB_BANTER_MS, OWNER_PIN, type PubPace, type PubLineKind,
} from "./pontoon/pubBots.js";


// ===== AOA SOLO PAUSE (OLL-553, 27 Dec 2026, JS47). Isolated helper: while a SOLO table is paused from the pause menu,
// gameplay timers scheduled from now on wait; timers that fall due while paused are held and run on resume with the time they had left.
const aoaPauseRooms = new WeakSet<object>();
const aoaHeldTimers = new WeakMap<object, { fn: () => void; left: number }[]>();
function aoaSetTimeout(room: object, fn: () => void, ms?: number) {
  const due = Date.now() + (Number(ms) || 0);
  return setTimeout(function aoaTick() {
    if (room && aoaPauseRooms.has(room)) {
      const list = aoaHeldTimers.get(room) || [];
      list.push({ fn, left: Math.max(0, due - Date.now()) });
      aoaHeldTimers.set(room, list);
      return;
    }
    fn();
  }, ms);
}
function aoaSetPaused(room: object, on: boolean) {
  if (!room) return;
  if (on) { aoaPauseRooms.add(room); return; }
  if (!aoaPauseRooms.has(room)) return;
  aoaPauseRooms.delete(room);
  const list = aoaHeldTimers.get(room) || [];
  aoaHeldTimers.delete(room);
  for (const h of list) aoaSetTimeout(room, h.fn, h.left);
}
// ===== end AOA SOLO PAUSE =====
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const BOT_DELAY = Number(process.env.AP_BOT_DELAY_MS || 750);
const DEAL_DELAY = Number(process.env.AP_DEAL_DELAY_MS || 4500);
const rooms = new Map<string, Room>();

interface Client {
  ws: WebSocket;
  playerId: string | null;
  role: "player" | "tv" | "spectator";
  name: string;
  room: Room | null;
  isHost: boolean;
  aoa?: any; // AOA TABLE WALLET link (shared wallet)
}
type Mode = "solo" | "tv";

function send(c: Client, msg: unknown) {
  if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg));
}
function cleanName(s: unknown, fallback: string) {
  const n = String(s ?? "")
    .replace(/[^\p{L}\p{N} _.'!-]/gu, "")
    .trim()
    .slice(0, 14);
  return n || fallback;
}
function newCode() {
  for (;;) {
    let c = "";
    for (let i = 0; i < 4; i++) c += CODE_CHARS[randomInt(CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
}

export const EMOJI_ALLOWED = new Set(["😂", "😮", "👀", "🔥", "😎", "🙈", "👍", "💸"]);
export const EMOJI_COOLDOWN_MS = 1000;
export const EMOJI_TTL_MS = 4000;

export const AVATAR_MAX_CHARS = 60 * 1024;
export function validAvatar(a: unknown): a is string {
  if (typeof a !== "string") return false;
  if (a === "") return true;
  if (/^char:(oldbo|kim|macron|prichard|karen|tinfoil|alice|tiggy_kid)$/.test(a)) return true;
  if (a.startsWith("emoji:")) {
    const e = a.slice(6);
    return e.length > 0 && e.length <= 8 && !/[<>"'\s\w]/.test(e);
  }
  if (a.length > AVATAR_MAX_CHARS) return false;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(a);
  if (!m) return false;
  try {
    const buf = Buffer.from(m[2], "base64");
    if (buf.length < 16) return false;
    if (m[1] === "jpeg") return buf[0] === 0xff && buf[1] === 0xd8;
    if (m[1] === "png") return buf.readUInt32BE(0) === 0x89504e47;
    return buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP";
  } catch {
    return false;
  }
}

class Room {
  code: string;
  mode: Mode;
  table = new PontoonTable();
  clients = new Set<Client>();
  autoDeal = true;
  emojiOn = true;
  emojiMax: 1 | 2 = 2;
  private emojiLast = new Map<number, number>();
  private botTimer: NodeJS.Timeout | null = null;
  private dealTimer: NodeJS.Timeout | null = null;
  private lastQuipRound = 0;
  // OLL-352: invited friends seated mid-round at a 2+ human table wait (😠) for the next round.
  lateJoin = new Set<string>();
  // OLL-354: per-player "Go Blind" state, shared with the whole table (playerId -> blind).
  blindIds = new Set<string>();
  pendingLeaving = new Map<string, number>(); // sockets that dropped while waiting -> seat, cleaned at next deal
  // Additions 24 Dec 2026 (banked 19 Dec): AFK shot clock + "Bum Deal" majority vote. Multiplayer only (2+ real players).
  shotClockSec = Number(process.env.AP_SHOT_CLOCK_SEC ?? 30);
  afkTimer: NodeJS.Timeout | null = null; afkKey = ""; afkEndsAt = 0; afkSeat = -1; afkKind: "turn" | "stake" | null = null;
  missedTurns = new Map<string, number>();
  sittingOut = new Set<string>();
  bumVotes = new Set<string>(); bumRound = -1; bumNotice: { text: string; at: number } | null = null;
  // 1-tap Pub Table House Bots (owner dials behind PIN 4444). Changes only land between rounds.
  pubCap = 5; pubPace: PubPace = "pub"; pubBanterOn = true;
  private pubBag: string[] = [];
  private pendingPub: ("fill" | "add" | "clear")[] = [];
  private pubBanterLast = 0;
  private pubShowdownRound = -1;

  constructor(code: string, mode: Mode) {
    this.code = code;
    this.mode = mode;
  }

  freeSeats(): number[] {
    const out: number[] = [];
    for (let i = 0; i < MAX_SEATS; i++) if (!this.table.seats[i]) out.push(i);
    return out;
  }

  seatOf(id: string | null): number {
    return id ? this.table.seats.findIndex((p) => p?.id === id) : -1;
  }

  roomInfo() {
    const free = this.freeSeats().length;
    const bots = this.table.seats.filter((p) => p?.isBot).length;
    return {
      code: this.code,
      mode: this.mode,
      autoDeal: this.autoDeal,
      freeSeats: free,
      bots,
      pubBots: this.pubCount(),
      pubCap: this.pubCap,
      pubPace: this.pubPace,
      pubBanterOn: this.pubBanterOn,
      pubPending: this.pendingPub.length > 0,
      emojiOn: this.emojiOn,
      emojiMax: this.emojiMax,
    };
  }

  broadcast() {
    try { this.hbReport(); } catch {}
    const info = this.roomInfo();
    for (const c of this.clients) {
      const seat = c.role === "player" ? this.seatOf(c.playerId) : -1;
      const state: any = this.table.viewFor(seat);
      const mid = this.table.phase === "staking" || this.table.phase === "player_turns";
      if (mid && Array.isArray(state.seats)) {
        for (const id of this.lateJoin) { const si = this.seatOf(id); if (si >= 0 && state.seats[si]) state.seats[si].waitingNext = true; }
      }
      if (Array.isArray(state.seats)) {
        const blindOver = this.table.phase === "showdown" || this.table.phase === "waiting";
        state.seats.forEach((sp: any, si: number) => {
          if (!sp) return;
          const tp = this.table.seats[si];
          sp.isBlind = !blindOver && !!tp && this.blindIds.has(tp.id);
        });
      }
      const waitingMe = mid && !!c.playerId && this.lateJoin.has(c.playerId);
      if (Array.isArray(state.seats)) state.seats.forEach((sp: any, si: number) => { const tp = this.table.seats[si]; if (sp && tp) sp.sittingOut = this.sittingOut.has(tp.id); });
      send(c, { t: "state", room: { ...info, waitingNextRound: waitingMe, isHost: c.isHost, ...this.afkMeta(c) }, state });
    }
    this.aoaSyncAll();
  }

  // HOUSE BANK (JS47): once per finished round, report tokens staked by real players and tokens paid back to them.
  // House banker (or a House Player banking): real players' hands. A real player banking: the House Players' net counts as the house.
  hbSeenRound = -1;
  hbReport() {
    const t: any = this.table;
    if (t.phase !== "showdown" || !t.summary || this.hbSeenRound === t.roundNo) return;
    this.hbSeenRound = t.roundNo;
    const banker = t.bankerSeat >= 0 ? t.seats[t.bankerSeat] : null;
    const playerBanker = !!(banker && !banker.isBot);
    let staked = 0, payout = 0, hands = 0;
    for (const o of t.summary.outcomes || []) {
      const p = t.seats[o.seat];
      if (!p) continue;
      const net = Math.round(Number(o.net) || 0), pay = Math.round(Number(o.payout) || 0);
      const stake = Math.max(0, pay - net);
      if (!playerBanker) {
        if (p.isBot) continue; // House Players against the house: stays inside the house
        staked += stake; payout += pay; hands++;
      } else {
        if (!p.isBot) continue;
        // House Players' net is the house result: report it as staked / paid so staked - paid = House Players' net.
        if (net >= 0) { staked += net; } else { payout += -net; }
        hands++;
      }
    }
    if (hands > 0) aoaHouseReport("pontoon", this.code, staked, payout);
  }

  broadcastAll(msg: unknown) {
    for (const c of this.clients) send(c, msg);
  }

  // AOA TABLE WALLET: chips this seat owns = stack + stakes still riding in an unfinished round.
  aoaWealth(seat: number): number {
    const p = this.table.seats[seat];
    if (!p) return 0;
    let w = p.stack;
    for (const h of p.hands) if (h.stake > 0 && !h.settled) w += h.stake;
    return w;
  }
  aoaSyncAll() {
    for (const c of this.clients) {
      if (!c.aoa || c.role !== "player" || !c.playerId) continue;
      const s = this.seatOf(c.playerId);
      if (s >= 0) void aoaSync(c.aoa, this.aoaWealth(s));
    }
  }
  aoaLinkedWealth() {
    const m = new Map<string, number>();
    for (const c of this.clients) if (c.aoa && c.playerId) { const s = this.seatOf(c.playerId); if (s >= 0) m.set(c.playerId, this.aoaWealth(s)); }
    return m;
  }
  // Linked seats never get free minted chips: a reset puts back exactly what the seat owns.
  aoaKeepLinked(before: Map<string, number>) {
    for (const c of this.clients) {
      if (!c.aoa || !c.playerId || !before.has(c.playerId)) continue;
      const s = this.seatOf(c.playerId);
      if (s >= 0 && this.table.seats[s]) this.table.seats[s]!.stack = before.get(c.playerId)!;
    }
  }

  addHuman(c: Client, name: string): number {
    let free = this.freeSeats();
    // If full of bots, replace one bot seat so a human can sit down
    if (free.length === 0) {
      const botSeat = this.table.seats.findIndex((p) => p?.isBot);
      if (botSeat >= 0) {
        this.table.removeSeat(botSeat);
        free = this.freeSeats();
      }
    }
    if (free.length === 0) return -1;
    const seat = free[0];
    const id = randomUUID();
    c.playerId = id;
    c.role = "player";
    c.name = name;
    this.table.seatPlayer(newPlayer(id, name, seat, c.aoa && typeof c.aoa.seat === "number" ? c.aoa.seat : this.table.startingStack, false));
    return seat;
  }

  fillBots(count: number) {
    const used = new Set(this.table.seats.filter((p) => p?.botKey).map((p) => p!.botKey!));
    // Keep Old Bo as Banker unless needed
    const pool = HIGH_ROLLERS.filter((b) => b.key !== "oldbo" && !used.has(b.key));
    let added = 0;
    for (const seat of this.freeSeats()) {
      if (added >= count || pool.length === 0) break;
      const b = pool.shift()!;
      this.table.seatPlayer(newPlayer("bot_" + b.key + "_" + seat, b.name, seat, this.table.startingStack, true, b.key));
      added++;
    }
    this.broadcast();
  }


  // ---------- 1-tap Pub Table House Bots ----------
  pubCount() { return this.table.seats.filter((p) => p?.isBot && isPubBotKey(p.botKey)).length; }
  private betweenRounds() { return this.table.phase === "waiting" || this.table.phase === "showdown"; }

  /** Next regular from a shuffle bag, so all 6 rotate in across fills and tables. */
  private drawPubRegular(skip: Set<string>) {
    for (let tries = 0; tries < 3; tries++) {
      if (this.pubBag.length === 0) {
        this.pubBag = safePubRoster().map((p) => p.key);
        for (let i = this.pubBag.length - 1; i > 0; i--) { const j = randomInt(i + 1); [this.pubBag[i], this.pubBag[j]] = [this.pubBag[j], this.pubBag[i]]; }
      }
      const idx = this.pubBag.findIndex((k) => !skip.has(k));
      if (idx >= 0) return this.pubBag.splice(idx, 1)[0];
      this.pubBag = [];
    }
    return null;
  }

  private seatOnePub(): boolean {
    const seated = this.table.seats.filter((p) => p) as NonNullable<(typeof this.table.seats)[number]>[];
    const skip = new Set<string>(seated.filter((p) => p.botKey).map((p) => p.botKey!));
    const names = new Set(seated.map((p) => p.name.trim().toLowerCase()));
    for (const r of safePubRoster()) if (names.has(r.name.toLowerCase())) skip.add(r.key);
    // Free seat first; otherwise a High Roller house player gives up their seat (never a human).
    let seat = this.freeSeats()[0];
    if (seat === undefined) {
      const hr = this.table.seats.findIndex((p) => p?.isBot && !isPubBotKey(p.botKey) && p.seat !== this.table.bankerSeat);
      if (hr < 0) return false;
      this.table.removeSeat(hr);
      seat = hr;
    }
    const key = this.drawPubRegular(skip);
    const pers = key ? pubRegular(key) : undefined;
    if (!pers || isReservedBotName(pers.name)) return false;
    return this.table.seatPlayer(newPlayer("bot_" + pers.key + "_" + seat, pers.name, seat, this.table.startingStack, true, pers.key));
  }

  addPubBots(target: number) {
    const want = Math.min(this.pubCap, Math.max(0, target));
    let guard = 0;
    while (this.pubCount() < want && guard++ < MAX_SEATS) { if (!this.seatOnePub()) break; }
  }

  clearPubBots() {
    this.table.seats.forEach((p, i) => { if (p?.isBot && isPubBotKey(p.botKey)) this.table.removeSeat(i); });
    // Nobody left to play the Banker? Bring the High Rollers back so the table never sits empty.
    const punters = this.table.seats.filter((p) => p && p.stack > 0).length;
    if (punters === 0) this.fillBots(4);
  }

  private trimPubToCap() {
    const pubs = this.table.seats.map((p, i) => (p?.isBot && isPubBotKey(p.botKey) ? i : -1)).filter((i) => i >= 0);
    while (pubs.length > this.pubCap) this.table.removeSeat(pubs.pop()!);
  }

  /** Queue a pub-bot change; apply now if between rounds, otherwise at the next showdown. */
  requestPub(kind: "fill" | "add" | "clear") {
    if (this.betweenRounds()) { this.applyPub(kind); this.afterPubChange(); }
    else { this.pendingPub.push(kind); this.broadcast(); }
  }
  private applyPub(kind: "fill" | "add" | "clear") {
    if (kind === "fill") {
      this.addPubBots(this.pubCap);
      // A pub table is pub regulars only: any leftover High Roller house player steps aside (never a human).
      this.table.seats.forEach((p, i) => { if (p?.isBot && !isPubBotKey(p.botKey) && p.seat !== this.table.bankerSeat) this.table.removeSeat(i); });
    }
    else if (kind === "add") this.addPubBots(this.pubCount() + 1);
    else this.clearPubBots();
  }
  private flushPendingPub() {
    if (!this.pendingPub.length || !this.betweenRounds()) return;
    const q = this.pendingPub; this.pendingPub = [];
    for (const k of q) this.applyPub(k);
  }
  private afterPubChange() {
    this.broadcast();
    // Never auto-deal from a seat change: the TV lobby waits for the host, and showdown keeps its normal auto-deal timer.
    this.scheduleNext();
  }

  private emitPubBanter(seat: number, kind: PubLineKind, force = false) {
    if (!this.pubBanterOn) return;
    const p = this.table.seats[seat];
    if (!p || !isPubBotKey(p.botKey)) return;
    const now = Date.now();
    if (!force && now - this.pubBanterLast < 1400) return; // keep the table readable, no bubble spam
    this.pubBanterLast = now;
    this.broadcastAll({ t: "pubBanter", seat, botKey: p.botKey, name: p.name, text: pickPubLine(p.botKey!, kind), kind, holdMs: PUB_BANTER_MS });
  }

  private pubShowdownBanter() {
    // Showdown is already busy with winner ribbons and callouts, so seat bubbles stay quiet there.
  }


  humans(): number {
    return this.table.seats.filter((p) => p && !p.isBot).length;
  }

  midRound(): boolean {
    return this.table.phase === "staking" || this.table.phase === "player_turns";
  }

  // OLL-352: refund the unfinished round's stakes to every seat, clear it, and deal a fresh round with the friend in.
  freshRestartForFriend(name: string) {
    this.clearTimers();
    const t = this.table;
    if (this.midRound()) {
      for (const p of t.seats) {
        if (!p) continue;
        for (const h of p.hands) { if (h.stake > 0) { p.stack += h.stake; h.stake = 0; } }
      }
      t.phase = "showdown"; // a finished phase, so startRound() may deal again
    }
    this.lateJoin.clear();
    this.broadcastAll({ t: "chat", from: "Dealer", text: name + " joined — fresh round dealt, stakes refunded! 🔄", at: Date.now() });
    if (t.canStartRound()) this.startRound();
    else this.broadcast();
  }

  clearTimers() {
    if (this.botTimer) { clearTimeout(this.botTimer); this.botTimer = null; }
    if (this.dealTimer) { clearTimeout(this.dealTimer); this.dealTimer = null; }
  }

  startRound() {
    this.clearTimers();
    if (this.pendingPub.length && this.betweenRounds()) this.flushPendingPub();
    this.lateJoin.clear();
    this.blindIds.clear(); // OLL-354: blind badges reset each new round
    for (const [id, seat] of this.pendingLeaving) { if (this.table.seats[seat]?.id === id) this.table.removeSeat(seat); }
    this.pendingLeaving.clear();
    // Auto-rebuy busted bots
    for (let i = 0; i < MAX_SEATS; i++) {
      const p = this.table.seats[i];
      if (p?.isBot && p.stack <= 0) this.table.rebuy(i);
    }
    if (!this.table.startRound()) {
      this.broadcast();
      return;
    }
    if (this.table.roundNo === 1 || this.table.roundNo % 4 === 0) {
      this.emitBankerQuip("deal");
    }
    this.broadcast();
    this.scheduleNext();
  }

  private emitBankerQuip(kind: "deal" | "banker_pontoon" | "player_pontoon" | "five_card" | "banker_bust" | "banker_sweep") {
    const text = pickBankerQuip(kind);
    this.broadcastAll({
      t: "banter",
      botKey: this.table.bankerSeat >= 0 ? this.table.seats[this.table.bankerSeat]?.botKey || "oldbo" : "oldbo",
      name: this.table.bankerSeat >= 0 ? this.table.seats[this.table.bankerSeat]?.name || "Banker" : this.table.houseBanker.name,
      avatar: "🕶️",
      text,
      kind,
    });
  }

  private maybeShowdownQuip() {
    if (this.table.phase !== "showdown" || !this.table.summary) return;
    if (this.lastQuipRound === this.table.roundNo) return;
    this.lastQuipRound = this.table.roundNo;
    const s = this.table.summary;
    if (s.bankerPontoon) this.emitBankerQuip("banker_pontoon");
    else if (s.banner === "PONTOON!") this.emitBankerQuip("player_pontoon");
    else if (s.banner === "FIVE CARD TRICK!") this.emitBankerQuip("five_card");
    else if (s.bankerBust) this.emitBankerQuip("banker_bust");
    else if (s.winners.length === 0) this.emitBankerQuip("banker_sweep");
  }

  scheduleNext() {
    this.autoActSitOuts(); // additions: sat-out players are auto-played so the table never waits on them
    if (this.botTimer) { clearTimeout(this.botTimer); this.botTimer = null; }
    if (this.dealTimer) { clearTimeout(this.dealTimer); this.dealTimer = null; }

    if (this.table.phase === "staking") {
      const botToStake = this.table.seats.findIndex(
        (p) => p && p.isBot && p.seat !== this.table.bankerSeat && p.hands.length > 0 && !p.staked,
      );
      if (botToStake >= 0) {
        this.scheduleAfk();
        const staker = this.table.seats[botToStake];
        const stakePub = !!staker && isPubBotKey(staker.botKey);
        this.botTimer = aoaSetTimeout(this, () => {
          const amt = stakePub ? decidePubStake(this.table, botToStake) : decideBotStake(this.table, botToStake);
          if (amt > 0 && this.table.placeStake(botToStake, amt).ok && stakePub && randomInt(100) < 35) this.emitPubBanter(botToStake, "stake");
          this.broadcast();
          if (this.table.phase === "showdown") this.maybeShowdownQuip();
          this.scheduleNext();
        }, stakePub && !process.env.AP_BOT_DELAY_MS ? Math.round(PUB_PACE_MS[this.pubPace] * 0.6) : Math.min(BOT_DELAY, 350));
      } else this.scheduleAfk();
      return;
    }

    if (this.table.phase === "player_turns") {
      const actSeat = this.table.actingSeat;
      const actor = actSeat >= 0 ? this.table.seats[actSeat] : null;
      if (actor?.isBot) {
        this.scheduleAfk();
        const actPub = isPubBotKey(actor.botKey);
        this.botTimer = aoaSetTimeout(this, () => {
          const mv = actPub ? decidePubAction(this.table, actSeat) : decideBotAction(this.table, actSeat);
          if (mv && this.table.seats[actSeat] === actor) {
            const res = this.table.act(actSeat, mv.action, mv.amount);
            if (!res.ok) { // never stall: fall back to any legal move
              const leg = this.table.legalActions(actSeat);
              if (leg) this.table.act(actSeat, leg.canTwist ? "twist" : leg.canStick ? "stick" : "twist");
            } else if (actPub && (mv.action === "twist" || mv.action === "stick" || mv.action === "buy" || mv.action === "split")) {
              this.emitPubBanter(actSeat, mv.action);
            }
          }
          this.broadcast();
          if (this.table.phase === "showdown") { this.maybeShowdownQuip(); this.pubShowdownBanter(); this.flushPendingPub(); }
          this.scheduleNext();
        }, actPub && !process.env.AP_BOT_DELAY_MS ? PUB_PACE_MS[this.pubPace] : BOT_DELAY);
      } else this.scheduleAfk();
      return;
    }

    if (this.table.phase === "showdown") {
      this.maybeShowdownQuip();
      this.pubShowdownBanter();
      if (this.pendingPub.length) { this.flushPendingPub(); this.broadcast(); }
      if (this.autoDeal && this.table.canStartRound()) {
        this.dealTimer = aoaSetTimeout(this, () => this.startRound(), DEAL_DELAY);
      }
    }
    this.scheduleAfk();
  }

  // ---------- Additions 24 Dec 2026: AFK shot clock + Bum Deal vote ----------
  realPlayers() { return this.table.seats.filter((p) => p && !p.isBot) as NonNullable<(typeof this.table.seats)[number]>[]; }
  connectedHumanIds(): Set<string> {
    const ids = new Set<string>();
    for (const c of this.clients) if (c.role === "player" && c.playerId && this.seatOf(c.playerId) >= 0) ids.add(c.playerId);
    return ids;
  }
  multiHuman() { return this.connectedHumanIds().size >= 2; }
  roundLive() { return this.table.phase === "staking" || this.table.phase === "player_turns"; }
  voters() {
    const ids = this.connectedHumanIds();
    return this.realPlayers().filter((p) => ids.has(p.id) && !this.lateJoin.has(p.id));
  }

  afkMeta(c: Client) {
    const t = this.table;
    const voters = this.voters();
    const needed = Math.max(2, Math.ceil((voters.length * 2) / 3));
    const waiting = t.phase === "staking" ? t.seats.filter((p) => p && p.seat !== t.bankerSeat && p.hands.length > 0 && !p.staked && !p.isBot).map((p) => p!.name) : [];
    return {
      shotClockSec: this.shotClockSec,
      shotEndsAt: this.afkTimer ? this.afkEndsAt : 0,
      shotSeat: this.afkTimer ? this.afkSeat : -1,
      shotKind: this.afkTimer ? this.afkKind : null,
      stakeWaiting: waiting,
      multiHuman: this.multiHuman(),
      youSittingOut: !!c.playerId && this.sittingOut.has(c.playerId),
      bumDeal: {
        open: this.multiHuman() && this.roundLive(),
        votes: this.bumRound === t.roundNo ? [...this.bumVotes].filter((id) => voters.some((p) => p.id === id)).length : 0,
        needed,
        youVoted: this.bumRound === t.roundNo && !!c.playerId && this.bumVotes.has(c.playerId),
      },
      bumNotice: this.bumNotice && Date.now() - this.bumNotice.at < 6000 ? this.bumNotice.text : null,
    };
  }

  /** Auto-play for players who sat out after 2 missed turns (minimum stake, stick when allowed, otherwise twist). */
  autoActSitOuts() {
    const t = this.table;
    if (!this.sittingOut.size) return;
    if (t.phase === "staking") {
      for (const p of t.seats) {
        if (p && !p.isBot && this.sittingOut.has(p.id) && p.seat !== t.bankerSeat && p.hands.length > 0 && !p.staked) {
          const lim = t.stakeLimits(p.seat);
          if (lim) t.placeStake(p.seat, lim.minStake);
        }
      }
    }
    let guard = 0;
    while (t.phase === "player_turns" && t.actingSeat >= 0 && guard++ < 12) {
      const p = t.seats[t.actingSeat];
      if (!p || p.isBot || !this.sittingOut.has(p.id)) break;
      this.autoPlaySeat(t.actingSeat);
    }
  }

  /** Safe auto action: stick if allowed, else twist, else stick-equivalent fallback. */
  autoPlaySeat(seat: number): string {
    const t = this.table;
    let guard = 0;
    let did = "";
    while (t.phase === "player_turns" && t.actingSeat === seat && guard++ < 6) {
      const L = t.legalActions(seat);
      if (!L) break;
      if (L.canStick) { t.act(seat, "stick"); did = "stick"; break; }
      if (L.canTwist) { t.act(seat, "twist"); did = did || "twist"; continue; }
      break;
    }
    return did || "stick";
  }

  scheduleAfk() {
    const t = this.table;
    const ids = this.connectedHumanIds();
    let active = false; let key = ""; let seat = -1; let kind: "turn" | "stake" | null = null;
    if (this.shotClockSec > 0 && this.multiHuman() && this.roundLive()) {
      if (t.phase === "player_turns") {
        const p = t.actingSeat >= 0 ? t.seats[t.actingSeat] : null;
        if (p && !p.isBot && ids.has(p.id) && !this.sittingOut.has(p.id)) {
          active = true; seat = t.actingSeat; kind = "turn";
          const h = p.hands[t.actingHandIndex];
          key = "T:" + t.roundNo + ":" + seat + ":" + t.actingHandIndex + ":" + (h ? h.cards.length : 0) + ":" + p.lastAction;
        }
      } else if (t.phase === "staking") {
        const waiting = t.seats.filter((p) => p && !p.isBot && ids.has(p.id) && !this.sittingOut.has(p.id) && p.seat !== t.bankerSeat && p.hands.length > 0 && !p.staked);
        if (waiting.length) {
          active = true; kind = "stake"; seat = waiting.length === 1 ? waiting[0]!.seat : -1;
          key = "S:" + t.roundNo + ":" + waiting.map((p) => p!.id).sort().join(",");
        }
      }
    }
    if (!active) {
      const was = !!this.afkTimer;
      if (this.afkTimer) { clearTimeout(this.afkTimer); this.afkTimer = null; }
      this.afkKey = ""; this.afkKind = null;
      if (was) this.broadcast(); // clear the clock from every screen (e.g. at showdown)
      return;
    }
    if (this.afkTimer && key === this.afkKey) return;
    if (this.afkTimer) clearTimeout(this.afkTimer);
    this.afkKey = key; this.afkSeat = seat; this.afkKind = kind;
    const ms = this.shotClockSec * 1000;
    this.afkEndsAt = Date.now() + ms;
    const round = t.roundNo;
    const startKey = key;
    this.afkTimer = aoaSetTimeout(this, () => {
      this.afkTimer = null;
      if (t.roundNo !== round || !this.roundLive()) { this.scheduleAfk(); return; }
      const missedIds: string[] = [];
      if (startKey.startsWith("S:") && t.phase === "staking") {
        for (const p of t.seats) {
          if (p && !p.isBot && ids.has(p.id) && p.seat !== t.bankerSeat && p.hands.length > 0 && !p.staked) {
            const lim = t.stakeLimits(p.seat);
            if (lim) { t.placeStake(p.seat, lim.minStake); missedIds.push(p.id); this.broadcastAll({ t: "chat", from: "Banker", text: p.name + " ran out of time — minimum stake " + lim.minStake + " placed.", at: Date.now() }); }
          }
        }
      } else if (startKey.startsWith("T:") && t.phase === "player_turns" && t.actingSeat === seat) {
        const p = t.seats[seat]!;
        const what = this.autoPlaySeat(seat);
        missedIds.push(p.id);
        this.broadcastAll({ t: "chat", from: "Banker", text: p.name + " ran out of time — auto-" + what + ".", at: Date.now() });
      }
      for (const id of missedIds) {
        const m = (this.missedTurns.get(id) || 0) + 1;
        this.missedTurns.set(id, m);
        if (m >= 2 && !this.sittingOut.has(id)) {
          this.sittingOut.add(id);
          const si = this.seatOf(id);
          this.broadcastAll({ t: "chat", from: "Banker", text: (t.seats[si]?.name || "A player") + " sat out after 2 missed turns. Tap I'm back to rejoin.", at: Date.now() });
        }
      }
      this.afkKey = "";
      this.broadcast();
      if (t.phase === "showdown") this.maybeShowdownQuip();
      this.scheduleNext();
    }, ms);
    this.afkTimer.unref?.();
    this.broadcast();
  }

  bumDealVote(c: Client, seat: number) {
    const t = this.table;
    if (seat < 0 || !c.playerId) return;
    const me = t.seats[seat];
    if (!me || me.isBot) return;
    if (!this.multiHuman() || !this.roundLive()) return send(c, { t: "error", error: "Bum Deal is for tables with 2+ real players during a round" });
    if (this.bumRound !== t.roundNo) { this.bumVotes.clear(); this.bumRound = t.roundNo; }
    if (this.bumVotes.has(c.playerId)) this.bumVotes.delete(c.playerId); else this.bumVotes.add(c.playerId);
    const voters = this.voters();
    const votes = [...this.bumVotes].filter((id) => voters.some((p) => p.id === id)).length;
    const needed = Math.max(2, Math.ceil((voters.length * 2) / 3));
    if (votes >= needed) {
      this.clearTimers();
      if (this.afkTimer) { clearTimeout(this.afkTimer); this.afkTimer = null; }
      if (t.voidRound()) {
        this.bumNotice = { text: "🤢 Bum Deal! Stakes refunded — redealing.", at: Date.now() };
        this.broadcastAll({ t: "chat", from: "Banker", text: "Bum Deal voted (" + votes + "/" + voters.length + "). All stakes refunded, redealing.", at: Date.now() });
        this.bumVotes.clear();
        this.dealTimer = aoaSetTimeout(this, () => this.startRound(), 2500);
        this.dealTimer.unref?.();
      }
    } else if (this.bumVotes.has(c.playerId)) {
      this.broadcastAll({ t: "chat", from: "Banker", text: me.name + " calls Bum Deal (" + votes + "/" + needed + " votes).", at: Date.now() });
    }
    this.broadcast();
  }

  handle(c: Client, msg: Record<string, unknown>) {
    const t = String(msg.t || "");
    const seat = c.role === "player" ? this.seatOf(c.playerId) : -1;
    if (t === "aoaPause" || t === "aoaResume") { // AOA SOLO PAUSE: only a solo table pauses
      if (this.mode === "solo") aoaSetPaused(this, t === "aoaPause");
      return;
    }

    if (t === "start") {
      if (!c.isHost && this.mode === "tv") return;
      this.startRound();
      return;
    }
    // 1-tap Pub Table House Bots: the TV host or any seated player can fill a quiet table.
    if (t === "pubFill" || t === "pubAdd" || t === "pubClear") {
      const seatedPlayer = c.role === "player" && seat >= 0;
      if (!c.isHost && c.role !== "tv" && !seatedPlayer) return;
      this.requestPub(t === "pubFill" ? "fill" : t === "pubAdd" ? "add" : "clear");
      return;
    }
    if (t === "pubSettings") {
      if (String(msg.pin ?? "") !== OWNER_PIN) { send(c, { t: "error", error: "Owner PIN needed for House Bot settings" }); return; }
      if (Number.isInteger(msg.cap)) this.pubCap = Math.max(1, Math.min(5, msg.cap as number));
      if (msg.pace === "snappy" || msg.pace === "pub" || msg.pace === "chill") this.pubPace = msg.pace;
      if (typeof msg.banter === "boolean") this.pubBanterOn = msg.banter;
      if (this.betweenRounds()) this.trimPubToCap();
      this.broadcast();
      return;
    }
    if (t === "fillBots") {
      if (!c.isHost && this.mode === "tv") return;
      this.fillBots(Math.max(1, Math.min(MAX_SEATS, Number(msg.count || 4))));
      return;
    }
    if (t === "newGame") {
      if (!c.isHost && this.mode === "tv") return;
      this.clearTimers();
      { const keep = this.aoaLinkedWealth(); this.table.resetAllStacks(this.table.startingStack); this.aoaKeepLinked(keep); }
      this.broadcast();
      if (this.table.canStartRound()) this.startRound();
      return;
    }
    if (t === "autoDeal") {
      if (!c.isHost && this.mode === "tv") return;
      this.autoDeal = !!msg.on;
      this.broadcast();
      if (this.autoDeal && this.table.phase === "showdown") this.scheduleNext();
      return;
    }
    if (t === "settings") {
      if (!c.isHost && this.mode === "tv") return;
      if (typeof msg.startingStack === "number" && (STACK_PRESETS as readonly number[]).includes(msg.startingStack)) {
        this.clearTimers();
        { const keep = this.aoaLinkedWealth(); this.table.resetAllStacks(msg.startingStack); this.aoaKeepLinked(keep); }
      }
      if (typeof msg.emojiOn === "boolean") this.emojiOn = msg.emojiOn;
      if (msg.emojiMax === 1 || msg.emojiMax === 2) this.emojiMax = msg.emojiMax;
      if (typeof msg.minStick === "number" && [14, 15, 16].includes(msg.minStick)) {
        this.table.rules.minStick = msg.minStick;
      }
      if (typeof msg.allowSplit === "boolean") this.table.rules.allowSplit = msg.allowSplit;
      if (typeof msg.allowBuyFifthCard === "boolean") this.table.rules.allowBuyFifthCard = msg.allowBuyFifthCard;
      if (typeof msg.rotateBanker === "boolean") this.table.rules.rotateBanker = msg.rotateBanker;
      if (Number.isInteger(msg.shotClockSec) && (msg.shotClockSec as number) >= 0 && (msg.shotClockSec as number) <= 120) { this.shotClockSec = msg.shotClockSec as number; this.afkKey = ""; }
      this.broadcast();
      this.scheduleAfk();
      return;
    }
    if ((t === "stake" || t === "act") && c.playerId) { this.missedTurns.delete(c.playerId); }
    if (t === "bumDealVote") { this.bumDealVote(c, seat); return; }
    if (t === "sitIn" && c.playerId) { this.sittingOut.delete(c.playerId); this.missedTurns.delete(c.playerId); this.broadcast(); this.scheduleNext(); return; }
    if (t === "stake" && seat >= 0) {
      const r = this.table.placeStake(seat, Number(msg.amount || 0));
      if (!r.ok) {
        send(c, { t: "error", error: r.error || "Invalid stake" });
        return;
      }
      this.broadcast();
      if (this.table.phase === "showdown") { this.maybeShowdownQuip(); this.pubShowdownBanter(); this.flushPendingPub(); }
      this.scheduleNext();
      return;
    }
    if (t === "act" && seat >= 0) {
      const action = String(msg.action || "") as ActionType;
      const r = this.table.act(seat, action, typeof msg.amount === "number" ? msg.amount : undefined);
      if (!r.ok) {
        send(c, { t: "error", error: r.error || "Invalid action" });
        return;
      }
      this.broadcast();
      if (this.table.phase === "showdown") { this.maybeShowdownQuip(); this.pubShowdownBanter(); this.flushPendingPub(); }
      this.scheduleNext();
      return;
    }
    if (t === "rebuy" && seat >= 0 && c.aoa) {
      // Shared wallet: no free minted rebuy. Bring over chips earned elsewhere, if any.
      const link = c.aoa;
      void aoaTopup(link).then((add) => {
        const p = this.table.seats[seat];
        if (add > 0 && p) { p.stack += add; p.busted = false; }
        else send(c, { t: "error", error: "Fresh fun chips are on their way." });
        this.broadcast();
        if (add > 0 && this.table.phase === "waiting" && this.table.canStartRound()) this.startRound();
      });
      return;
    }
    if (t === "rebuy" && seat >= 0) {
      if (this.table.rebuy(seat)) {
        this.broadcast();
        if (this.table.phase === "waiting" && this.table.canStartRound()) this.startRound();
      }
      return;
    }
    if (t === "setBlind" && seat >= 0 && c.playerId) {
      // OLL-354: share this player's Go Blind / Peek state with everyone at the table.
      const on = !!msg.on && this.table.phase !== "showdown" && this.table.phase !== "waiting";
      if (on) this.blindIds.add(c.playerId); else this.blindIds.delete(c.playerId);
      this.broadcast();
      return;
    }
    if (t === "avatar" && seat >= 0) {
      if (!validAvatar(msg.avatar)) {
        send(c, { t: "error", error: "Invalid profile picture (must be <= 60KB)" });
        return;
      }
      const p = this.table.seats[seat];
      if (p) {
        p.avatar = msg.avatar || undefined;
        this.broadcast();
      }
      return;
    }
    if (t === "emoji" && seat >= 0) {
      if (!this.emojiOn) return;
      const emoji = String(msg.emoji || "");
      if (!EMOJI_ALLOWED.has(emoji)) return;
      const now = Date.now();
      const prev = this.emojiLast.get(seat) || 0;
      if (now - prev < EMOJI_COOLDOWN_MS) return;
      this.emojiLast.set(seat, now);
      this.broadcastAll({
        t: "emoji",
        id: randomUUID(),
        seat,
        name: this.table.seats[seat]?.name || "Player",
        emoji,
        max: this.emojiMax,
        ttl: EMOJI_TTL_MS,
      });
      return;
    }
    if (t === "chat") {
      const text = String(msg.text || "").trim().slice(0, 140);
      if (!text) return;
      this.broadcastAll({ t: "chat", from: c.name || "Host", text, at: Date.now() });
      return;
    }
  }

  leave(c: Client) {
    if (this.mode === "solo") aoaSetPaused(this, false); // AOA SOLO PAUSE: leaving while paused lets the table carry on
    this.clients.delete(c);
    if (c.role === "player" && c.playerId) {
      const s = this.seatOf(c.playerId);
      this.sittingOut.delete(c.playerId); this.missedTurns.delete(c.playerId); this.bumVotes.delete(c.playerId);
      if (c.aoa && s >= 0) {
        // Shared wallet: a refresh / disconnect never loses the stake riding in an unfinished round — give it back.
        const p = this.table.seats[s];
        if (p) for (const h of p.hands) if (h.stake > 0 && !h.settled) { p.stack += h.stake; h.stake = 0; }
        void aoaClose(c.aoa, p ? p.stack : 0);
        this.lateJoin.delete(c.playerId);
        this.table.removeSeat(s);
      }
      else if (s >= 0 && this.lateJoin.has(c.playerId) && this.midRound()) this.pendingLeaving.set(c.playerId, s); // waiting friend: tidy at next deal
      else if (s >= 0) this.table.removeSeat(s);
      this.broadcast();
      this.scheduleNext();
    }
    if (this.clients.size === 0) {
      // Connection resilience (item 9, JS47): keep an empty TV room for 10 minutes so the TV can reconnect to it.
      if (this.mode === "tv") {
        setTimeout(() => { if (this.clients.size === 0) { this.clearTimers(); rooms.delete(this.code); } }, 10 * 60 * 1000).unref();
        return;
      }
      this.clearTimers();
      rooms.delete(this.code);
    }
  }
}

export function roomCount() {
  return rooms.size;
}

export function attach(ws: WebSocket) {
  const client: Client = { ws, playerId: null, role: "spectator", name: "Guest", room: null, isHost: false };
  ws.on("message", async (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg && msg.t === "ping") { if (client.ws.readyState === 1) client.ws.send(JSON.stringify({ t: "pong", at: Date.now() })); return; }
    if (!client.room) {
      if (msg.t !== "hello") return;
      const mode = String(msg.mode || "solo");
      let name = cleanName(msg.name, "Player");
      client.aoa = aoaLinkFrom(msg, "pontoon");
      if (client.aoa && mode !== "tv") {
        const chips = await aoaOpen(client.aoa);
        if (chips === null) client.aoa = null; else client.aoa.seat = chips;
        if (client.room) return;
      }
      if (mode === "solo") {
        const room = new Room(newCode(), "solo");
        rooms.set(room.code, room);
        client.room = room;
        client.isHost = true;
        room.clients.add(client);
        room.addHuman(client, /^(you|mate|player|guest)( \d+)?$/i.test(name) ? "Player 1" : name); // OLL-352: never seat the host as "You" (friends would see another player labelled "You")
        if (msg.pubBots) room.addPubBots(room.pubCap); else room.fillBots(4);
        room.startRound();
        return;
      }
      if (mode === "tv") {
        // Connection resilience + ?room= (items 9/7, JS47): a TV that reconnects, or opens /tv?room=CODE, goes back to that same room.
        const wantTv = String(msg.room || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
        const back = wantTv ? rooms.get(wantTv) : undefined;
        if (wantTv && !back && msg.watch === true) {
          send(client, { t: "error", fatal: true, error: "Room " + wantTv + " not found. It may have closed." });
          return;
        }
        if (back) {
          client.room = back;
          client.role = "tv";
          client.name = "TV Host";
          back.clients.add(client);
          back.broadcast();
          return;
        }
        const room = new Room(newCode(), "tv");
        rooms.set(room.code, room);
        client.room = room;
        client.role = "tv";
        room.fillBots(4);
        client.name = "TV Host";
        client.isHost = true;
        room.clients.add(client);
        room.broadcast();
        return;
      }
      if (mode === "hand") {
        const code = String(msg.room || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
        const room = rooms.get(code);
        if (room && /^(you|mate|player|guest)( \d+)?$/i.test(name)) { // invited friend with no nickname: friendly guest name
          const taken = new Set(room.table.seats.filter((p) => p).map((p) => p!.name));
          let n = 2; while (taken.has("Mate " + n)) n++;
          name = "Mate " + n;
        }
        if (!room) {
          send(client, { t: "error", fatal: true, error: "Room " + code + " not found. Scan the TV QR again!" });
          return;
        }
        const humansBefore = room.humans();
        const wasMid = room.midRound();
        client.room = room;
        room.clients.add(client);
        const seat = room.addHuman(client, name);
        if (seat < 0) {
          send(client, { t: "error", fatal: true, error: "Table is full (6/6 seats)." });
          room.clients.delete(client);
          client.room = null;
          return;
        }
        // OLL-352: invited friend lands mid-round
        if (wasMid && humansBefore === 1) room.freshRestartForFriend(name); // 1 human + House Players -> fresh round, friend dealt in
        else if (wasMid && humansBefore >= 2 && client.playerId) { room.lateJoin.add(client.playerId); room.broadcast(); } // 2+ humans -> 😠 waits for next round
        else {
          room.broadcast();
          if (room.table.phase === "showdown" || room.table.phase === "waiting") room.scheduleNext();
        }
        return;
      }
      return;
    }
    client.room.handle(client, msg);
  });
  ws.on("close", () => {
    if (client.room) client.room.leave(client);
    else if (client.aoa) void aoaClose(client.aoa, client.aoa.seat || 0); // left before being seated
  });
}

// AOA TABLE WALLET: keep-alive + bring chips earned elsewhere onto quiet seats between rounds.
setInterval(() => {
  for (const room of rooms.values()) {
    for (const c of room.clients) {
      if (!c.aoa || !c.playerId) continue;
      void aoaBeat(c.aoa);
      const s = room.seatOf(c.playerId);
      const p = s >= 0 ? room.table.seats[s] : null;
      if (p && p.stack <= 0 && (room.table.phase === "waiting" || room.table.phase === "showdown")) {
        void aoaTopup(c.aoa).then((add) => { if (add > 0 && p.stack <= 0) { p.stack += add; p.busted = false; room.broadcast(); if (room.table.canStartRound()) room.startRound(); } });
      }
    }
  }
}, AOA_TABLE_BEAT_MS).unref();
void AOA_TABLE_SYNC_MS;

// PLAYERS & TRAFFIC (JS47): light anonymous room snapshot; counts only, no names or wallet ids.
const pmSeen = new Map<string, any>();
export function aoaTrafficSnapshot() {
  return [...rooms.values()].map((room: any) => {
    const k = pmSeen.get(room.code) || { finished: 0, st: "" };
    const ph = room.table.phase;
    if (ph === "showdown" && k.st !== "showdown") k.finished++;
    k.st = ph; pmSeen.set(room.code, k);
    const humans = room.table.seats.filter((p: any) => p && !p.isBot).length;
    const tvs = [...room.clients].filter((c: any) => c.role === "tv").length;
    return { code: room.code, players: humans, tvs, started: room.table.roundNo || 0, finished: Math.max(0, (room.table.roundNo || 0) - (ph === "showdown" || ph === "waiting" ? 0 : 1)), state: ph };
  });
}
// Hello TV (JS47): codes of rooms currently open.
export function roomCodes() { return [...rooms.keys()].map(String); }
