import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Dashboard from "./Dashboard.jsx";
import { mockFetch } from "./test/mockFetch.js";


const performance = {
  total_predictions: 3, wins: 1, losses: 1, ties: 0, pending: 1, accuracy: 50,
};
const predictions = [
  { id: 1, away_team: "CAR", home_team: "GB", predicted_winner: "GB", outcome: "won",
    starts_at: "2030-11-01T18:00:00Z", payout: 63.29, away_score: 20, home_score: 27 },
  { id: 2, away_team: "BAL", home_team: "BUF", predicted_winner: "BUF", outcome: "lost",
    starts_at: "2030-11-08T18:00:00Z", payout: -100, away_score: 24, home_score: 17 },
  { id: 3, away_team: "NE", home_team: "SEA", predicted_winner: "NE", outcome: "pending",
    starts_at: "2030-11-15T18:00:00Z", payout: null },
];


function openDashboard(routes = {}) {
  mockFetch({
    "/api/predictions/performance": { performance },
    "/api/predictions": { predictions },
    ...routes,
  });
  return render(<Dashboard username="Sam" refreshKey={0} />);
}


describe("Dashboard", () => {
  it("shows the user's record, pending picks, and net winnings", async () => {
    openDashboard();
    expect(screen.getByText("Loading your summary...")).toBeInTheDocument();
    const record = await screen.findByRole("region", { name: "Your record" });
    for (const [label, value] of [["Picks", "3"], ["Wins", "1"], ["Losses", "1"],
      ["Ties", "0"], ["Pending", "1"], ["Accuracy", "50%"], ["Net winnings", "-$36.71"]]) {
      expect(within(record).getByText(label).nextElementSibling).toHaveTextContent(value);
    }
    expect(screen.getByText("Welcome back, Sam.")).toBeInTheDocument();
    expect(screen.getByText("+$63.29")).toBeInTheDocument();
    expect(screen.getByText("-$100.00")).toBeInTheDocument();
  });

  it("lists only the five latest completed picks in game date order", async () => {
    const completed = ["ATL", "BUF", "CAR", "DAL", "GB", "NE"].map((team, index) => ({
      ...predictions[0], id: index + 10, away_team: team, home_team: "SEA",
      starts_at: `2030-11-0${index + 1}T18:00:00Z`,
    }));
    openDashboard({ "/api/predictions": { predictions: [predictions[2], ...completed] } });
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(6);
    expect(rows[1]).toHaveTextContent("NE at SEA");
    expect(within(table).queryByText("ATL at SEA")).not.toBeInTheDocument();
    expect(within(table).queryByText("Pending")).not.toBeInTheDocument();
  });

  it("guides a new user to make their first pick", async () => {
    openDashboard({
      "/api/predictions": { predictions: [] },
      "/api/predictions/performance": { performance: { total_predictions: 0 } },
    });
    expect(await screen.findByText("No picks yet. Visit Games to make your first pick.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("explains when all picks are still pending", async () => {
    openDashboard({ "/api/predictions": { predictions: [predictions[2]] } });
    expect(await screen.findByText("Your pending picks will appear here once results are recorded.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it.each(["/api/predictions", "/api/predictions/performance"])("shows an error when %s fails", async (url) => {
    openDashboard({ [url]: { status: 500, body: {} } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load your dashboard");
    expect(screen.queryByRole("region", { name: "Your record" })).not.toBeInTheDocument();
  });

  it("reloads the summary when the refresh key changes", async () => {
    const view = openDashboard();
    await screen.findByRole("region", { name: "Your record" });
    mockFetch({
      "/api/predictions": { predictions: [] },
      "/api/predictions/performance": { performance: { total_predictions: 0 } },
    });
    view.rerender(<Dashboard username="Sam" refreshKey={1} />);
    expect(await screen.findByText("No picks yet. Visit Games to make your first pick.")).toBeInTheDocument();
  });
});
