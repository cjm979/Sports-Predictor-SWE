import { Fragment, useEffect, useState } from "react";

import AddGameForm from "./AddGameForm.jsx";
import useKickoffTime from "./useKickoffTime.js";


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


function parseOdds(odds) {
  const value = odds.trim();

  if (!value) {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : value;
}


function mergeGames(games, extraGames) {
  const ids = new Set(games.map((game) => game.id));

  return [...games, ...extraGames.filter((game) => !ids.has(game.id))].sort((a, b) => (
    new Date(b.starts_at) - new Date(a.starts_at) || b.id - a.id
  ));
}


function resultRecorded(game) {
  return game.home_score !== null && game.away_score !== null;
}


function AdminGames({ onResultSaved }) {
  const [games, setGames] = useState([]);
  const [weekFilter, setWeekFilter] = useState("");
  const [resultFilter, setResultFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingGameId, setEditingGameId] = useState(null);
  const [editValues, setEditValues] = useState(null);
  const [saving, setSaving] = useState(false);
  const [updateError, setUpdateError] = useState("");
  const [resultEditor, setResultEditor] = useState(null);
  const [resultSaving, setResultSaving] = useState(false);
  const [resultError, setResultError] = useState("");
  const now = useKickoffTime(games);
  const weeks = [...new Set([
    ...games.map((game) => game.week), ...(weekFilter ? [Number(weekFilter)] : []),
  ])].sort((a, b) => b - a);
  const visibleGames = games.filter((game) => {
    if (weekFilter && game.week !== Number(weekFilter)) return false;
    const recorded = resultRecorded(game);
    if (resultFilter === "recorded") return recorded;
    if (resultFilter === "upcoming") return !recorded && Date.parse(game.starts_at) > now;
    if (resultFilter === "missing") return !recorded && Date.parse(game.starts_at) <= now;
    return true;
  });

  useEffect(() => {
    fetch("/api/admin/games")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Admin games request failed");
        }
        return response.json();
      })
      // Keep any games added while this request was still loading.
      .then((data) => setGames((current) => mergeGames(data.games, current)))
      .catch(() => setError("Unable to load games"))
      .finally(() => setLoading(false));
  }, []);

  function addGame(game) {
    setGames((current) => mergeGames(current, [game]));
  }

  function startEditing(game) {
    setResultEditor(null);
    setResultError("");
    setEditingGameId(game.id);
    setEditValues({
      week: String(game.week),
      away_team: game.away_team,
      home_team: game.home_team,
      starts_at: game.starts_at,
      away_odds: game.away_odds === null ? "" : String(game.away_odds),
      home_odds: game.home_odds === null ? "" : String(game.home_odds),
    });
    setUpdateError("");
  }

  function stopEditing() {
    setEditingGameId(null);
    setEditValues(null);
    setUpdateError("");
  }

  function updateField(field, value) {
    setEditValues((current) => ({ ...current, [field]: value }));
  }

  function startResultEditing(game) {
    stopEditing();
    setResultEditor({
      gameId: game.id,
      away_score: game.away_score === null ? "" : String(game.away_score),
      home_score: game.home_score === null ? "" : String(game.home_score),
    });
    setResultError("");
  }

  function stopResultEditing() {
    setResultEditor(null);
    setResultError("");
  }

  function updateResultField(field, value) {
    setResultEditor((current) => ({ ...current, [field]: value }));
  }

  function changeFilters(week, status) {
    setWeekFilter(week);
    setResultFilter(status);
    stopEditing();
    stopResultEditing();
  }

  async function saveGame(event) {
    event.preventDefault();
    setSaving(true);
    setUpdateError("");

    try {
      const response = await fetch(`/api/admin/games/${editingGameId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          week: Number(editValues.week),
          away_team: editValues.away_team,
          home_team: editValues.home_team,
          starts_at: editValues.starts_at,
          away_odds: parseOdds(editValues.away_odds),
          home_odds: parseOdds(editValues.home_odds),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to update game");
      }

      setGames((current) => current.map((game) => (
        game.id === data.game.id ? data.game : game
      )));
      stopEditing();
    } catch (saveError) {
      setUpdateError(saveError.message || "Unable to update game");
    } finally {
      setSaving(false);
    }
  }

  async function saveResult(event) {
    event.preventDefault();
    setResultSaving(true);
    setResultError("");

    try {
      const response = await fetch(`/api/admin/games/${resultEditor.gameId}/result`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          away_score: Number(resultEditor.away_score),
          home_score: Number(resultEditor.home_score),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save result");
      }

      setGames((current) => current.map((game) => (
        game.id === data.game.id ? data.game : game
      )));
      stopResultEditing();
      onResultSaved?.();
    } catch (saveError) {
      setResultError(saveError.message || "Unable to save result");
    } finally {
      setResultSaving(false);
    }
  }

  return (
    <section className="content-page admin-games-page">
      <header className="page-heading">
        <p className="section-label">Administration</p>
        <h1>Manage Games</h1>
        <p>Review every scheduled game, its odds, and recorded result.</p>
      </header>

      <AddGameForm onCreated={addGame} />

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
        <div className="games-filters" role="group" aria-label="Admin game filters">
          <label className="team-select" htmlFor="admin-week">
            Filter week
            <select id="admin-week" value={weekFilter} disabled={saving || resultSaving}
              onChange={(event) => changeFilters(event.target.value, resultFilter)}>
              <option value="">All weeks</option>
              {weeks.map((week) => <option key={week} value={week}>Week {week}</option>)}
            </select>
          </label>
          <label className="team-select" htmlFor="admin-result-status">
            Result status
            <select id="admin-result-status" value={resultFilter} disabled={saving || resultSaving}
              onChange={(event) => changeFilters(weekFilter, event.target.value)}>
              <option value="">All statuses</option>
              <option value="upcoming">Upcoming</option>
              <option value="missing">Missing results</option>
              <option value="recorded">Recorded results</option>
            </select>
          </label>
          <button className="secondary-button" type="button"
            disabled={saving || resultSaving || (!weekFilter && !resultFilter)}
            onClick={() => changeFilters("", "")}>
            Clear filters
          </button>
        </div>
      )}
      {!loading && !error && resultFilter === "missing" && (
        <p className="table-note">Games that have started without a complete result.</p>
      )}
      {!loading && !error && games.length > 0 && visibleGames.length === 0 && (
        <p className="games-message">No games match these filters.</p>
      )}

      {!loading && !error && visibleGames.length > 0 && (
        <div className="table-wrap">
          <table className="data-table admin-games-table">
            <thead>
              <tr>
                <th scope="col">Kickoff</th>
                <th scope="col">Matchup</th>
                <th scope="col">Away odds</th>
                <th scope="col">Home odds</th>
                <th scope="col">Result</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleGames.map((game) => {
                const hasResult = resultRecorded(game);

                return (
                  <Fragment key={game.id}>
                    <tr>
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
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            disabled={saving || resultSaving}
                            onClick={() => startEditing(game)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={saving || resultSaving}
                            onClick={() => startResultEditing(game)}
                          >
                            {hasResult ? "Edit result" : "Record result"}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {editingGameId === game.id && editValues && (
                      <tr className="admin-edit-row">
                        <td colSpan="6">
                          <form className="admin-edit-form" onSubmit={saveGame}>
                            <div className="admin-edit-fields">
                              <label>
                                Week
                                <input
                                  type="number"
                                  min="1"
                                  required
                                  value={editValues.week}
                                  onChange={(event) => updateField("week", event.target.value)}
                                />
                              </label>
                              <label>
                                Away team
                                <input
                                  type="text"
                                  maxLength="3"
                                  required
                                  value={editValues.away_team}
                                  onChange={(event) => updateField("away_team", event.target.value)}
                                />
                              </label>
                              <label>
                                Home team
                                <input
                                  type="text"
                                  maxLength="3"
                                  required
                                  value={editValues.home_team}
                                  onChange={(event) => updateField("home_team", event.target.value)}
                                />
                              </label>
                              <label>
                                Kickoff (ISO date and time)
                                <input
                                  type="text"
                                  required
                                  value={editValues.starts_at}
                                  onChange={(event) => updateField("starts_at", event.target.value)}
                                />
                              </label>
                              <label>
                                Away odds
                                <input
                                  type="number"
                                  step="any"
                                  value={editValues.away_odds}
                                  onChange={(event) => updateField("away_odds", event.target.value)}
                                />
                              </label>
                              <label>
                                Home odds
                                <input
                                  type="number"
                                  step="any"
                                  value={editValues.home_odds}
                                  onChange={(event) => updateField("home_odds", event.target.value)}
                                />
                              </label>
                            </div>
                            {updateError && (
                              <p className="feedback feedback--error" role="alert">
                                {updateError}
                              </p>
                            )}
                            <div className="admin-edit-actions">
                              <button className="admin-save" type="submit" disabled={saving}>
                                {saving ? "Saving..." : "Save changes"}
                              </button>
                              <button
                                className="secondary-button"
                                type="button"
                                disabled={saving}
                                onClick={stopEditing}
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    )}
                    {resultEditor?.gameId === game.id && (
                      <tr className="admin-edit-row">
                        <td colSpan="6">
                          <form className="admin-edit-form" onSubmit={saveResult}>
                            <div className="admin-result-fields">
                              <label>
                                Away score ({game.away_team})
                                <input
                                  type="number"
                                  min="0"
                                  required
                                  value={resultEditor.away_score}
                                  onChange={(event) => (
                                    updateResultField("away_score", event.target.value)
                                  )}
                                />
                              </label>
                              <label>
                                Home score ({game.home_team})
                                <input
                                  type="number"
                                  min="0"
                                  required
                                  value={resultEditor.home_score}
                                  onChange={(event) => (
                                    updateResultField("home_score", event.target.value)
                                  )}
                                />
                              </label>
                            </div>
                            {resultError && (
                              <p className="feedback feedback--error" role="alert">
                                {resultError}
                              </p>
                            )}
                            <div className="admin-edit-actions">
                              <button
                                className="admin-save"
                                type="submit"
                                disabled={resultSaving}
                              >
                                {resultSaving ? "Saving..." : "Save result"}
                              </button>
                              <button
                                className="secondary-button"
                                type="button"
                                disabled={resultSaving}
                                onClick={stopResultEditing}
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    )}
                  </Fragment>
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
