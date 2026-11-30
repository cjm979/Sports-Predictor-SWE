import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import UpcomingGames from "./UpcomingGames.jsx";
import { mockFetch } from "./test/mockFetch.js";


const games = [
  {
    id: 1, week: 14, away_team: "NE", home_team: "SEA",
    starts_at: "2030-12-06T13:00:00-05:00", away_odds: 110, home_odds: -120,
  },
  {
    id: 2, week: 14, away_team: "DAL", home_team: "GB",
    starts_at: "2030-12-06T16:25:00-05:00", away_odds: 140, home_odds: -160,
  },
];


function renderPage(routes) {
  const fetchMock = mockFetch({
    "/api/games": { games },
    "/api/predictions": { predictions: [] },
    ...routes,
  });
  const onPredictionSubmitted = vi.fn();
  render(<UpcomingGames onPredictionSubmitted={onPredictionSubmitted} />);
  return { fetchMock, onPredictionSubmitted };
}


function sentPrediction(fetchMock) {
  const call = fetchMock.mock.calls.find(([, options]) => options?.method === "POST");
  return JSON.parse(call[1].body);
}


describe("UpcomingGames", () => {
  it("submits a pick with the wager in cents and shows it as selected", async () => {
    const { fetchMock, onPredictionSubmitted } = renderPage({
      "POST /api/predictions": {
        status: 201, body: { prediction: { game_id: 1, predicted_winner: "SEA" } },
      },
    });
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Wager for NE at SEA"), "12.50");
    await user.click(screen.getByRole("button", { name: "SEA" }));

    expect(await screen.findByText("SEA selected")).toBeInTheDocument();
    expect(sentPrediction(fetchMock)).toEqual({
      game_id: 1, predicted_winner: "SEA", stake_cents: 1250,
    });
    expect(onPredictionSubmitted).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "DAL" })).toBeEnabled();
  });

  it("sends a free pick when no wager is entered", async () => {
    const { fetchMock } = renderPage({
      "POST /api/predictions": {
        status: 201, body: { prediction: { game_id: 2, predicted_winner: "DAL" } },
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "DAL" }));

    expect(await screen.findByText("DAL selected")).toBeInTheDocument();
    expect(sentPrediction(fetchMock).stake_cents).toBe(0);
  });

  it("rejects a wager with more than two decimal places without calling the API", async () => {
    const { fetchMock } = renderPage({});
    const user = userEvent.setup();

    fireEvent.change(await screen.findByLabelText("Wager for NE at SEA"), {
      target: { value: "5.555" },
    });
    await user.click(screen.getByRole("button", { name: "NE" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a valid wager with up to two decimal places.",
    );
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === "POST")).toBe(false);
  });

  it("shows the server error and keeps the game open to try again", async () => {
    const { onPredictionSubmitted } = renderPage({
      "POST /api/predictions": { status: 400, body: { error: "Insufficient balance" } },
    });
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Wager for NE at SEA"), "500");
    await user.click(screen.getByRole("button", { name: "NE" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Insufficient balance");
    expect(screen.queryByText("NE selected")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "NE" })).toBeEnabled();
    expect(onPredictionSubmitted).not.toHaveBeenCalled();
  });

  it("shows picks the user already saved", async () => {
    renderPage({
      "/api/predictions": { predictions: [{ game_id: 2, predicted_winner: "GB" }] },
    });

    expect(await screen.findByText("GB selected")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "GB" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "NE" })).toBeInTheDocument();
  });

  it("still lists games when saved picks cannot load", async () => {
    renderPage({ "/api/predictions": { status: 500, body: {} } });

    expect(await screen.findByText(
      "Unable to load saved predictions. You can still view upcoming games.",
    )).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "SEA" })).toBeInTheDocument();
  });

  it("shows an error when games cannot load", async () => {
    renderPage({ "/api/games": { status: 500, body: {} } });

    expect(await screen.findByText("Unable to load upcoming games")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows a message when there are no upcoming games", async () => {
    renderPage({ "/api/games": { games: [] } });

    expect(await screen.findByText("No upcoming games available.")).toBeInTheDocument();
  });
});
