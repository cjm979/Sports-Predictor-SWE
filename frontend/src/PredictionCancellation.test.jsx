import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "./App.jsx";
import PredictionHistory from "./PredictionHistory.jsx";
import { mockFetch } from "./test/mockFetch.js";


const pending = {
  id: 1, game_id: 10, week: 10, away_team: "NE", home_team: "SEA", predicted_winner: "SEA",
  starts_at: "2099-11-10T18:00:00Z", selected_odds: -120, outcome: "pending",
  payout: null, home_score: null, away_score: null,
};
const completed = {
  ...pending, id: 2, game_id: 20, away_team: "CAR", home_team: "GB", predicted_winner: "GB",
  starts_at: "2020-11-01T18:00:00Z", outcome: "won", home_score: 27, away_score: 20,
  stake_cents: 0, payout: 0,
};
const json = (body, status = 200) => ({ ok: status < 400, json: async () => body });


async function openPicks({ stake = 2500, reply = json({ message: "Prediction canceled" }) } = {}) {
  let canceled = false;
  const fetchMock = vi.fn(async (url, options = {}) => {
    if (url === "/api/predictions/1" && options.method === "DELETE") {
      if (reply instanceof Error) throw reply;
      const response = await reply;
      if (response.ok) canceled = true;
      return response;
    }
    const routes = {
      "/api/me": { user: { id: 1, username: "Sam" } },
      "/api/health": { status: "ok" },
      "/api/predictions": { predictions: canceled ? [completed] : [{ ...pending, stake_cents: stake }, completed] },
      "/api/predictions/performance": { performance: {
        total_predictions: canceled ? 1 : 2, pending: canceled ? 0 : 1,
        wins: 1, losses: 0, ties: 0, accuracy: 100,
      } },
      "/api/wallet": { balance_cents: canceled ? 10000 : 10000 - stake, pending_cents: canceled ? 0 : stake },
      "/api/games": { games: [{ ...pending, id: pending.game_id, home_odds: -120, away_odds: 110 }] },
    };
    if (!routes[url]) throw new Error(`Unexpected request: ${url}`);
    return json(routes[url]);
  });
  vi.stubGlobal("fetch", fetchMock);
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "My Picks" }));
  await screen.findByText("NE at SEA");
  return { user, fetchMock };
}


describe("Pick cancellation", () => {
  it.each([2500, 0])("cancels a %i-cent pick and refreshes the record, balance, and Games page", async (stake) => {
    const { user, fetchMock } = await openPicks({ stake });
    expect(screen.getByText("Available balance").nextElementSibling)
      .toHaveTextContent(stake ? "$75.00" : "$100.00");
    await user.click(screen.getByRole("button", { name: "Cancel pick" }));
    expect(await screen.findByText("Canceled NE at SEA.")).toBeInTheDocument();
    await waitFor(() => {
      const record = screen.getByRole("region", { name: "Your record" });
      expect(within(record).getByText("Picks").nextElementSibling).toHaveTextContent("1");
      expect(within(record).getByText("Pending").nextElementSibling).toHaveTextContent("0");
      expect(screen.getByText("Available balance").nextElementSibling).toHaveTextContent("$100.00");
      expect(screen.getByText("Pending bets").nextElementSibling).toHaveTextContent("$0.00");
    });
    expect(screen.queryByText("NE at SEA")).not.toBeInTheDocument();
    expect(screen.getByText("CAR at GB")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/predictions/1", { method: "DELETE" });
    await user.click(screen.getByRole("button", { name: "Games" }));
    expect(await screen.findByRole("button", { name: "NE" })).toBeEnabled();
  });

  it.each([
    ["a server rejection", json({ error: "Game has already started" }, 409)],
    ["a network failure", new Error("Connection lost")],
  ])("keeps the pick and balance after %s", async (_, reply) => {
    const { user, fetchMock } = await openPicks({ reply });
    const walletRequests = fetchMock.mock.calls.filter(([url]) => url === "/api/wallet").length;
    await user.click(screen.getByRole("button", { name: "Cancel pick" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      reply instanceof Error ? "Connection lost" : "Game has already started",
    );
    expect(screen.getByText("NE at SEA")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel pick" })).toBeEnabled();
    expect(screen.getByText("Available balance").nextElementSibling).toHaveTextContent("$75.00");
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/wallet")).toHaveLength(walletRequests);
  });

  it("blocks duplicate cancellation and editing while cancellation is pending", async () => {
    let finish;
    const reply = new Promise((resolve) => { finish = resolve; });
    const { user, fetchMock } = await openPicks({ reply });
    await user.click(screen.getByRole("button", { name: "Cancel pick" }));
    const button = screen.getByRole("button", { name: "Canceling..." });
    expect(button).toBeDisabled();
    expect(screen.getByRole("button", { name: "NE" })).toBeDisabled();
    await user.click(button);
    expect(fetchMock.mock.calls.filter(([, options]) => options?.method === "DELETE")).toHaveLength(1);
    await act(async () => finish(json({ message: "Prediction canceled" })));
    expect(await screen.findByText("Canceled NE at SEA.")).toBeInTheDocument();
  });

  it.each([
    ["started", { starts_at: "2020-11-10T18:00:00Z" }],
    ["completed", { outcome: "won", home_score: 21, away_score: 17 }],
    ["partially scored", { home_score: 0 }],
  ])("offers no cancellation for a %s game", async (_, changes) => {
    mockFetch({
      "/api/predictions": { predictions: [{ ...pending, ...changes }] },
      "/api/predictions/performance": { performance: { total_predictions: 0 } },
    });
    render(<PredictionHistory refreshKey={0} />);
    await screen.findByText("NE at SEA");
    expect(screen.queryByRole("button", { name: "Cancel pick" })).not.toBeInTheDocument();
  });
});
