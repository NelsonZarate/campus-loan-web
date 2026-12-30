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
    notification: "https://notification.example/api",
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

const notify = /notify me when available/i;
const joined = /on the waiting list/i;
it.each([200, 201])(
  "confirms a waiting list entry on %i and prevents double submission",
  async (status) => {
    stock = 0;
    const dialog = await open();
    const button = dialog.getByRole("button", { name: notify });
    let finish!: (response: Response) => void;
    post.mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    const [url, options] = post.mock.calls[0];
    expect(url).toBe("https://notification.example/api/waitlist");
    expect(JSON.parse(options.body)).toEqual({ modelId: "camera" });
    expect(options.headers.get("authorization")).toBe("Bearer token");
    expect(options.headers.has("x-service-key")).toBe(false);
    finish(
      Response.json(
        {
          id: "one",
          modelId: "camera",
          status: "waiting",
          createdAt: confirmed.reservedAt,
        },
        { status },
      ),
    );
    await dialog.findByText(joined);
    expect(dialog.queryByText(notify)).toBeNull();
  },
);
it.each(["staff", "guest", "unknown", "available", "hidden"])(
  "hides notifications for %s",
  async (scenario) => {
    stock =
      scenario === "available" ? 1 : scenario === "hidden" ? undefined : 0;
    if (scenario === "guest") auth.isAuthenticated = false;
    if (scenario === "staff" || scenario === "unknown")
      auth.user.roles = [scenario];
    const dialog = await open();
    expect(dialog.queryByText(notify)).toBeNull();
  },
);
it("offers a reservation if stock returns during subscription", async () => {
  stock = 0;
  const dialog = await open();
  stock = 1;
  post.mockResolvedValue(new Response(null, { status: 409 }));
  fireEvent.click(dialog.getByText(notify));
  await dialog.findByText("Reserve for 48 hours");
  expect(dialog.queryByText(joined)).toBeNull();
});
it.each([401, 403, 503, 200])(
  "allows retry after failure or malformed response %i",
  async (status) => {
    stock = 0;
    const dialog = await open();
    post.mockResolvedValue(Response.json({}, { status }));
    fireEvent.click(dialog.getByText(notify));
    await dialog.findByRole("alert");
    expect(dialog.getByText(notify)).toBeTruthy();
    expect(dialog.queryByText(joined)).toBeNull();
  },
);

it.each([
  ["EMAIL_UNVERIFIED", /as unverified/],
  ["EMAIL_UNAVAILABLE", /did not provide/],
  ["PROFILE_DENIED", /confirm your profile/],
])("explains %s", async (code, expected) => {
  stock = 0;
  const dialog = await open();
  post.mockResolvedValue(Response.json({ code }, { status: 403 }));
  fireEvent.click(dialog.getByText(notify));
  expect((await dialog.findByRole("alert")).textContent).toMatch(expected);
});

it("shows resend only after an unverified student tries to join", async () => {
  auth.user.sub = "auth0|student";
  try {
    stock = 0;
    const dialog = await open();
    expect(screen.queryByText("Resend verification email")).toBeNull();
    post
      .mockResolvedValueOnce(
        Response.json({ code: "EMAIL_UNVERIFIED" }, { status: 403 }),
      )
      .mockResolvedValueOnce(
        Response.json({ code: "VERIFICATION_NOT_CONFIGURED" }, { status: 503 }),
      );
    fireEvent.click(dialog.getByText(notify));
    fireEvent.click(await dialog.findByText("Resend verification email"));
    await dialog.findByText(/not set up/);
    expect(dialog.queryByText("Resend verification email")).toBeNull();
  } finally {
    auth.user.sub = "test";
  }
});
