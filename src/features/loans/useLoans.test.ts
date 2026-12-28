// @vitest-environment jsdom
import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLoans } from "./useLoans";

const auth = vi.hoisted(() => ({
  getAccessTokenSilently: vi.fn(async () => "test"),
}));
vi.mock("@auth0/auth0-react", () => ({ useAuth0: () => auth }));
const config = {
  claim: "roles",
  clientId: "test",
  domain: "test.example",
  audience: "test",
  apis: { catalogue: "", loan: "", notification: "" },
};
const loan = {
  id: "a",
  deviceId: "device-1",
  modelId: "model",
  status: "RESERVED",
  reservedAt: "2026-12-27T10:00:00Z",
  dueDate: "2026-12-29T10:00:00Z",
  collectedAt: null,
  returnedAt: null,
} as const;
const collected = {
  ...loan,
  status: "COLLECTED",
  collectedAt: "2026-12-27T11:00:00Z",
} as const;
const list = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  list.mockReset().mockImplementation(async () => Response.json([loan]));
  vi.stubGlobal("fetch", (url: string) =>
    url.endsWith("/devices") ? Response.json([]) : list(),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function tick(ms = 15000) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
function mount() {
  return renderHook((paused: boolean) => useLoans(config, paused), {
    initialProps: false,
  });
}

it("keeps unchanged rows and follows collection, return and stock confirmation", async () => {
  const { result } = mount();
  await tick(0);
  const first = result.current.loans;
  expect(first).toEqual([loan]);
  await tick();
  expect(list).toHaveBeenCalledTimes(2);
  expect(result.current.loans).toBe(first);
  const returned = {
    ...collected,
    status: "RETURNED",
    returnedAt: "2026-12-27T12:00:00Z",
  };
  for (const rows of [
    [collected],
    [{ ...returned, releasePending: true }],
    [returned],
    [],
    [loan],
  ]) {
    list.mockResolvedValueOnce(Response.json(rows));
    await tick();
    expect(result.current.loans).toEqual(rows);
  }
});
it("pauses in a hidden tab, checks on return and stops on unmount", async () => {
  const { unmount } = mount();
  await tick(0);
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));
  await tick(60000);
  expect(list).toHaveBeenCalledTimes(1);
  hidden.mockReturnValue(false);
  fireEvent(document, new Event("visibilitychange"));
  await tick(0);
  expect(list).toHaveBeenCalledTimes(2);
  unmount();
  await tick(30000);
  expect(list).toHaveBeenCalledTimes(2);
});
it("ignores an old read while staff confirm and save a handover", async () => {
  const { result, rerender } = mount();
  await tick(0);
  let finish!: (response: Response) => void;
  list.mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  await tick();
  await tick();
  expect(list).toHaveBeenCalledTimes(2);
  expect(result.current.loading).toBe(false);
  rerender(true);
  await tick(30000);
  expect(list).toHaveBeenCalledTimes(2);
  act(() => result.current.replaceLoan(collected));
  rerender(false);
  await act(async () => finish(Response.json([loan])));
  expect(result.current.loans).toEqual([collected]);
  list.mockResolvedValueOnce(Response.json([]));
  await tick();
  expect(result.current.loans).toEqual([]);
});
it("keeps the previous list during an outage, recovers and clears it on forbidden access", async () => {
  const { result } = mount();
  await tick(0);
  list.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await tick();
  expect(result.current.loans).toEqual([loan]);
  expect(result.current.error).toBeTruthy();
  await tick();
  expect(result.current.error).toBe("");
  list.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await tick();
  expect(result.current.loans).toBeUndefined();
});
