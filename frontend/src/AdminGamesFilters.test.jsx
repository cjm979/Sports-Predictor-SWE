import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdminGames from "./AdminGames.jsx";
import { mockFetch } from "./test/mockFetch.js";


const details = { away_odds: null, home_odds: null, away_score: null, home_score: null };
const games = [
  { ...details, id: 1, week: 12, away_team: "BUF", home_team: "NE", starts_at: "2099-11-30T18:00:00Z" },
  { ...details, id: 2, week: 12, away_team: "SEA", home_team: "DAL", starts_at: "2020-11-30T18:00:00Z" },
  { ...details, id: 3, week: 10, away_team: "KC", home_team: "GB", starts_at: "2020-11-15T18:00:00Z",
    away_score: 0, home_score: 0 },
  { ...details, id: 4, week: 11, away_team: "ATL", home_team: "CAR", starts_at: "2020-11-22T18:00:00Z",
    home_score: 17 },
];

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});


async function openGames(routes = {}) {
  const fetchMock = mockFetch({ "/api/admin/games": { games }, ...routes });
  const onResultSaved = vi.fn();
  render(<AdminGames onResultSaved={onResultSaved} />);
  await screen.findByLabelText("Result status");
  return { fetchMock, onResultSaved, user: userEvent.setup() };
}


describe("Admin game filters", () => {
  it.each([
    ["upcoming", ["BUF at NE"]],
    ["missing", ["SEA at DAL", "ATL at CAR"]],
    ["recorded", ["KC at GB"]],
  ])("filters %s games, including partial results and zero scores", async (status, matchups) => {
    const { user } = await openGames();
    await user.selectOptions(screen.getByLabelText("Result status"), status);
    expect(screen.getAllByRole("row")).toHaveLength(matchups.length + 1);
    for (const matchup of matchups) expect(screen.getByText(matchup)).toBeInTheDocument();
  });

  it("combines week and result status without refetching", async () => {
    const { user, fetchMock } = await openGames();
    await user.selectOptions(screen.getByLabelText("Filter week"), "12");
    await user.selectOptions(screen.getByLabelText("Result status"), "missing");
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("SEA at DAL")).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/admin/games")).toHaveLength(1);
  });

  it("shows an empty match and restores all games when cleared", async () => {
    const { user } = await openGames();
    await user.selectOptions(screen.getByLabelText("Filter week"), "12");
    await user.selectOptions(screen.getByLabelText("Result status"), "recorded");
    expect(screen.getByText("No games match these filters.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getAllByRole("row")).toHaveLength(5);
    expect(screen.getByLabelText("Filter week")).toHaveValue("");
    expect(screen.getByLabelText("Result status")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeDisabled();
  });

  it("updates the correct filtered game and keeps the chosen week when it becomes empty", async () => {
    const { user, fetchMock } = await openGames({
      "PATCH /api/admin/games/4": { game: { ...games[3], week: 13 } },
    });
    await user.selectOptions(screen.getByLabelText("Filter week"), "11");
    await user.click(screen.getByRole("button", { name: "Edit", exact: true }));
    const form = screen.getByRole("button", { name: "Save changes" }).closest("form");
    await user.clear(within(form).getByLabelText("Week"));
    await user.type(within(form).getByLabelText("Week"), "13");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("No games match these filters.")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter week")).toHaveValue("11");
    const update = fetchMock.mock.calls.find(([, options]) => options?.method === "PATCH");
    expect(update[0]).toBe("/api/admin/games/4");
    expect(JSON.parse(update[1].body).week).toBe(13);
    await user.selectOptions(screen.getByLabelText("Filter week"), "13");
    expect(screen.getByText("ATL at CAR")).toBeInTheDocument();
  });

  it("moves a game from missing to recorded results after saving both scores", async () => {
    const { user, fetchMock, onResultSaved } = await openGames({
      "PATCH /api/admin/games/2/result": { game: { ...games[1], home_score: 0, away_score: 0 } },
    });
    await user.selectOptions(screen.getByLabelText("Filter week"), "12");
    await user.selectOptions(screen.getByLabelText("Result status"), "missing");
    await user.click(screen.getByRole("button", { name: "Record result" }));
    await user.type(screen.getByLabelText("Away score (SEA)"), "0");
    await user.type(screen.getByLabelText("Home score (DAL)"), "0");
    await user.click(screen.getByRole("button", { name: "Save result" }));
    expect(await screen.findByText("No games match these filters.")).toBeInTheDocument();
    expect(onResultSaved).toHaveBeenCalledOnce();
    const update = fetchMock.mock.calls.find(([, options]) => options?.method === "PATCH");
    expect(update[0]).toBe("/api/admin/games/2/result");
    expect(JSON.parse(update[1].body)).toEqual({ home_score: 0, away_score: 0 });
    await user.selectOptions(screen.getByLabelText("Result status"), "recorded");
    expect(screen.getByText("SEA at DAL")).toBeInTheDocument();
    expect(screen.getByText("0–0")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit result" })).toBeInTheDocument();
  });

  it("updates kickoff status automatically while the page stays open", async () => {
    vi.useFakeTimers();
    const kickoff = Date.parse(games[0].starts_at);
    vi.setSystemTime(kickoff - 1000);
    mockFetch({ "/api/admin/games": { games: [games[0]] } });
    await act(async () => render(<AdminGames />));
    fireEvent.change(screen.getByLabelText("Result status"), { target: { value: "upcoming" } });
    expect(screen.getByText("BUF at NE")).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(screen.getByText("No games match these filters.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Result status"), { target: { value: "missing" } });
    expect(screen.getByText("BUF at NE")).toBeInTheDocument();
  });
});
