import { useAuth0 } from "@auth0/auth0-react";
import { Mail } from "lucide-react";
import { useEffect, useState } from "react";
import type { Config } from "../config/environment";
import { ApiError, createClients } from "../services/api";

export function VerificationNotice({ config }: { config: Config }) {
  const { getAccessTokenSilently } = useAuth0();
  const [message, setMessage] = useState(
    "Verify your email to join waiting lists.",
  );
  const [busy, setBusy] = useState(false);
  const [hideButton, setHideButton] = useState(false);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timeout = window.setTimeout(() => setWaiting(false), 60000);
    return () => window.clearTimeout(timeout);
  }, [waiting]);
  async function resend() {
    if (busy || waiting) return;
    setBusy(true);
    try {
      const result = await createClients(config.apis, () =>
        getAccessTokenSilently(),
      ).notification.resendVerification();
      if (result.status === "verified") {
        setHideButton(true);
        setMessage(
          "Email already verified. Sign out and back in to refresh your account.",
        );
      } else if (result.status === "queued") {
        setMessage(
          "Verification requested. Check your inbox and spam, then sign out and back in after verifying.",
        );
        setWaiting(true);
      } else throw Error();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (e instanceof ApiError && e.code === "VERIFICATION_NOT_CONFIGURED") {
        setHideButton(true);
        setMessage(
          "Email verification requests are not set up. Please contact campus IT.",
        );
        return;
      }
      setWaiting(status === 429);
      setMessage(
        status === 429
          ? "Please wait a minute before trying again."
          : status === 401 || status === 403
            ? "Sign out and back in to confirm your account."
            : "Verification is temporarily unavailable. Please try again later.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="notice verification">
      <span role="status">{message}</span>
      {!hideButton && (
        <button className="primary" disabled={busy || waiting} onClick={resend}>
          <Mail aria-hidden="true" />
          {busy
            ? "Requesting…"
            : waiting
              ? "Retry in a minute"
              : "Resend verification email"}
        </button>
      )}
    </aside>
  );
}
