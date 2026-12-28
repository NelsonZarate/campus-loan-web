import { useAuth0 } from "@auth0/auth0-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, RefreshCw } from "lucide-react";
import type { Config } from "../../config/environment";
import { ApiError, createClients, type Loan } from "../../services/api";
import { imageFor } from "../catalogue/DeviceCard";

const badges = {
  RESERVED: ["Reserved", "low"],
  COLLECTED: ["Collected", "available"],
  RETURNED: ["Returned", "unknown"],
  CANCELLED: ["Cancelled", "unknown"],
  OVERDUE: ["Overdue", "empty"],
} as const;

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZoneName: "short",
});

function LoanTime({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <time dateTime={value}>{date.format(new Date(value))}</time>
      </dd>
    </div>
  );
}

function LoanCard({ loan, name }: { loan: Loan; name?: string }) {
  const [status, colour] = badges[loan.status];
  return (
    <article className="loan-card">
      <div className="loan-summary">
        <img src={imageFor(loan)} alt="" />
        <div>
          <span className={"badge " + colour}>{status}</span>
          <h3>{name ?? loan.modelId}</h3>
          <span className="brand">Device {loan.deviceId}</span>
        </div>
      </div>
      <dl>
        <LoanTime label="Reserved on" value={loan.reservedAt} />
        <LoanTime label="Collected on" value={loan.collectedAt} />
        <LoanTime label="Returned on" value={loan.returnedAt} />
        {loan.status !== "CANCELLED" && (
          <LoanTime
            label={loan.status === "RETURNED" ? "Due date" : "Return by"}
            value={loan.dueDate}
          />
        )}
      </dl>
    </article>
  );
}

export function MyLoans({ config }: { config: Config }) {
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

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(30000),
    ]);
    setError("");
    setLoans(undefined);
    createClients(config.apis, () => getAccessTokenSilently())
      .loan.list({ signal })
      .then((rows) => {
        if (
          !Array.isArray(rows) ||
          rows.some(
            (row) =>
              !row?.id ||
              !row.deviceId ||
              !row.modelId ||
              !Object.hasOwn(badges, row.status) ||
              [
                row.reservedAt,
                row.dueDate,
                ...[row.collectedAt, row.returnedAt].filter(
                  (value) => value != null,
                ),
              ].some((value) => !Number.isFinite(Date.parse(value))),
          )
        )
          throw Error("Invalid loan history");
        if (!controller.signal.aborted) setLoans(rows);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        const status = reason instanceof ApiError ? reason.status : 0;
        setError(
          status === 401
            ? "Your session has expired. Sign out and sign in again."
            : status === 403
              ? "Your account cannot access My Loans."
              : "We could not load your loans. Please try again.",
        );
      });
    return () => controller.abort();
  }, [config, getAccessTokenSilently, revision]);

  const completed = (l: Loan) =>
    l.status === "RETURNED" || l.status === "CANCELLED";
  const history = loans?.filter(completed);
  const active = loans?.filter((l) => !completed(l));
  return (
    <>
      <section className="hero loans-hero">
        <div className="eyebrow">
          <CalendarClock />
          48-hour loans
        </div>
        <h1>
          My Loans<span>.</span>
        </h1>
        <p>Check your collection times and return deadlines.</p>
      </section>
      <div className="toolbar">
        <Link to="/">Back to catalogue</Link>
        <div className="updates">
          <button disabled={loading} onClick={() => refresh((n) => n + 1)}>
            <RefreshCw />
            {error ? "Retry" : "Refresh loans"}
          </button>
        </div>
      </div>
      {loading && <p role="status">Loading your loans…</p>}
      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      {loans?.length === 0 && (
        <div className="notice" role="status">
          You have no loans yet. <Link to="/">Browse devices</Link>
        </div>
      )}
      {[
        { title: "Active loans", rows: active },
        { title: "Loan history", rows: history },
      ].map(
        ({ title, rows }) =>
          rows &&
          rows.length > 0 && (
            <section key={title} className="loan-group" aria-label={title}>
              <h2>
                {title} <small>{rows.length}</small>
              </h2>
              <div className="grid">
                {rows.map((loan) => (
                  <LoanCard
                    key={loan.id}
                    loan={loan}
                    name={names.get(loan.modelId)}
                  />
                ))}
              </div>
            </section>
          ),
      )}
    </>
  );
}
