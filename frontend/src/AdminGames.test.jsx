import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import AdminGames from "./AdminGames.jsx";


const existingGame = {
  id: 1, week: 11, away_team: "DAL", home_team: "PHI",
  starts_at: "2026-11-22T16:25:00-05:00", away_odds: null, home_odds: null,
  away_score: null, home_score: null,
};

const createdGame = {
  id: 2, week: 12, away_team: "KC", home_team: "BUF",
  starts_at: "2026-11-29T13:00:00-05:00", away_odds: null, home_odds: null,
  away_score: null, home_score: null,
};


function json(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}


// The games list request stays pending until the test calls finishList().
function mockDelayedList() {
  let finishList;
  const listResponse = new Promise((resolve) => {
    finishList = (games) => resolve(json({ games }));
  });

  vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
    if (url === "/api/admin/games" && options.method === "POST") {
      return json({ game: createdGame }, 201);
    }
    if (url === "/api/admin/games") {
      return listResponse;
    }
    throw new Error(`Unexpected request: ${url}`);
  }));

  return (games) => act(async () => finishList(games));
}


async function addGameWhileLoading(user) {
  await user.type(screen.getByLabelText("Week"), "12");
  await user.selectOptions(screen.getByLabelText("Away team"), "KC");
  await user.selectOptions(screen.getByLabelText("Home team"), "BUF");
  await user.type(screen.getByLabelText("Kickoff"), "2026-11-29T13:00");
  await user.click(screen.getByRole("button", { name: "Add game" }));
  await screen.findByText("Added KC at BUF.");
}


describe("AdminGames", () => {
  it("keeps a game added before the games list finishes loading", async () => {
    const finishList = mockDelayedList();
    const user = userEvent.setup();
    render(<AdminGames />);

    expect(screen.getByText("Loading games...")).toBeInTheDocument();
    await addGameWhileLoading(user);
    await finishList([]);

    expect(screen.getByText("KC at BUF")).toBeInTheDocument();
    expect(screen.queryByText("No games available.")).not.toBeInTheDocument();
  });

  it("shows both the loaded games and the newly added game", async () => {
    const finishList = mockDelayedList();
    const user = userEvent.setup();
    render(<AdminGames />);

    await addGameWhileLoading(user);
    await finishList([existingGame]);

    expect(screen.getByText("KC at BUF")).toBeInTheDocument();
    expect(screen.getByText("DAL at PHI")).toBeInTheDocument();
  });

  it("does not duplicate a game that the loaded list already includes", async () => {
    const finishList = mockDelayedList();
    const user = userEvent.setup();
    render(<AdminGames />);

    await addGameWhileLoading(user);
    await finishList([createdGame, existingGame]);

    expect(screen.getAllByText("KC at BUF")).toHaveLength(1);
  });
});
