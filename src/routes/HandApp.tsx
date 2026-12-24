import { useEffect, useRef, useState } from "react";
import { aoa } from "../audio/aoa";
import { usePontoon, savedName, saveName, type Hello } from "../lib/socket";
import { PlayingCard } from "../components/Card";
import { ActionBar, StakeBar } from "../components/ActionBar";
import { AudioControls } from "../components/TopBar";
import { EmoteBar } from "../components/Chat";
import { FreeBadge, Logo } from "../components/Badge";
import { sfx } from "../audio/sfx";
import { statusText } from "./PlayApp";
import { AfkLayer, type AfkRoom } from "../additions/AfkLayer";
import { SeatChipStack } from "../additions/chipStacks";
import { ParodyCaption } from "../additions/ParodyCaption";
import "../additions/grownup.css";
import { EmojiFab } from "../components/EmojiFab";
import { ProfileEditor, ProfileBadge, loadProfile, saveProfile, profileToAvatar, type Profile } from "../components/ProfilePic";
import { pontoonFx, shortLabel } from "../lib/showdownFx";
import { InviteFriendButton } from "../components/InviteFriend";

export default function HandApp() {
  useEffect(() => aoa.attach(), []); // subtle fairground bed (off by default, single instance)
  const params = new URLSearchParams(location.search);
  const urlRoom = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  const urlName = (params.get("name") || "").trim().slice(0, 14);
  const [hello, setHello] = useState<Hello | null>(
    urlRoom.length === 4 ? { mode: "hand", room: urlRoom, name: urlName || savedName() || "Mate " + (10 + Math.floor(Math.random() * 90)) } : null,
  );
  const [code, setCode] = useState(urlRoom);
  const [name, setName] = useState(urlName || savedName());
  const [prof, setProf] = useState<Profile>(loadProfile());
  const [editProf, setEditProf] = useState(false);

  if (!hello) {
    return (
      <div className="hand-join" data-testid="hand-join">
        <Logo size={28} />
        <FreeBadge compact />
        <p>Scan the QR on the TV — or type the 4-letter room code:</p>
        <input
          className="code-in"
          placeholder="ABCD"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
        />
        <input
          className="name-in"
          placeholder="Nickname"
          maxLength={14}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="join-profile" data-testid="join-profile" onClick={() => setEditProf(true)}>
          <ProfileBadge profile={prof} name={name} size={64} />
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
          className={"big-btn" + (code.length === 4 ? " aoa-next-pulse" : "")}
          data-testid="btn-sit-down"
          disabled={code.length !== 4}
          onClick={() => {
            const n = name.trim() || "Mate";
            saveName(n);
            sfx.unlock();
            setHello({ mode: "hand", room: code, name: n });
          }}
        >
          Sit Down
        </button>
      </div>
    );
  }
  return <Hand hello={hello} />;
}

const HINT_KEY = "ap_peek_hint_seen_v1";

function Hand({ hello }: { hello: Hello }) {
  const { state, room, error, fatal, send } = usePontoon(hello);
  const [prof, setProf] = useState<Profile>(loadProfile());
  const [editProf, setEditProf] = useState(false);

  const applyProfile = (p: Profile) => {
    setProf(p);
    saveProfile(p);
    send({ t: "avatar", avatar: profileToAvatar(p) });
  };

  const seated = !!state && state.youSeat >= 0;
  useEffect(() => {
    if (seated) send({ t: "avatar", avatar: profileToAvatar(loadProfile()) });
  }, [seated, send]);

  const [locked, setLocked] = useState(false);
  // OLL-351: local "Go Blind" — keeps MY cards face-down on this phone (no server change); resets at showdown / bust / new round.
  const [goBlind, setGoBlind] = useState(false);
  const gbPhase = state?.phase; const gbRound = state?.roundNo;
  const gbMeH = state && state.youSeat >= 0 ? state.seats[state.youSeat] : null;
  const gbAllBust = !!gbMeH && gbMeH.hands.length > 0 && gbMeH.hands.every((h) => h.status === "bust");
  useEffect(() => { if (gbPhase === "showdown" || gbPhase === "waiting" || gbAllBust) setGoBlind(false); }, [gbPhase, gbRound, gbAllBust]);
  // OLL-354: sync MY Go Blind / Peek state to the server so every phone + the TV can show my 🙈 BLIND seat badge.
  const syncSeated = !!state && state.youSeat >= 0;
  const syncHasCards = !!gbMeH && gbMeH.hands.some((h) => h.cards.length > 0);
  const syncBlind = goBlind && syncHasCards && gbPhase !== "showdown";
  useEffect(() => { if (syncSeated) send({ t: "setBlind", on: syncBlind }); }, [syncBlind, syncSeated, gbRound, send]);
  const [holding, setHolding] = useState(false);
  const [lift, setLift] = useState(0);
  const [hint, setHint] = useState(false);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const revealed = (locked || holding) && !goBlind;

  const me = state && state.youSeat >= 0 ? state.seats[state.youSeat] : null;
  const activeHandIdx = state && me ? (state.actingSeat === state.youSeat ? state.actingHandIndex : 0) : 0;
  const curHand = me?.hands[activeHandIdx] || me?.hands[0] || null;
  const privateCards = curHand ? curHand.cards.filter((c) => !c.faceUp) : [];
  const faceUpCards = curHand ? curHand.cards.filter((c) => c.faceUp) : [];
  const hasPeekCards = privateCards.length > 0;

  useEffect(() => {
    if (!hasPeekCards) return;
    let seen = false;
    try { seen = localStorage.getItem(HINT_KEY) === "1"; } catch { /* */ }
    if (seen) return;
    try { localStorage.setItem(HINT_KEY, "1"); } catch { /* */ }
    setHint(true);
    const t = setTimeout(() => setHint(false), 2000);
    return () => clearTimeout(t);
  }, [hasPeekCards]);

  if (fatal) {
    return (
      <div className="hand-join">
        <Logo size={26} />
        <p className="err">{fatal}</p>
        <a className="big-btn" href="/hand">Try another code</a>
      </div>
    );
  }
  if (!state || !room) {
    return (
      <div className="hand-join">
        <Logo size={26} />
        <p>Joining table {hello.mode === "hand" ? hello.room : ""}…</p>
      </div>
    );
  }

  const myTurn = !!state.legal || !!state.stakeLimits;
  const youWon = state.phase === "showdown" && !!state.summary?.winners.some((w) => w.seat === state.youSeat);
  const myOutcome = state.phase === "showdown" ? state.summary?.outcomes.find((o) => o.seat === state.youSeat) : null;
  const pfx = pontoonFx(state); // round-end spotlight
  const curIdx = me && curHand ? me.hands.indexOf(curHand) : 0;
  const bankerBeatMe = !!me?.isBanker ? pfx.bankerWon : pfx.handLost(state.youSeat, curIdx);
  const myHandWon = pfx.handWon(state.youSeat, curIdx);

  const release = () => {
    if (!start.current) return;
    start.current = null;
    setHolding((h) => { if (h && !locked) sfx.setDown(); return false; });
    setLift(0);
  };
  const onDown = (e: React.PointerEvent) => {
    sfx.unlock();
    if (!hasPeekCards) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* */ }
    setHolding(true);
    setLift(1);
    setHint(false);
    if (!locked) sfx.flick();
  };
  const onMove = (e: React.PointerEvent) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    const dy = start.current.y - e.clientY;
    setLift(Math.max(0.35, Math.min(1, 0.55 + dy / 120)));
  };

  const peel = locked ? 1 : holding ? lift : 0;
  const localBlind = goBlind && !!curHand && curHand.cards.length > 0 && state.phase !== "showdown";
  const allRevealed = !localBlind && (revealed || state.phase === "showdown" || (curHand && !hasPeekCards));

  return (
    <div className={"hand" + (myTurn ? " my-turn" : "")} data-testid="hand-screen">
      <AfkLayer s={state} room={room as AfkRoom} send={send} where="hand" />
      <ParodyCaption />
      <div className="hand-head">
        <Logo size={15} />
        <span className="code-chip">Room {room.code}</span>
        <InviteFriendButton game="Acid Pontoon" getUrl={() => location.origin + "/play?room=" + room.code + "&invite=1"} compact label="+ Friend" testId="btn-friend-nudge-hand" />
        {localBlind && <span className="hand-blind-pill" data-testid="blind-corner">🙈 BLIND</span>}
        {state.youSeat >= 0 && (
          <button className="head-profile" data-testid="hand-profile" aria-label="Change your profile pic" onClick={() => setEditProf(true)}>
            <ProfileBadge profile={prof} name={me?.name || ""} size={26} />
          </button>
        )}
        <AudioControls />
      </div>
      <FreeBadge compact />

      {/* Compact Banker strip */}
      <div className={"hand-banker" + (bankerBeatMe ? " banker-winner" : "") + (pfx.active && !pfx.bankerWon ? " banker-lost" : "")} data-testid="hand-banker">
        <span className="muted">👑 {state.banker.name}:</span>
        <div className="hand-banker-cards">
          {state.banker.cards.map((c, i) => (
            <PlayingCard key={i} card={c.card} faceDown={!c.card} w={36} highlight={pfx.active && pfx.bankerWon} dim={pfx.active && !pfx.bankerWon} />
          ))}
        </div>
        {state.banker.evalLabel && <span className="total-pill small">{state.banker.evalLabel}</span>}
      </div>

      {/* Big flashing outcome banner on phone */}
      {curHand?.status === "pontoon" && (
        <div className="pontoon-banner win-banner compact" data-testid="hand-banner">👑 PONTOON! · 2:1</div>
      )}
      {curHand?.status === "five_card" && (
        <div className="pontoon-banner win-banner compact" data-testid="hand-banner">✨ FIVE CARD TRICK! · 2:1</div>
      )}
      {curHand?.status === "bust" && (
        <div className="pontoon-banner bust-banner compact" data-testid="hand-banner">💥 BUST!</div>
      )}

      {state.phase === "showdown" && state.summary && (
        <div className={"hand-result" + (youWon ? " you-won win-glow" : "")} data-testid="hand-result">
          {youWon
            ? (myOutcome?.outcome === "pontoon_win" ? "🏆 PONTOON!" : myOutcome?.outcome === "five_card_win" ? "🏆 FIVE-CARD TRICK!" : "🏆 WINNER — " + shortLabel(myOutcome?.label || "")) + " · You win +" + (myOutcome?.net || 0).toLocaleString() + " Acid Chips!"
            : me?.isBanker
              ? (pfx.bankerWon ? "🏆 BANKER WINS — " : "Banker lost — ") + shortLabel(state.summary.bankerLabel)
              : myOutcome
              ? "🏆 BANKER WINS — " + shortLabel(state.summary.bankerLabel) + (myOutcome.outcome === "tie_loss" ? " (tie)" : myOutcome.outcome === "bust" ? " · you bust" : "")
              : "Round over"}
        </div>
      )}

      {/* Face-up twisted cards (always visible) */}
      {faceUpCards.length > 0 && (
        <div className="hand-faceup" data-testid="hand-faceup">
          <span className="muted">Face-up cards:</span>
          <div className="faceup-row">
            {faceUpCards.map((c, i) => (
              <PlayingCard key={i} card={c.card} faceDown={localBlind} w={56} highlight={pfx.active ? myHandWon : curHand?.status === "pontoon" || curHand?.status === "five_card"} dim={pfx.handLost(state.youSeat, curIdx)} />
            ))}
          </div>
        </div>
      )}

      {/* Bottom-left corner-peek stage for private face-down cards */}
      <div className="hand-stage">
        <div
          className={"peek-zone" + (revealed ? " revealed" : "")}
          data-testid="hole-cards"
          data-revealed={revealed ? "1" : "0"}
          data-locked={locked ? "1" : "0"}
          onPointerDown={localBlind ? () => setGoBlind(false) : onDown}
          onPointerMove={onMove}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onContextMenu={(e) => e.preventDefault()}
        >
          {hasPeekCards ? (
            <div className={"fan pontoon-fan" + (myHandWon ? " win-glow" : "") + (pfx.handLost(state.youSeat, curIdx) ? " losing-hand" : "")} style={{ ["--peel" as any]: peel }}>
              {privateCards.slice(0, 4).map((c, i) => (
                <div key={i} className={"fan-card fc" + Math.min(i, 3)}>
                  <div className="fan-shadow" />
                  <div className="fan-face"><PlayingCard card={c.card} w={104} bigIndex /></div>
                  <div className="fan-back"><PlayingCard faceDown w={104} /></div>
                </div>
              ))}
              {!revealed && <div className="fan-thumbhint" aria-hidden="true">👍</div>}
            </div>
          ) : (
            <div className="no-cards">
              {me?.busted
                ? "You're out of Acid Chips!"
                : curHand && faceUpCards.length > 0
                  ? "All cards face up"
                  : state.phase === "showdown" || state.phase === "waiting"
                    ? "Waiting for the next deal…"
                    : me?.isBanker
                      ? "👑 You are the Banker this round!"
                      : "Sitting this round out"}
            </div>
          )}
          {hint && <div className="peek-hint" data-testid="peek-hint">Hold cards to peek</div>}
        </div>

        <div className="peek-side">
          <button
            className={"lock-toggle" + (locked ? " on" : "")}
            data-testid="btn-lock"
            aria-pressed={locked}
            onClick={() => {
              sfx.unlock();
              setLocked((l) => {
                if (l) sfx.setDown();
                else sfx.flick();
                return !l;
              });
            }}
          >
            {locked ? "🔒 Locked Open" : "🔓 Lock Open"}
          </button>
          <div className="peek-caption">{localBlind ? "🙈 Playing Blind — tap 👀 Peek or your cards" : revealed ? "Release to hide" : "Hold or slide up to peek"}</div>
          {me && me.hands.length > 1 && (
            <div className="split-ind">Hand {activeHandIdx + 1} of {me.hands.length}</div>
          )}
        </div>
      </div>

      {/* Live stack, total & stake bar */}
      <div className="hand-info">
        <span><span className="hand-stack-chips">{me && !me.busted && <SeatChipStack amount={me.stack} size="md" hero />}</span>Acid Chips <b data-testid="my-stack">{me ? me.stack.toLocaleString() : "—"}</b></span>
        <span className="hint" data-testid="hand-hint">
          {localBlind ? "🙈 Playing Blind" : allRevealed && curHand?.evalLabel ? curHand.evalLabel : curHand ? "Hand hidden" : ""}
        </span>
        {curHand && curHand.stake > 0 && <span>Stake: <b data-testid="my-stake">{curHand.stake}</b></span>}
      </div>

      {/* Big thumb action buttons */}
      <div className="hand-actions">
        {state.stakeLimits ? (
          <StakeBar limits={state.stakeLimits} send={send} big />
        ) : state.legal ? (
          <ActionBar legal={state.legal} minStick={state.rules.minStick} send={send} big />
        ) : (
          <div className="hand-wait">
            <div className="status" data-testid="hand-status">{statusText(state)}</div>
            {me?.busted && (
              <button className="big-btn" data-testid="btn-rebuy" onClick={() => { aoa.playTokenDrop(); send({ t: "rebuy" }); }}>
                Free Rebuy ({state.startingStack.toLocaleString()} Acid Chips)
              </button>
            )}
            <EmoteBar send={send} />
          </div>
        )}
      </div>

      <EmojiFab send={send} enabled={room.emojiOn !== false && state.youSeat >= 0} blindPill={state.youSeat >= 0 ? { on: localBlind, onToggle: () => setGoBlind((b) => !b) } : null} />
      {editProf && <ProfileEditor value={prof} name={me?.name || ""} onChange={applyProfile} onClose={() => setEditProf(false)} />}
      {error && <div className="toast">{error}</div>}
    </div>
  );
}
