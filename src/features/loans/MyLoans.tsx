import { Link } from "react-router-dom";
import { CalendarClock, RefreshCw } from "lucide-react";
import type { Config } from "../../config/environment";
import type { Loan } from "../../services/api";
import { LoanCard } from "./LoanCard";
import { useLoans } from "./useLoans";

export function MyLoans({ config }: { config: Config }) {
  const { loans, names, loading, error, refresh } = useLoans(config);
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
          <button disabled={loading} onClick={refresh}>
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
