import { formatMoney } from "./money.js";
import { useEffect, useState } from "react";
import useKickoffTime from "./useKickoffTime.js";


function formatStart(startsAt) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(startsAt));
}


function formatOdds(odds) {
  if (odds === null) {
    return "TBD";
  }

  return odds > 0 ? `+${odds}` : odds;
}


function formatPayout(payout) {
  if (payout === null) {
    return "—";
  }

  const amount = formatMoney(Math.round(payout * 100));
  return payout > 0 ? `+${amount}` : amount;
}


function resultText(prediction) {
  const outcome = prediction.outcome.charAt(0).toUpperCase() + prediction.outcome.slice(1);

  if (prediction.outcome === "pending") {
    return "Pending";
  }

  return `${outcome} · ${prediction.away_team} ${prediction.away_score}–${prediction.home_team} ${prediction.home_score}`;
}


function totalWinnings(predictions) {
  return predictions.reduce(
    (total, prediction) => total + Math.round((prediction.payout ?? 0) * 100),
    0,
  );
}


function canEditPrediction(prediction, now) {
  return (
    prediction.outcome === "pending"
    && Date.parse(prediction.starts_at) > now
  );
}


function canCancelPrediction(prediction, now) {
  return canEditPrediction(prediction, now)
    && prediction.home_score === null && prediction.away_score === null;
}


function PredictionHistory({ refreshKey, onPredictionCanceled }) {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingPredictionId, setUpdatingPredictionId] = useState(null);
  const [cancelingPredictionId, setCancelingPredictionId] = useState(null);
  const [cancellationMessage, setCancellationMessage] = useState("");
  const [updateErrors, setUpdateErrors] = useState({});
  const [performance, setPerformance] = useState(null);
  const [performanceError, setPerformanceError] = useState("");
  const now = useKickoffTime(predictions);
  const busy = updatingPredictionId !== null || cancelingPredictionId !== null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    fetch("/api/predictions")
      .then((response) => {
        if (!response.ok) {
          throw new Error("History request failed");
        }
        return response.json();
      })
      .then((data) => { if (active) setPredictions(data.predictions); })
      .catch(() => { if (active) setError("Unable to load prediction history"); })
      .finally(() => { if (active) setLoading(false); });

    setPerformance(null);
    setPerformanceError("");

    fetch("/api/predictions/performance")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Performance request failed");
        }
        return response.json();
      })
      .then((data) => { if (active) setPerformance(data.performance); })
      .catch(() => {
        if (!active) return;
        setPerformance(null);
        setPerformanceError("Unable to load your record");
      });
    return () => { active = false; };
  }, [refreshKey]);

  async function updatePrediction(prediction, team) {
    if (busy || !canEditPrediction(prediction, Date.now())) {
      return;
    }

    const predictionId = prediction.id;
    setUpdatingPredictionId(predictionId);
    setUpdateErrors((current) => ({ ...current, [predictionId]: "" }));

    try {
      const response = await fetch(`/api/predictions/${predictionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ predicted_winner: team }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to update prediction");
      }

      setPredictions((current) => current.map((prediction) => (
        prediction.id === predictionId
          ? {
              ...prediction,
              predicted_winner: data.prediction.predicted_winner,
              selected_odds: data.prediction.selected_odds,
            }
          : prediction
      )));
    } catch (updateError) {
      setUpdateErrors((current) => ({
        ...current,
        [predictionId]: updateError.message || "Unable to update prediction",
      }));
    } finally {
      setUpdatingPredictionId(null);
    }
  }

  async function cancelPrediction(prediction) {
    if (busy || !canCancelPrediction(prediction, Date.now())) return;
    setCancelingPredictionId(prediction.id);
    setCancellationMessage("");
    setUpdateErrors((current) => ({ ...current, [prediction.id]: "" }));
    try {
      const response = await fetch(`/api/predictions/${prediction.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to cancel prediction");
      setPredictions((current) => current.filter((pick) => pick.id !== prediction.id));
      setPerformance(null);
      setCancellationMessage(`Canceled ${prediction.away_team} at ${prediction.home_team}.`);
      onPredictionCanceled?.();
    } catch (cancelError) {
      setUpdateErrors((current) => ({
        ...current, [prediction.id]: cancelError.message || "Unable to cancel prediction",
      }));
    } finally {
      setCancelingPredictionId(null);
    }
  }

  return (
    <section className="content-page picks-page">
      <header className="page-heading">
        <p className="section-label">Your picks</p>
        <h1>My Picks</h1>
        <p>Winnings include profits and losses on settled wagers. Free picks count toward your record.</p>
      </header>

      {cancellationMessage && <p className="feedback feedback--success" role="status">{cancellationMessage}</p>}
      {performanceError && (
        <p className="feedback feedback--error" role="alert">
          {performanceError}. You can still view your picks.
        </p>
      )}
      {!loading && !error && performance && performance.total_predictions > 0 && (
        <section className="house-record record-summary" aria-labelledby="record-heading">
          <h2 id="record-heading">Your record</h2>
          <dl>
            <div>
              <dt>Picks</dt>
              <dd>{performance.total_predictions}</dd>
            </div>
            <div>
              <dt>Wins</dt>
              <dd>{performance.wins}</dd>
            </div>
            <div>
              <dt>Losses</dt>
              <dd>{performance.losses}</dd>
            </div>
            <div>
              <dt>Ties</dt>
              <dd>{performance.ties}</dd>
            </div>
            <div>
              <dt>Pending</dt>
              <dd>{performance.pending}</dd>
            </div>
            <div>
              <dt>Win rate</dt>
              <dd>{performance.accuracy}%</dd>
            </div>
            <div>
              <dt>Winnings</dt>
              <dd>{formatMoney(totalWinnings(predictions))}</dd>
            </div>
          </dl>
        </section>
      )}

      {loading && <p className="games-message">Loading history...</p>}
      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && predictions.length === 0 && (
        <p className="games-message">No predictions submitted yet.</p>
      )}

      {!loading && !error && predictions.length > 0 && (
        <div className="table-wrap">
          <table className="data-table picks-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Matchup</th>
                <th scope="col">Pick</th>
                <th scope="col">Odds</th>
                <th scope="col">Result</th>
                <th scope="col">Wager</th>
                <th scope="col">Net result</th>
              </tr>
            </thead>
            <tbody>
              {predictions.map((prediction) => {
                const isCanceling = cancelingPredictionId === prediction.id;
                const canEdit = canEditPrediction(prediction, now);

                return (
                  <tr key={prediction.id}>
                    <td>
                      <time dateTime={prediction.starts_at}>
                        {formatStart(prediction.starts_at)}
                      </time>
                      <span className="table-note">Week {prediction.week}</span>
                    </td>
                    <td className="matchup-cell">
                      {prediction.away_team} at {prediction.home_team}
                    </td>
                    <td>
                      {canEdit ? (
                        <>
                          <div
                            className="table-actions"
                            aria-label={`Manage pick for ${prediction.away_team} at ${prediction.home_team}`}
                          >
                            {[prediction.away_team, prediction.home_team].map((team) => {
                              const isSelected = prediction.predicted_winner === team;

                              return (
                                <button
                                  className={isSelected ? "pick-button--selected" : ""}
                                  type="button"
                                  key={team}
                                  aria-pressed={isSelected}
                                  disabled={busy || isSelected}
                                  onClick={() => updatePrediction(prediction, team)}
                                >
                                  {team}
                                </button>
                              );
                            })}
                            {canCancelPrediction(prediction, now) && (
                              <button type="button" disabled={busy} onClick={() => cancelPrediction(prediction)}>
                                {isCanceling ? "Canceling..." : "Cancel pick"}
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <strong>{prediction.predicted_winner}</strong>
                      )}
                      {updateErrors[prediction.id] && (
                        <span className="table-error" role="alert">{updateErrors[prediction.id]}</span>
                      )}
                    </td>
                    <td className="odds-cell">{formatOdds(prediction.selected_odds)}</td>
                    <td>
                      <span className={`result result--${prediction.outcome}`}>
                        {resultText(prediction)}
                      </span>
                    </td>
                    <td>{prediction.stake_cents ? formatMoney(prediction.stake_cents) : "Free pick"}</td>
                    <td className="payout-cell">
                      {formatPayout(prediction.payout)}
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


export default PredictionHistory;
