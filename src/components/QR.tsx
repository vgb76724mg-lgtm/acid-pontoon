import { useMemo } from "react";
import { qrSvgPath } from "../lib/qr";
/** Big, high-contrast offline QR code (inline SVG, no external image APIs). */
export function QR({ url, size = 240, testId = "qr" }: { url: string; size?: number; testId?: string }) {
  const qr = useMemo(() => qrSvgPath(url), [url]);
  return (
    <svg data-testid={testId} data-url={url} width={size} height={size} viewBox={"0 0 " + qr.size + " " + qr.size} shapeRendering="crispEdges" role="img" aria-label={"QR code for " + url} style={{ display: "block", background: "#fff", borderRadius: 10 }}>
      <rect width={qr.size} height={qr.size} fill="#ffffff" />
      <path d={qr.d} fill="#000000" />
    </svg>
  );
}
