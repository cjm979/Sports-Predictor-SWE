import { useEffect, useState } from "react";

import LoginForm from "./LoginForm.jsx";
import PredictionHistory from "./PredictionHistory.jsx";
import ProfileForm from "./ProfileForm.jsx";
import RegisterForm from "./RegisterForm.jsx";
import TeamStats from "./TeamStats.jsx";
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
    pageContent = <PredictionHistory refreshKey={historyRefresh} />;
  } else if (activePage === "stats") {
    pageContent = <TeamStats />;
  } else if (activePage === "profile") {
    pageContent = (
      <section className="content-page profile-page">
        <header className="page-heading">
          <p className="section-label">Account</p>
          <h1>Profile</h1>
          <p>Update the account information used for Sports Predictor.</p>
        </header>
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
    pageContent = (
      <section className="dashboard-panel page-panel">
        <p className="section-label">Overview</p>
        <h1>Dashboard</h1>
        <p className="dashboard-welcome">Welcome back, {user.username}.</p>
        <p className={`status status--${backendStatus}`}>
          <span aria-hidden="true" />
          {labels[backendStatus]}
        </p>
      </section>
    );
  }

  /* ######################### Navigation Bar ######################### */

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
          {pages.map((page) => (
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
      </header>
      <main className="site-main">{pageContent}</main>
    </div>
  );
}


export default App;
