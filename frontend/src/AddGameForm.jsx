import { useState } from "react";

import { teams } from "./teams.js";


const emptyGame = {
  week: "",
  away_team: "",
  home_team: "",
  starts_at: "",
  away_odds: "",
  home_odds: "",
};


function pad(number) {
  return String(Math.abs(number)).padStart(2, "0");
}


export function toIsoWithOffset(localDateTime) {
  const date = new Date(localDateTime);
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const hours = pad(Math.trunc(offsetMinutes / 60));
  const minutes = pad(offsetMinutes % 60);

  return `${localDateTime.length === 16 ? `${localDateTime}:00` : localDateTime}${sign}${hours}:${minutes}`;
}


function parseOdds(odds) {
  const value = odds.trim();
  return value ? Number(value) : null;
}


function AddGameForm({ onCreated }) {
  const [values, setValues] = useState(emptyGame);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function updateField(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (values.away_team === values.home_team) {
      setError("Home and away teams must be different");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          week: Number(values.week),
          away_team: values.away_team,
          home_team: values.home_team,
          starts_at: toIsoWithOffset(values.starts_at),
          away_odds: parseOdds(values.away_odds),
          home_odds: parseOdds(values.home_odds),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to add game");
      }

      onCreated(data.game);
      setValues(emptyGame);
      setSuccess(`Added ${data.game.away_team} at ${data.game.home_team}.`);
    } catch (submitError) {
      setError(submitError.message || "Unable to add game");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="admin-add-game" aria-labelledby="add-game-heading">
      <h2 id="add-game-heading">Add game</h2>
      <form className="admin-edit-form" onSubmit={submit}>
        <div className="admin-edit-fields">
          <label>
            Week
            <input
              type="number"
              min="1"
              required
              value={values.week}
              onChange={(event) => updateField("week", event.target.value)}
            />
          </label>
          <label>
            Away team
            <select
              required
              value={values.away_team}
              onChange={(event) => updateField("away_team", event.target.value)}
            >
              <option value="">Choose team</option>
              {teams.map((team) => (
                <option value={team} key={team}>{team}</option>
              ))}
            </select>
          </label>
          <label>
            Home team
            <select
              required
              value={values.home_team}
              onChange={(event) => updateField("home_team", event.target.value)}
            >
              <option value="">Choose team</option>
              {teams.map((team) => (
                <option value={team} key={team}>{team}</option>
              ))}
            </select>
          </label>
          <label>
            Kickoff
            <input
              type="datetime-local"
              required
              value={values.starts_at}
              onChange={(event) => updateField("starts_at", event.target.value)}
            />
          </label>
          <label>
            Away odds
            <input
              type="number"
              step="any"
              placeholder="Optional"
              value={values.away_odds}
              onChange={(event) => updateField("away_odds", event.target.value)}
            />
          </label>
          <label>
            Home odds
            <input
              type="number"
              step="any"
              placeholder="Optional"
              value={values.home_odds}
              onChange={(event) => updateField("home_odds", event.target.value)}
            />
          </label>
        </div>
        {error && (
          <p className="feedback feedback--error" role="alert">
            {error}
          </p>
        )}
        {success && (
          <p className="feedback feedback--success" role="status">
            {success}
          </p>
        )}
        <div className="admin-edit-actions">
          <button className="admin-save" type="submit" disabled={saving}>
            {saving ? "Adding..." : "Add game"}
          </button>
        </div>
      </form>
    </section>
  );
}


export default AddGameForm;
