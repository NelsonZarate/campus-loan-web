import { useAuth0 } from "@auth0/auth0-react";
import { useRef, useState } from "react";
import { CalendarCheck, CheckCircle2 } from "lucide-react";
import {
  ApiError,
  createClients,
  type Device,
  type Reservation,
} from "../../services/api";
import type { Config } from "../../config/environment";

import { WaitlistButton } from "./WaitlistButton";

interface Props {
  config: Config;
  device: Device;
  stock: number | undefined;
  refresh: () => Promise<void>;
}
type Step = "ready" | "confirm" | "sending" | "uncertain" | "failed";

/** One explicit confirmation per booking. Keep the same request key after an uncertain result. */
export function ReservationPanel({ config, device, stock, refresh }: Props) {
  const { getAccessTokenSilently, user } = useAuth0();
  const { modelId } = device;
  const available = (stock ?? 0) > 0;
  const storageKey = JSON.stringify([
    "pending-loan",
    config.apis.loan,
    user?.sub,
    modelId,
  ]);
  const [step, setStep] = useState<Step>(() => {
    try {
      return sessionStorage.getItem(storageKey) ? "uncertain" : "ready";
    } catch {
      return "ready";
    }
  });
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState<Reservation>();
  const busy = useRef(false);

  async function submit() {
    if (
      busy.current ||
      (step !== "uncertain" && (!available || step !== "confirm"))
    )
      return;
    busy.current = true;
    setStep("sending");
    setMessage("");
    try {
      let key: string;
      try {
        key = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
        sessionStorage.setItem(storageKey, key);
      } catch {
        setMessage("Enable session storage to reserve a device safely.");
        setStep("failed");
        return;
      }
      const api = createClients(config.apis, () => getAccessTokenSilently());
      const result = await api.loan.reserve(modelId, key, {
        signal: AbortSignal.timeout(30000),
      });
      if (
        !result?.id ||
        !result.deviceId ||
        result.modelId !== modelId ||
        result.status !== "RESERVED" ||
        !Number.isFinite(Date.parse(result.dueDate))
      )
        throw Error("Invalid reservation response");
      sessionStorage.removeItem(storageKey);
      setReceipt(result);
    } catch (error) {
      if (
        error instanceof ApiError &&
        [400, 401, 403, 404, 409].includes(error.status)
      ) {
        sessionStorage.removeItem(storageKey);
        const messages: Record<number, string> = {
          400: "The reservation request was invalid.",
          401: "Your session has expired. Sign out and sign in again.",
          403: "Only students can reserve devices.",
          404: "This model is no longer available.",
          409: "Reservation conflict. Check the latest availability before trying again.",
        };
        setMessage(messages[error.status]);
        setStep("failed");
      } else {
        setStep("uncertain");
      }
    } finally {
      busy.current = false;
      await refresh();
    }
  }
  if (receipt)
    return (
      <div className="receipt" role="status">
        <strong>
          <CheckCircle2 /> Reservation confirmed
        </strong>
        <span>Device {receipt.deviceId}</span>
        <span>
          Return by{" "}
          <time dateTime={receipt.dueDate}>
            {new Intl.DateTimeFormat("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              timeZoneName: "short",
            }).format(new Date(receipt.dueDate))}
          </time>
        </span>
      </div>
    );
  if (step === "sending") return <p role="status">Reserving your device…</p>;
  if (step === "uncertain")
    return (
      <div className="booking">
        <p role="alert">
          We could not confirm the result. Retry the same request to avoid a
          duplicate reservation.
        </p>
        <button className="primary" onClick={submit}>
          Retry reservation
        </button>
      </div>
    );
  if (stock === undefined && !message) return null;
  return (
    <div className="booking">
      {message && <p role="alert">{message}</p>}
      {stock === 0 && (
        <WaitlistButton config={config} modelId={modelId} refresh={refresh} />
      )}
      {available &&
        (step === "confirm" ? (
          <>
            <p>
              Reserve one {device.model} now? Your 48 hours start when you
              confirm.
            </p>
            <div className="booking-actions">
              <button onClick={() => setStep("ready")}>Cancel</button>
              <button className="primary" onClick={submit}>
                Confirm reservation
              </button>
            </div>
          </>
        ) : (
          <button
            className="primary"
            onClick={() => {
              setMessage("");
              setStep("confirm");
            }}
          >
            <CalendarCheck />
            Reserve for 48 hours
          </button>
        ))}
    </div>
  );
}
