import { useEffect, useRef, useState } from "react";

import { formatMoney } from "./money.js";
import AdminGames from "./AdminGames.jsx";
import Dashboard from "./Dashboard.jsx";
import GameResults from "./GameResults.jsx";
import LoginForm from "./LoginForm.jsx";
import PredictionHistory from "./PredictionHistory.jsx";
import ProfileForm from "./ProfileForm.jsx";
import RegisterForm from "./RegisterForm.jsx";
import TeamStats from "./TeamStats.jsx";
import Wallet from "./Wallet.jsx";
import UpcomingGames from "./UpcomingGames.jsx";
import PredictionLab from "./PredictionLab";

const labels = {
  checking: "Checking backend...",
  connected: "Backend connected",
  unavailable: "Backend unavailable",
};

const pages = [
  { id: "dashboard", label: "Dashboard" },
  { id: "games", label: "Games" },
  { id: "picks", label: "My Picks" },
  { id: "results", label: "Results" },
  { id: "stats", label: "Team Stats" },
  { id: "prediction-lab", label: "Prediction Lab" },
  { id: "profile", label: "Profile" }
];

function App() {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [activePage, setActivePage] = useState("dashboard");
  const [authMode, setAuthMode] = useState("login");

  const [balance, setBalance] = useState(null);
  const [balanceError, setBalanceError] = useState(false);
  const balanceRequest = useRef(0);
  const userId = user?.id;

  useEffect(() => {
    if (userId == null) return;
    async function refreshBalance() {
      const version = ++balanceRequest.current;
      try {
        const response = await fetch("/api/wallet");
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (version === balanceRequest.current) {
          setBalance(data);
          setBalanceError(false);
        }
      } catch {
        if (version === balanceRequest.current) setBalanceError(true);
      }
    }
    refreshBalance();
    window.addEventListener("focus", refreshBalance);
    return () => {
      balanceRequest.current++;
      window.removeEventListener("focus", refreshBalance);
    };
  }, [userId, activePage, historyRefresh]);

  useEffect(() => {
    fetch("/api/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend request failed");
        }
        return response.json();
      })
      .then((data) => {
        setBackendStatus(data.status === "ok" ? "connected" : "unavailable");
      })
      .catch(() => setBackendStatus("unavailable"));

    fetch("/api/me")
      .then((response) => {
        if (response.status === 401) {
          return null;
        }
        if (!response.ok) {
          throw new Error("Session request failed");
        }
        return response.json();
      })
      .then((data) => setUser(data?.user ?? null))
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  async function logout() {
    setLoggingOut(true);
    setLogoutError("");

    try {
      const response = await fetch("/api/logout", { method: "POST" });

      if (!response.ok) {
        throw new Error("Logout request failed");
      }

      setBalance(null);
      setBalanceError(false);
      setUser(null);
      setActivePage("dashboard");
    } catch {
      setLogoutError("Unable to log out");
    } finally {
      setLoggingOut(false);
    }
  }

  if (!authChecked) {
    return (
      <div className="auth-page">
        <header className="auth-header">Sports Predictor</header>
        <main className="auth-main">
          <p className="loading-message">Checking session...</p>
        </main>
      </div>
    );
  }



/* ######################### Sign in Page ######################### */

  if (!user) {
    return (
      <div className="auth-page">
        <header className="auth-header">
          <img src="/logo.png"  className="brand-logo"/>
          <span>Sports Predictor</span>
        </header>
        <main className="auth-main">
          <section className="auth-panel">
            <div className="auth-tabs" aria-label="Account access">
              <button
                className={authMode === "login" ? "auth-tab auth-tab--active" : "auth-tab"}
                type="button"
                onClick={() => setAuthMode("login")}
              >
                Sign in
              </button>
              <button
                className={authMode === "register" ? "auth-tab auth-tab--active" : "auth-tab"}
                type="button"
                onClick={() => setAuthMode("register")}
              >
                Create account
              </button>
            </div>
            {authMode === "login" ? (
              <LoginForm onLogin={setUser} />
            ) : (
              <RegisterForm />
            )}
          </section>
          <p className={`auth-backend status status--${backendStatus}`}>
            <span aria-hidden="true" />
            {labels[backendStatus]}
          </p>
        </main>
      </div>
    );
  }


  /* ######################### Setting Page Content ######################### */

  const navigationPages = user.is_admin
    ? [...pages, { id: "admin", label: "Admin" }]
    : pages;

  let pageContent;

  if (activePage === "games") {
    pageContent = (
      <UpcomingGames
        onPredictionSubmitted={() => {
          setHistoryRefresh((current) => current + 1);
        }}
      />
    );
  } else if (activePage === "prediction-lab") {
    pageContent = <PredictionLab />;
  } else if (activePage === "picks") {
    pageContent = <PredictionHistory refreshKey={historyRefresh}
      onPredictionCanceled={() => setHistoryRefresh((current) => current + 1)} />;
  } else if (activePage === "results") {
    pageContent = <GameResults />;
  } else if (activePage === "stats") {
    pageContent = <TeamStats />;
  } else if (activePage === "admin" && user.is_admin) {
    pageContent = <AdminGames onResultSaved={() => setHistoryRefresh((current) => current + 1)} />;
  } else if (activePage === "profile") {
    pageContent = (
      <section className="content-page profile-page">
        <header className="page-heading">
          <p className="section-label">Account</p>
          <h1>Profile</h1>
          <p>Update the account information used for Sports Predictor.</p>
        </header>
        <Wallet onDeposit={(wallet) => {
          balanceRequest.current++;
          setBalance(wallet);
          setBalanceError(false);
        }} />
        <ProfileForm user={user} onSaved={setUser} />
        <section className="sign-out-section" aria-labelledby="sign-out-heading">
          <div>
            <h2 id="sign-out-heading">Sign out</h2>
            <p>End your current session on this device.</p>
          </div>
          <button className="secondary-button" type="button" onClick={logout} disabled={loggingOut}>
            {loggingOut ? "Logging out..." : "Log out"}
          </button>
        </section>
        {logoutError && (
          <p className="feedback feedback--error" role="alert">
            {logoutError}
          </p>
        )}
      </section>
    );
  } else {
    pageContent = <Dashboard username={user.username} refreshKey={historyRefresh} />;
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <button
          className="brand-button"
          type="button"
          onClick={() => setActivePage("dashboard")}
        >
          <img src="/logo.png"  className="brand-logo"/>
        </button>
        <nav aria-label="Primary navigation">
          {navigationPages.map((page) => (
            <button
              className={activePage === page.id ? "nav-link nav-link--active" : "nav-link"}
              type="button"
              key={page.id}
              onClick={() => setActivePage(page.id)}
              aria-current={activePage === page.id ? "page" : undefined}
            >
              {page.label}
            </button>
          ))}
        </nav>
        <div className="header-balance" role="status">
          {[["Available balance", "balance_cents"], ["Pending bets", "pending_cents"]].map(([label, field]) => (
            <div key={field}>
              <span>{label}</span>
              <strong>{balanceError ? "Unavailable" : balance === null ? "…" : formatMoney(balance[field])}</strong>
            </div>
          ))}
        </div>
      </header>
      <main className="site-main">{pageContent}</main>
    </div>
  );
}


export default App;
