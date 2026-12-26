import { InviteFriendButton } from "../components/InviteFriend";
import { useEffect, useMemo, useState } from "react";
import { TvIntervalQr, useTvQrToggle } from "./TvIntervalQr";
import { aoa } from "../audio/aoa";
import { usePontoon } from "../lib/socket";
import { PontoonTableView } from "../components/Table";
import { QR } from "../components/QR";
import { ChatPanel } from "../components/Chat";
import { AudioControls, HouseRulesControls } from "../components/TopBar";
import { FreeBadge, Logo } from "../components/Badge";
import { statusText } from "./PlayApp";
import { sfx } from "../audio/sfx";
import { AfkLayer, ShotClockDial, type AfkRoom } from "../additions/AfkLayer";
import { ShopLandlord } from "../additions/ShopLandlord";
import { AdditionsToggles } from "../additions/AdditionsToggles";
import { ParodyCaption } from "../additions/ParodyCaption";
import { PubBotBar, PubBotOwner } from "../components/PubBots";
import "../additions/grownup.css";

/** True on portrait or narrow (<=760px) screens, kept live on rotate/resize. */
function useNarrowTv() {
  const q = "(max-width: 760px), (orientation: portrait)";
  const [n, setN] = useState(() => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(q).matches);
  useEffect(() => {
    if (!window.matchMedia) return;
    const m = window.matchMedia(q);
    const f = () => setN(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return n;
}

export default function TvApp() {
  useEffect(() => aoa.attach(), []); // subtle fairground bed (off by default, single instance)
  const hello = useMemo(() => ({ mode: "tv" as const }), []);
  const { state, room, chat, banter, pubBanter, emojis, send } = usePontoon(hello);
  const [qrManual, setQrManual] = useTvQrToggle(state?.phase);
  const narrowTv = useNarrowTv();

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
  // Exactly ONE join QR on the TV at a time: the built-in side-panel card on the start menu (waiting),
  // the clean centred big card between rounds, or the centred card when the host taps 📱 QR.
  // Narrow/portrait screens stack the side panel below the fold, so the start menu uses the centred big card there instead.
  const qrShown = qrManual === null ? state.phase === "waiting" || state.phase === "showdown" : qrManual;
  const sideQrVisible = (qrManual === null ? state.phase === "waiting" : qrManual && state.phase === "waiting");
  const bigQrVisible = qrShown && !sideQrVisible;
  const humans = state.seats.filter((p) => p && !p.isBot).length;
  const host = (m: Record<string, unknown>) => {
    sfx.unlock();
    send(m);
  };

  return (
    <div className="tv" data-testid="tv-screen" data-qr={sideQrVisible ? "side" : bigQrVisible ? "big" : "off"}>
      <div className="tv-main">
        <ShopLandlord s={state} />
        <AfkLayer s={state} room={room as AfkRoom} send={host} where="tv" />
        <ParodyCaption />
        <div className="tv-head">
          <Logo size={28} />
          <FreeBadge />
          <AudioControls />
          <button className={"ibtn tv-qr-toggle" + (qrShown ? " on" : "")} onClick={() => setQrManual(!qrShown)} title="Show / hide big join QR" aria-pressed={qrShown} data-testid="tv-qr-toggle">📱 QR</button>
          {/* OLL-341: phone escape from the TV host screen */}
          <a className="tv-phone-escape" href="/play" data-testid="tv-phone-escape">← Play on This Phone</a>
        </div>
        <PontoonTableView s={state} big banter={banter} pubBanter={pubBanter} emojis={emojis} />
        <TvIntervalQr show={bigQrVisible} url={handUrl} code={room.code} phase={state.phase} game="Acid Pontoon" onClose={() => setQrManual(false)} />
        <div className="tv-status" data-testid="tv-status">{statusText(state)}</div>
      </div>

      <aside className="tv-side">
        <div className="tv-qr-card" hidden={!sideQrVisible}>
          <QR url={handUrl} size={220} testId="tv-qr" />
          <div className="tv-code" data-testid="tv-code">{room.code}</div>
          <div className="tv-scan">📱 Scan on your phone for private Pontoon cards!</div>
          <InviteFriendButton game="Acid Pontoon" getUrl={() => handUrl} />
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
          <PubBotBar room={room} send={host} where="tv" phase={state.phase} />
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
          <ShotClockDial room={room as AfkRoom} send={host} />
          <AdditionsToggles />
          <PubBotOwner room={room} send={host} />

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
            {humans} on phones · {room.bots} house players · {room.freeSeats} free seats
          </div>
        </div>

        <ChatPanel chat={chat} compact />
      </aside>
    </div>
  );
}
