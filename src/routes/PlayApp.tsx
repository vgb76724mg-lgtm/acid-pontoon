import { useEffect, useState } from "react";
import { aoa } from "../audio/aoa";
import { usePontoon, savedName, saveName, type Hello } from "../lib/socket";
import type { TableState } from "../lib/types";
import { PontoonTableView } from "../components/Table";
import { ActionBar, StakeBar } from "../components/ActionBar";
import { AudioControls, HouseRulesControls } from "../components/TopBar";
import { FreeBadge, Logo } from "../components/Badge";
import { EmojiFab } from "../components/EmojiFab";
import { ProfileBadge, ProfileEditor, loadProfile, saveProfile, profileToAvatar, type Profile } from "../components/ProfilePic";
import { sfx } from "../audio/sfx";
import { InviteFriendButton } from "../components/InviteFriend";
import { pontoonCallouts } from "../lib/showdownFx";

export function statusText(s: TableState): string {
  if (s.phase === "waiting") return "Ready to deal — press Start Round!";
  if (s.phase === "staking") {
    if (s.stakeLimits) return "Peek at your 1st card & place your Acid Chips stake!";
    return "Waiting for players to stake on their 1st card…";
  }
  if (s.phase === "player_turns") {
    if (s.legal) return "Your turn! Twist, Stick, Buy or Split.";
    const p = s.actingSeat >= 0 ? s.seats[s.actingSeat] : null;
    return p ? p.name + "'s turn…" : "Players acting…";
  }
  if (s.phase === "showdown" && s.summary) {
    return pontoonCallouts(s, s.youSeat).join(" · ") || "Round over";
  }
  return "";
}

export default function PlayApp() {
  useEffect(() => aoa.attach(), []); // subtle fairground bed (off by default, single instance)
  const [name, setName] = useState(savedName() || "You");
  const [hello, setHello] = useState<Hello | null>(null);
  const [prof, setProf] = useState<Profile>(loadProfile());
  const [editProf, setEditProf] = useState(false);

  if (!hello) {
    return (
      <div className="lobby" data-testid="play-lobby">
        <Logo size={42} />
        <p className="sub">Traditional UK Pontoon (British 21) — Twist, Stick or Bust vs the High Rollers!</p>
        <FreeBadge />
        <div className="lobby-card">
          <input
            className="name-in"
            placeholder="Your nickname"
            maxLength={14}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="join-profile" data-testid="join-profile" onClick={() => setEditProf(true)}>
            <ProfileBadge profile={prof} name={name} size={56} />
            <span>📸 Set your profile pic</span>
          </button>
          {editProf && (
            <ProfileEditor
              value={prof}
              name={name}
              onChange={(p) => { setProf(p); saveProfile(p); }}
              onClose={() => setEditProf(false)}
            />
          )}
          <button
            className="big-btn aoa-next-pulse"
            data-testid="btn-play-solo"
            onClick={() => {
              const n = name.trim() || "You";
              saveName(n);
              sfx.unlock();
              setHello({ mode: "solo", name: n });
            }}
          >
            🃏 Play Solo vs High Rollers
          </button>
          <div className="lobby-links">
            <a className="big-btn ghost" href="/tv">📺 Living-Room TV Mode</a>
            <a className="big-btn ghost" href="/hand">📱 Join TV with Phone</a>
          </div>
        </div>
      </div>
    );
  }

  return <SoloTable hello={hello} />;
}

function SoloTable({ hello }: { hello: Hello }) {
  const { state, room, banter, emojis, error, send } = usePontoon(hello);
  const [prof, setProf] = useState<Profile>(loadProfile());
  const [editProf, setEditProf] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const seated = !!state && state.youSeat >= 0;
  useEffect(() => {
    if (seated) send({ t: "avatar", avatar: profileToAvatar(loadProfile()) });
  }, [seated, send]);

  const applyProfile = (p: Profile) => {
    setProf(p);
    saveProfile(p);
    send({ t: "avatar", avatar: profileToAvatar(p) });
  };

  if (!state || !room) {
    return (
      <div className="lobby">
        <Logo size={36} />
        <p>Shuffling the deck…</p>
        <FreeBadge />
      </div>
    );
  }

  const me = state.youSeat >= 0 ? state.seats[state.youSeat] : null;

  return (
    <div className="app" data-testid="play-screen">
      <header className="topbar">
        <Logo size={20} />
        <FreeBadge compact />
        <div className="top-right">
          <button className="mini" data-testid="btn-rules-toggle" onClick={() => setShowRules((o) => !o)}>🃏 Rules</button>
          <button className="mini" data-testid="btn-new-game" onClick={() => send({ t: "newGame" })}>🔄 New</button>
          {me && (
            <button className="head-profile" data-testid="play-profile" onClick={() => setEditProf(true)}>
              <ProfileBadge profile={prof} name={me.name} size={28} />
            </button>
          )}
          <AudioControls />
        </div>
      </header>

      {showRules && (
        <div className="rules-drawer" data-testid="rules-drawer">
          <div className="row tv-stacks">
            <span>Acid Chips:</span>
            {[1000, 5000, 10000].map((v) => (
              <button
                key={v}
                className={"preset" + (state.startingStack === v ? " on" : "")}
                onClick={() => send({ t: "settings", startingStack: v })}
              >
                {v.toLocaleString()}
              </button>
            ))}
          </div>
          <HouseRulesControls rules={state.rules} onUpdate={(patch) => send({ t: "settings", ...patch })} />
          <label className="row">
            <input type="checkbox" checked={room.autoDeal} onChange={(e) => send({ t: "autoDeal", on: e.target.checked })} />
            Auto-deal next round
          </label>
        </div>
      )}

      <main className="stage">
        <PontoonTableView s={state} banter={banter} emojis={emojis} />
        {/* emoji button lives inside the stage so it always floats above the bottom control dock */}
        <EmojiFab send={send} enabled={room.emojiOn !== false && state.youSeat >= 0} />
      <InviteFriendButton game="Acid Pontoon" getUrl={() => location.origin + "/hand?room=" + room.code} className="friend-nudge" label="+ Friend" testId="btn-friend-nudge" />
      </main>

      <footer className="dock">
        <div className="dock-info">
          <span data-testid="play-status">{statusText(state)}</span>
          {state.hint && <span className="hint-pill" data-testid="play-hand-total">Your Hand: <b>{state.hint}</b></span>}
        </div>
        {state.stakeLimits ? (
          <StakeBar limits={state.stakeLimits} send={send} />
        ) : state.legal ? (
          <ActionBar legal={state.legal} minStick={state.rules.minStick} send={send} />
        ) : (
          <div className="wait-row">
            {(state.phase === "waiting" || state.phase === "showdown") && (
              <button className="big-btn aoa-next-pulse" data-testid="btn-next-round" onClick={() => send({ t: "start" })}>
                ▶ Deal Next Round
              </button>
            )}
            {me?.busted && (
              <button className="big-btn" data-testid="btn-rebuy" onClick={() => { aoa.playTokenDrop(); send({ t: "rebuy" }); }}>
                Free Rebuy ({state.startingStack.toLocaleString()} Acid Chips)
              </button>
            )}
          </div>
        )}
      </footer>

      {editProf && <ProfileEditor value={prof} name={me?.name || "You"} onChange={applyProfile} onClose={() => setEditProf(false)} />}
      {error && <div className="toast">{error}</div>}
    </div>
  );
}
