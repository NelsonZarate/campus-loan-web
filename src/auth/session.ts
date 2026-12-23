import { useAuth0 } from "@auth0/auth0-react";
import { useEffect, useState } from "react";
export type Role = "staff" | "student";
/** Read display permissions only. Authorisation is enforced by each API. */
export function roleList(value: unknown): Role[] {
  return Array.isArray(value)
    ? value.filter((r): r is Role => r === "student" || r === "staff")
    : [];
}
/** Support tenants that add the roles claim to the access token only. */
export function useUserRoles(claim: string) {
  const { user, isAuthenticated, getAccessTokenSilently } = useAuth0();
  const [fallback, setFallback] = useState<{ sub?: string; roles: Role[] }>();
  const sub = user?.sub;
  const value = user?.[claim];
  useEffect(() => {
    let live = true;
    if (isAuthenticated && value === undefined) {
      getAccessTokenSilently()
        .then((token) => {
          if (!token) throw Error();
          const payload = token
            .split(".")[1]
            .replace(/-/g, "+")
            .replace(/_/g, "/");
          const claims = JSON.parse(atob(payload));
          if (live) setFallback({ sub, roles: roleList(claims[claim]) });
        })
        .catch(() => {
          if (live) setFallback({ sub, roles: [] });
        });
    } else setFallback(undefined);
    return () => {
      live = false;
    };
  }, [claim, getAccessTokenSilently, isAuthenticated, sub, value]);
  if (!isAuthenticated) return [];
  if (value !== undefined) return roleList(value);
  return fallback && fallback.sub === sub ? fallback.roles : null;
}
