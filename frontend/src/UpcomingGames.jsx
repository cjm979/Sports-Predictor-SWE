import { useEffect, useState } from "react";
import useKickoffTime from "./useKickoffTime.js";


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
  const [housePredictions, setHousePredictions] = useState({});
  const [housePredictionError, setHousePredictionError] = useState("");
  const [housePerformance, setHousePerformance] = useState(null);
  const [housePerformanceError, setHousePerformanceError] = useState("");
  const now = useKickoffTime(games);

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

    fetch("/api/house-predictions")
      .then((response) => {
        if (!response.ok) {
          throw new Error("House predictions request failed");
        }
        return response.json();
      })
      .then((data) => {
        setHousePredictions(
          Object.fromEntries(
            data.house_predictions.map((prediction) => [
              prediction.game_id,
              prediction.predicted_winner,
            ]),
          ),
        );
      })
      .catch(() => setHousePredictionError("Unable to load House picks"));

    fetch("/api/house-predictions/performance")
      .then((response) => {
        if (!response.ok) {
          throw new Error("House performance request failed");
        }
        return response.json();
      })
      .then((data) => setHousePerformance(data.performance))
      .catch(() => setHousePerformanceError("Unable to load House record"));
  }, []);

  async function submitPrediction(game, team) {
    if (Date.parse(game.starts_at) <= Date.now()) {
      return;
    }

    const gameId = game.id;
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
    <section className="content-page games-page">
      <header className="page-heading">
        <p className="section-label">NFL schedule</p>
        <h1>Games</h1>
        <p>Choose the team you expect to win each upcoming game.</p>
      </header>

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
      {housePredictionError && (
        <p className="feedback feedback--error" role="alert">
          {housePredictionError}. You can still view upcoming games.
        </p>
      )}
      {housePerformanceError && (
        <p className="feedback feedback--error" role="alert">
          {housePerformanceError}. You can still view upcoming games.
        </p>
      )}
      {housePerformance && (
        <section className="house-record" aria-labelledby="house-record-heading">
          <h2 id="house-record-heading">House record</h2>
          <dl>
            <div>
              <dt>Wins</dt>
              <dd>{housePerformance.wins}</dd>
            </div>
            <div>
              <dt>Losses</dt>
              <dd>{housePerformance.losses}</dd>
            </div>
            <div>
              <dt>Ties</dt>
              <dd>{housePerformance.ties}</dd>
            </div>
            <div>
              <dt>Pending</dt>
              <dd>{housePerformance.pending}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd>{housePerformance.accuracy}%</dd>
            </div>
          </dl>
        </section>
      )}
      {!loading && !error && games.length === 0 && (
        <p className="games-message">No upcoming games available.</p>
      )}

      {!loading && !error && games.length > 0 && (
        <div className="table-wrap">
          <table className="data-table games-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Matchup</th>
                <th scope="col">Away odds</th>
                <th scope="col">Home odds</th>
                <th scope="col">House pick</th>
                <th scope="col">Pick</th>
              </tr>
            </thead>
            <tbody>
              {games.map((game) => (
                <tr key={game.id}>
                  <td>
                    <time dateTime={game.starts_at}>{formatStart(game.starts_at)}</time>
                    <span className="table-note">Week {game.week}</span>
                  </td>
                  <td className="matchup-cell">
                    <strong>{game.away_team}</strong>
                    <span> at </span>
                    <strong>{game.home_team}</strong>
                  </td>
                  <td className="odds-cell">{formatOdds(game.away_odds)}</td>
                  <td className="odds-cell">{formatOdds(game.home_odds)}</td>
                  <td className="house-pick">
                    {housePredictions[game.id] ?? "No pick"}
                  </td>
                  <td className="pick-cell">
                    {predictions[game.id] ? (
                      <span className="saved-pick" aria-live="polite">
                        {predictions[game.id]} selected
                      </span>
                    ) : (
                      <div className="table-actions">
                        <button
                          type="button"
                          onClick={() => submitPrediction(game, game.away_team)}
                          disabled={submittingGameId !== null || predictionsLoading || Date.parse(game.starts_at) <= now}
                        >
                          {game.away_team}
                        </button>
                        <button
                          type="button"
                          onClick={() => submitPrediction(game, game.home_team)}
                          disabled={submittingGameId !== null || predictionsLoading || Date.parse(game.starts_at) <= now}
                        >
                          {game.home_team}
                        </button>
                      </div>
                    )}
                    {!predictions[game.id] && Date.parse(game.starts_at) <= now && (
                      <span className="table-note">Game started</span>
                    )}
                    {submittingGameId === game.id && (
                      <span className="table-note" aria-live="polite">
                        Saving...
                      </span>
                    )}
                    {predictionErrors[game.id] && (
                      <span className="table-error" role="alert">
                        {predictionErrors[game.id]}
                      </span>
                    )}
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


export default UpcomingGames;
