export function Logo({ size = 24 }: { size?: number }) {
  return (
    <span className="logo" style={{ fontSize: size }}>
      <span className="logo-mark" aria-hidden="true">21</span>
      <span>ACID <b>PONTOON</b></span>
    </span>
  );
}

export function FreeBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span className={"free-badge" + (compact ? " compact" : "")} data-testid="free-badge">
      FREE PLAY · NO REAL MONEY · ACID CHIPS
    </span>
  );
}
