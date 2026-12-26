import { useEffect, useState } from "react";
import type { BanterItem, PubBanterItem, PublicSeat, SeatEmoji, TableState } from "../lib/types";
import { PlayingCard } from "./Card";
import type { PontoonFx } from "../lib/showdownFx";
import { Avatar } from "./Avatar";
import { CrownBear, FeltWatermark, PinUK, PinUS } from "./Decor";
import { pontoonFx, pontoonCallouts, seatPill, shortLabel } from "../lib/showdownFx";
import { SeatChipStack } from "../additions/chipStacks";

type Pos = { left: string; top: string };
// v2 oval layout (Texas Hold'em style, like Perpoker Face): seats are spread round the rim,
// rotated so YOUR seat is always bottom-centre. The Banker sits at top-centre of the felt.
// Index = (seat - yourSeat) mod 6:  0 = you (bottom), 1 = lower-left, 2 = upper-left,
// 3 = across the table, 4 = upper-right, 5 = lower-right.
const SEAT_POS_WIDE: Pos[] = [
  { left: "50%", top: "97%" },
  { left: "9%", top: "71%" },
  { left: "9%", top: "35%" },
  { left: "91%", top: "31%" },
  { left: "91%", top: "57%" },
  { left: "91%", top: "82%" },
];
// Portrait phones: tall oval. The "across" seat (3) moves to the upper-right shoulder so the
// Banker has the top-centre to itself; upper-right (4) and lower-right (5) slide down to make room.
// v3: side seats are pushed to the outer edges (CSS anchors them left/right) and spread down the
// full height of the stage; each side seat's cards sit beside its plate on the felt side.
const SEAT_POS_TALL: Pos[] = [
  { left: "50%", top: "99%" },
  { left: "0%", top: "72%" },
  { left: "0%", top: "38%" },
  { left: "100%", top: "32%" },
  { left: "100%", top: "63%" },
  { left: "100%", top: "85%" },
];
// Smaller TVs / tablets (e.g. 1024x768): the right-hand column is nudged apart so the
// upper-right seat's plate never meets the mid-right seat's cards.
const SEAT_POS_TV_SMALL: Pos[] = [
  { left: "50%", top: "97%" },
  { left: "9%", top: "73%" },
  { left: "9%", top: "34%" },
  { left: "91%", top: "27%" },
  { left: "91%", top: "60%" },
  { left: "91%", top: "86%" },
];
const SEAT_POS_TV: Pos[] = SEAT_POS_WIDE;

export function PontoonTableView({
  s,
  big = false,
  banter = [],
  emojis = {},
  pubBanter = {},
  heroBlind = false,
  onHeroUnblind,
}: {
  s: TableState;
  big?: boolean;
  banter?: BanterItem[];
  emojis?: Record<number, SeatEmoji[]>;
  pubBanter?: Record<number, PubBanterItem>;
  heroBlind?: boolean;
  onHeroUnblind?: () => void;
}) {
  const rot = s.youSeat >= 0 ? s.youSeat : 0;
  const [vw, setVw] = useState(typeof window !== "undefined" ? window.innerWidth : 1280);
  useEffect(() => {
    const on = () => setVw(window.innerWidth);
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("orientationchange", on); };
  }, []);
  const tall = !big && vw < 600;
  const smallTv = big && vw <= 1180;
  const SEAT_POS = tall ? SEAT_POS_TALL : big ? (smallTv ? SEAT_POS_TV_SMALL : SEAT_POS_TV) : SEAT_POS_WIDE;
  const cw = big ? 58 : tall ? 34 : 44;
  const bankerCw = big ? 52 : tall ? 28 : 42;
  const fx = pontoonFx(s);
  const winSeats = fx.winSeats;
  const bankerQuip = banter[banter.length - 1];

  return (
    <div className={"table-wrap" + (big ? " big" : "") + (tall ? " tall" : "")} data-testid="pontoon-table" data-orient={tall ? "tall" : "wide"}>
      <CrownBear />
      <div className="rail">
        <div className="rail-pin uk"><PinUK size={big ? 32 : 24} /></div>
        <div className="rail-pin us"><PinUS size={big ? 32 : 24} /></div>
        <div className="felt">
          <FeltWatermark />

          {/* Centre of the felt: kept open for banners / callouts */}
          <div className="center pontoon-center">
            {s.phase === "showdown" && s.summary?.banner && (
              <div
                className={"pontoon-banner " + (s.summary.banner === "PONTOON!" || s.summary.banner === "FIVE CARD TRICK!" ? "win-banner" : s.summary.banner === "BANKER BUST!" ? "win-banner" : "banker-banner")}
                data-testid="pontoon-banner"
              >
                {s.summary.banner === "PONTOON!" && "👑 PONTOON! · 2:1 PAYOUT"}
                {s.summary.banner === "FIVE CARD TRICK!" && "✨ FIVE CARD TRICK! · 2:1 PAYOUT"}
                {s.summary.banner === "BANKER BUST!" && "💥 BANKER BUST!"}
                {s.summary.banner === "BANKER PONTOON!" && "🃏 BANKER PONTOON!"}
              </div>
            )}

            {s.phase === "showdown" && s.summary && (
              <div className="banner winner-callout" data-testid="showdown-banner">
                {pontoonCallouts(s, s.youSeat).map((line, j) => <div key={j}>{line}</div>)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Banker anchored at top-centre of the oval (v2) */}
      <div className="banker-anchor" data-testid="banker-anchor">
        <div className={"banker-box" + (fx.active && fx.bankerWon ? " winner banker-winner" : "") + (fx.active && !fx.bankerWon ? " banker-lost" : "")} data-testid="banker-area" data-winner={fx.active && fx.bankerWon ? "1" : "0"} data-win-pill={fx.active && fx.bankerWon ? "🏆 WINNER — BANKER " + shortLabel(s.summary?.bankerLabel || "") : undefined}>
          <div className="banker-id">
            <Avatar botKey={s.banker.botKey} name={s.banker.name} seat={99} size={big ? 44 : tall ? 30 : 38} avatar={s.banker.avatar} />
            <div className="banker-meta">
              <span className="banker-tag">👑 BANKER</span>
              <span className="banker-name">{s.banker.name}</span>
              {!tall && <span className="banker-chips-row"><SeatChipStack amount={s.banker.stack} size={big ? "md" : "sm"} /><span className="banker-chips">{s.banker.stack.toLocaleString()} Acid Chips</span></span>}
            </div>
          </div>
          <div className="banker-cards" data-testid="banker-cards">
            {s.banker.cards.length > 0 ? (
              s.banker.cards.map((c, i) => (
                <PlayingCard key={i} card={c.card} faceDown={!c.card} w={bankerCw} highlight={fx.active ? fx.bankerWon : !!s.summary?.bankerPontoon} dim={fx.active && !fx.bankerWon} />
              ))
            ) : (
              <div className="muted banker-wait">{big ? "Press Start Round to deal" : "Dealing soon…"}</div>
            )}
          </div>
          {s.banker.evalLabel && (
            <span className={"total-pill banker-total" + (s.summary?.bankerBust ? " bust" : s.summary?.bankerPontoon ? " pontoon" : "")} data-testid="banker-total">
              {s.banker.evalLabel}
            </span>
          )}
          {bankerQuip && (
            <div className="banker-quip" data-testid="banker-quip">“{bankerQuip.text}”</div>
          )}
        </div>
      </div>

      {/* 6 Player Seats */}
      {s.seats.map((p, idx) => {
        const pos = SEAT_POS[(idx - rot + 6) % 6];
        const seatEmojis = emojis[idx] || [];
        return (
          <SeatBox
            key={idx}
            p={p}
            idx={idx}
            pos={pos}
            acting={s.actingSeat === idx && s.phase === "player_turns"}
            actingHand={s.actingHandIndex}
            isYou={s.youSeat === idx}
            isWinner={s.phase === "showdown" && winSeats.has(idx)}
            fx={fx}
            cw={cw}
            big={big}
            tall={tall}
            slot={(idx - rot + 6) % 6}
            emojis={seatEmojis}
            pubLine={pubBanter[idx]}
            localBlind={heroBlind && s.youSeat === idx && s.phase !== "showdown"}
            onUnblind={onHeroUnblind}
          />
        );
      })}
    </div>
  );
}

function s_phase_blind(p: PublicSeat, isYou: boolean, localBlind: boolean) {
  return !!p.isBlind || (isYou && localBlind);
}

function SeatBox({
  p, idx, pos, acting, actingHand, isYou, isWinner, cw, big, tall, slot, emojis, fx, localBlind = false, onUnblind, pubLine,
}: {
  localBlind?: boolean; onUnblind?: () => void;
  p: PublicSeat | null; idx: number; pos: { left: string; top: string }; acting: boolean; actingHand: number;
  isYou: boolean; isWinner: boolean; cw: number; big: boolean; tall: boolean; slot: number; emojis: SeatEmoji[];
  fx: PontoonFx;
  pubLine?: PubBanterItem;
}) {
  if (!p) {
    return (
      <div className="seat empty" style={pos} data-testid={"seat-" + idx} data-pos={slot}>
        <span>Open Seat</span>
      </div>
    );
  }
  // OLL-354: synced per-player blind badge (server isBlind) — own seat also lights up instantly from the local toggle.
  const seatBlind = s_phase_blind(p, isYou, localBlind);
  const totalStake = p.hands.reduce((acc, h) => acc + h.stake, 0);
  const anyBust = p.hands.length > 0 && p.hands.every((h) => h.status === "bust");
  const anyPontoon = p.hands.some((h) => h.status === "pontoon");
  const anyFive = p.hands.some((h) => h.status === "five_card");
  const youTag = anyPontoon ? <span className="act-tag gold-tag">👑 PONTOON!</span>
    : anyFive ? <span className="act-tag gold-tag">✨ 5-CARD TRICK!</span>
    : p.lastAction ? <span className={"act-tag" + (anyBust ? " bust-tag" : "")}>{p.lastAction}</span> : null;

  return (
    <div
      className={
        "seat pontoon-seat" +
        (acting ? " acting" : "") +
        (isYou ? " you" : "") +
        (isWinner ? " winner win-glow" : "") +
        (anyBust ? " busted-hand" : "") +
        (fx.active && !isWinner && p.hands.length > 0 ? " showdown-loser" : "") +
        (p.busted ? " busted" : "")
      }
      style={pos}
      data-testid={"seat-" + idx}
      data-pos={slot}
      data-local-blind={isYou ? (localBlind ? "1" : "0") : undefined}
      onClick={localBlind && onUnblind ? onUnblind : undefined}
      title={localBlind ? "Tap to peek at your cards" : undefined}
      data-winner={isWinner ? "1" : "0"}
      data-win-pill={isWinner ? seatPill(fx, idx) : undefined}
    >
      {emojis.length > 0 && (
        <div className="seat-emojis" data-testid={"seat-emojis-" + idx} aria-live="polite">
          {emojis.map((e) => (
            <span key={e.id} className="seat-emoji" data-testid="seat-emoji">{e.emoji}</span>
          ))}
        </div>
      )}

      {pubLine && (
        <div className={"pub-seat-bubble slot-" + slot} data-testid={"pub-bubble-" + idx} role="status">“{pubLine.text}”</div>
      )}

      {p.hands.length > 0 && (
        <div className="seat-hands" data-testid={"seat-cards-" + idx}>
          {p.hands.map((h, hi) => (
            <div key={hi} className={"seat-hand" + (acting && actingHand === hi ? " active-hand" : "") + (fx.handWon(idx, hi) ? " winning-hand" : "") + (fx.handLost(idx, hi) ? " losing-hand" : "")} data-win={fx.handWon(idx, hi) ? "1" : undefined}>
              <div className="hole pontoon-hole">
                {h.cards.map((c, ci) => (
                  <PlayingCard
                    key={ci}
                    card={c.card}
                    faceDown={!c.card || localBlind}
                    w={cw}
                    highlight={fx.active ? fx.handWon(idx, hi) : h.status === "pontoon" || h.status === "five_card"}
                    dim={fx.handLost(idx, hi)}
                  />
                ))}
              </div>
              {h.evalLabel && (
                <span className={"hand-mini-total" + (localBlind ? "" : h.status === "bust" ? " bust" : h.status === "pontoon" || h.status === "five_card" ? " gold" : "")}>
                  {localBlind ? "?" : h.evalLabel}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="plate">
        <Avatar botKey={p.botKey} name={p.name} seat={idx} size={big ? 48 : tall ? 32 : 38} active={acting} avatar={p.avatar} />
        <div className="info">
          <div className="name">
            {p.name}
            {isYou && p.name.trim().toLowerCase() !== "you" ? " (You)" : ""}
            {p.isBanker ? " 👑" : ""}
          </div>
          <div className="stack">{!p.busted && <SeatChipStack amount={p.stack} size={big ? "lg" : isYou ? "md" : "sm"} hero={isYou} />}{p.busted ? "BUSTED" : p.stack.toLocaleString()}</div>
        </div>
        {seatBlind && (
          <div className={"seat-blind-badge" + (isYou ? " own" : "")} data-testid={"blind-badge-" + idx}>🙈 BLIND</div>
        )}
        {(p as any).waitingNext && <div className="angry-next" data-testid={"angry-next-" + idx}>😠 Next round</div>}
      </div>

      {isYou && (totalStake > 0 || youTag) && (
        <div className="you-meta">
          {totalStake > 0 && <span className="bet-pill" data-testid={"seat-stake-" + idx}>🪙 {totalStake}</span>}
          {youTag}
        </div>
      )}
      {!isYou && totalStake > 0 && <div className="bet-pill" data-testid={"seat-stake-" + idx}>🪙 {totalStake}</div>}
      {!isYou && anyPontoon && <div className="act-tag gold-tag">👑 PONTOON!</div>}
      {!isYou && !anyPontoon && anyFive && <div className="act-tag gold-tag">✨ 5-CARD TRICK!</div>}
      {!isYou && !anyPontoon && !anyFive && p.lastAction && (
        <div className={"act-tag" + (anyBust ? " bust-tag" : "")}>{p.lastAction}</div>
      )}
    </div>
  );
}
