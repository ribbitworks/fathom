// SPDX-License-Identifier: Apache-2.0

// Tests for a person's timeline in words: each change in the one form, the field then its new value
// and what it changed from, a first value alone, a list's part added or removed, Start and End
// alone, a change shared with others, its records linking where they can, and its drafted changes in
// each Draft view.

import type { TimelineChange, TimelineDay } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  inWords,
  type TimelineLinks,
  timelineWords,
} from "./person-timeline.tsx";
import { PhraseText, phraseText } from "./phrase.tsx";
import { testTheme } from "./test-support.tsx";

const noLinks: TimelineLinks = {
  person: () => undefined,
  team: () => undefined,
  hire: () => undefined,
};
const ana = { id: "m1", name: "Fictional Ana" };
const ben = { id: "m2", name: "Fictional Ben" };
const search = { id: "t1", name: "Fictional Search" };

const words = (change: TimelineChange, links = noLinks) =>
  phraseText(timelineWords(change, links));

describe("a timeline's change in words", () => {
  it.each<[string, TimelineChange, string]>([
    ["Start alone", { field: "start" }, "Start"],
    [
      "a new position",
      {
        field: "position",
        value: { id: "c2", name: "Fictional Lead" },
        was: { id: "c1", name: "Fictional Engineer" },
      },
      "Position Fictional Lead changed from Fictional Engineer",
    ],
    [
      "Has reports, ticked",
      { field: "hasReports", value: true, was: false },
      "Has reports Yes changed from No",
    ],
    ["End alone", { field: "end" }, "End"],
    [
      "a first manager",
      { field: "manager", value: ana },
      "Reports to Fictional Ana",
    ],
    [
      "a new manager, from the last",
      { field: "manager", value: ben, was: ana },
      "Reports to Fictional Ben changed from Fictional Ana",
    ],
    [
      "no manager",
      { field: "manager", value: null, was: ben },
      "Reports to No manager changed from Fictional Ben",
    ],
    [
      "reports joining a manager's team together",
      { field: "reports", value: ana, part: "added", others: 2 },
      "Direct reports Fictional Ana added, with 2 others",
    ],
    [
      "a member leaving a feature team led",
      { field: "members", value: ben, part: "removed", team: search },
      `Members Fictional Ben removed from ${search.name}`,
    ],
    [
      "a manager after none",
      { field: "manager", value: ana, was: null },
      "Reports to Fictional Ana changed from no manager",
    ],
    [
      "a change shared with others",
      { field: "manager", value: ben, was: ana, others: 11 },
      "Reports to Fictional Ben changed from Fictional Ana, with 11 others",
    ],
    [
      "a change shared with one other",
      { field: "manager", value: ben, was: ana, others: 1 },
      "Reports to Fictional Ben changed from Fictional Ana, with 1 other",
    ],
    [
      "a team joined",
      { field: "featureTeams", value: search, part: "added" },
      "Feature teams Fictional Search added",
    ],
    [
      "a team no longer led",
      { field: "leads", value: search, part: "removed" },
      "Leads Fictional Search removed",
    ],
    [
      "a planned hire filled, by its key",
      { field: "filled", value: { id: "h1", name: "HIRE-42" } },
      "Filled #HIRE-42",
    ],
    [
      "a record on a field that links nowhere, unlinked",
      { field: "start", value: ana },
      "Start Fictional Ana",
    ],
  ])("reads %s", (_case, change, expected) => {
    expect(words(change)).toBe(expected);
  });

  describe("a column that changes over time", () => {
    const desk = { id: "f1", name: "Desk" };
    const withColumns: TimelineLinks = {
      ...noLinks,
      column: (id, held) =>
        id === desk.id ? (held.texts?.["f1"] ?? null) : undefined,
    };
    const at = (text: string) => ({ links: {}, texts: { f1: text } });

    it.each<[string, TimelineChange, string]>([
      [
        "a new value, from the last",
        {
          field: "column",
          column: desk,
          columnValue: at("North 2"),
          columnWas: at("North 4-12"),
        },
        "Desk North 2 changed from North 4-12",
      ],
      [
        "a first value",
        { field: "column", column: desk, columnValue: at("North 2") },
        "Desk North 2",
      ],
      [
        "a value emptied",
        {
          field: "column",
          column: desk,
          columnValue: null,
          columnWas: at("North 2"),
        },
        "Desk No desk changed from North 2",
      ],
      [
        "a value after none",
        {
          field: "column",
          column: desk,
          columnValue: at("North 2"),
          columnWas: null,
        },
        "Desk North 2 changed from no desk",
      ],
    ])("reads %s", (_case, change, expected) => {
      expect(words(change, withColumns)).toBe(expected);
    });

    it("names the column alone where its values can't be read", () => {
      const change: TimelineChange = {
        field: "column",
        column: desk,
        columnValue: at("North 2"),
        columnWas: at("North 4-12"),
      };
      expect(words(change)).toBe("Desk");
      expect(
        words({ ...change, column: { id: "f9", name: "Room" } }, withColumns),
      ).toBe("Room");
      expect(
        words(
          {
            ...change,
            columnValue: { links: {}, texts: {} },
            columnWas: { links: {}, linked: { f1: ["r1"] } },
          },
          {
            ...noLinks,
            column: (_id, held) => (held.linked ? undefined : null),
          },
        ),
      ).toBe("Desk");
    });

    it("names the column as the page does, such as by a drafted rename", () => {
      const renamed = Object.assign(withColumns.column ?? (() => null), {
        columnName: (id: string) => (id === desk.id ? "Workplace" : undefined),
      });
      const change: TimelineChange = {
        field: "column",
        column: desk,
        columnValue: at("North 2"),
      };
      expect(words(change, { ...noLinks, column: renamed })).toBe(
        "Workplace North 2",
      );
      expect(
        words(
          { ...change, column: { id: "f9", name: "Room" } },
          { ...noLinks, column: renamed },
        ),
      ).toBe("Room");
    });
  });

  it("links a manager to their details and a team to the org chart where they can open", async () => {
    const person = vi.fn();
    const team = vi.fn();
    const links: TimelineLinks = {
      person: ({ id }) => (id === ana.id ? person : undefined),
      team: () => team,
      hire: () => undefined,
    };
    render(
      <MantineProvider theme={testTheme}>
        <PhraseText
          phrase={timelineWords(
            { field: "manager", value: ben, was: ana },
            links,
          )}
        />
        <PhraseText
          phrase={timelineWords(
            { field: "leads", value: search, part: "added" },
            links,
          )}
        />
        <PhraseText
          phrase={timelineWords(
            { field: "members", value: ben, part: "added", team: search },
            links,
          )}
        />
      </MantineProvider>,
    );

    expect(screen.queryByRole("button", { name: ben.name })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: ana.name }));
    const teams = screen.getAllByRole("button", { name: search.name });
    // A team led and a member's team both open the org chart.
    expect(teams).toHaveLength(2);
    await userEvent.click(teams[1] as HTMLElement);
    expect(person).toHaveBeenCalled();
    expect(team).toHaveBeenCalled();
  });
});

describe("a timeline's drafted changes in each Draft view", () => {
  const days: TimelineDay[] = [
    { day: "2026-01-05", changes: [{ field: "start" }] },
    {
      day: "2027-03-01",
      changes: [
        {
          field: "manager",
          value: ben,
          draft: { state: "waiting", unpublished: false },
        },
        {
          field: "manager",
          value: ana,
          draft: { state: "waiting", unpublished: false, removed: true },
        },
      ],
    },
    {
      day: "2027-06-01",
      changes: [
        { field: "end", draft: { state: "rejected", unpublished: false } },
      ],
    },
  ];
  const shown = (show: "both" | "drafts" | "live") =>
    inWords(days, noLinks, show).map(({ day, changes }) => [
      day,
      changes.map(({ phrase }) => phraseText(phrase)),
    ]);

  it("shows every change beside live, each drafted one with its draft", () => {
    const [, planned] = inWords(days, noLinks, "both");
    expect(planned?.changes.map(({ draft }) => draft)).toEqual([
      {
        draft: { action: "changed", state: "waiting", unpublished: false },
        part: "added",
      },
      {
        draft: { action: "changed", state: "waiting", unpublished: false },
        part: "removed",
      },
    ]);
    expect(shown("both")).toHaveLength(3);
  });

  it("leaves out a rejected draft's change with the drafts applied", () => {
    expect(shown("drafts")).toEqual([
      ["2026-01-05", ["Start"]],
      ["2027-03-01", ["Reports to Fictional Ben", "Reports to Fictional Ana"]],
    ]);
  });

  it("shows only what is live, live only, leaving out a day left empty", () => {
    expect(shown("live")).toEqual([
      ["2026-01-05", ["Start"]],
      ["2027-03-01", ["Reports to Fictional Ana"]],
    ]);
  });
});
