import { useEffect, useState } from "react";


function formatStart(startsAt) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(startsAt));
}


function formatOdds(odds) {
  if (odds === null) {
    return "TBD";
  }

  return odds > 0 ? `+${odds}` : odds;
}


function formatPayout(payout, outcome) {
  if (payout === null) {
    return "—";
  }

  const amount = Number(payout).toFixed(2);
  return outcome === "won" ? `+$${amount}` : `$${amount}`;
}


function resultText(prediction) {
  const outcome = prediction.outcome.charAt(0).toUpperCase() + prediction.outcome.slice(1);

  if (prediction.outcome === "pending") {
    return "Pending";
  }

  return `${outcome} · ${prediction.away_team} ${prediction.away_score}–${prediction.home_team} ${prediction.home_score}`;
}


function PredictionHistory({ refreshKey }) {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");

    fetch("/api/predictions")
      .then((response) => {
        if (!response.ok) {
          throw new Error("History request failed");
        }
        return response.json();
      })
      .then((data) => setPredictions(data.predictions))
      .catch(() => setError("Unable to load prediction history"))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  return (
    <section className="content-page picks-page">
      <header className="page-heading">
        <p className="section-label">Your picks</p>
        <h1>My Picks</h1>
        <p>Review your submitted predictions and their outcomes.</p>
      </header>

      {loading && <p className="games-message">Loading history...</p>}
      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && predictions.length === 0 && (
        <p className="games-message">No predictions submitted yet.</p>
      )}

      {!loading && !error && predictions.length > 0 && (
        <div className="table-wrap">
          <table className="data-table picks-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Matchup</th>
                <th scope="col">Pick</th>
                <th scope="col">Odds</th>
                <th scope="col">Result</th>
                <th scope="col">Payout</th>
              </tr>
            </thead>
            <tbody>
              {predictions.map((prediction) => (
                <tr key={prediction.id}>
                  <td>
                    <time dateTime={prediction.starts_at}>
                      {formatStart(prediction.starts_at)}
                    </time>
                    <span className="table-note">Week {prediction.week}</span>
                  </td>
                  <td className="matchup-cell">
                    {prediction.away_team} at {prediction.home_team}
                  </td>
                  <td><strong>{prediction.predicted_winner}</strong></td>
                  <td className="odds-cell">{formatOdds(prediction.selected_odds)}</td>
                  <td>
                    <span className={`result result--${prediction.outcome}`}>
                      {resultText(prediction)}
                    </span>
                  </td>
                  <td className="payout-cell">
                    {formatPayout(prediction.payout, prediction.outcome)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}


export default PredictionHistory;
