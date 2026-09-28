import { useEffect, useState } from "react";


function formatOdds(odds) {
  if (odds === null) {
    return "TBD";
  }

  return odds > 0 ? `+${odds}` : odds;
}


function formatStart(startsAt) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(startsAt));
}


function UpcomingGames({ onPredictionSubmitted }) {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submittingGameId, setSubmittingGameId] = useState(null);
  const [predictions, setPredictions] = useState({});
  const [predictionErrors, setPredictionErrors] = useState({});
  const [predictionsLoading, setPredictionsLoading] = useState(true);
  const [predictionLoadError, setPredictionLoadError] = useState("");

  useEffect(() => {
    fetch("/api/games")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Games request failed");
        }
        return response.json();
      })
      .then((data) => setGames(data.games))
      .catch(() => setError("Unable to load upcoming games"))
      .finally(() => setLoading(false));

    fetch("/api/predictions")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Predictions request failed");
        }
        return response.json();
      })
      .then((data) => {
        setPredictions(
          Object.fromEntries(
            data.predictions.map((prediction) => [
              prediction.game_id,
              prediction.predicted_winner,
            ]),
          ),
        );
      })
      .catch(() => {
        setPredictionLoadError("Unable to load saved predictions");
      })
      .finally(() => setPredictionsLoading(false));
  }, []);

  async function submitPrediction(gameId, team) {
    setSubmittingGameId(gameId);
    setPredictionErrors((current) => ({ ...current, [gameId]: "" }));

    try {
      const response = await fetch("/api/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game_id: gameId, predicted_winner: team }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to submit prediction");
      }

      setPredictions((current) => ({
        ...current,
        [gameId]: data.prediction.predicted_winner,
      }));
      onPredictionSubmitted();
    } catch (predictionError) {
      setPredictionErrors((current) => ({
        ...current,
        [gameId]: predictionError.message || "Unable to submit prediction",
      }));
    } finally {
      setSubmittingGameId(null);
    }
  }

  return (
    <section className="games-panel">
      <div>
        <p className="section-label">NFL schedule</p>
        <h2>Upcoming games</h2>
      </div>

      {loading && <p className="games-message">Loading games...</p>}
      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}
      {predictionLoadError && (
        <p className="feedback feedback--error" role="alert">
          {predictionLoadError}. You can still view upcoming games.
        </p>
      )}
      {!loading && !error && games.length === 0 && (
        <p className="games-message">No upcoming games available.</p>
      )}

      {!loading && !error && games.length > 0 && (
        <ul className="games-list">
          {games.map((game) => (
            <li className="game-card" key={game.id}>
              <div className="game-meta">
                <span>Week {game.week}</span>
                <time dateTime={game.starts_at}>{formatStart(game.starts_at)}</time>
              </div>
              <div className="team-row">
                <strong>{game.away_team}</strong>
                <span>{formatOdds(game.away_odds)}</span>
              </div>
              <p className="game-location">at</p>
              <div className="team-row">
                <strong>{game.home_team}</strong>
                <span>{formatOdds(game.home_odds)}</span>
              </div>
              {predictions[game.id] ? (
                <p
                  className="feedback feedback--success prediction-feedback"
                  aria-live="polite"
                >
                  Prediction submitted: {predictions[game.id]}
                </p>
              ) : (
                <div className="prediction-actions">
                  <button
                    type="button"
                    onClick={() => submitPrediction(game.id, game.away_team)}
                    disabled={submittingGameId !== null || predictionsLoading}
                  >
                    Pick {game.away_team}
                  </button>
                  <button
                    type="button"
                    onClick={() => submitPrediction(game.id, game.home_team)}
                    disabled={submittingGameId !== null || predictionsLoading}
                  >
                    Pick {game.home_team}
                  </button>
                </div>
              )}
              {submittingGameId === game.id && (
                <p className="prediction-status" aria-live="polite">
                  Saving prediction...
                </p>
              )}
              {predictionErrors[game.id] && (
                <p
                  className="feedback feedback--error prediction-feedback"
                  role="alert"
                >
                  {predictionErrors[game.id]}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}


export default UpcomingGames;
