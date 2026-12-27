import { useAuth0 } from "@auth0/auth0-react";
import { LockKeyhole } from "lucide-react";
import type { Device } from "../../services/api";

export function AvailabilityBadge({
  item,
  stale,
}: {
  item: Device;
  stale: boolean;
}) {
  const { isAuthenticated, loginWithRedirect } = useAuth0();
  if (!isAuthenticated)
    return (
      <button className="stock" onClick={() => void loginWithRedirect()}>
        <LockKeyhole />
        Sign in to see availability
      </button>
    );
  const count = availableCount(item, stale);
  if (count === undefined)
    return <span className="badge unknown">Availability unavailable</span>;
  if (count === 0) return <span className="badge empty">Out of stock</span>;
  if (count === 1)
    return <span className="badge low">Last unit available</span>;
  return <span className="badge available">{count} available</span>;
}

export function availableCount(item: Device, stale: boolean) {
  const { availableUnits: count, totalUnits: total } = item;
  if (
    stale ||
    count === undefined ||
    total === undefined ||
    !Number.isInteger(count) ||
    !Number.isInteger(total) ||
    count < 0 ||
    count > total
  )
    return undefined;
  return count;
}
