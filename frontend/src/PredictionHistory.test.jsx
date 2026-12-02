import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import PredictionHistory from "./PredictionHistory.jsx";
import { mockFetch } from "./test/mockFetch.js";


const predictions = [
  {
    id: 1, week: 8, away_team: "CAR", home_team: "GB", predicted_winner: "GB",
    selected_odds: -158, outcome: "won", stake_cents: 10000, payout: 63.29, away_score: 20, home_score: 27,
    starts_at: "2026-10-29T20:15:00-04:00",
  },
  {
    id: 2, week: 8, away_team: "BAL", home_team: "BUF", predicted_winner: "BUF",
    selected_odds: -146, outcome: "lost", stake_cents: 10000, payout: -100, away_score: 24, home_score: 17,
    starts_at: "2026-11-01T13:00:00-05:00",
  },
];

const performance = {
  total_predictions: 2, wins: 1, losses: 1, ties: 0, pending: 0, accuracy: 50.0,
};


function recordValue(label) {
  const record = screen.getByRole("region", { name: "Your record" });
  return within(record).getByText(label).nextElementSibling;
}


describe("PredictionHistory record summary", () => {
  it("shows the user's record and total winnings", async () => {
    mockFetch({
      "/api/predictions": { predictions },
      "/api/predictions/performance": { performance },
    });
    render(<PredictionHistory refreshKey={0} />);

    expect(await screen.findByRole("region", { name: "Your record" })).toBeInTheDocument();
    expect(recordValue("Picks")).toHaveTextContent("2");
    expect(recordValue("Wins")).toHaveTextContent("1");
    expect(recordValue("Losses")).toHaveTextContent("1");
    expect(recordValue("Win rate")).toHaveTextContent("50%");
    expect(recordValue("Winnings")).toHaveTextContent("-$36.71");
  });

  it("hides the summary when the user has no picks", async () => {
    mockFetch({
      "/api/predictions": { predictions: [] },
      "/api/predictions/performance": {
        performance: { ...performance, total_predictions: 0, wins: 0, losses: 0, accuracy: 0 },
      },
    });
    render(<PredictionHistory refreshKey={0} />);

    expect(await screen.findByText("No predictions submitted yet.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Your record" })).not.toBeInTheDocument();
  });

  it("still lists picks when the record cannot load", async () => {
    mockFetch({
      "/api/predictions": { predictions },
      "/api/predictions/performance": { status: 500, body: {} },
    });
    render(<PredictionHistory refreshKey={0} />);

    expect(await screen.findByText("Unable to load your record. You can still view your picks.")).toBeInTheDocument();
    expect(screen.getByText("CAR at GB")).toBeInTheDocument();
  });
});
