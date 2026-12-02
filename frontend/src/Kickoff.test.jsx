import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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


async function openPage(Page, time, schedule = games) {
  vi.useFakeTimers();
  vi.setSystemTime(time);
  const predictions = Page === PredictionHistory ? games.map((game) => ({
    ...game, game_id: game.id, predicted_winner: game.home_team,
    selected_odds: game.home_odds, outcome: "pending", payout: null,
    home_score: null, away_score: null,
  })) : [];
  const fetchMock = mockFetch({
    "/api/games": { games: schedule },
    "/api/predictions": { predictions },
    "/api/predictions/performance": { performance: { total_predictions: 0 } },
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


it("keeps free picks available and limits wagers to teams with odds", async () => {
  await openPage(UpcomingGames, kickoff - 1000, [
    { ...games[0], away_odds: null },
    { ...games[1], home_odds: null, away_odds: null },
  ]);
  expect(screen.getByRole("button", { name: "NE" })).toBeEnabled();
  expect(screen.getByLabelText("Wager for DAL at GB")).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Wager for NE at SEA"), { target: { value: "10" } });
  expect(screen.getByRole("button", { name: "NE" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "SEA" })).toBeEnabled();
});


it("removes cancellation controls automatically as each game starts", async () => {
  await openPage(PredictionHistory, kickoff - 1000);
  expect(screen.getAllByRole("button", { name: "Cancel pick" })).toHaveLength(2);
  await act(async () => vi.advanceTimersByTime(1000));
  expect(screen.getAllByRole("button", { name: "Cancel pick" })).toHaveLength(1);
  await act(async () => vi.advanceTimersByTime(60000));
  expect(screen.queryByRole("button", { name: "Cancel pick" })).not.toBeInTheDocument();
});

it("rejects a stale cancellation click at kickoff before its timer runs", async () => {
  const fetchMock = await openPage(PredictionHistory, kickoff - 1000);
  const button = screen.getAllByRole("button", { name: "Cancel pick" })[0];
  fetchMock.mockClear();
  await act(async () => {
    vi.setSystemTime(kickoff);
    button.click();
  });
  expect(fetchMock).not.toHaveBeenCalled();
});
