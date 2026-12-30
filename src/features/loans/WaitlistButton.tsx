import { VerificationNotice } from "../../auth/VerificationNotice";
import { useAuth0 } from "@auth0/auth0-react";
import { Bell, CheckCircle2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Config } from "../../config/environment";
import { ApiError, createClients } from "../../services/api";

const messages: Record<number, string> = {
  401: "Your session has expired. Sign out and sign in again.",
  403: "This account cannot join the waiting list. Check your student role.",
  404: "This model is no longer listed.",
  409: "Stock has changed. Check availability before booking.",
};

const profileErrors: Record<string, string> = {
  EMAIL_UNVERIFIED:
    "Auth0 shows your email as unverified. Verify your address, then sign out and back in.",
  EMAIL_UNAVAILABLE:
    "Auth0 did not provide your email or its verification status. Sign out and sign in again.",
  PROFILE_DENIED:
    "Auth0 could not confirm your profile. Sign out and sign in again.",
};

/** Join the current model's waiting list without collecting personal details. */
export function WaitlistButton({
  config,
  modelId,
  refresh,
}: {
  config: Config;
  modelId: string;
  refresh: () => Promise<void>;
}) {
  const { getAccessTokenSilently, user } = useAuth0();
  const [step, setStep] = useState<"ready" | "sending" | "joined">("ready");
  const [error, setError] = useState("");
  const [unverified, setUnverified] = useState(false);
  const busy = useRef(false);

  async function join() {
    if (busy.current) return;
    busy.current = true;
    setStep("sending");
    setError("");
    setUnverified(false);
    try {
      const api = createClients(config.apis, () => getAccessTokenSilently());
      const entry = await api.notification.joinWaitlist(modelId, {
        signal: AbortSignal.timeout(30000),
      });
      if (
        !entry?.id ||
        entry.modelId !== modelId ||
        entry.status !== "waiting" ||
        !Number.isFinite(Date.parse(entry.createdAt))
      )
        throw Error("Invalid subscription");
      setStep("joined");
    } catch (reason) {
      const status = reason instanceof ApiError ? reason.status : 0;
      setUnverified(
        reason instanceof ApiError &&
          status === 403 &&
          reason.code === "EMAIL_UNVERIFIED" &&
          !!user?.sub?.startsWith("auth0|"),
      );
      setError(
        (reason instanceof ApiError &&
        reason.code &&
        Object.hasOwn(profileErrors, reason.code)
          ? profileErrors[reason.code]
          : undefined) ??
          messages[status] ??
          "We couldn’t confirm your place. Please try again.",
      );
      if (status === 404 || status === 409) await refresh();
      setStep("ready");
      busy.current = false;
    }
  }

  if (step === "joined")
    return (
      <div className="receipt" role="status">
        <strong>
          <CheckCircle2 aria-hidden="true" /> You’re on the waiting list
        </strong>
        <span>You can book this model when it becomes available.</span>
      </div>
    );
  return (
    <>
      {error && !unverified && <p role="alert">{error}</p>}
      <button
        type="button"
        className="primary"
        disabled={step === "sending"}
        onClick={join}
      >
        <Bell aria-hidden="true" />
        {step === "sending"
          ? "Joining waiting list…"
          : "Notify me when available"}
      </button>
      {unverified && <VerificationNotice config={config} />}
    </>
  );
}
