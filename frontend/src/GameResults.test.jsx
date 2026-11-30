import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import GameResults from "./GameResults.jsx";
import { mockFetch } from "./test/mockFetch.js";


const games = [
  { id: 2, week: 2, away_team: "KC", home_team: "BUF", away_score: 24, home_score: 17, starts_at: "2026-09-20T13:00:00-04:00" },
  { id: 1, week: 1, away_team: "SEA", home_team: "DEN", away_score: 20, home_score: 20, starts_at: "2026-09-13T16:25:00-04:00" },
];


describe("GameResults", () => {
  it("lists completed games with the winner in bold", async () => {
    mockFetch({ "/api/games/results": { games } });
    render(<GameResults />);

    const rows = await screen.findAllByRole("row");
    const firstGame = rows[1];

    expect(within(firstGame).getByText("24–17")).toBeInTheDocument();
    expect(within(firstGame).getByText("KC")).toHaveClass("result-winner");
    expect(within(firstGame).getByText("BUF")).not.toHaveClass("result-winner");
    expect(within(rows[2]).getByText("Tie")).toBeInTheDocument();
  });

  it("filters by week", async () => {
    mockFetch({ "/api/games/results": { games } });
    const user = userEvent.setup();
    render(<GameResults />);

    await screen.findAllByRole("row");
    await user.selectOptions(screen.getByLabelText("Week"), "1");

    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("SEA")).toBeInTheDocument();
    expect(screen.queryByText("KC")).not.toBeInTheDocument();
  });

  it("shows a message when there are no results", async () => {
    mockFetch({ "/api/games/results": { games: [] } });
    render(<GameResults />);

    expect(await screen.findByText("No completed games yet.")).toBeInTheDocument();
  });

  it("shows an error when results cannot load", async () => {
    mockFetch({ "/api/games/results": { status: 500, body: {} } });
    render(<GameResults />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load game results");
  });
});
