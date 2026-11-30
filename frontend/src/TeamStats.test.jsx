import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import TeamStats from "./TeamStats.jsx";


function delayedStats() {
  let resolve;
  let reject;
  const promise = new Promise((finish, fail) => {
    resolve = finish;
    reject = fail;
  });

  return {
    promise,
    finish: (team, gamesPlayed) => act(async () => resolve({
      ok: true,
      json: async () => ({
        stats: {
          team, games_played: gamesPlayed, wins: 3, losses: gamesPlayed - 3,
          ties: 0, points_for: 140, points_against: 120,
        },
      }),
    })),
    fail: () => act(async () => reject(new Error("Network error"))),
  };
}


async function switchTeams() {
  const sea = delayedStats();
  const buf = delayedStats();
  const requests = {
    "/api/teams/SEA/stats": sea.promise,
    "/api/teams/BUF/stats": buf.promise,
  };
  vi.stubGlobal("fetch", vi.fn((url) => requests[url]));
  const user = userEvent.setup();
  render(<TeamStats />);
  await user.selectOptions(screen.getByLabelText("Team"), "SEA");
  await user.selectOptions(screen.getByLabelText("Team"), "BUF");
  return { user, sea, buf };
}


describe("TeamStats", () => {
  it("keeps the selected team's statistics when an older response arrives last", async () => {
    const { sea, buf } = await switchTeams();
    await buf.finish("BUF", 10);
    await sea.finish("SEA", 6);

    expect(screen.getByLabelText("Team")).toHaveValue("BUF");
    expect(screen.getByRole("heading", { name: "BUF" })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: "Games played 10" })).toBeInTheDocument();
  });

  it("ignores an older request's failure after the selected team loads", async () => {
    const { sea, buf } = await switchTeams();
    await buf.finish("BUF", 10);
    await sea.fail();

    expect(screen.getByRole("heading", { name: "BUF" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps loading until the selected team's request finishes", async () => {
    const { sea, buf } = await switchTeams();
    await sea.finish("SEA", 6);

    expect(screen.getByText("Loading statistics...")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await buf.finish("BUF", 10);
    expect(screen.getByRole("heading", { name: "BUF" })).toBeInTheDocument();
    expect(screen.queryByText("Loading statistics...")).not.toBeInTheDocument();
  });

  it("clears loading and ignores pending responses when the selection is cleared", async () => {
    const { user, sea, buf } = await switchTeams();
    await user.selectOptions(screen.getByLabelText("Team"), "");

    expect(screen.queryByText("Loading statistics...")).not.toBeInTheDocument();
    await sea.finish("SEA", 6);
    await buf.finish("BUF", 10);

    expect(screen.getByLabelText("Team")).toHaveValue("");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
