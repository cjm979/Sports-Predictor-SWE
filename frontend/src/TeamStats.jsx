import { useEffect, useState } from "react";

import { teams } from "./teams.js";


function TeamStats() {
  const [team, setTeam] = useState("");
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!team) {
      setStats(null);
      setError("");
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError("");

    fetch(`/api/teams/${team}/stats`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Team statistics request failed");
        }
        return response.json();
      })
      .then((data) => {
        if (active) {
          setStats(data.stats);
        }
      })
      .catch(() => {
        if (active) {
          setStats(null);
          setError("Unable to load team statistics");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [team]);

  return (
    <section className="content-page stats-page">
      <header className="page-heading">
        <p className="section-label">Team performance</p>
        <h1>Team Stats</h1>
        <p>View the recorded results for an NFL team.</p>
      </header>

      <div className="stats-controls">
        <label className="team-select" htmlFor="team">
          Team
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
      </div>

      {loading && <p className="games-message">Loading statistics...</p>}
      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}
      {stats && !loading && !error && (
        <section className="stats-results" aria-labelledby="stats-team">
          <h2 id="stats-team">{stats.team}</h2>
          <table className="stats-table">
            <tbody>
              <tr>
                <th scope="row">Games played</th>
                <td>{stats.games_played}</td>
              </tr>
              <tr>
                <th scope="row">Wins</th>
                <td>{stats.wins}</td>
              </tr>
              <tr>
                <th scope="row">Losses</th>
                <td>{stats.losses}</td>
              </tr>
              <tr>
                <th scope="row">Ties</th>
                <td>{stats.ties}</td>
              </tr>
              <tr>
                <th scope="row">Points for</th>
                <td>{stats.points_for}</td>
              </tr>
              <tr>
                <th scope="row">Points against</th>
                <td>{stats.points_against}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}
    </section>
  );
}


export default TeamStats;
