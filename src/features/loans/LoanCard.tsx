import type { ReactNode } from "react";
import type { Loan } from "../../services/api";
import { imageFor } from "../catalogue/DeviceCard";

export const badges = {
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

/** A short reference for matching a student booking at the counter. */
export function reference(loan: Loan) {
  return loan.id.slice(0, 10).toUpperCase();
}

export function LoanCard({
  loan,
  name,
  children,
}: {
  loan: Loan;
  name?: string;
  children?: ReactNode;
}) {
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
        <div>
          <dt>Booking reference</dt>
          <dd>{reference(loan)}</dd>
        </div>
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
      {children}
    </article>
  );
}
