import { useCallback, useEffect, useRef, useState } from "react";
import type { BanterItem, ChatItem, RoomInfo, SeatEmoji, TableState } from "./types";
import { sfx } from "../audio/sfx";
import { aoa } from "../audio/aoa";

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
        setConnected(true);
        ws.send(JSON.stringify({ t: "hello", ...hello }));
      };
      ws.onmessage = (ev) => {
        let m: any;
        try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === "state") {
          diffSounds(prevRef.current, m.state);
          prevRef.current = m.state;
          setState(m.state);
          setRoom(m.room);
        } else if (m.t === "chat") {
          setChat((c) => [...c.slice(-40), { from: m.from, text: m.text, at: m.at }]);
        } else if (m.t === "banter") {
          addBanter({ botKey: m.botKey || "oldbo", name: m.name || "Banker", avatar: m.avatar || "🕶️", text: m.text, kind: m.kind });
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
    return () => {
      closed = true;
      clearTimeout(retry);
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

function diffSounds(a: TableState | null, b: TableState) {
  if (!a || a.roundNo !== b.roundNo) {
    if (!a || b.phase === "staking") aoa.playTokenDrop(); // brass token drop on sit / join / new hand
    if (b.phase === "staking") sfx.deal(Math.min(6, b.seats.filter(Boolean).length) + 1);
    return;
  }
  if (a.phase === "staking" && b.phase === "player_turns") {
    sfx.deal(Math.min(6, b.seats.filter(Boolean).length) + 1);
  }
  if (b.phase === "showdown" && a.phase !== "showdown") {
    if (b.summary?.banner === "PONTOON!" || b.summary?.banner === "FIVE CARD TRICK!") { sfx.fanfare(); aoa.playCoinCascade(true); }
    else if (b.summary?.winners.length) { sfx.win(); aoa.playCoinClink(3); }
    else sfx.bust();
  }
  if ((b.legal && !a.legal) || (b.stakeLimits && !a.stakeLimits)) sfx.yourTurn();
}
