import { useAuth0 } from "@auth0/auth0-react";
import { useRef, useState } from "react";
import { ClipboardList, RefreshCw, Search, X } from "lucide-react";
import { Dialog } from "../../Dialog";
import type { Config } from "../../config/environment";
import { ApiError, createClients, type Loan } from "../../services/api";
import { LoanCard, reference } from "./LoanCard";
import { useLoans, validLoan } from "./useLoans";

function nextStep(loan: Loan) {
  switch (loan.status) {
    case "RESERVED":
      return {
        action: "collect",
        label: "Mark Collected",
        confirm: "Confirm collection",
      } as const;
    case "COLLECTED":
    case "OVERDUE":
      return {
        action: "return",
        label: "Mark Returned",
        confirm: "Confirm return",
      } as const;
    case "RETURNED":
      if (loan.releasePending)
        return {
          action: "return",
          label: "Retry stock update",
          confirm: "Confirm retry",
        } as const;
  }
}

function failure(reason: unknown) {
  switch (reason instanceof ApiError && reason.status) {
    case 401:
      return "Your session has expired. Sign out and sign in again.";
    case 403:
      return "Only staff can record a handover.";
    case 404:
      return "This loan no longer exists. Check the updated list.";
    case 409:
      return "The loan has changed. Check its current status before continuing.";
    default:
      return "We could not confirm the update. Check the latest loan and stock status before retrying.";
  }
}

export function StaffDashboard({ config }: { config: Config }) {
  const { getAccessTokenSilently } = useAuth0();
  const [query, setQuery] = useState("");
  const [selected, select] = useState<Loan>();
  const [saving, setSaving] = useState(false);
  const { loans, names, loading, error, refresh, replaceLoan } = useLoans(
    config,
    !!selected || saving,
  );
  const locked = useRef(false);
  const [notice, setNotice] = useState<{ message: string; failed: boolean }>();
  const step = selected && nextStep(selected);

  async function submit() {
    if (!selected || !step || locked.current) return;
    locked.current = true;
    setSaving(true);
    setNotice(undefined);
    select(undefined);
    try {
      const client = createClients(config.apis, () => getAccessTokenSilently());
      const result = await client.loan.handover(selected.id, step.action, {
        signal: AbortSignal.timeout(30000),
      });
      const collect = step.action === "collect";
      if (
        !validLoan(result) ||
        result.id !== selected.id ||
        result.deviceId !== selected.deviceId ||
        result.modelId !== selected.modelId ||
        !result.collectedAt ||
        (collect
          ? result.status !== "COLLECTED"
          : result.status !== "RETURNED" ||
            !result.returnedAt ||
            result.releasePending)
      )
        throw Error("Unexpected handover response");
      replaceLoan(result);
      const outcome = collect
        ? "Collection recorded"
        : selected.releasePending
          ? "Stock updated"
          : "Return recorded";
      setNotice({
        message: outcome + " for " + result.deviceId + ".",
        failed: false,
      });
    } catch (reason) {
      setNotice({ message: failure(reason), failed: true });
      refresh();
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  const term = query.trim().toLowerCase();
  const rows = loans?.filter((loan) =>
    [loan.deviceId, loan.modelId, loan.id, names.get(loan.modelId)]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
  const groups = [
    {
      title: "Stock update pending",
      rows: rows?.filter((l) => l.releasePending),
    },
    {
      title: "Awaiting collection",
      rows: rows?.filter((l) => l.status === "RESERVED"),
    },
    {
      title: "On loan",
      rows: rows?.filter(
        (l) => l.status === "COLLECTED" || l.status === "OVERDUE",
      ),
    },
    {
      title: "Recent returns",
      rows: rows?.filter((l) => l.status === "RETURNED" && !l.releasePending),
    },
  ];
  return (
    <>
      <section className="hero loans-hero">
        <div className="eyebrow">
          <ClipboardList />
          Device handovers
        </div>
        <h1>
          Staff Dashboard<span>.</span>
        </h1>
        <p>
          Match the booking reference and device ID before confirming a
          handover.
        </p>
      </section>
      <div className="toolbar">
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label="Search loans"
            placeholder="Device or booking reference"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="updates">
          <button
            disabled={loading || saving}
            onClick={() => {
              setNotice(undefined);
              refresh();
            }}
          >
            <RefreshCw />
            {error ? "Retry" : "Refresh loans"}
          </button>
        </div>
      </div>
      {notice && (
        <div
          className="handover-toast"
          role={notice.failed ? "alert" : "status"}
        >
          {notice.message}
          <button
            aria-label="Dismiss message"
            onClick={() => setNotice(undefined)}
          >
            <X />
          </button>
        </div>
      )}
      {saving && <p role="status">Saving handover…</p>}
      {loading && <p role="status">Loading loans…</p>}
      {error && (
        <div role="alert" className="notice">
          {error}
        </div>
      )}
      {loans && !groups.some((g) => g.rows?.length) && (
        <div className="notice" role="status">
          {term
            ? "No loans match your search."
            : "No active loans or recent returns."}
        </div>
      )}
      {groups.map(
        (group) =>
          group.rows &&
          group.rows.length > 0 && (
            <section
              key={group.title}
              className="loan-group"
              aria-label={group.title}
            >
              <h2>
                {group.title} <small>{group.rows.length}</small>
              </h2>
              <div className="grid">
                {group.rows.map((loan) => {
                  const action = nextStep(loan);
                  return (
                    <LoanCard
                      key={loan.id}
                      loan={loan}
                      name={names.get(loan.modelId)}
                    >
                      {action && (
                        <div className="booking">
                          <button
                            className="primary"
                            disabled={saving || !!error}
                            onClick={() => {
                              setNotice(undefined);
                              select(loan);
                            }}
                          >
                            {action.label}
                          </button>
                        </div>
                      )}
                    </LoanCard>
                  );
                })}
              </div>
            </section>
          ),
      )}
      {selected && step && (
        <Dialog close={() => select(undefined)}>
          <h2 id="dialog-title">{step.confirm}</h2>
          <p>
            <strong>{names.get(selected.modelId) ?? selected.modelId}</strong>
            <br />
            Device {selected.deviceId}
            <br />
            Booking {reference(selected)}
          </p>
          <p>
            {selected.releasePending
              ? "The return is recorded. Retry the stock update only?"
              : step.action === "collect"
                ? "Has the student collected this device?"
                : "Has the student returned this device? It will become available again."}
          </p>
          <div className="booking-actions">
            <button onClick={() => select(undefined)}>Cancel</button>
            <button className="primary" disabled={saving} onClick={submit}>
              {step.confirm}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
