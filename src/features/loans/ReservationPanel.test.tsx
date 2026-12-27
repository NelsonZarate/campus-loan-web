// @vitest-environment jsdom
import { vi, it, expect, afterEach, beforeEach } from "vitest";
import {
  render,
  cleanup,
  screen,
  fireEvent,
  within,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../../App";

const auth = vi.hoisted(() => ({
  user: { sub: "test", roles: ["student"] },
  isAuthenticated: true,
  getAccessTokenSilently: vi.fn(async () => "token"),
}));
vi.mock("@auth0/auth0-react", () => ({ useAuth0: () => auth }));
const config = {
  claim: "roles",
  clientId: "test",
  domain: "test.example",
  audience: "test",
  apis: {
    catalogue: "https://catalogue.example/api",
    loan: "https://loan.example/api",
    notification: "",
  },
};
const confirmed = {
  id: "loan1",
  deviceId: "unit-1",
  modelId: "camera",
  status: "RESERVED",
  reservedAt: "2026-12-27T13:00:00Z",
  dueDate: "2026-12-29T13:00:00Z",
};
const post = vi.fn();
let stock: number | undefined;
async function open() {
  render(
    <MemoryRouter>
      <App config={config} />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByText("EOS R6"));
  return within(screen.getByRole("dialog"));
}
function confirm() {
  fireEvent.click(screen.getByText("Reserve for 48 hours"));
  fireEvent.click(screen.getByText("Confirm reservation"));
}
beforeEach(() => {
  stock = 1;
  auth.user.roles = ["student"];
  auth.isAuthenticated = true;
  post.mockReset();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
  vi.stubGlobal("fetch", async (url: string, opts: RequestInit) => {
    if (opts.method === "POST") return post(url, opts);
    return Response.json([
      {
        modelId: "camera",
        id: "1",
        model: "EOS R6",
        brand: "Canon",
        category: "camera",
        availableUnits: stock,
        totalUnits: 2,
      },
    ]);
  });
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
});
it.each(["staff", "guest", "unassigned", "empty", "hidden"])(
  "does not offer reservations for %s",
  async (scenario) => {
    if (scenario === "guest") auth.isAuthenticated = false;
    if (scenario === "staff" || scenario === "unassigned")
      auth.user.roles = [scenario];
    if (scenario === "empty") stock = 0;
    if (scenario === "hidden") stock = undefined;
    await open();
    expect(screen.queryByText("Reserve for 48 hours")).toBeNull();
    expect(post).not.toHaveBeenCalled();
  },
);
it("can cancel without sending a booking", async () => {
  await open();
  fireEvent.click(screen.getByText("Reserve for 48 hours"));
  fireEvent.click(screen.getByText("Cancel"));
  expect(post).not.toHaveBeenCalled();
});
it("blocks repeat clicks, shows the server deadline and refreshes the last unit", async () => {
  const dialog = await open();
  let resolve!: (r: Response) => void;
  post.mockReturnValue(
    new Promise<Response>((r) => {
      resolve = r;
    }),
  );
  confirm();
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  expect(screen.queryByText("Confirm reservation")).toBeNull();
  const [url, opts] = post.mock.calls[0];
  expect(url).toBe("https://loan.example/api/loans");
  expect(JSON.parse(opts.body)).toEqual({ modelId: "camera" });
  expect(opts.headers.get("authorization")).toBe("Bearer token");
  expect(opts.headers.get("idempotency-key")).toBeTruthy();
  stock = 0;
  resolve(Response.json(confirmed, { status: 201 }));
  await dialog.findByText("Reservation confirmed");
  expect(dialog.getByText("Return by").querySelector("time")?.dateTime).toBe(
    confirmed.dueDate,
  );
  await dialog.findByText("Out of stock");
  expect(screen.getAllByText("Out of stock")).toHaveLength(2);
});
it("refreshes on conflict without reporting a successful loan", async () => {
  const dialog = await open();
  post.mockResolvedValue(new Response(null, { status: 409 }));
  stock = 0;
  confirm();
  await dialog.findByText(/Reservation conflict/);
  await dialog.findByText("Out of stock");
  expect(dialog.queryByText("Reserve for 48 hours")).toBeNull();
  expect(dialog.queryByText("Reservation confirmed")).toBeNull();
});
it("retries with the same key after a connection loss and accepts a replay", async () => {
  await open();
  post
    .mockRejectedValueOnce(new TypeError())
    .mockResolvedValueOnce(Response.json(confirmed));
  confirm();
  fireEvent.click(await screen.findByText("Retry reservation"));
  await screen.findByText("Reservation confirmed");
  const keys = post.mock.calls.map(([, opts]) =>
    opts.headers.get("idempotency-key"),
  );
  expect(keys).toEqual([expect.any(String), keys[0]]);
  expect(sessionStorage.length).toBe(0);
});
it.each([401, 403])(
  "reports HTTP %i without showing a receipt",
  async (status) => {
    await open();
    post.mockResolvedValue(new Response(null, { status }));
    confirm();
    await screen.findByText(
      status === 401 ? /session has expired/ : /Only students/,
    );
    expect(screen.queryByText("Reservation confirmed")).toBeNull();
  },
);
