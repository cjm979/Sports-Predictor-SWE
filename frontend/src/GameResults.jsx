import { useEffect, useMemo, useState } from "react";


function formatStart(startsAt) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(startsAt));
}


function winnerOf(game) {
  if (game.home_score === game.away_score) {
    return null;
  }

  return game.home_score > game.away_score ? game.home_team : game.away_team;
}


function GameResults() {
  const [games, setGames] = useState([]);
  const [week, setWeek] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/games/results")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Results request failed");
        }
        return response.json();
      })
      .then((data) => setGames(data.games))
      .catch(() => setError("Unable to load game results"))
      .finally(() => setLoading(false));
  }, []);

  const weeks = useMemo(
    () => [...new Set(games.map((game) => game.week))].sort((a, b) => b - a),
    [games],
  );

  const visibleGames = week
    ? games.filter((game) => game.week === Number(week))
    : games;

  return (
    <section className="content-page results-page">
      <header className="page-heading">
        <p className="section-label">Final scores</p>
        <h1>Results</h1>
        <p>Browse final scores for completed games, most recent first.</p>
      </header>

      {weeks.length > 0 && (
        <div className="stats-controls">
          <label className="team-select" htmlFor="results-week">
            Week
            <select
              id="results-week"
              value={week}
              onChange={(event) => setWeek(event.target.value)}
            >
              <option value="">All weeks</option>
              {weeks.map((weekNumber) => (
                <option value={weekNumber} key={weekNumber}>
                  Week {weekNumber}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {loading && <p className="games-message">Loading results...</p>}
      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && games.length === 0 && (
        <p className="games-message">No completed games yet.</p>
      )}

      {!loading && !error && visibleGames.length > 0 && (
        <div className="table-wrap">
          <table className="data-table results-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Away</th>
                <th scope="col">Home</th>
                <th scope="col">Final</th>
              </tr>
            </thead>
            <tbody>
              {visibleGames.map((game) => {
                const winner = winnerOf(game);

                return (
                  <tr key={game.id}>
                    <td>
                      <time dateTime={game.starts_at}>
                        {formatStart(game.starts_at)}
                      </time>
                      <span className="table-note">Week {game.week}</span>
                    </td>
                    <td className={winner === game.away_team ? "result-winner" : undefined}>
                      {game.away_team}
                    </td>
                    <td className={winner === game.home_team ? "result-winner" : undefined}>
                      {game.home_team}
                    </td>
                    <td className="score-cell">
                      {game.away_score}–{game.home_score}
                      {winner === null && <span className="table-note">Tie</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}


export default GameResults;
