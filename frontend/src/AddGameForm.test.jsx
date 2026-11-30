import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import AddGameForm, { toIsoWithOffset } from "./AddGameForm.jsx";
import { mockFetch } from "./test/mockFetch.js";


async function fillForm(user, { away = "KC", home = "BUF" } = {}) {
  await user.type(screen.getByLabelText("Week"), "12");
  await user.selectOptions(screen.getByLabelText("Away team"), away);
  await user.selectOptions(screen.getByLabelText("Home team"), home);
  await user.type(screen.getByLabelText("Kickoff"), "2026-11-29T13:00");
}


describe("toIsoWithOffset", () => {
  it("adds seconds and a timezone offset that keeps the same moment", () => {
    const result = toIsoWithOffset("2026-11-29T13:00");

    expect(result).toMatch(/^2026-11-29T13:00:00[+-]\d{2}:\d{2}$/);
    expect(new Date(result).getTime()).toBe(new Date("2026-11-29T13:00").getTime());
  });
});


describe("AddGameForm", () => {
  it("blocks a game where both teams are the same", async () => {
    const fetchMock = mockFetch({});
    const user = userEvent.setup();
    render(<AddGameForm onCreated={vi.fn()} />);

    await fillForm(user, { away: "KC", home: "KC" });
    await user.click(screen.getByRole("button", { name: "Add game" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Home and away teams must be different");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates a game and resets the form", async () => {
    const game = {
      id: 7, week: 12, away_team: "KC", home_team: "BUF",
      starts_at: "2026-11-29T13:00:00-05:00", away_odds: 150, home_odds: -170,
    };
    const fetchMock = mockFetch({ "POST /api/admin/games": { status: 201, body: { game } } });
    const onCreated = vi.fn();
    const user = userEvent.setup();
    render(<AddGameForm onCreated={onCreated} />);

    await fillForm(user);
    await user.type(screen.getByLabelText("Away odds"), "150");
    await user.type(screen.getByLabelText("Home odds"), "-170");
    await user.click(screen.getByRole("button", { name: "Add game" }));

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({
      week: 12, away_team: "KC", home_team: "BUF", away_odds: 150, home_odds: -170,
    });
    expect(body.starts_at).toBe(toIsoWithOffset("2026-11-29T13:00"));
    expect(onCreated).toHaveBeenCalledWith(game);
    expect(await screen.findByRole("status")).toHaveTextContent("Added KC at BUF.");
    expect(screen.getByLabelText("Week")).toHaveValue(null);
  });

  it("sends empty odds as null", async () => {
    const fetchMock = mockFetch({
      "POST /api/admin/games": { status: 201, body: { game: { away_team: "KC", home_team: "BUF" } } },
    });
    const user = userEvent.setup();
    render(<AddGameForm onCreated={vi.fn()} />);

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Add game" }));

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.away_odds).toBeNull();
    expect(body.home_odds).toBeNull();
  });

  it("shows the error message from the API", async () => {
    mockFetch({
      "POST /api/admin/games": { status: 403, body: { error: "Administrator access required" } },
    });
    const onCreated = vi.fn();
    const user = userEvent.setup();
    render(<AddGameForm onCreated={onCreated} />);

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Add game" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Administrator access required");
    expect(onCreated).not.toHaveBeenCalled();
  });
});
