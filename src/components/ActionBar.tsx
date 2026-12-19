import { useEffect, useState } from "react";
import type { LegalActions, StakeLimits } from "../lib/types";
import { sfx } from "../audio/sfx";
import { aoa } from "../audio/aoa";

/** Staking bar during UK Pontoon blind-1st-card staking phase. */
export function StakeBar({
  limits,
  send,
  big = false,
}: {
  limits: StakeLimits;
  send: (m: Record<string, unknown>) => void;
  big?: boolean;
}) {
  const defaultVal = Math.min(limits.maxStake, Math.max(limits.minStake, 100));
  const [val, setVal] = useState(defaultVal);
  useEffect(() => {
    setVal((v) => Math.max(limits.minStake, Math.min(limits.maxStake, v || defaultVal)));
  }, [limits.minStake, limits.maxStake, defaultVal]);

  const presets = [25, 50, 100, 250].filter((x) => x >= limits.minStake && x <= limits.maxStake);
  const go = (amt: number) => {
    sfx.unlock();
    sfx.chips(2);
    aoa.playCoinClink(2); // brass coin clinks on the chip bet
    send({ t: "stake", amount: amt });
  };

  return (
    <div className={"actbar stakebar" + (big ? " big" : "")} data-testid="stake-bar">
      <div className="buy-row">
        <span className="buy-label">Stake on 1st card:</span>
        <div className="quick-row stake-step-row">
          <button className="qbtn step-btn" data-testid="stake-minus" aria-label="Decrease stake by 25" disabled={val <= limits.minStake} onClick={() => setVal((v) => Math.max(limits.minStake, v - 25))}>−</button>
          {presets.map((p) => (
            <button key={p} className={"qbtn" + (val === p ? " on" : "")} data-testid={"stake-preset-" + p} onClick={() => setVal(p)}>
              {p}
            </button>
          ))}
          <button className="qbtn step-btn" data-testid="stake-plus" aria-label="Increase stake by 25" disabled={val >= limits.maxStake} onClick={() => setVal((v) => Math.min(limits.maxStake, v + 25))}>+</button>
        </div>
      </div>
      <div className="act-row">
        <button className="act raise stake-go stake-start-pulse" data-testid="btn-stake" onClick={() => go(val)}>
          ▶ START · STAKE {val}
        </button>
      </div>
    </div>
  );
}

/** Main UK Pontoon turn buttons: TWIST / STICK / BUY (with slider) / SPLIT. */
export function ActionBar({
  legal,
  minStick,
  send,
  big = false,
}: {
  legal: LegalActions;
  minStick: number;
  send: (m: Record<string, unknown>) => void;
  big?: boolean;
}) {
  const [buyOpen, setBuyOpen] = useState(false);
  const [buyAmt, setBuyAmt] = useState(legal.maxBuy || legal.minBuy);

  useEffect(() => {
    setBuyOpen(false);
    setBuyAmt(legal.maxBuy || legal.minBuy);
  }, [legal.handIndex, legal.canBuy, legal.maxBuy, legal.minBuy]);

  const act = (action: "twist" | "stick" | "buy" | "split", amount?: number) => {
    sfx.unlock();
    if (action === "buy" || action === "split") { sfx.chips(3); aoa.playCoinClink(3); }
    else if (action === "twist") sfx.deal(1);
    else sfx.knock();
    send({ t: "act", action, ...(amount !== undefined ? { amount } : {}) });
  };

  return (
    <div className={"actbar" + (big ? " big" : "")} data-testid="action-bar">
      {buyOpen && legal.canBuy && (
        <div className="buy-row" data-testid="buy-drawer">
          <div className="buy-top">
            <span>Buy card face-down: <b>+{buyAmt}</b> Acid Chips</span>
            <span className="muted">(max {legal.maxBuy})</span>
          </div>
          <input
            type="range"
            min={legal.minBuy}
            max={legal.maxBuy}
            step={1}
            value={buyAmt}
            data-testid="buy-slider"
            onChange={(e) => setBuyAmt(Number(e.target.value))}
          />
          <div className="quick-row">
            <button className="qbtn" onClick={() => setBuyAmt(legal.minBuy)}>Min ({legal.minBuy})</button>
            <button className="qbtn" onClick={() => setBuyAmt(Math.max(legal.minBuy, Math.round(legal.maxBuy / 2)))}>Half</button>
            <button className="qbtn" onClick={() => setBuyAmt(legal.maxBuy)}>Max ({legal.maxBuy})</button>
            <button className="act raise buy-confirm" data-testid="btn-buy-confirm" onClick={() => { setBuyOpen(false); act("buy", buyAmt); }}>
              CONFIRM BUY +{buyAmt}
            </button>
          </div>
        </div>
      )}

      <div className="act-row">
        <button
          className="act call twist-btn"
          data-testid="btn-twist"
          disabled={!legal.canTwist}
          onClick={() => act("twist")}
        >
          🃏 TWIST
        </button>

        <button
          className="act stick-btn"
          data-testid="btn-stick"
          disabled={!legal.canStick}
          title={legal.canStick ? "End your turn on this hand" : "Need " + minStick + "+ to stick"}
          onClick={() => act("stick")}
        >
          ✋ {legal.canStick ? "STICK" : "STICK (" + minStick + "+)"}
        </button>

        {legal.canBuy && (
          <button
            className={"act raise buy-btn" + (buyOpen ? " on" : "")}
            data-testid="btn-buy"
            onClick={() => {
              if (legal.minBuy === legal.maxBuy) act("buy", legal.maxBuy);
              else setBuyOpen((o) => !o);
            }}
          >
            💰 BUY
          </button>
        )}

        {legal.canSplit && (
          <button
            className="act split-btn"
            data-testid="btn-split"
            onClick={() => act("split")}
          >
            ✂️ SPLIT
          </button>
        )}
      </div>
    </div>
  );
}
