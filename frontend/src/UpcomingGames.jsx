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


function UpcomingGames() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
  }, []);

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
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}


export default UpcomingGames;
