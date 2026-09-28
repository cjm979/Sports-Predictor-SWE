import { useEffect, useState } from "react";


function formatStart(startsAt) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(startsAt));
}


function gameStatus(prediction) {
  const outcome =
    prediction.outcome.charAt(0).toUpperCase() + prediction.outcome.slice(1);

  if (prediction.outcome === "pending") {
    return "Pending";
  }

  return `${outcome} · Final: ${prediction.away_team} ${prediction.away_score} – ${prediction.home_team} ${prediction.home_score}`;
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
    <section className="history-panel">
      <div>
        <p className="section-label">Your picks</p>
        <h2>Prediction history</h2>
      </div>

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
        <ul className="history-list">
          {predictions.map((prediction) => (
            <li className="history-card" key={prediction.id}>
              <div className="history-meta">
                <span>Week {prediction.week}</span>
                <time dateTime={prediction.starts_at}>
                  {formatStart(prediction.starts_at)}
                </time>
              </div>
              <p className="history-matchup">
                {prediction.away_team} at {prediction.home_team}
              </p>
              <div className="history-details">
                <p>
                  Your pick: <strong>{prediction.predicted_winner}</strong>
                </p>
                <p>{gameStatus(prediction)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}


export default PredictionHistory;
