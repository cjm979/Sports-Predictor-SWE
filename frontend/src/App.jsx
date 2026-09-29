import { useEffect, useState } from "react";

import LoginForm from "./LoginForm.jsx";
import PredictionHistory from "./PredictionHistory.jsx";
import ProfileForm from "./ProfileForm.jsx";
import RegisterForm from "./RegisterForm.jsx";
import TeamStats from "./TeamStats.jsx";
import UpcomingGames from "./UpcomingGames.jsx";


const labels = {
  checking: "Checking backend...",
  connected: "Backend connected",
  unavailable: "Backend unavailable",
};


function App() {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [editingProfile, setEditingProfile] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);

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
    } catch {
      setLogoutError("Unable to log out");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <main className="page">
      <section className="card">
        <p className="eyebrow">Sports Predictor</p>
        <h1>Make your picks. Track your results.</h1>
        <p className="intro">
          Browse upcoming games, submit predictions, and review your history.
        </p>
        <p className={`status status--${backendStatus}`}>
          <span aria-hidden="true" />
          {labels[backendStatus]}
        </p>
        {!authChecked && <p className="auth-loading">Checking session...</p>}

        {authChecked && !user && (
          <>
            <LoginForm onLogin={setUser} />
            <RegisterForm />
          </>
        )}

        {authChecked && user && (
          <>
            <section className="account-panel">
              <div>
                <h2>Welcome, {user.username}</h2>
                <p>{user.email}</p>
              </div>
              <div className="account-actions">
                <button
                  type="button"
                  onClick={() => setEditingProfile(true)}
                  disabled={editingProfile || loggingOut}
                >
                  Edit profile
                </button>
                <button type="button" onClick={logout} disabled={loggingOut}>
                  {loggingOut ? "Logging out..." : "Log out"}
                </button>
              </div>
              {logoutError && (
                <p className="feedback feedback--error" role="alert">
                  {logoutError}
                </p>
              )}
              {editingProfile && (
                <ProfileForm
                  user={user}
                  onCancel={() => setEditingProfile(false)}
                  onSaved={(updatedUser) => {
                    setUser(updatedUser);
                    setEditingProfile(false);
                  }}
                />
              )}
            </section>
            <TeamStats />
            <PredictionHistory refreshKey={historyRefresh} />
            <UpcomingGames
              onPredictionSubmitted={() => {
                setHistoryRefresh((current) => current + 1);
              }}
            />
          </>
        )}
      </section>
    </main>
  );
}


export default App;
