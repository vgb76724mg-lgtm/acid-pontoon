import { useEffect, useRef, useState } from "react";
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
import { FeedbackPop, noteHandFinished } from "../components/FeedbackPop";
import { AfkLayer, ShotClockDial, type AfkRoom } from "../additions/AfkLayer";
import { ShopLandlord } from "../additions/ShopLandlord";
import { AdditionsToggles } from "../additions/AdditionsToggles";
import { ParodyCaption } from "../additions/ParodyCaption";
import { PubBotBar, PubBotOwner } from "../components/PubBots";
import "../additions/grownup.css";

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
  const [name, setName] = useState(savedName() || "");
  useEffect(() => {
    const sync = () => { const sn = savedName(); if (sn) setName(sn); };
    window.addEventListener("aoa-profile-change", sync);
    window.addEventListener("aoa-welcome-done", sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("aoa-profile-change", sync); window.removeEventListener("aoa-welcome-done", sync); window.removeEventListener("storage", sync); };
  }, []);
  // OLL-352: direct-to-table friend invite — /play?room=CODE&invite=1 drops the friend straight into that live table.
  const inviteParams = new URLSearchParams(location.search);
  const inviteRoom = (inviteParams.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  const inviteName = (inviteParams.get("name") || "").trim().slice(0, 14);
  const [hello, setHello] = useState<Hello | null>(
    inviteRoom.length === 4 ? { mode: "hand", room: inviteRoom, name: inviteName || savedName() || "Mate" } : null,
  );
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
            className="big-btn small pub-fill lobby-pub-fill"
            data-testid="lobby-pub-fill"
            onClick={() => {
              const n = name.trim() || "Player 1";
              saveName(n);
              sfx.unlock();
              setHello({ mode: "solo", name: n, pubBots: true });
            }}
          >
            🍻 + Fill Table with Pub Bots
          </button>
          <button
            className="big-btn aoa-next-pulse"
            data-testid="btn-play-solo"
            onClick={() => {
              const n = name.trim() || "Player 1";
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
          {/* Save to Contacts for returning players (27 Dec 2026, JS47): plain native vCard link. */}
          <a className="aoaContactLink" href="/arcades-on-acid.vcf" data-testid="lobby-save-contact" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 44, padding: "6px 16px", margin: "10px auto 0", borderRadius: 14, border: "2px solid #ffd54f", background: "rgba(255,255,255,.08)", color: "#fff", fontWeight: 900, fontSize: 16, textDecoration: "none", touchAction: "manipulation" }}>📇 Save to Contacts</a>
        </div>
      </div>
    );
  }

  return <SoloTable hello={hello} />;
}

function SoloTable({ hello }: { hello: Hello }) {
  const { state, room, banter, pubBanter, emojis, error, fatal, send } = usePontoon(hello);
  const [prof, setProf] = useState<Profile>(loadProfile());
  const [editProf, setEditProf] = useState(false);
  const [showRules, setShowRules] = useState(false);
  // OLL-351: local "Go Blind" — hides MY cards on this screen only (no server change); resets at showdown / bust / new round.
  const [goBlind, setGoBlind] = useState(false);
  const gbPhase = state?.phase; const gbRound = state?.roundNo;
  const gbMe = state && state.youSeat >= 0 ? state.seats[state.youSeat] : null;
  const gbAllBust = !!gbMe && gbMe.hands.length > 0 && gbMe.hands.every((h) => h.status === "bust");
  useEffect(() => { if (gbPhase === "showdown" || gbPhase === "waiting" || gbAllBust) setGoBlind(false); }, [gbPhase, gbRound, gbAllBust]);
  // OLL-354: count finished rounds I was actually dealt into, for the spaced-out feedback pop-up.
  const fbCounted = useRef<number>(-1);
  const fbDealt = !!gbMe && gbMe.hands.some((h) => h.cards.length > 0);
  useEffect(() => {
    if (gbPhase === "showdown" && fbDealt && gbRound != null && fbCounted.current !== gbRound) { fbCounted.current = gbRound; noteHandFinished(); }
  }, [gbPhase, gbRound, fbDealt]);
  // OLL-354: sync MY Go Blind / Peek state to the server so every phone + the TV can show my 🙈 BLIND seat badge.
  const syncSeated = !!state && state.youSeat >= 0;
  const syncHasCards = !!gbMe && gbMe.hands.some((h) => h.cards.length > 0);
  const syncBlind = goBlind && syncHasCards && gbPhase !== "showdown";
  useEffect(() => { if (syncSeated) send({ t: "setBlind", on: syncBlind }); }, [syncBlind, syncSeated, gbRound, send]);

  const seated = !!state && state.youSeat >= 0;
  useEffect(() => {
    if (seated) send({ t: "avatar", avatar: profileToAvatar(loadProfile()) });
  }, [seated, send]);

  const applyProfile = (p: Profile) => {
    setProf(p);
    saveProfile(p);
    send({ t: "avatar", avatar: profileToAvatar(p) });
  };

  if (fatal) {
    return (
      <div className="lobby" data-testid="invite-gone">
        <Logo size={36} />
        <p className="err">{fatal}</p>
        <a className="big-btn" href="/play">🃏 Play Acid Pontoon</a>
      </div>
    );
  }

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
  const localBlind = goBlind && !!me && me.hands.some((h) => h.cards.length > 0) && state.phase !== "showdown";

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
          <ShotClockDial room={room as AfkRoom} send={send} canChange={(room as AfkRoom).isHost !== false} />
          <AdditionsToggles />
          <PubBotOwner room={room} send={send} />
          {/* Save to Contacts (27 Dec 2026, JS47): plain native link to the inline vCard so iOS Safari opens Create New Contact. */}
          <button type="button" className="aoaContactLink" data-testid="menu-txt-friend" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", minHeight: 48, borderRadius: 14, border: "2px solid #7cf06b", background: "#0d4d2b", color: "#fff", fontWeight: 900, fontSize: 17, margin: "8px 0", cursor: "pointer" }}>💬 Txt a friend · QR</button>
          <a className="aoaContactLink" href="/arcades-on-acid.vcf" data-testid="settings-save-contact" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 46, margin: "10px 0 4px", borderRadius: 14, border: "2px solid #ffd54f", background: "rgba(255,255,255,.08)", color: "#fff", fontWeight: 900, fontSize: 17, textDecoration: "none", touchAction: "manipulation" }}>📇 Save to Contacts</a>
        </div>
      )}

      <main className="stage">
        <PontoonTableView s={state} banter={banter} pubBanter={pubBanter} emojis={emojis} heroBlind={localBlind} onHeroUnblind={() => setGoBlind(false)} />
        <ShopLandlord s={state} compact />
        <AfkLayer s={state} room={room as AfkRoom} send={send} where="play" />
        <ParodyCaption />
        {/* emoji button lives inside the stage so it always floats above the bottom control dock */}
        <EmojiFab send={send} enabled={room.emojiOn !== false && state.youSeat >= 0} blindPill={state.youSeat >= 0 ? { on: localBlind, onToggle: () => setGoBlind((b) => !b) } : null} />
      <InviteFriendButton game="Acid Pontoon" getUrl={() => location.origin + "/play?room=" + room.code + "&invite=1"} className="friend-nudge" label="+ Friend" testId="btn-friend-nudge" />
      </main>

      <footer className="dock">
        {(state.phase === "waiting" || state.phase === "showdown") && (
          <PubBotBar room={room} send={send} where="play" phase={state.phase} compact />
        )}
        <div className="dock-info">
          <span data-testid="play-status">{(room as any).waitingNextRound ? "😠 You're seated — dealt in next round!" : statusText(state)}</span>
          {state.hint && (localBlind ? <span className="hint-pill" data-testid="play-hand-total">🙈 <b>Playing Blind</b></span> : <span className="hint-pill" data-testid="play-hand-total">Your Hand: <b>{state.hint}</b></span>)}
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
        <FeedbackPop />
      </footer>

      {editProf && <ProfileEditor value={prof} name={me?.name || "You"} onChange={applyProfile} onClose={() => setEditProf(false)} />}
      {error && <div className="toast">{error}</div>}
    </div>
  );
}
