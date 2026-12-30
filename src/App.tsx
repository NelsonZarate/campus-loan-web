import { VerificationNotice } from "./auth/VerificationNotice";
import { useAuth0 } from "@auth0/auth0-react";
import { useState } from "react";
import { NavLink, Route, Routes, Navigate } from "react-router-dom";
import {
  ArrowRight,
  Layers,
  LogOut,
  CircleHelp,
  UserRound,
} from "lucide-react";
import { useUserRoles } from "./auth/session";
import { Dialog } from "./Dialog";
import { StaffDashboard } from "./features/loans/StaffDashboard";
import { MyLoans } from "./features/loans/MyLoans";
import { CataloguePage } from "./features/catalogue/CataloguePage";
import type { Config } from "./config/environment";

export default function App({ config }: { config: Config }) {
  const { user, isAuthenticated, isLoading, error, loginWithRedirect, logout } =
    useAuth0();
  const roles = useUserRoles(config.claim);
  // The Loan API gives staff a wider list, including accounts with both roles.
  const personalLoans = roles?.includes("student") && !roles.includes("staff");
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
            {personalLoans && <NavLink to="/my-loans">My Loans</NavLink>}
            {roles?.map((role) => (
              <NavLink key={role} to={"/" + role}>
                {role === "student" ? "Student profile" : "Staff Dashboard"}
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
              element={
                <CataloguePage
                  key={user?.sub ?? "guest"}
                  config={config}
                  student={roles.includes("student")}
                />
              }
            />
            <Route
              path="/my-loans"
              element={
                personalLoans ? (
                  <MyLoans key={user?.sub} config={config} />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/student"
              element={
                roles.includes("student") ? (
                  <section>
                    <h1>Student profile</h1>
                    {!isLoading &&
                      isAuthenticated &&
                      user?.email_verified === false &&
                      user.sub?.startsWith("auth0|") && (
                        <VerificationNotice key={user.sub} config={config} />
                      )}

                    <p>
                      Open an available device in the catalogue to reserve it.
                    </p>
                    <NavLink to="/">Back to catalogue</NavLink>
                  </section>
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/staff"
              element={
                roles.includes("staff") ? (
                  <StaffDashboard key={user?.sub} config={config} />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
      {help && (
        <Dialog close={() => setHelp(false)}>
          <h2 id="dialog-title">How it works</h2>
          <p>
            Browse the catalogue without an account. Sign in with your
            university account to check availability.
          </p>
          <p>
            Student loans last 48 hours from booking. Collect and return your
            device with campus staff.
          </p>
          <p>
            Students can choose an available model, select Reserve for 48 hours
            and confirm the reservation to see the return deadline.
          </p>
        </Dialog>
      )}
    </>
  );
}
