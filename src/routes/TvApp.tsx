import { useMemo } from "react";
import { usePontoon } from "../lib/socket";
import { PontoonTableView } from "../components/Table";
import { QR } from "../components/QR";
import { ChatPanel } from "../components/Chat";
import { AudioControls, HouseRulesControls } from "../components/TopBar";
import { FreeBadge, Logo } from "../components/Badge";
import { statusText } from "./PlayApp";
import { sfx } from "../audio/sfx";

export default function TvApp() {
  const hello = useMemo(() => ({ mode: "tv" as const }), []);
  const { state, room, chat, banter, emojis, send } = usePontoon(hello);

  if (!state || !room) {
    return (
      <div className="lobby">
        <Logo size={48} />
        <p>Setting up the Acid Pontoon living-room table…</p>
        <FreeBadge />
      </div>
    );
  }

  const handUrl = location.origin + "/hand?room=" + room.code;
  const humans = state.seats.filter((p) => p && !p.isBot).length;
  const host = (m: Record<string, unknown>) => {
    sfx.unlock();
    send(m);
  };

  return (
    <div className="tv" data-testid="tv-screen">
      <div className="tv-main">
        <div className="tv-head">
          <Logo size={28} />
          <FreeBadge />
          <AudioControls />
        </div>
        <PontoonTableView s={state} big banter={banter} emojis={emojis} />
        <div className="tv-status" data-testid="tv-status">{statusText(state)}</div>
      </div>

      <aside className="tv-side">
        <div className="tv-qr-card">
          <QR url={handUrl} size={220} testId="tv-qr" />
          <div className="tv-code" data-testid="tv-code">{room.code}</div>
          <div className="tv-scan">📱 Scan on your phone for private Pontoon cards!</div>
        </div>

        <div className="tv-controls">
          <button
            className="big-btn"
            data-testid="tv-start"
            onClick={() => host({ t: "start" })}
            disabled={state.phase !== "waiting" && state.phase !== "showdown"}
          >
            ▶ Deal Round
          </button>
          <button
            className="big-btn ghost"
            data-testid="tv-fill"
            onClick={() => host({ t: "fillBots", count: 5 })}
            disabled={room.freeSeats === 0}
          >
            🤖 Fill Seats with High Rollers
          </button>
          <button className="big-btn ghost" data-testid="tv-new" onClick={() => host({ t: "newGame" })}>
            🔄 New Game
          </button>

          <div className="row tv-stacks" data-testid="tv-stack-presets">
            <span>Acid Chips:</span>
            {[1000, 5000, 10000].map((v) => (
              <button
                key={v}
                className={"preset" + (state.startingStack === v ? " on" : "")}
                data-testid={"tv-stack-" + v}
                onClick={() => host({ t: "settings", startingStack: v })}
              >
                {v.toLocaleString()}
              </button>
            ))}
          </div>

          <label className="row">
            <input type="checkbox" checked={room.autoDeal} onChange={(e) => host({ t: "autoDeal", on: e.target.checked })} />
            Auto-deal
          </label>

          <HouseRulesControls rules={state.rules} onUpdate={(patch) => host({ t: "settings", ...patch })} />

          <details className="tv-emoji-dials" data-testid="tv-emoji-dials">
            <summary>🎛️ Emoji pop-ups (host)</summary>
            <label className="row">
              <input
                type="checkbox"
                data-testid="tv-emoji-on"
                checked={room.emojiOn !== false}
                onChange={(e) => host({ t: "settings", emojiOn: e.target.checked })}
              />
              Show phone emojis
            </label>
            <div className="row" data-testid="tv-emoji-max">
              <span>Max per seat:</span>
              {[1, 2].map((v) => (
                <button
                  key={v}
                  className={"preset" + ((room.emojiMax ?? 2) === v ? " on" : "")}
                  data-testid={"tv-emoji-max-" + v}
                  onClick={() => host({ t: "settings", emojiMax: v })}
                >
                  {v}
                </button>
              ))}
            </div>
          </details>

          <div className="muted">
            {humans} on phones · {room.bots} bots · {room.freeSeats} free seats
          </div>
        </div>

        <ChatPanel chat={chat} compact />
      </aside>
    </div>
  );
}
