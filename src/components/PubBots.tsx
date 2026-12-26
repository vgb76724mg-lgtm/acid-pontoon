import { useState } from "react";
import type { RoomInfo } from "../lib/types";

type Send = (m: Record<string, unknown>) => void;
export type PubRoom = RoomInfo & { pubBots?: number; pubCap?: number; pubPace?: "snappy" | "pub" | "chill"; pubBanterOn?: boolean; pubPending?: boolean };

/** 1-tap Pub Table House Bots controls (lobby, /play, /tv). Free play-money Acid Chips only. */
export function PubBotBar({ room, send, compact = false, where, phase }: { room: RoomInfo; send: Send; compact?: boolean; where: "play" | "tv" | "lobby"; phase?: string }) {
  const r = room as PubRoom;
  const pub = r.pubBots ?? 0;
  const cap = r.pubCap ?? 5;
  const humans = 0;
  void humans;
  const full = pub >= cap;
  const live = phase === "staking" || phase === "player_turns";
  return (
    <div className={"pub-bot-bar" + (compact ? " compact" : "")} data-testid={"pub-bot-bar-" + where}>
      <button className="big-btn small pub-fill" data-testid={"pub-fill-" + where} disabled={full} onClick={() => send({ t: "pubFill" })}>🍻 + Fill Table with Pub Bots</button>
      <button className="preset" data-testid={"pub-add-" + where} disabled={full} onClick={() => send({ t: "pubAdd" })}>+1 Bot</button>
      <button className="preset" data-testid={"pub-clear-" + where} disabled={pub === 0} onClick={() => send({ t: "pubClear" })}>Clear Bots</button>
      {pub > 0 && <span className="pub-count" data-testid={"pub-count-" + where}>{pub} pub bot{pub === 1 ? "" : "s"}</span>}
      {live && r.pubPending && <span className="pub-count">next round</span>}
    </div>
  );
}

const PACES: { k: "snappy" | "pub" | "chill"; label: string }[] = [{ k: "snappy", label: "Snappy" }, { k: "pub", label: "Pub Chat" }, { k: "chill", label: "Chill" }];

/** Owner dials for the Pub Table House Bots, locked behind PIN 4444 (also checked on the server). */
export function PubBotOwner({ room, send }: { room: RoomInfo; send: Send }) {
  const r = room as PubRoom;
  const [pin, setPin] = useState("");
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState(false);
  if (!open) return (
    <div className="pub-owner" data-testid="pub-owner-locked">
      <h4>🍻 House Bots (owner)</h4>
      <div className="row">
        <input className="pin-in" type="password" inputMode="numeric" maxLength={4} placeholder="PIN" value={pin} data-testid="pub-pin" aria-label="Owner PIN" onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setBad(false); }} />
        <button className="preset" data-testid="pub-pin-unlock" onClick={() => { if (pin === "4444") setOpen(true); else setBad(true); }}>Unlock</button>
        {bad && <span className="err">Wrong PIN</span>}
      </div>
    </div>
  );
  const cap = r.pubCap ?? 5;
  return (
    <div className="pub-owner" data-testid="pub-owner-open">
      <h4>🍻 House Bots (owner)</h4>
      <div className="row" data-testid="pub-cap">Bot count: {[1, 2, 3, 4, 5].map((v) => <button key={v} className={"preset" + (cap === v ? " on" : "")} data-testid={"pub-cap-" + v} onClick={() => send({ t: "pubSettings", pin, cap: v })}>{v}</button>)}</div>
      <div className="row" data-testid="pub-pace">Pace: {PACES.map((p) => <button key={p.k} className={"preset" + ((r.pubPace ?? "pub") === p.k ? " on" : "")} data-testid={"pub-pace-" + p.k} onClick={() => send({ t: "pubSettings", pin, pace: p.k })}>{p.label}</button>)}</div>
      <label className="row"><input type="checkbox" data-testid="pub-banter" checked={r.pubBanterOn !== false} onChange={(e) => send({ t: "pubSettings", pin, banter: e.target.checked })} /> Cheeky pub banter bubbles</label>
    </div>
  );
}
