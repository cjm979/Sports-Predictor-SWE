import { useEffect, useState } from "react";

const presets = {
  balanced: { winRate: 30, offense: 25, defense: 20, recentForm: 20, homeAdvantage: 5 },
  offensive: { winRate: 15, offense: 60, defense: 10, recentForm: 10, homeAdvantage: 5 },
  defensive: { winRate: 15, offense: 10, defense: 60, recentForm: 10, homeAdvantage: 5 },
  recent: { winRate: 15, offense: 15, defense: 15, recentForm: 50, homeAdvantage: 5 },
};

const factors = [
  { key: "winRate", label: "Season win rate", detail: "Overall results this season" },
  { key: "offense", label: "Offensive strength", detail: "Average points scored per game" },
  { key: "defense", label: "Defensive strength", detail: "Average points allowed per game" },
  { key: "recentForm", label: "Recent performance", detail: "Win rate across the last five completed games" },
  { key: "homeAdvantage", label: "Home-field advantage", detail: "A fixed model assumption" },
];

function TeamComparison({ home, away }) {
  const rows = [
    ["Record", `${home.wins}-${home.losses}-${home.ties}`, `${away.wins}-${away.losses}-${away.ties}`],
    ["Win rate", `${(home.win_rate * 100).toFixed(1)}%`, `${(away.win_rate * 100).toFixed(1)}%`],
    ["Points scored / game", Number(home.offense).toFixed(1), Number(away.offense).toFixed(1)],
    ["Points allowed / game", Number(home.defense).toFixed(1), Number(away.defense).toFixed(1)],
    ["Point differential / game", Number(home.point_differential).toFixed(1), Number(away.point_differential).toFixed(1)],
    ["Last-five win rate", `${(home.recent_form * 100).toFixed(1)}%`, `${(away.recent_form * 100).toFixed(1)}%`],
  ];

  return (
    <div className="pl-card">
      <div className="pl-card-heading">
        <div>
          <h2>Team comparison</h2>
        </div>
        <span className="pl-muted">Based on completed games</span>
      </div>
      <div className="pl-table-wrap">
        <table className="pl-table">
          <thead>
            <tr><th scope="col">Statistic</th><th scope="col">{home.team}</th><th scope="col">{away.team}</th></tr>
          </thead>
          <tbody>
            {rows.map(([label, homeValue, awayValue]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{homeValue}</td>
                <td>{awayValue}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pl-footnote">
        Sample sizes: {home.games_played} games for {home.team} and {away.games_played} games for {away.team}.
      </p>
    </div>
  );
}

function WeightEditor({ weights, onChange, onPreset, activePreset }) {
  const total = Object.values(weights).reduce((sum, value) => sum + value, 0);

  return (
    <section className="">
      <div className="pl-card-heading">
        <div>
          <p className="pl-eyebrow">Customize the model</p>
          <h2>Adjust factor weights</h2>
        </div>
        <button className="pl-reset" type="button" onClick={() => onPreset("balanced")}>Reset</button>
      </div>
      <p className="pl-muted">
        Higher weights make a statistic matter more. Weights are normalized automatically, so they do not need to add up to 100.
      </p>
      <div className="pl-presets" aria-label="Model presets">
        {Object.keys(presets).map((name) => (
          <button
            key={name}
            type="button"
            className={activePreset === name ? "pl-preset is-active" : "pl-preset"}
            onClick={() => onPreset(name)}
          >
            {name === "recent" ? "Recent form" : name[0].toUpperCase() + name.slice(1)}
          </button>
        ))}
      </div>
      <div className="pl-weight-list">
        {factors.map(({ key, label, detail }) => (
          <div className="pl-weight" key={key}>
            <div className="pl-weight-top">
              <div>
                <label htmlFor={`weight-${key}`}>{label}</label>
                <p>{detail}</p>
              </div>
              <strong>{total ? `${(weights[key] / total * 100).toFixed(0)}%` : "0%"}</strong>
            </div>
            <input
              id={`weight-${key}`}
              type="range"
              min="0"
              max="100"
              step="5"
              value={weights[key]}
              onChange={(event) => onChange(key, Number(event.target.value))}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

function PredictionResult({ home, away, prediction, baseline }) {
  return (
    <section className="">
      <div className="pl-card-heading">
        <div>
          <p className="pl-eyebrow">Your custom model</p>
          <h2>Model matchup rating</h2>
        </div>
        <span className="pl-live-label"><span /> Updates live</span>
      </div>
      <div className="pl-score-grid">
        <div className="pl-score">
          <span>{home.team}</span>
          <strong>{prediction.home.toFixed(1)}</strong>
          <small>Home rating</small>
        </div>
        <div className="pl-score-divider">VS</div>
        <div className="pl-score">
          <span>{away.team}</span>
          <strong>{prediction.away.toFixed(1)}</strong>
          <small>Away rating</small>
        </div>
      </div>
      <div className="pl-bar" role="img" aria-label={`${home.team} relative rating ${prediction.home.toFixed(1)} percent; ${away.team} relative rating ${prediction.away.toFixed(1)} percent`}>
        <div className="pl-bar-home" style={{ width: `${prediction.home}%` }} />
        <div className="pl-bar-away" style={{ width: `${prediction.away}%` }} />
      </div>
      <div className="pl-winner">
        <span>Model leans toward</span>
        <strong>{prediction.winner ?? "Even matchup"}</strong>
      </div>
      <div className="pl-baseline">
        <span>Balanced baseline</span>
        <strong>{baseline.winner ?? "Even matchup"}</strong>
        <span className="pl-baseline-score">
          {baseline.home.toFixed(1)} – {baseline.away.toFixed(1)}
        </span>
      </div>
      <p className="pl-footnote">
        These are relative model ratings, not calibrated probabilities or guarantees of game outcomes.
      </p>
    </section>
  );
}

function MatchupAnalysis({ gameId }) {
  const [stats, setStats] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [weights, setWeights] = useState(presets.balanced);
  const [activePreset, setActivePreset] = useState("balanced");
  const [updating, setUpdating] = useState(false);

  
  
  useEffect(() => {
    if (!gameId) return undefined;

    const controller = new AbortController();

    /* Keep existing results visible while recalculating. */
    
    if (!stats) {
        setLoading(true);
    } else {
        setUpdating(true);
    }

    setError("");

    /* Wait 250ms after the last slider movement before sending a request to Flask.*/
   
    const timeout = setTimeout(() => {

        fetch(`/api/games/${gameId}/analysis`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ weights }),
            signal: controller.signal
        })
            .then(response => {
                if (!response.ok) {
                    return response.json().then(data => {
                        throw new Error(
                            data.error || "Analysis request failed"
                        );
                    });
                }

                return response.json();
            })
            .then(data => {
                setStats({
                    home: data.home,
                    away: data.away
                });

                setPrediction(data.prediction);
                setBaseline(data.baseline);
            })
            .catch(error => {
                if (error.name !== "AbortError") {
                    setError(error.message);
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoading(false);
                    setUpdating(false);
                }
            });

    }, 250);

    return () => {
        clearTimeout(timeout);
        controller.abort();
    };

  }, [gameId, weights]);



  function changeWeight(key, value) {
    setWeights((current) => ({ ...current, [key]: value }));
    setActivePreset("");
  }

  function choosePreset(name) {
    setWeights(presets[name]);
    setActivePreset(name);
  }

  if (loading) return <div className="pl-card pl-message">Loading matchup statistics…</div>;
  if (error) return <div className="feedback feedback--error" role="alert">{error}</div>;
  if (!stats) return null;

  return (
    <>
      <div className="pl-analysis-grid">
        {prediction && baseline && (
          <PredictionResult
            home={stats.home}
            away={stats.away}
            prediction={prediction}
            baseline={baseline}
          />
        )}
        <WeightEditor
          weights={weights}
          onChange={changeWeight}
          onPreset={choosePreset}
          activePreset={activePreset}
        />
      </div>
      <TeamComparison home={stats.home} away={stats.away} />
    </>
  );
}

export default function PredictionLab() {
  const [games, setGames] = useState([]);
  const [selectedGame, setSelectedGame] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/games", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load upcoming games.");
        return response.json();
      })
      .then((data) => {
        const availableGames = Array.isArray(data.games) ? data.games : [];
        setGames(availableGames);
        if (availableGames.length) setSelectedGame(String(availableGames[0].id));
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const selected = games.find((game) => String(game.id) === selectedGame);

  return (
    <section className="content-page prediction-lab-page">
      <header className="page-heading">
        <p className="section-label">Sports analytics</p>
        <h1>Prediction Lab</h1>
        <p>Explore the matchup, compare team performance, and experiment with your own model weights.</p>
      </header>

      {loading && <p className="games-message">Loading upcoming games…</p>}
      {error && <p className="feedback feedback--error" role="alert">{error}</p>}
      {!loading && !error && games.length === 0 && (
        <p className="games-message">There are no upcoming games to analyze.</p>
      )}

      {!loading && !error && games.length > 0 && (
        <>
          <div className="pl-matchup-picker">
            <label htmlFor="analysis-game">Choose a matchup</label>
            <select id="analysis-game" value={selectedGame} onChange={(event) => setSelectedGame(event.target.value)}>
              {games.map((game) => (
                <option key={game.id} value={game.id}>
                  {game.away_team} at {game.home_team} · Week {game.week}
                </option>
              ))}
            </select>
            {selected && (
              <p className="pl-muted">
                Selected matchup: <strong>{selected.away_team} at {selected.home_team}</strong>
                {selected.starts_at ? ` · ${new Date(selected.starts_at).toLocaleString()}` : ""}
              </p>
            )}
          </div>
          {selectedGame && <MatchupAnalysis key={selectedGame} gameId={selectedGame} />}
        </>
      )}
    </section>
  );
}
