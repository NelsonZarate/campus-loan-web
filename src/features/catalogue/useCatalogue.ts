import { useAuth0 } from "@auth0/auth0-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Config } from "../../config/environment";
import { ApiError, createClients, type Device } from "../../services/api";

/** Fetch fresh data on demand and poll only while the signed-in catalogue is visible. */
export function useCatalogue(config: Config) {
  const { isAuthenticated, getAccessTokenSilently } = useAuth0();
  const [items, setItems] = useState<Device[]>();
  const [updated, setUpdated] = useState<Date>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    try {
      const api = createClients(
        config.apis,
        isAuthenticated ? () => getAccessTokenSilently() : undefined,
      );
      const rows = await api.catalogue.list({ signal: controller.signal });
      if (!Array.isArray(rows) || controller.signal.aborted) throw Error();
      if (pending.current === controller) {
        setItems(rows);
        setError("");
        setUpdated(new Date());
      }
    } catch (e) {
      if (pending.current === controller) {
        setError(
          e instanceof ApiError && e.status === 401
            ? "Your session has expired. Sign out and sign in again."
            : "Could not update the catalogue. Check your connection and try again.",
        );
      }
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === controller) {
        pending.current = null;
        setLoading(false);
      }
    }
  }, [config, isAuthenticated, getAccessTokenSilently]);

  useEffect(() => {
    let timer: number | undefined;
    function resume() {
      window.clearInterval(timer);
      if (document.hidden) return;
      void refresh();
      if (isAuthenticated) timer = window.setInterval(refresh, 60000);
    }
    resume();
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      pending.current?.abort();
      pending.current = null;
    };
  }, [isAuthenticated, refresh]);
  // A poll started before a reservation may return the old stock.
  async function refreshAfterReservation() {
    pending.current?.abort();
    pending.current = null;
    await refresh();
  }
  return { items, updated, error, loading, refresh, refreshAfterReservation };
}
