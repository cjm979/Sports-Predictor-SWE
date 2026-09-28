import { useEffect, useState } from "react";


const teams = [
  "ARI", "ATL", "BAL", "BUF", "CAR", "CHI", "CIN", "CLE",
  "DAL", "DEN", "DET", "GB", "HOU", "IND", "JAX", "KC",
  "LA", "LAC", "LV", "MIA", "MIN", "NE", "NO", "NYG",
  "NYJ", "PHI", "PIT", "SEA", "SF", "TB", "TEN", "WAS",
];


function TeamStats() {
  const [team, setTeam] = useState("");
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!team) {
      setStats(null);
      setError("");
      return;
    }

    setLoading(true);
    setError("");

    fetch(`/api/teams/${team}/stats`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Team statistics request failed");
        }
        return response.json();
      })
      .then((data) => setStats(data.stats))
      .catch(() => {
        setStats(null);
        setError("Unable to load team statistics");
      })
      .finally(() => setLoading(false));
  }, [team]);

  return (
    <section className="stats-panel">
      <div>
        <p className="section-label">Team performance</p>
        <h2>Team statistics</h2>
      </div>

      <label className="team-select" htmlFor="team">
        Select a team
        <select
          id="team"
          value={team}
          onChange={(event) => setTeam(event.target.value)}
        >
          <option value="">Choose a team</option>
          {teams.map((teamCode) => (
            <option key={teamCode} value={teamCode}>
              {teamCode}
            </option>
          ))}
        </select>
      </label>

      {loading && <p className="games-message">Loading statistics...</p>}
      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}
      {stats && !loading && !error && (
        <dl className="stats-grid">
          <div>
            <dt>Games played</dt>
            <dd>{stats.games_played}</dd>
          </div>
          <div>
            <dt>Wins</dt>
            <dd>{stats.wins}</dd>
          </div>
          <div>
            <dt>Losses</dt>
            <dd>{stats.losses}</dd>
          </div>
          <div>
            <dt>Ties</dt>
            <dd>{stats.ties}</dd>
          </div>
          <div>
            <dt>Points for</dt>
            <dd>{stats.points_for}</dd>
          </div>
          <div>
            <dt>Points against</dt>
            <dd>{stats.points_against}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}


export default TeamStats;
