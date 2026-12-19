import { useEffect, useRef, useState } from "react";
import { attachInviteHint } from "../lib/inviteShare";
import { inviteFeedback, shareInvite } from "../lib/inviteShare";

/** One-tap Invite Friend button. `getUrl` returns the live join link at tap time. */
export function InviteFriendButton({ game, getUrl, className, compact, testId, label }: {
  game: string; getUrl: () => string; className?: string; compact?: boolean; testId?: string; label?: string;
}) {
  const [fb, setFb] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  // Once-per-phone first-time prompt: "Tap to text a mate your table link"
  useEffect(() => attachInviteHint(btnRef.current), []);
  const onTap = async () => {
    const url = getUrl();
    const msg = inviteFeedback(await shareInvite(game, url), url);
    if (!msg) return;
    setFb(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFb(null), 2500);
  };
  return (
    <>
      <button ref={btnRef} type="button" className={"invite-friend-btn" + (className ? " " + className : "")} data-testid={testId || "btn-invite-friend"}
        aria-label={"Invite a friend to " + game} title="Invite Friend — share your table link" onClick={onTap}>
        {label ?? (compact ? "📲 Invite" : "📲 Invite Friend")}
      </button>
      {fb && <div className="invite-friend-fb" role="status" data-testid="invite-feedback">{fb}</div>}
    </>
  );
}
