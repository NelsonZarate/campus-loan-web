import { useAuth0 } from "@auth0/auth0-react";
import { useEffect, useRef, useState } from "react";
import type { Config } from "../../config/environment";
import { ApiError, createClients, type Loan } from "../../services/api";
import { badges } from "./LoanCard";

/** Reject malformed timestamps before rendering or accepting a handover. */
export function validLoan(row: Loan) {
  return (
    typeof row?.id === "string" &&
    row.id.length > 0 &&
    typeof row.deviceId === "string" &&
    row.deviceId.length > 0 &&
    typeof row.modelId === "string" &&
    row.modelId.length > 0 &&
    Object.hasOwn(badges, row.status) &&
    [
      row.reservedAt,
      row.dueDate,
      ...[row.collectedAt, row.returnedAt].filter((value) => value != null),
    ].every(
      (value) =>
        typeof value === "string" && Number.isFinite(Date.parse(value)),
    )
  );
}

const pollInterval = 15000;

function sameLoans(previous: Loan[] | undefined, rows: Loan[]) {
  return (
    previous?.length === rows.length &&
    previous.every((loan, index) => {
      const next = rows[index];
      return (
        loan.id === next.id &&
        loan.modelId === next.modelId &&
        loan.deviceId === next.deviceId &&
        loan.status === next.status &&
        loan.reservedAt === next.reservedAt &&
        loan.dueDate === next.dueDate &&
        loan.collectedAt === next.collectedAt &&
        loan.returnedAt === next.returnedAt &&
        !!loan.releasePending === !!next.releasePending
      );
    })
  );
}

/** Refresh visible loan lists silently. Pause while staff confirm or save a handover. */
export function useLoans(config: Config, paused = false) {
  const { getAccessTokenSilently } = useAuth0();
  const [names, setNames] = useState(new Map<string, string>());
  const [loans, setLoans] = useState<Loan[]>();
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const loading = !loans && !error;

  // Model names are optional. A catalogue outage must not hide a student's loans.
  useEffect(() => {
    const controller = new AbortController();
    createClients(config.apis)
      .catalogue.list({ signal: controller.signal })
      .then((items) =>
        setNames(
          new Map(items.map((d) => [d.modelId, d.brand + " " + d.model])),
        ),
      )
      .catch(() => {
        /* Keep the model IDs. */
      });
    return () => controller.abort();
  }, [config]);

  const lastRevision = useRef(-1);
  useEffect(() => {
    if (paused) return;
    let pending: AbortController | undefined;
    let timer: number | undefined;
    const client = createClients(config.apis, () => getAccessTokenSilently());

    async function check() {
      if (pending || document.hidden) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const rows = await client.loan.list({
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(30000),
          ]),
        });
        if (controller.signal.aborted) return;
        if (!Array.isArray(rows) || rows.some((row) => !validLoan(row)))
          throw Error("Invalid loan history");
        lastRevision.current = revision;
        setLoans((previous) => (sameLoans(previous, rows) ? previous : rows));
        setError("");
      } catch (reason) {
        if (controller.signal.aborted) return;
        const status = reason instanceof ApiError ? reason.status : 0;
        if (status === 401 || status === 403) {
          setLoans(undefined);
          setError(
            status === 401
              ? "Your session has expired. Sign out and sign in again."
              : "Your account cannot access these loans.",
          );
        } else {
          setError("We could not load your loans. Please try again.");
        }
      } finally {
        if (pending === controller) pending = undefined;
      }
    }

    function visibility() {
      window.clearInterval(timer);
      if (document.hidden) {
        pending?.abort();
        pending = undefined;
        return;
      }
      void check();
      timer = window.setInterval(check, pollInterval);
    }

    // Resuming after a successful PATCH must not overwrite its response with an older read.
    if (lastRevision.current !== revision) {
      visibility();
    } else if (!document.hidden) {
      timer = window.setInterval(check, pollInterval);
    }
    document.addEventListener("visibilitychange", visibility);
    return () => {
      pending?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [config, getAccessTokenSilently, revision, paused]);

  return {
    names,
    loans,
    loading,
    error,
    refresh: () => refresh((n) => n + 1),
    replaceLoan: (updated: Loan) =>
      setLoans((rows) =>
        rows?.map((row) => (row.id === updated.id ? updated : row)),
      ),
  };
}
