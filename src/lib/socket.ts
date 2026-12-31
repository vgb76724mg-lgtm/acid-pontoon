import { useCallback, useEffect, useRef, useState } from "react";
import type { BanterItem, ChatItem, PubBanterItem, RoomInfo, SeatEmoji, TableState } from "./types";
import { sfx } from "../audio/sfx";
import { parodyVoices } from "../additions/parodyVoices";
import { aoa } from "../audio/aoa";
import { voiceSprinkle } from "../audio/voiceSprinkle";

// ---- Shared bells / horns / whistles / crowd snippets + favourite original Perp Boy tune loop (26 Dec 2026, JS47) ----
// Gentle background level, follows this game's sound + volume (and the music toggle for the tune loop), spaced by cooldowns.
type AoaSfxApi = { configure(o: { level: () => number }): void; play(n: string, o?: Record<string, unknown>): boolean; playPair(a: string, b: string, o?: Record<string, unknown>): boolean; playAlternate(k: string, a: string, b: string, o?: Record<string, unknown>): boolean; bedStart(o?: { gain?: number }): void; bedStop(): void };
const aoaSfx = (): AoaSfxApi | null => (typeof window !== "undefined" ? ((window as unknown as { AoaSfx?: AoaSfxApi }).AoaSfx ?? null) : null);
const aoaLevel = () => (sfx.s.sfxOn ? sfx.s.volume : 0);
const aoaMusicLevel = () => (sfx.s.sfxOn && sfx.s.musicOn ? sfx.s.volume : 0);
let aoaBedOn = false;
// Interval-only music (Gavin, 27 Dec 2026): background tunes only before the first deal and between hands
// (waiting / showdown). Silent while a hand is being played. Other layers (studio ragtime, saloon/lounge loop,
// fairground bed) read window.__aoaMusicInterval and listen for "aoa-music-interval".
function aoaSetMusicInterval(phase: string | undefined) {
  if (typeof window === "undefined") return;
  const interval = !phase || phase === "waiting" || phase === "showdown";
  const w = window as unknown as { __aoaMusicInterval?: boolean };
  if (w.__aoaMusicInterval === interval) return;
  w.__aoaMusicInterval = interval;
  try { window.dispatchEvent(new Event("aoa-music-interval")); } catch { /* */ }
  aoaSyncBed();
}
function aoaSyncBed() {
  const a = aoaSfx(); if (!a) return;
  try {
    a.configure({ level: aoaMusicLevel });
    // Dropped (Gavin, 27 Dec 2026): the Perp Boy tune bed is removed from this game entirely — never started.
    void aoaBedOn;
    try { a.bedStop(); } catch { /* */ }
  } catch { /* never break the table */ }
}
function aoaStinger(fn: (a: AoaSfxApi) => void) {
  const a = aoaSfx(); if (!a) return;
  try { a.configure({ level: aoaLevel }); fn(a); } catch { /* never break the table */ }
  aoaSyncBed();
}
if (typeof window !== "undefined") {
  try { sfx.subscribe(() => aoaSyncBed()); } catch { /* */ }
  const kick = () => aoaSyncBed();
  window.addEventListener("pointerdown", kick, { passive: true });
  window.addEventListener("touchend", kick, { passive: true });
  window.addEventListener("keydown", kick);
}


// TV resume (items 9/7, JS47): remember this TV's room so a reconnect returns to it; /tv?room=CODE opens that room.
function tvResume(): { room?: string; watch?: boolean } {
  try {
    const q = (new URLSearchParams(location.search).get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    if (q) return { room: q, watch: true };
    const saved = sessionStorage.getItem("ap_tv_room") || "";
    return saved ? { room: saved } : {};
  } catch { return {}; }
}
function tvRemember(code: string) {
  try { if (location.pathname === "/tv" && code) sessionStorage.setItem("ap_tv_room", code); } catch { /* */ }
}

export type Hello =
  | { mode: "solo"; name: string; pubBots?: boolean }
  | { mode: "tv" }
  | { mode: "hand"; room: string; name: string };

const NAME_KEY = "ap_name_v1";
export function savedName() {
  try { return localStorage.getItem(NAME_KEY) || ""; } catch { return ""; }
}
export function saveName(n: string) {
  try { localStorage.setItem(NAME_KEY, n); } catch { /* */ }
}

export function usePontoon(hello: Hello | null) {
  const [state, setState] = useState<TableState | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [banter, setBanter] = useState<BanterItem[]>([]);
  const [pubBanter, setPubBanter] = useState<Record<number, PubBanterItem>>({});
  const [emojis, setEmojis] = useState<Record<number, SeatEmoji[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const prevRef = useRef<TableState | null>(null);
  const fatalRef = useRef(false);
  const lastRx = useRef(Date.now());

  useEffect(() => {
    if (!hello) return;
    let closed = false;
    let retry = 0;

    const addBanter = (b: Omit<BanterItem, "id">) => {
      const id = Math.random().toString(36).slice(2);
      setBanter((prev) => [...prev.slice(-3), { ...b, id }]);
      window.setTimeout(() => setBanter((prev) => prev.filter((x) => x.id !== id)), 4800);
    };

    const connect = () => {
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(proto + "//" + location.host + "/ws/pontoon");
      wsRef.current = ws;
      ws.onopen = () => {
        lastRx.current = Date.now();
        setConnected(true);
        ws.send(JSON.stringify({ t: "hello", ...hello, ...(hello.mode === "tv" ? tvResume() : {}) }));
      };
      ws.onmessage = (ev) => {
        lastRx.current = Date.now();
        let m: any;
        try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === "pong") {
          /* keepalive reply */
        } else if (m.t === "state") {
          // Apply the table state FIRST so a sound glitch can never freeze the game on screen.
          const before = prevRef.current;
          prevRef.current = m.state;
          setState(m.state);
          setRoom(m.room); if (m.room && m.room.code) tvRemember(m.room.code);
          if (m.state && (m.state.phase === "showdown" || m.state.phase === "waiting")) setPubBanter({});
          try { diffSounds(before, m.state); } catch (e) { console.warn("sound cue skipped", e); }
          try { sprinkleOnState(before, m.state); } catch { /* voice sprinkle is optional */ }
          try { parodyVoices.onState(m.state); } catch { /* additions layer never breaks the table */ }
          try { aoaSetMusicInterval(m.state && m.state.phase); } catch { /* music gate never breaks the table */ }
        } else if (m.t === "chat") {
          setChat((c) => [...c.slice(-40), { from: m.from, text: m.text, at: m.at }]);
        } else if (m.t === "banter") {
          addBanter({ botKey: m.botKey || "oldbo", name: m.name || "Banker", avatar: m.avatar || "🕶️", text: m.text, kind: m.kind });
          // Light voice sprinkle: banker quips on big moments only (not every deal), ~45% of the time.
          if (m.kind && m.kind !== "deal") voiceSprinkle.sprinkle({ isMuted: () => !sfx.s.sfxOn || sfx.s.volume <= 0.001, getVolume: () => sfx.s.volume, prefer: m.botKey, chance: 0.45 });
        } else if (m.t === "pubBanter") {
          const item: PubBanterItem = { id: Math.random().toString(36).slice(2), seat: Number(m.seat), botKey: String(m.botKey || ""), name: String(m.name || ""), text: String(m.text || "") };
          if (item.seat >= 0 && item.text) {
            setPubBanter((prev) => ({ ...prev, [item.seat]: item }));
            const hold = Math.max(2000, Math.min(3000, Number(m.holdMs || 2600)));
            window.setTimeout(() => setPubBanter((prev) => {
              if (prev[item.seat]?.id !== item.id) return prev;
              const next = { ...prev }; delete next[item.seat]; return next;
            }), hold);
          }
        } else if (m.t === "emoji") {
          const item: SeatEmoji = { id: m.id || Math.random().toString(36).slice(2), seat: m.seat, name: m.name || "", emoji: m.emoji };
          const max = m.max === 1 ? 1 : 2;
          const ttl = Number(m.ttl || 4000);
          setEmojis((prev) => {
            const list = [...(prev[item.seat] || []), item].slice(-max);
            return { ...prev, [item.seat]: list };
          });
          sfx.pop();
          window.setTimeout(() => {
            setEmojis((prev) => {
              const list = (prev[item.seat] || []).filter((x) => x.id !== item.id);
              return { ...prev, [item.seat]: list };
            });
          }, ttl);
        } else if (m.t === "error") {
          if (m.fatal) { fatalRef.current = true; setFatal(m.error); }
          else { setError(m.error); window.setTimeout(() => setError(null), 3000); }
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (!closed && !fatalRef.current) retry = window.setTimeout(connect, 1500);
      };
    };

    connect();
    // Keepalive: ping every 5s; if nothing arrives for 14s the link is dead -> close so onclose reconnects.
    const beat = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== 1) return;
      if (Date.now() - lastRx.current > 14000) { try { ws.close(); } catch { /* ignore */ } return; }
      try { ws.send(JSON.stringify({ t: "ping" })); } catch { /* ignore */ }
    }, 5000);
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== 1) return;
      if (Date.now() - lastRx.current > 8000) { try { ws.close(); } catch { /* ignore */ } }
      else { try { ws.send(JSON.stringify({ t: "ping" })); } catch { /* ignore */ } }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(beat);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hello && JSON.stringify(hello)]);

  const send = useCallback((m: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(m));
  }, []);

  return { state, room, chat, banter, pubBanter, emojis, error, fatal, connected, send };
}

const winStreaks = new Map<string, number>();

function showHotStreak(name: string, count: number) {
  if (typeof document === "undefined") return;
  let el = document.getElementById("aoa-hot-streak");
  if (!el) {
    el = document.createElement("div");
    el.id = "aoa-hot-streak";
    el.setAttribute("data-testid", "hot-streak-badge");
    el.style.cssText = "white-space:nowrap;position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:10080;background:linear-gradient(135deg,#ff7a18,#ffd54f);color:#1a1004;font:800 14px/1.1 system-ui,sans-serif;padding:7px 14px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.45);border:2px solid #fff3c4;pointer-events:none;transition:opacity .3s";
    document.body.appendChild(el);
  }
  el.textContent = `🔥 Hot Streak! ${name} ×${count}`;
  el.style.opacity = "1";
  placeHotStreak(el); // fault fix 24 Dec 2026: keep it off the Banker's cards
  clearTimeout((el as any)._t);
  (el as any)._t = setTimeout(() => { if (el) el.style.opacity = "0"; }, 2600);
  // The bottom dock can grow just after the result (result strip / feedback), which shrinks the table and
  // moves the seats up under the badge. Keep re-placing it while it is showing.
  const badge = el;
  clearInterval((badge as any)._iv);
  const until = Date.now() + 2700;
  (badge as any)._iv = setInterval(() => {
    if (Date.now() > until || badge.style.opacity === "0") { clearInterval((badge as any)._iv); return; }
    placeHotStreak(badge);
  }, 150);
}

/** Fault fix 24 Dec 2026 (JS47): on phones the badge sat at top:60px, straight over the Banker's cards.
 *  Slide it to the spot on the table that covers the least (cards, name plates, totals, tags, ribbons). */
function placeHotStreak(el: HTMLElement) {
  el.style.top = "60px"; el.style.bottom = ""; el.style.left = "50%";
  if (window.innerWidth > 600) return;
  const tw = document.querySelector<HTMLElement>('[data-testid="pontoon-table"].tall');
  if (!tw) return;
  const hr = el.getBoundingClientRect();
  const h = hr.height || 30, w = hr.width || 190;
  type Box = { l: number; t: number; r: number; b: number; wt: number };
  const boxes: Box[] = [];
  const add = (rc: DOMRect, wt: number) => { if (rc.width && rc.height) boxes.push({ l: rc.left, t: rc.top, r: rc.right, b: rc.bottom, wt }); };
  const sels: [string, number][] = [
    [".pcard", 3], [".plate", 3], [".banker-box", 3], [".shop-landlord", 2], [".hand-mini-total", 2], [".total-pill", 2],
    [".act-tag", 2], [".bet-pill", 2], [".friend-nudge", 1], [".go-blind-pill", 1], [".emoji-fab", 1], [".shop-landlord-bubble", 2],
    [".stake-pill", 2], [".you-meta", 2], [".chip-stack", 1],
  ];
  for (const [sel, wt] of sels) document.querySelectorAll<HTMLElement>(sel).forEach((e) => add(e.getBoundingClientRect(), wt));
  // WINNER ribbons are ::before pseudo-elements: estimate their box from the computed offsets.
  document.querySelectorAll<HTMLElement>(".seat.winner, .banker-box.winner").forEach((seat) => {
    const cs = getComputedStyle(seat, "::before");
    if (!cs.content || cs.content === "none") return;
    const sr = seat.getBoundingClientRect();
    const top = parseFloat(cs.top), bottom = parseFloat(cs.bottom);
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font-size:" + cs.fontSize + ";font-weight:900;padding:" + cs.padding + ";border:" + cs.borderTopWidth + " solid";
    probe.textContent = (seat.getAttribute("data-win-pill") || cs.content.replace(/^"|"$/g, "") || "WINNER").replace(/^\uD83C\uDFC6\s*/, "");
    seat.appendChild(probe);
    const pw = probe.getBoundingClientRect().width + 6, ph = probe.getBoundingClientRect().height + 4;
    probe.remove();
    let t: number;
    if (!isNaN(top)) t = sr.top + top; else if (!isNaN(bottom)) t = sr.bottom - bottom - ph; else return;
    let l: number;
    const cl = parseFloat(cs.left), cr = parseFloat(cs.right);
    if (cs.transform === "none" && !isNaN(cl) && cs.left !== "auto" && (cs.right === "auto" || isNaN(cr) || cl < sr.width / 2)) l = sr.left + cl;
    else if (cs.transform === "none" && cs.right !== "auto" && !isNaN(cr)) l = sr.right - cr - pw;
    else l = sr.left + (isNaN(cl) ? sr.width / 2 - pw / 2 : cl);
    boxes.push({ l, t, r: l + pw, b: t + ph, wt: 3 });
  });
  const banker = document.querySelector<HTMLElement>('[data-testid="banker-area"]');
  const minTop = banker ? banker.getBoundingClientRect().bottom + 4 : tw.getBoundingClientRect().top;
  const maxBottom = tw.getBoundingClientRect().bottom - 2;
  const cx = window.innerWidth / 2;
  let bestT = minTop, bestL = cx - w / 2, bestScore = Infinity;
  for (let t = minTop; t + h <= maxBottom; t += 2) {
    for (let l = 4; l + w <= window.innerWidth - 4; l += 3) {
      const right = l + w;
      let score = 0;
      for (const bx of boxes) {
        const ox = Math.min(right, bx.r) - Math.max(l, bx.l);
        const oy = Math.min(t + h, bx.b) - Math.max(t, bx.t);
        if (ox > 0 && oy > 0) score += ox * oy * bx.wt;
      }
      // gentle preference for the middle of the felt, centred, when equally clear
      score += Math.abs(t + h / 2 - (minTop + maxBottom) / 2) * 0.05 + Math.abs(l + w / 2 - cx) * 0.3;
      if (score < bestScore - 0.01) { bestScore = score; bestT = t; bestL = l; }
    }
  }
  el.style.top = Math.round(bestT) + "px";
  el.style.left = Math.round(bestL + w / 2) + "px";
  // el.dataset.dbg = JSON.stringify({ h, w, n: boxes.length, bestScore, minTop, maxBottom, cards: boxes.filter(b=>b.wt===3).map(b=>[b.l,b.t,b.r,b.b].map(Math.round)) });
}

function countSeatCards(s: TableState): number {
  let n = 0;
  for (const seat of s.seats) {
    if (!seat) continue;
    for (const h of seat.hands) n += h.cards.length;
  }
  return n;
}

function countBankerVisible(s: TableState): number {
  return s.banker.cards.length + s.banker.cards.filter((c) => c.faceUp).length;
}

function diffSounds(a: TableState | null, b: TableState) {
  if (!a || a.roundNo !== b.roundNo) {
    if (a && a.roundNo !== b.roundNo) aoa.playRoundSweep();
    if (!a || b.phase === "staking") aoa.playTokenDrop();
    if (b.phase === "staking" || b.phase === "player_turns") {
      sfx.deal(Math.max(2, Math.min(6, b.seats.filter(Boolean).length) + 1));
    }
    return;
  }
  if (a.phase === "staking" && b.phase === "player_turns") {
    sfx.deal(Math.max(2, Math.min(6, b.seats.filter(Boolean).length) + 1));
  } else {
    // Crisp card flick on every Twist / Buy / Split card dealt or Banker card draw/reveal
    const prevCards = countSeatCards(a), nextCards = countSeatCards(b);
    const prevBanker = countBankerVisible(a), nextBanker = countBankerVisible(b);
    if (nextCards > prevCards) {
      const added = nextCards - prevCards;
      if (added === 1) sfx.flick();
      else sfx.deal(Math.min(4, added));
    } else if (nextBanker > prevBanker) {
      sfx.flick();
    }
  }
  if (b.phase === "showdown" && a.phase !== "showdown") {
    const winners = b.summary?.winners || [];
    const winnerNames = new Set(winners.map((w) => w.name));
    for (const seat of b.seats) {
      if (!seat) continue;
      if (winnerNames.has(seat.name)) {
        const next = (winStreaks.get(seat.name) || 0) + 1;
        winStreaks.set(seat.name, next);
        if (next >= 2) showHotStreak(seat.name, next);
      } else {
        winStreaks.set(seat.name, 0);
      }
    }
    const bigWin =
      b.summary?.banner === "PONTOON!" ||
      b.summary?.banner === "FIVE CARD TRICK!" ||
      b.summary?.banner === "BANKER BUST!" ||
      winners.some((w) => w.amount >= 500);
    if (bigWin && winners.length) {
      aoaStinger((a) => a.playPair("bellWin", "football", { gain: 0.32, gain2: 0.28 })); // Five Card Trick / Pontoon / big win
      sfx.fanfare();
      aoa.playJackpot(); // Pontoon / 5-Card Trick / big win: bell + siren whoop + till ka-ching + coin trough
    } else if (winners.length) {
      aoaStinger((a) => a.playAlternate("ptWin", "tennis", "bell", { gain: 0.28 })); // normal win
      sfx.win();
      aoa.playCashDrawer(); // vintage pub till "ka-ching!" on every regular win
      aoa.playCoinClink(3);
    } else {
      aoaStinger((a) => a.playAlternate("ptBust", "wah", "slideDown", { gain: 0.24, category: "bust", cooldown: 9000 })); // bust / loss, occasional
      sfx.bust();
    }
  }
  if ((b.legal && !a.legal) || (b.stakeLimits && !a.stakeLimits)) sfx.yourTurn();
}

/** OLL-340 light voice sprinkle on big showdown moments: Pontoon / Five Card Trick / Banker Bust, or your own bust. */
function sprinkleOnState(a: TableState | null, b: TableState) {
  if (!a || b.phase !== "showdown" || a.phase === "showdown" || a.roundNo !== b.roundNo) return;
  const banner = b.summary?.banner || null;
  const me = b.youSeat >= 0 ? b.seats[b.youSeat] : null;
  const myBust = !!me && me.hands.some((h) => h.status === "bust" || h.outcome === "bust");
  const bankerKey = b.seats[b.bankerSeat]?.botKey || b.banker?.botKey;
  if (banner === "PONTOON!" || banner === "FIVE CARD TRICK!" || banner === "BANKER BUST!") {
    voiceSprinkle.sprinkle({ isMuted: () => !sfx.s.sfxOn || sfx.s.volume <= 0.001, getVolume: () => sfx.s.volume, prefer: bankerKey });
  } else if (myBust || banner === "BANKER PONTOON!") {
    // Karen's "FASCIST!" fits a bust nicely; fall back to whoever is about.
    voiceSprinkle.sprinkle({ isMuted: () => !sfx.s.sfxOn || sfx.s.volume <= 0.001, getVolume: () => sfx.s.volume, prefer: "karen", chance: 0.7 });
  }
}
