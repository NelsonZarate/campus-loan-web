// @vitest-environment jsdom
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  cleanup,
  screen,
  fireEvent,
  act,
  within,
} from "@testing-library/react";
import { CataloguePage } from "./CataloguePage";
const auth = vi.hoisted(() => ({
  isAuthenticated: true,
  getAccessTokenSilently: vi.fn(async () => "test"),
  loginWithRedirect: vi.fn(),
}));
vi.mock("@auth0/auth0-react", () => ({ useAuth0: () => auth }));
const config = {
  claim: "roles",
  clientId: "test",
  domain: "test.example",
  audience: "test",
  apis: { catalogue: "https://test.example", loan: "", notification: "" },
};
const camera = {
  id: "a",
  modelId: "a",
  brand: "Canon",
  model: "EOS R6",
  category: "camera",
  totalUnits: 3,
};
const tablet = {
  id: "b",
  modelId: "b",
  brand: "Apple",
  model: "iPad",
  category: "tablet",
};
const request = vi.fn();
function respond(count: number) {
  return Response.json([{ ...camera, availableUnits: count }, tablet]);
}
function visibility(hidden: boolean) {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  fireEvent(document, new Event("visibilitychange"));
}
async function mount() {
  await act(async () => {
    render(<CataloguePage config={config} />);
  });
}
async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
beforeEach(() => {
  auth.isAuthenticated = true;
  request.mockReset().mockImplementation(async () => respond(3));
  vi.stubGlobal("fetch", request);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("preserves both filters on refresh and synchronises the open dialog with the card", async () => {
  vi.useFakeTimers();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
  await mount();
  screen.getByText("3 available");
  screen.getByText("Availability unavailable");
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "caNon" },
  });
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "camera" },
  });
  expect(screen.queryByText("iPad")).toBeNull();
  request.mockResolvedValueOnce(respond(1));
  fireEvent.click(screen.getByText("Refresh stock"));
  await tick(0);
  screen.getByText("Last unit available");
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe(
    "caNon",
  );
  expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe(
    "camera",
  );
  fireEvent.click(screen.getByText("EOS R6"));
  request.mockResolvedValueOnce(respond(0));
  await tick(60000);
  within(screen.getByRole("dialog")).getByText("Out of stock");
  expect(screen.getAllByText("Out of stock")).toHaveLength(2);
  request.mockResolvedValueOnce(respond(2));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByText("Refresh stock"),
  );
  await tick(0);
  expect(screen.getAllByText("2 available")).toHaveLength(2);
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
});
it("refreshes after 60 seconds and on return but pauses in a hidden tab", async () => {
  vi.useFakeTimers();
  await mount();
  await tick(59999);
  expect(request).toHaveBeenCalledTimes(1);
  await tick(1);
  expect(request).toHaveBeenCalledTimes(2);
  visibility(true);
  await tick(120000);
  expect(request).toHaveBeenCalledTimes(2);
  visibility(false);
  await tick(0);
  expect(request).toHaveBeenCalledTimes(3);
  cleanup();
  await tick(60000);
  expect(request).toHaveBeenCalledTimes(3);
});
it("does not poll for visitors or show stock even if the response contains counts", async () => {
  vi.useFakeTimers();
  auth.isAuthenticated = false;
  await mount();
  await tick(120000);
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Refresh stock")).toBeNull();
  fireEvent.click(screen.getByText("Refresh catalogue"));
  await tick(0);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1][1].headers.has("authorization")).toBe(false);
  expect(screen.queryByText("3 available")).toBeNull();
  expect(screen.getAllByText("Sign in to see availability")).toHaveLength(2);
});
it("keeps the previous models but hides stale stock until retry succeeds", async () => {
  await mount();
  request.mockResolvedValueOnce(new Response(null, { status: 503 }));
  fireEvent.click(screen.getByText("Refresh stock"));
  await screen.findByRole("alert");
  screen.getByText("EOS R6");
  expect(screen.queryByText("3 available")).toBeNull();
  fireEvent.click(screen.getByText("Retry"));
  await screen.findByText("3 available");
  expect(screen.queryByRole("alert")).toBeNull();
});
it("shows placeholders while waiting and avoids simultaneous requests", async () => {
  vi.useFakeTimers();
  request.mockImplementation(() => new Promise(() => {}));
  await mount();
  screen.getByRole("status", { name: "Loading devices" });
  visibility(true);
  visibility(false);
  await tick(0);
  expect(request).toHaveBeenCalledTimes(1);
});
it("clears filters after a search with no matches", async () => {
  await mount();
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "tablet" },
  });
  expect(screen.queryByText("EOS R6")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "canon" },
  });
  fireEvent.click(screen.getByText("Clear filters"));
  expect(screen.getAllByRole("article")).toHaveLength(2);
});

it("removes counts and stops polling after sign-out", async () => {
  vi.useFakeTimers();
  const view = render(<CataloguePage config={config} />);
  await tick(0);
  screen.getByText("3 available");
  auth.isAuthenticated = false;
  view.rerender(<CataloguePage config={config} />);
  expect(screen.queryByText("3 available")).toBeNull();
  await tick(120000);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1][1].headers.has("authorization")).toBe(false);
});
