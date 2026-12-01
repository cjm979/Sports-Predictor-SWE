import { useEffect, useState } from "react";
import { formatMoney, parseCents } from "./money.js";
import useKickoffTime from "./useKickoffTime.js";


function formatOdds(odds) {
  if (!odds) {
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
  const [wagers, setWagers] = useState({});
  const [games, setGames] = useState([]);
  const [team, setTeam] = useState("");
  const [week, setWeek] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submittingGameId, setSubmittingGameId] = useState(null);
  const [predictions, setPredictions] = useState({});
  const [predictionErrors, setPredictionErrors] = useState({});
  const [predictionsLoading, setPredictionsLoading] = useState(true);
  const [predictionLoadError, setPredictionLoadError] = useState("");
  const now = useKickoffTime(games);
  const availableTeams = [...new Set(games.flatMap((game) => [game.away_team, game.home_team]))].sort();
  const weeks = [...new Set(games.map((game) => game.week))].sort((a, b) => a - b);
  const visibleGames = games.filter((game) => (
    (!team || game.away_team === team || game.home_team === team)
    && (!week || game.week === Number(week))
  ));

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
              prediction,
            ]),
          ),
        );
      })
      .catch(() => {
        setPredictionLoadError("Unable to load saved predictions");
      })
      .finally(() => setPredictionsLoading(false));
  }, []);

  async function submitPrediction(game, team) {
    if (Date.parse(game.starts_at) <= Date.now()) {
      return;
    }

    const gameId = game.id;
    const stake = parseCents(wagers[gameId] || "0");
    if (stake === null) {
      setPredictionErrors((current) => ({ ...current, [gameId]: "Enter a valid wager with up to two decimal places." }));
      return;
    }
    setSubmittingGameId(gameId);
    setPredictionErrors((current) => ({ ...current, [gameId]: "" }));

    try {
      const response = await fetch("/api/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game_id: gameId, predicted_winner: team, stake_cents: stake }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to submit prediction");
      }

      setPredictions((current) => ({
        ...current,
        [gameId]: { ...data.prediction, stake_cents: stake },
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
        <p>Choose a team to submit your pick. Optionally enter a wager first. The amount is held until the result, and a tie returns it.</p>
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
      {!loading && !error && games.length === 0 && (
        <p className="games-message">No upcoming games available.</p>
      )}

      {!loading && !error && games.length > 0 && (
        <div className="games-filters" role="group" aria-label="Game filters">
          <label className="team-select" htmlFor="games-team">
            Team
            <select id="games-team" value={team} onChange={(event) => setTeam(event.target.value)}>
              <option value="">All teams</option>
              {availableTeams.map((teamCode) => <option key={teamCode} value={teamCode}>{teamCode}</option>)}
            </select>
          </label>
          <label className="team-select" htmlFor="games-week">
            Week
            <select id="games-week" value={week} onChange={(event) => setWeek(event.target.value)}>
              <option value="">All weeks</option>
              {weeks.map((number) => <option key={number} value={number}>Week {number}</option>)}
            </select>
          </label>
          <button className="secondary-button" type="button" disabled={!team && !week}
            onClick={() => { setTeam(""); setWeek(""); }}>
            Clear filters
          </button>
        </div>
      )}
      {!loading && !error && games.length > 0 && visibleGames.length === 0 && (
        <p className="games-message">No upcoming games match these filters.</p>
      )}

      {!loading && !error && visibleGames.length > 0 && (
        <div className="table-wrap">
          <table className="data-table games-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Matchup</th>
                <th scope="col">Away odds</th>
                <th scope="col">Home odds</th>
                <th scope="col">Pick</th>
              </tr>
            </thead>
            <tbody>
              {visibleGames.map((game) => (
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
                  <td className="pick-cell">
                    {predictions[game.id] ? (
                      <span className="saved-pick" aria-live="polite">
                        <span>{predictions[game.id].predicted_winner} selected</span>
                        {" · "}
                        <span>{predictions[game.id].stake_cents > 0
                          ? formatMoney(predictions[game.id].stake_cents)
                          : "Free pick"}</span>
                      </span>
                    ) : (
                      <div>
                        {(!game.home_odds || !game.away_odds) && (
                          <span className="table-note">
                            {game.home_odds || game.away_odds
                              ? "Teams with TBD odds accept free picks only."
                              : "Free picks only until odds are available."}
                          </span>
                        )}
                        <label className="wager-field">Wager ($)
                          <input type="number" min="0" step="0.01" max="1000000" placeholder="0.00"
                            aria-label={`Wager for ${game.away_team} at ${game.home_team}`}
                            value={wagers[game.id] ?? ""} disabled={(!game.away_odds && !game.home_odds) || submittingGameId !== null || Date.parse(game.starts_at) <= now}
                            onChange={(event) => setWagers({ ...wagers, [game.id]: event.target.value })} />
                        </label>
                        <div className="table-actions">
                          <button
                            type="button"
                            onClick={() => submitPrediction(game, game.away_team)}
                            disabled={(!game.away_odds && Number(wagers[game.id]) > 0) || submittingGameId !== null || predictionsLoading || Date.parse(game.starts_at) <= now}
                          >
                            {game.away_team}
                          </button>
                          <button
                            type="button"
                            onClick={() => submitPrediction(game, game.home_team)}
                            disabled={(!game.home_odds && Number(wagers[game.id]) > 0) || submittingGameId !== null || predictionsLoading || Date.parse(game.starts_at) <= now}
                          >
                            {game.home_team}
                          </button>
                        </div>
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
