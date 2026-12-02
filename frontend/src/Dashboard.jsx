import { useEffect, useState } from "react";
import { formatMoney } from "./money.js";


export default function Dashboard({ username, refreshKey }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all(["/api/predictions/performance", "/api/predictions"].map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Dashboard request failed");
      return response.json();
    }))
      .then(([record, history]) => {
        if (active) setSummary({ ...record, ...history });
      })
      .catch(() => {
        if (active) setError("Unable to load your dashboard. Please try again later.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refreshKey]);

  const predictions = summary?.predictions ?? [];
  const recentResults = predictions.filter((pick) => pick.outcome !== "pending")
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at) || b.id - a.id)
    .slice(0, 5);
  const winnings = predictions.reduce((total, pick) => total + Math.round((pick.payout ?? 0) * 100), 0);
  const record = summary?.performance;

  return (
    <section className="content-page dashboard-page">
      <header className="page-heading">
        <p className="section-label">Overview</p>
        <h1>Dashboard</h1>
        <p>Welcome back, {username}.</p>
      </header>
      {loading && <p className="games-message">Loading your summary...</p>}
      {error && <p className="feedback feedback--error" role="alert">{error}</p>}
      {!loading && !error && record && (
        record.total_predictions === 0 ? (
          <p className="games-message">No picks yet. Visit Games to make your first pick.</p>
        ) : (
          <>
            <section className="house-record record-summary" aria-labelledby="dashboard-record">
              <h2 id="dashboard-record">Your record</h2>
              <dl>
                {[
                  ["Picks", record.total_predictions], ["Wins", record.wins],
                  ["Losses", record.losses], ["Ties", record.ties],
                  ["Pending", record.pending], ["Accuracy", `${record.accuracy}%`],
                  ["Net winnings", formatMoney(winnings)],
                ].map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            </section>
            <section aria-labelledby="dashboard-results">
              <h2 id="dashboard-results">Recent results</h2>
              {recentResults.length === 0 ? (
                <p>Your pending picks will appear here once results are recorded.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table results-table">
                    <thead>
                      <tr><th scope="col">Matchup</th><th scope="col">Pick</th>
                        <th scope="col">Result</th><th scope="col">Net result</th></tr>
                    </thead>
                    <tbody>
                      {recentResults.map((pick) => (
                        <tr key={pick.id}>
                          <td>{pick.away_team} at {pick.home_team}</td>
                          <td>{pick.predicted_winner}</td>
                          <td>
                            <span className={`result result--${pick.outcome}`}>
                              {pick.outcome.charAt(0).toUpperCase() + pick.outcome.slice(1)}
                            </span>
                            <span className="table-note">{pick.away_score}–{pick.home_score}</span>
                          </td>
                          <td>{pick.payout > 0 ? "+" : ""}{formatMoney(Math.round(pick.payout * 100))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )
      )}
    </section>
  );
}
