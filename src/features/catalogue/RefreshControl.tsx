import { useAuth0 } from "@auth0/auth0-react";
import { RefreshCw } from "lucide-react";
import type { useCatalogue } from "./useCatalogue";

type Props = Pick<
  ReturnType<typeof useCatalogue>,
  "loading" | "updated" | "refresh"
>;
export function RefreshControl({ loading, updated, refresh }: Props) {
  const { isAuthenticated } = useAuth0();
  if (!updated) return null;
  return (
    <div className="updates">
      <button disabled={loading} onClick={refresh}>
        <RefreshCw />
        {loading
          ? "Updating…"
          : isAuthenticated
            ? "Refresh stock"
            : "Refresh catalogue"}
      </button>
      <span>
        Last updated{" "}
        <time dateTime={updated.toISOString()}>
          {updated.toLocaleTimeString("en-GB")}
        </time>
      </span>
    </div>
  );
}
