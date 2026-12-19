// Acid Pontoon — rooms, sockets, bot scheduling, emoji pop-ups & profile pics. FREE PLAY-MONEY ONLY.
import type { WebSocket } from "ws";
import { randomInt, randomUUID } from "node:crypto";
import { PontoonTable, newPlayer, MAX_SEATS, STACK_PRESETS, ActionType } from "./pontoon/engine.js";
import { HIGH_ROLLERS, decideBotStake, decideBotAction, pickBankerQuip } from "./pontoon/bots.js";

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
      emojiOn: this.emojiOn,
      emojiMax: this.emojiMax,
    };
  }

  broadcast() {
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
      send(c, { t: "state", room: { ...info, waitingNextRound: waitingMe }, state });
    }
  }

  broadcastAll(msg: unknown) {
    for (const c of this.clients) send(c, msg);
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
    this.table.seatPlayer(newPlayer(id, name, seat, this.table.startingStack, false));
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
    if (this.botTimer) { clearTimeout(this.botTimer); this.botTimer = null; }
    if (this.dealTimer) { clearTimeout(this.dealTimer); this.dealTimer = null; }

    if (this.table.phase === "staking") {
      const botToStake = this.table.seats.findIndex(
        (p) => p && p.isBot && p.seat !== this.table.bankerSeat && p.hands.length > 0 && !p.staked,
      );
      if (botToStake >= 0) {
        this.botTimer = setTimeout(() => {
          const amt = decideBotStake(this.table, botToStake);
          if (amt > 0) this.table.placeStake(botToStake, amt);
          this.broadcast();
          if (this.table.phase === "showdown") this.maybeShowdownQuip();
          this.scheduleNext();
        }, Math.min(BOT_DELAY, 350));
      }
      return;
    }

    if (this.table.phase === "player_turns") {
      const actSeat = this.table.actingSeat;
      const actor = actSeat >= 0 ? this.table.seats[actSeat] : null;
      if (actor?.isBot) {
        this.botTimer = setTimeout(() => {
          const mv = decideBotAction(this.table, actSeat);
          if (mv) this.table.act(actSeat, mv.action, mv.amount);
          this.broadcast();
          if (this.table.phase === "showdown") this.maybeShowdownQuip();
          this.scheduleNext();
        }, BOT_DELAY);
      }
      return;
    }

    if (this.table.phase === "showdown") {
      this.maybeShowdownQuip();
      if (this.autoDeal && this.table.canStartRound()) {
        this.dealTimer = setTimeout(() => this.startRound(), DEAL_DELAY);
      }
    }
  }

  handle(c: Client, msg: Record<string, unknown>) {
    const t = String(msg.t || "");
    const seat = c.role === "player" ? this.seatOf(c.playerId) : -1;

    if (t === "start") {
      if (!c.isHost && this.mode === "tv") return;
      this.startRound();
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
      this.table.resetAllStacks(this.table.startingStack);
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
        this.table.resetAllStacks(msg.startingStack);
      }
      if (typeof msg.emojiOn === "boolean") this.emojiOn = msg.emojiOn;
      if (msg.emojiMax === 1 || msg.emojiMax === 2) this.emojiMax = msg.emojiMax;
      if (typeof msg.minStick === "number" && [14, 15, 16].includes(msg.minStick)) {
        this.table.rules.minStick = msg.minStick;
      }
      if (typeof msg.allowSplit === "boolean") this.table.rules.allowSplit = msg.allowSplit;
      if (typeof msg.allowBuyFifthCard === "boolean") this.table.rules.allowBuyFifthCard = msg.allowBuyFifthCard;
      if (typeof msg.rotateBanker === "boolean") this.table.rules.rotateBanker = msg.rotateBanker;
      this.broadcast();
      return;
    }
    if (t === "stake" && seat >= 0) {
      const r = this.table.placeStake(seat, Number(msg.amount || 0));
      if (!r.ok) {
        send(c, { t: "error", error: r.error || "Invalid stake" });
        return;
      }
      this.broadcast();
      if (this.table.phase === "showdown") this.maybeShowdownQuip();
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
      if (this.table.phase === "showdown") this.maybeShowdownQuip();
      this.scheduleNext();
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
    this.clients.delete(c);
    if (c.role === "player" && c.playerId) {
      const s = this.seatOf(c.playerId);
      if (s >= 0 && this.lateJoin.has(c.playerId) && this.midRound()) this.pendingLeaving.set(c.playerId, s); // waiting friend: tidy at next deal
      else if (s >= 0) this.table.removeSeat(s);
      this.broadcast();
      this.scheduleNext();
    }
    if (this.clients.size === 0) {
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
  ws.on("message", (raw) => {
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
      if (mode === "solo") {
        const room = new Room(newCode(), "solo");
        rooms.set(room.code, room);
        client.room = room;
        client.isHost = true;
        room.clients.add(client);
        room.addHuman(client, /^(you|mate|player|guest)( \d+)?$/i.test(name) ? "Player 1" : name); // OLL-352: never seat the host as "You" (friends would see another player labelled "You")
        room.fillBots(4);
        room.startRound();
        return;
      }
      if (mode === "tv") {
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
  });
}
