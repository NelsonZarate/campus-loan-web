import type { Config } from "../config/environment";
export interface Device {
  id: string;
  modelId: string;
  brand: string;
  model: string;
  category: string;
  availableUnits?: number;
  totalUnits?: number;
}
export interface WaitlistSubscription {
  id: string;
  modelId: string;
  status: "waiting";
  createdAt: string;
}
export interface Reservation {
  id: string;
  modelId: string;
  deviceId: string;
  status: "RESERVED";
  reservedAt: string;
  dueDate: string;
}
export interface Loan extends Omit<Reservation, "status"> {
  status: "RESERVED" | "COLLECTED" | "RETURNED" | "CANCELLED" | "OVERDUE";
  collectedAt: string | null;
  returnedAt: string | null;
  releasePending?: boolean;
}
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly correlationId: string,
    readonly code?: string,
  ) {
    super("API request failed (" + status + ")");
  }
}
type Options = { correlationId?: string; signal?: AbortSignal };
type Token = () => Promise<string | undefined>;
/** Bind each request to a configured service. Never forward a bearer token on redirects. */
export function createClients(urls: Config["apis"], token?: Token) {
  async function request<T>(
    url: string,
    options: Options = {},
    body?: { modelId: string },
    key?: string,
    method = body ? "POST" : "GET",
  ): Promise<T> {
    const id = options.correlationId ?? crypto.randomUUID();
    const headers = new Headers({ "x-correlation-id": id });
    if (method !== "GET" && !token) throw new ApiError(401, id);
    if (token) {
      const access = await token();
      if (!access) throw new ApiError(401, id);
      headers.set("Authorization", "Bearer " + access);
    }
    if (body) headers.set("Content-Type", "application/json");
    if (key) headers.set("Idempotency-Key", key);
    const response = await fetch(url, {
      headers,
      method,
      body: JSON.stringify(body),
      redirect: "error",
      signal: options.signal,
      cache: "no-store",
    });
    if (!response.ok) {
      const problem =
        response.status === 403 || response.status === 503
          ? await response.json().catch(() => null)
          : null;
      throw new ApiError(
        response.status,
        id,
        typeof problem?.code === "string" ? problem.code : undefined,
      );
    }
    if (response.status === 204) return undefined as T;
    return response.json();
  }
  return {
    catalogue: {
      /** Guests receive model details only. Missing stock is distinct from zero. */
      list: (options?: Options) =>
        request<Device[]>(urls.catalogue + "/devices", options),
    },
    loan: {
      /** The Loan Service determines the scope from the bearer token. */
      list: async (options?: Options) => {
        if (!token)
          throw new ApiError(
            401,
            options?.correlationId ?? crypto.randomUUID(),
          );
        return request<Loan[]>(urls.loan + "/loans", options);
      },
      /** Ask Loan to record the handover using its own timestamp and unit ID. */
      handover: (id: string, action: "collect" | "return", options?: Options) =>
        request<Loan>(
          urls.loan + "/loans/" + encodeURIComponent(id) + "/" + action,
          options,
          undefined,
          undefined,
          "PATCH",
        ),
      /** Reuse the same key when retrying a reservation. */
      reserve: (modelId: string, key: string, options?: Options) =>
        request<Reservation>(urls.loan + "/loans", options, { modelId }, key),
    },
    notification: {
      resendVerification: () =>
        request<{ status: "queued" | "verified" }>(
          urls.notification + "/account/verification-email",
          { signal: AbortSignal.timeout(25000) },
          undefined,
          undefined,
          "POST",
        ),
      /** Join or retrieve the existing subscription for this student and model. */
      joinWaitlist: (modelId: string, options?: Options) =>
        request<WaitlistSubscription>(
          urls.notification + "/waitlist",
          options,
          { modelId },
        ),
    },
  };
}
