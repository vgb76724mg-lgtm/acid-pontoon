import { useEffect, useState } from "react";
import { QR } from "../components/QR";
import "./tvIntervalQr.css";

/**
 * Big, crisp join QR for the TV:
 *  - lobby (waiting for the first hand/round): large card in the middle of the table
 *  - between hands/rounds (showdown): smaller card tucked in the top-right of the table area so the
 *    winner spotlight + winning-hand highlight in the middle stay fully visible
 *  - during an active hand: hidden (the side-panel QR stays available)
 *  - host "QR" toggle in the TV header shows/hides the big card at any time (pause / invite moment)
 */
export function TvIntervalQr({ url, code, phase, game, show, onClose }: { url: string; code: string; phase: string; game: string; show: boolean; onClose?: () => void }) {
  const between = phase === "showdown";
  if (!show) return null;
  const corner = false; // always the clean centred big card (never a corner duplicate)
  const pontoon = game === "Acid Pontoon";
  const kicker = phase === "waiting"
    ? "SCAN WITH PHONE TO PLAY"
    : between
      ? (pontoon ? "BETWEEN ROUNDS · SCAN TO JOIN NEXT ROUND" : "BETWEEN HANDS · SCAN TO JOIN NEXT HAND")
      : "SCAN TO JOIN";
  return (
    <>
    {/* OLL-341: tapping the dark backdrop hides the big QR for this round break */}
    {onClose && <div className="tv-interval-backdrop" data-testid="tv-interval-backdrop" onClick={onClose} aria-hidden="true" />}
    <div className={"tv-interval-qr" + (corner ? " corner" : "")} data-testid="tv-interval-qr" data-mode="big" aria-label={"Scan to join " + game}>
      {onClose && (
        <button type="button" className="tv-interval-close" onClick={onClose} aria-label="Close QR" title="Close QR" data-testid="tv-interval-close">✕</button>
      )}
      <div className="tv-interval-kicker">{kicker}</div>
      <QR url={url} size={corner ? 170 : 300} testId="tv-interval-qr-svg" />
      <div className="tv-interval-code">Room <b>{code}</b></div>
      {!corner && <div className="tv-interval-hint">Point your phone camera here · no login · no app install</div>}
      {onClose && <a className="tv-interval-phone" href="/play" data-testid="tv-interval-phone">← Play on This Phone</a>}
    </div>
    </>
  );
}

/** Host override for the big TV QR: null = automatic (lobby + between hands), true/false = forced. Back to automatic on each phase change. */
export function useTvQrToggle(phase: string | undefined) {
  const st = useState<boolean | null>(null);
  const [, set] = st;
  useEffect(() => { set(null); }, [phase]);
  return st;
}
