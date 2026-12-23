import { useAuth0 } from "@auth0/auth0-react";
import { useEffect, useRef, useState } from "react";
import { NavLink, Route, Routes, Navigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Layers,
  LockKeyhole,
  LogOut,
  Search,
  SlidersHorizontal,
  X,
  CircleHelp,
  UserRound,
} from "lucide-react";
import { useUserRoles, type Role } from "./auth/session";
import { createClients, ApiError, type Device } from "./services/api";
import type { Config } from "./config/environment";

function Details({ device, close }: { device?: Device; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={close} aria-labelledby="dialog-title">
      <button
        className="close"
        aria-label="Close"
        onClick={() => ref.current?.close()}
      >
        <X />
      </button>
      {device ? (
        <>
          <img className="picture" alt="" src={imageFor(device)} />
          <h2 id="dialog-title">
            {device.brand} {device.model}
          </h2>
          <p>{device.category} · 48-hour loan</p>
          <Stock item={device} />
        </>
      ) : (
        <>
          <h2 id="dialog-title">How it works</h2>
          <p>
            Browse the catalogue without an account. Sign in with your
            university account to check availability.
          </p>
          <p>
            Student loans last 48 hours from booking. Collect and return your
            device with campus staff.
          </p>
          <p>Online reservations are not yet available on this site.</p>
        </>
      )}
    </dialog>
  );
}
function imageFor(item: Device) {
  return (
    "/devices/" +
    (["mbp-14", "ipad-air", "eos-r6", "h4n-pro", "usb-c-hub"].includes(
      item.modelId,
    )
      ? item.modelId
      : "device") +
    ".svg"
  );
}
function Stock({ item }: { item: Device }) {
  const { isAuthenticated, loginWithRedirect } = useAuth0();
  if (!isAuthenticated)
    return (
      <button className="stock" onClick={() => void loginWithRedirect()}>
        <LockKeyhole />
        Sign in to see availability
      </button>
    );
  if (item.availableUnits === undefined || item.totalUnits === undefined)
    return <span>Availability hidden</span>;
  return (
    <strong>
      {item.availableUnits} of {item.totalUnits} available
    </strong>
  );
}

function Catalogue({ config }: { config: Config }) {
  const { isAuthenticated, getAccessTokenSilently } = useAuth0();
  const [items, setItems] = useState<Device[]>();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [selected, select] = useState<Device>();
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    const api = createClients(
      config.apis,
      isAuthenticated ? () => getAccessTokenSilently() : undefined,
    );
    api.catalogue
      .list({ signal: controller.signal })
      .then((rows) => {
        if (!Array.isArray(rows)) throw Error();
        if (!controller.signal.aborted) setItems(rows);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(
            e instanceof ApiError && e.status === 401
              ? "Your session has expired. Sign out and sign in again."
              : "Could not load the catalogue. Check the connection and try again.",
          );
      });
    return () => controller.abort();
  }, [config, isAuthenticated, getAccessTokenSilently, attempt]);
  const results = items?.filter(
    (d) =>
      (!category || d.category === category) &&
      [d.brand, d.model, d.category]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <section className="hero">
        <div className="eyebrow">
          <Clock3 size={16} />
          48-hour loans
        </div>
        <h1>
          Borrow campus tech<span>.</span>
        </h1>
        <p>
          Explore devices for your next project.{" "}
          {isAuthenticated
            ? "Check live availability below."
            : "Sign in to check availability."}
        </p>
      </section>
      <section aria-label="Device catalogue">
        <div className="toolbar">
          <h2>Device catalogue {items && <small>{results?.length}</small>}</h2>
          <div className="controls">
            <label className="search">
              <Search />
              <input
                type="search"
                aria-label="Search devices"
                placeholder="Search devices..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label className="filter">
              <SlidersHorizontal />
              <select
                aria-label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">All categories</option>
                {Array.from(new Set(items?.map((d) => d.category)))
                  .sort()
                  .map((c) => (
                    <option key={c} value={c}>
                      {c[0].toUpperCase() + c.slice(1)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </div>
        {error ? (
          <p role="alert">
            {error}{" "}
            <button className="primary" onClick={() => retry(attempt + 1)}>
              Retry
            </button>
          </p>
        ) : !results ? (
          <p role="status">Loading devices…</p>
        ) : results.length === 0 ? (
          <p role="status">
            No devices found.{" "}
            <button
              className="primary"
              onClick={() => {
                setCategory("");
                setQuery("");
              }}
            >
              Clear filters
            </button>
          </p>
        ) : (
          <div className="grid">
            {results.map((d) => (
              <article key={d.modelId}>
                <button className="model" onClick={() => select(d)}>
                  <span className="art">
                    <span className="tag">{d.category}</span>
                    <img src={imageFor(d)} alt="" />
                  </span>
                  <span className="info">
                    <span>
                      <span className="brand">{d.brand}</span>
                      <b>{d.model}</b>
                    </span>
                    <ArrowUpRight />
                  </span>
                </button>
                <Stock item={d} />
              </article>
            ))}
          </div>
        )}
      </section>
      {selected && (
        <Details device={selected} close={() => select(undefined)} />
      )}
    </>
  );
}

export function Profile({ role, roles }: { role: Role; roles: Role[] }) {
  if (!roles.includes(role)) return <Navigate to="/" replace />;
  return (
    <section>
      <h1>{role === "student" ? "Student" : "Staff"} profile</h1>
      <p>
        {role === "student"
          ? "Your student account can check device availability."
          : "Your staff account can check device availability."}
      </p>
      <NavLink to="/">Back to catalogue</NavLink>
    </section>
  );
}

export default function App({ config }: { config: Config }) {
  const { user, isAuthenticated, isLoading, error, loginWithRedirect, logout } =
    useAuth0();
  const roles = useUserRoles(config.claim);
  const [help, setHelp] = useState(false);
  return (
    <>
      <header>
        <div className="wrap">
          <NavLink to="/" className="logo">
            <Layers />
            Campus<span>Kit</span>
          </NavLink>
          <nav>
            <NavLink to="/">Catalogue</NavLink>
            {roles?.map((role) => (
              <NavLink key={role} to={"/" + role}>
                {role === "student" ? "Student" : "Staff"} profile
              </NavLink>
            ))}
            <button onClick={() => setHelp(true)}>
              <CircleHelp />
              How it works
            </button>
          </nav>
          {isLoading ? (
            <span>Connecting…</span>
          ) : isAuthenticated ? (
            <div className="account">
              <UserRound />
              {user?.name || "Signed in"}
              <button
                aria-label="Sign out"
                onClick={() =>
                  void logout({
                    logoutParams: { returnTo: window.location.origin },
                  })
                }
              >
                <LogOut /> Sign out
              </button>
            </div>
          ) : (
            <button
              className="primary"
              onClick={() => void loginWithRedirect()}
            >
              Sign in <ArrowRight />
            </button>
          )}
        </div>
      </header>
      <main className="wrap">
        {error && (
          <p role="alert">Sign-in failed. Check your account and try again.</p>
        )}
        {!isLoading && isAuthenticated && roles?.length === 0 && (
          <p role="status">Signed in without a student or staff role.</p>
        )}
        {isLoading || !roles ? (
          <p role="status">Checking your account…</p>
        ) : (
          <Routes>
            <Route
              path="/"
              element={<Catalogue key={user?.sub ?? "guest"} config={config} />}
            />
            <Route
              path="/student"
              element={<Profile roles={roles} role="student" />}
            />
            <Route
              path="/staff"
              element={<Profile roles={roles} role="staff" />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
      {help && <Details close={() => setHelp(false)} />}
    </>
  );
}
