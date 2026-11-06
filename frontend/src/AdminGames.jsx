import { useEffect, useState } from "react";


function formatStart(startsAt) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(startsAt));
}


function formatOdds(odds) {
  if (odds === null) {
    return "TBD";
  }

  return odds > 0 ? `+${odds}` : odds;
}


function AdminGames() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/games")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Admin games request failed");
        }
        return response.json();
      })
      .then((data) => setGames(data.games))
      .catch(() => setError("Unable to load games"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="content-page admin-games-page">
      <header className="page-heading">
        <p className="section-label">Administration</p>
        <h1>Manage Games</h1>
        <p>Review every scheduled game, its odds, and recorded result.</p>
      </header>

      {loading && <p className="games-message">Loading games...</p>}
      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && games.length === 0 && (
        <p className="games-message">No games available.</p>
      )}

      {!loading && !error && games.length > 0 && (
        <div className="table-wrap">
          <table className="data-table admin-games-table">
            <thead>
              <tr>
                <th scope="col">Kickoff</th>
                <th scope="col">Matchup</th>
                <th scope="col">Away odds</th>
                <th scope="col">Home odds</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {games.map((game) => {
                const hasResult = game.home_score !== null && game.away_score !== null;

                return (
                  <tr key={game.id}>
                    <td>
                      <time dateTime={game.starts_at}>
                        {formatStart(game.starts_at)}
                      </time>
                      <span className="table-note">Week {game.week}</span>
                    </td>
                    <td className="matchup-cell">
                      {game.away_team} at {game.home_team}
                    </td>
                    <td className="odds-cell">{formatOdds(game.away_odds)}</td>
                    <td className="odds-cell">{formatOdds(game.home_odds)}</td>
                    <td>
                      {hasResult ? (
                        <span className="score-cell">
                          {game.away_score}–{game.home_score}
                        </span>
                      ) : (
                        <span className="table-note">Not recorded</span>
                      )}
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


export default AdminGames;
