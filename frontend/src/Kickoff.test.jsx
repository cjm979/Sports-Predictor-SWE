import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import UpcomingGames from "./UpcomingGames.jsx";
import PredictionHistory from "./PredictionHistory.jsx";
import { mockFetch } from "./test/mockFetch.js";


const kickoff = Date.parse("2030-11-10T18:00:00Z");
const games = [
  {
    id: 1, week: 10, away_team: "NE", home_team: "SEA",
    starts_at: new Date(kickoff).toISOString(), away_odds: 110, home_odds: -120,
  },
  {
    id: 2, week: 10, away_team: "DAL", home_team: "GB",
    starts_at: new Date(kickoff + 60000).toISOString(), away_odds: 140, home_odds: -160,
  },
];
const pages = [["Games", UpcomingGames], ["My Picks", PredictionHistory]];


afterEach(() => {
  cleanup();
  vi.useRealTimers();
});


async function openPage(Page, time) {
  vi.useFakeTimers();
  vi.setSystemTime(time);
  const predictions = Page === PredictionHistory ? games.map((game) => ({
    ...game, game_id: game.id, predicted_winner: game.home_team,
    selected_odds: game.home_odds, outcome: "pending", payout: null,
    home_score: null, away_score: null,
  })) : [];
  const fetchMock = mockFetch({
    "/api/games": { games },
    "/api/predictions": { predictions },
    "/api/predictions/performance": { performance: { total_predictions: 0 } },
    "/api/house-predictions": { house_predictions: [] },
    "/api/house-predictions/performance": { performance: null },
  });
  await act(async () => {
    render(<Page refreshKey={0} onPredictionSubmitted={vi.fn()} />);
  });
  return fetchMock;
}


function expectLocked(Page, team) {
  if (Page === UpcomingGames) {
    expect(screen.getByRole("button", { name: team })).toBeDisabled();
  } else {
    expect(screen.queryByRole("button", { name: team })).not.toBeInTheDocument();
  }
}


describe("Prediction kickoff cutoff", () => {
  it.each(pages)("locks each game at kickoff on %s without reloading", async (_, Page) => {
    await openPage(Page, kickoff - 1000);
    expect(screen.getByRole("button", { name: "NE" })).toBeEnabled();
    await act(async () => vi.advanceTimersByTime(999));
    expect(screen.getByRole("button", { name: "NE" })).toBeEnabled();

    await act(async () => vi.advanceTimersByTime(1));
    expectLocked(Page, "NE");
    expect(screen.getByRole("button", { name: "DAL" })).toBeEnabled();

    await act(async () => vi.advanceTimersByTime(60000));
    expectLocked(Page, "DAL");
  });

  it.each(pages)("locks stale data loaded at kickoff on %s", async (_, Page) => {
    await openPage(Page, kickoff);
    expectLocked(Page, "NE");
    expect(screen.getByRole("button", { name: "DAL" })).toBeEnabled();
  });

  it.each(pages)("locks %s when returning after kickoff with a delayed timer", async (_, Page) => {
    await openPage(Page, kickoff - 1000);
    await act(async () => {
      vi.setSystemTime(kickoff + 1);
      window.dispatchEvent(new Event("focus"));
    });
    expectLocked(Page, "NE");
  });

  it.each(pages)("rejects a stale click at kickoff on %s before its timer runs", async (_, Page) => {
    const fetchMock = await openPage(Page, kickoff - 1000);
    const button = screen.getByRole("button", { name: "NE" });
    fetchMock.mockClear();
    await act(async () => {
      vi.setSystemTime(kickoff);
      button.click();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
