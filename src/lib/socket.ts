import { useCallback, useEffect, useRef, useState } from "react";
import type { BanterItem, ChatItem, RoomInfo, SeatEmoji, TableState } from "./types";
import { sfx } from "../audio/sfx";
import { aoa } from "../audio/aoa";
import { voiceSprinkle } from "../audio/voiceSprinkle";

export type Hello =
  | { mode: "solo"; name: string }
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
        ws.send(JSON.stringify({ t: "hello", ...hello }));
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
          setRoom(m.room);
          try { diffSounds(before, m.state); } catch (e) { console.warn("sound cue skipped", e); }
          try { sprinkleOnState(before, m.state); } catch { /* voice sprinkle is optional */ }
        } else if (m.t === "chat") {
          setChat((c) => [...c.slice(-40), { from: m.from, text: m.text, at: m.at }]);
        } else if (m.t === "banter") {
          addBanter({ botKey: m.botKey || "oldbo", name: m.name || "Banker", avatar: m.avatar || "🕶️", text: m.text, kind: m.kind });
          // Light voice sprinkle: banker quips on big moments only (not every deal), ~45% of the time.
          if (m.kind && m.kind !== "deal") voiceSprinkle.sprinkle({ isMuted: () => !sfx.s.sfxOn || sfx.s.volume <= 0.001, getVolume: () => sfx.s.volume, prefer: m.botKey, chance: 0.45 });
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

  return { state, room, chat, banter, emojis, error, fatal, connected, send };
}

const winStreaks = new Map<string, number>();

function showHotStreak(name: string, count: number) {
  if (typeof document === "undefined") return;
  let el = document.getElementById("aoa-hot-streak");
  if (!el) {
    el = document.createElement("div");
    el.id = "aoa-hot-streak";
    el.setAttribute("data-testid", "hot-streak-badge");
    el.style.cssText = "position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:10080;background:linear-gradient(135deg,#ff7a18,#ffd54f);color:#1a1004;font:800 14px/1.1 system-ui,sans-serif;padding:7px 14px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.45);border:2px solid #fff3c4;pointer-events:none;transition:opacity .3s";
    document.body.appendChild(el);
  }
  el.textContent = `🔥 Hot Streak! ${name} ×${count}`;
  el.style.opacity = "1";
  clearTimeout((el as any)._t);
  (el as any)._t = setTimeout(() => { if (el) el.style.opacity = "0"; }, 2600);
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
      sfx.fanfare();
      aoa.playJackpot(); // Pontoon / 5-Card Trick / big win: bell + siren whoop + till ka-ching + coin trough
    } else if (winners.length) {
      sfx.win();
      aoa.playCashDrawer(); // vintage pub till "ka-ching!" on every regular win
      aoa.playCoinClink(3);
    } else {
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
