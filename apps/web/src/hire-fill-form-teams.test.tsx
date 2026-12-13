// SPDX-License-Identifier: Apache-2.0

// Tests for the feature teams the fill form says a planned hire's person leads, with the server's
// responses simulated: each from its day, following the start date entered and whoever is chosen,
// and left out when there are none.

import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { detailRow, queryDetailRow, renderApp } from "./test-support.tsx";
import {
  setUpEachTest,
  person,
  robin,
  hire,
  answers,
  openForm,
} from "./test-hire-fill-form.tsx";

setUpEachTest();

const harbour = { id: "t1", name: "Fictional Harbour", colour: null };
const pier = { id: "t2", name: "Fictional Pier", colour: "teal" };

const on = (fromDate: string) => ({ leading: true, fromDate });
const off = (fromDate: string) => ({ leading: false, fromDate });

// A hire leading Fictional Harbour from early 2030 until April, and Fictional Pier from June.
const leading = hire({
  teamsCarried: [
    { team: harbour, leads: [on("2030-01-01"), off("2030-04-01")] },
    { team: pier, leads: [on("2030-06-01")] },
  ],
});

const form = () =>
  screen
    .getByRole("heading", { name: "Fill this planned hire" })
    .closest("section") as HTMLElement;
const formRow = (label: string) => detailRow(label, form());
const listed = (label: string) =>
  [...formRow(label).querySelectorAll("li")].map((item) => item.textContent);

async function chooseExisting(name: RegExp) {
  await userEvent.click(screen.getByRole("radio", { name: "Existing person" }));
  await userEvent.click(screen.getByRole("button", { name: "Change Person" }));
  await userEvent.click(await screen.findByRole("option", { name }));
}

describe("the feature teams a fill's person takes on", () => {
  it("lists the teams a new person leads, each from its day, and no teams joined", async () => {
    answers([robin, leading]);
    renderApp("/people");

    await openForm();

    expect(listed("Leads")).toEqual([
      "Fictional Harbour from Mar 1, 2030",
      "Fictional Pier from Jun 1, 2030",
    ]);
    expect(queryDetailRow("Feature teams", form())).toBeNull();
  });

  it("follows the start date entered, leaving out a team the hire stops leading before it", async () => {
    // Given the form for the hire, starting on its own start date
    answers([robin, leading]);
    renderApp("/people");
    await openForm();

    // When a start after the hire stops leading Fictional Harbour is entered, and the field left
    const start = screen.getByRole("textbox", { name: "Start" });
    await userEvent.clear(start);
    await userEvent.type(start, "2030-07-01");
    await userEvent.tab();

    // Then only Fictional Pier is led, from that day
    expect(listed("Leads")).toEqual(["Fictional Pier from Jul 1, 2030"]);
  });

  it("has someone already started take over each lead from the hire's day", async () => {
    // Given someone in Fathom who started long ago
    const sasha = person("p1", "Sasha Fictional");
    answers([robin, sasha, leading]);
    renderApp("/people");
    await openForm();

    // When they are chosen to fill the hire
    await chooseExisting(/^Sasha Fictional/u);

    // Then they lead each team from the hire's day
    expect(listed("Leads")).toEqual([
      "Fictional Harbour from Jan 1, 2030",
      "Fictional Pier from Jun 1, 2030",
    ]);
  });

  it("has someone not yet started lead from their start date", async () => {
    // Given someone in Fathom who starts in 2031, after the hire stops leading Fictional Harbour
    const sasha = person("p1", "Sasha Fictional", { startDate: "2031-01-15" });
    answers([robin, sasha, leading]);
    renderApp("/people");
    await openForm();

    // When they are chosen to fill the hire
    await chooseExisting(/^Sasha Fictional/u);

    // Then they lead only Fictional Pier, from their start
    expect(listed("Leads")).toEqual(["Fictional Pier from Jan 15, 2031"]);
  });

  it("gives no day for a team led from the day shown", async () => {
    // Given a hire leading Fictional Harbour since before today, and someone who started long ago
    const sasha = person("p1", "Sasha Fictional");
    const sinceBefore = hire({
      teamsCarried: [{ team: harbour, leads: [on("2020-01-01")] }],
    });
    answers([robin, sasha, sinceBefore]);
    renderApp("/people");
    await openForm();

    // When they are chosen to fill the hire
    await chooseExisting(/^Sasha Fictional/u);

    // Then they lead it from today, which goes unsaid
    expect(listed("Leads")).toEqual(["Fictional Harbour"]);
  });

  it("shows no Leads row for a hire leading no team", async () => {
    answers([robin, hire()]);
    renderApp("/people");

    await openForm();

    expect(queryDetailRow("Leads", form())).toBeNull();
  });
});
