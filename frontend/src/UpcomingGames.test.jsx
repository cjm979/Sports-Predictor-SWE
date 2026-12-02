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
    expect(screen.getByText("SEA selected").parentElement).toHaveTextContent("SEA selected · $12.50");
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
    expect(screen.getByText("DAL selected").parentElement).toHaveTextContent("DAL selected · Free pick");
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
      "/api/predictions": { predictions: [{ game_id: 2, predicted_winner: "GB", stake_cents: 3499 }] },
    });

    expect(await screen.findByText("GB selected")).toBeInTheDocument();
    expect(screen.getByText("GB selected").parentElement).toHaveTextContent("GB selected · $34.99");
    expect(screen.queryByRole("button", { name: "GB" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "NE" })).toBeInTheDocument();
  });

  it("labels a saved prediction without a wager as a free pick", async () => {
    renderPage({
      "/api/predictions": { predictions: [{ game_id: 1, predicted_winner: "NE", stake_cents: 0 }] },
    });
    expect(await screen.findByText("NE selected")).toBeInTheDocument();
    expect(screen.getByText("NE selected").parentElement).toHaveTextContent("NE selected · Free pick");
    expect(screen.queryByLabelText("Wager for NE at SEA")).not.toBeInTheDocument();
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


describe("UpcomingGames filters", () => {
  const schedule = [
    games[0], { ...games[1], week: 15 },
    { ...games[0], id: 3, week: 15, away_team: "SEA", home_team: "BUF" },
  ];

  async function openSchedule(routes = {}) {
    const mocks = renderPage({ "/api/games": { games: schedule }, ...routes });
    await screen.findByLabelText("Team");
    return { ...mocks, user: userEvent.setup() };
  }

  it("finds a team in both home and away games", async () => {
    const { user } = await openSchedule();
    await user.selectOptions(screen.getByLabelText("Team"), "SEA");
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByRole("row", { name: /NE\s*at\s*SEA/ })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /SEA\s*at\s*BUF/ })).toBeInTheDocument();
    expect(screen.queryByRole("row", { name: /DAL\s*at\s*GB/ })).not.toBeInTheDocument();
  });

  it("filters games by week", async () => {
    const { user } = await openSchedule();
    await user.selectOptions(screen.getByLabelText("Week"), "15");
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.queryByRole("row", { name: /NE\s*at\s*SEA/ })).not.toBeInTheDocument();
    expect(screen.getByRole("row", { name: /DAL\s*at\s*GB/ })).toBeInTheDocument();
  });

  it("combines team and week filters without fetching games again", async () => {
    const { user, fetchMock } = await openSchedule();
    await user.selectOptions(screen.getByLabelText("Team"), "SEA");
    await user.selectOptions(screen.getByLabelText("Week"), "15");
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByRole("row", { name: /SEA\s*at\s*BUF/ })).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/games")).toHaveLength(1);
  });

  it("explains an empty match and restores every game when filters are cleared", async () => {
    const { user } = await openSchedule();
    await user.selectOptions(screen.getByLabelText("Team"), "NE");
    await user.selectOptions(screen.getByLabelText("Week"), "15");
    expect(screen.getByText("No upcoming games match these filters.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getAllByRole("row")).toHaveLength(4);
    expect(screen.getByLabelText("Team")).toHaveValue("");
    expect(screen.getByLabelText("Week")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeDisabled();
  });

  it("submits a wager for the correct game in the filtered list", async () => {
    const { user, fetchMock } = await openSchedule({
      "POST /api/predictions": {
        status: 201, body: { prediction: { game_id: 3, predicted_winner: "BUF" } },
      },
    });
    await user.selectOptions(screen.getByLabelText("Team"), "SEA");
    await user.selectOptions(screen.getByLabelText("Week"), "15");
    await user.type(screen.getByLabelText("Wager for SEA at BUF"), "12.50");
    await user.click(screen.getByRole("button", { name: "BUF" }));
    expect(await screen.findByText("BUF selected")).toBeInTheDocument();
    expect(screen.getByText("BUF selected").parentElement).toHaveTextContent("BUF selected · $12.50");
    expect(sentPrediction(fetchMock)).toEqual({ game_id: 3, predicted_winner: "BUF", stake_cents: 1250 });
    await user.selectOptions(screen.getByLabelText("Week"), "14");
    expect(screen.queryByText("BUF selected")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Week"), "15");
    expect(screen.getByText("BUF selected").parentElement).toHaveTextContent("BUF selected · $12.50");
  });
});
