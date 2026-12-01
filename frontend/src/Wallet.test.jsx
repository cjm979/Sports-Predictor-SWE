import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import App from "./App.jsx";
import { mockFetch } from "./test/mockFetch.js";

it("adds the entered amount in cents and displays the saved balance", async () => {
  const fetchMock = mockFetch({
    "/api/me": { user: { id: 1, username: "Sam", email: "sam@example.com" } },
    "/api/health": { status: "ok" },
    "/api/predictions": { predictions: [] },
    "/api/predictions/performance": { performance: { total_predictions: 0 } },
    "/api/wallet": { balance_cents: 0, pending_cents: 3000 },
    "POST /api/wallet": { balance_cents: 1250, pending_cents: 3000 },
  });
  const user = userEvent.setup();
  render(<App />);
  expect(await screen.findByText("$0.00")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Profile" }));
  await user.type(screen.getByLabelText("Amount to add ($)"), "12.50");
  await user.click(screen.getByRole("button", { name: "Add money" }));
  expect(await screen.findByText("$12.50")).toBeInTheDocument();
  expect(screen.getByText("Pending bets").nextElementSibling).toHaveTextContent("$30.00");
  expect(JSON.parse(fetchMock.mock.calls.at(-1)[1].body)).toEqual({
    amount_cents: 1250, request_id: expect.any(String),
  });
});
