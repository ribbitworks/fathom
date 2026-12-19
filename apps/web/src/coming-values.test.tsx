// SPDX-License-Identifier: Apache-2.0

// Tests for a person's coming Position, Has reports and values in columns that change over time: in
// grey after today's value in their details, live beside a draft changing them, and as the Drafts
// page words that change.

import type { Field, List, Person, PersonDraft } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fieldPhrase, personDraftFields } from "./draft-details.tsx";
import { notShown } from "./people-rows.ts";
import { heldWords, withComingValue } from "./coming-values.tsx";
import { type Column, columnsFor } from "./people-grid.tsx";
import { livePeople } from "./people-live.ts";
import { phraseText } from "./phrase.tsx";
import { testTheme } from "./test-support.tsx";

const now = "2026-06-15";

const day = "2027-03-01";

const positions: List = {
  id: "positions",
  name: "Positions",
  builtIn: "positions",
  choices: [
    { id: "eng", label: "Engineer", description: "", retired: false },
    { id: "senior", label: "Senior Engineer", description: "", retired: false },
  ],
} as unknown as List;

const person = (details: Partial<Person> = {}): Person => ({
  id: "sam",
  keyNumber: 1,
  preferredName: "Sam Fictional",
  employeeId: "E1",
  positionId: "eng",
  isManager: false,
  values: {},
  links: {},
  ...details,
});

const draft = (
  changed: string[],
  live: Partial<PersonDraft["live"]>,
): PersonDraft => ({
  action: "changed",
  changed,
  state: "waiting",
  madeBy: null,
  madeAt: null,
  live: { values: {}, links: {}, ...live },
});

const column = (key: string) => {
  const found = columnsFor([], [positions], [], true, [person()]).find(
    (each) => each.key === key,
  );
  if (found === undefined) throw new Error(`No ${key} column`);
  return found;
};

const planned = person({
  comingPositionId: "senior",
  comingPositionFrom: day,
  draft: draft(["comingPositionFrom", "comingPositionId"], {
    comingPositionId: null,
    comingPositionFrom: null,
  }),
});

describe("a coming Position and Has reports in their columns", () => {
  it("draws the coming value in grey after today's in the details alone", () => {
    render(
      <MantineProvider theme={testTheme}>
        <p>
          {column("positionId").detailFacts?.(planned)}
          {column("isManager").detailFacts?.(
            person({ comingIsManager: true, comingIsManagerFrom: day }),
          )}
        </p>
      </MantineProvider>,
    );
    expect(screen.getByText("Senior Engineer from Mar 1, 2027")).toBeDefined();
    expect(screen.getByText("Yes from Mar 1, 2027")).toBeDefined();
    expect(column("positionId").facts).toBeUndefined();
    expect(column("isManager").facts).toBeUndefined();
  });

  it("keeps today's value live beside a draft changing only the coming one, and names both for its tip", () => {
    const position = column("positionId");
    expect(position.live(planned.draft as PersonDraft, planned)).toEqual([
      "eng",
    ]);
    expect(position.liveWords?.(planned)).toBe("Engineer");
    expect(position.liveWords?.(person())).toBeUndefined();
    expect(position.live(planned.draft as PersonDraft)).toEqual([]);
    const noPosition: Person = { ...planned };
    delete noPosition.positionId;
    expect(position.liveWords?.(noPosition)).toBe("");
    const takenBack = person({
      draft: draft(["comingPositionFrom", "comingPositionId"], {
        comingPositionId: "senior",
        comingPositionFrom: day,
      }),
    });
    expect(position.liveWords?.(takenBack)).toBe(
      "Engineer, Senior Engineer from Mar 1, 2027",
    );
  });

  it("names Has reports and a position not shown in words, and nothing without a value", () => {
    const mark = person({
      draft: draft(["comingIsManagerFrom", "comingIsManager"], {
        comingIsManager: true,
        comingIsManagerFrom: day,
      }),
    });
    expect(column("isManager").liveWords?.(mark)).toBe(
      "No, Yes from Mar 1, 2027",
    );
    const unseen = person({
      comingPositionId: "gone",
      comingPositionFrom: day,
    });
    render(
      <MantineProvider theme={testTheme}>
        <p>{column("positionId").detailFacts?.(unseen)}</p>
      </MantineProvider>,
    );
    expect(
      screen.getByText("A position not shown from Mar 1, 2027"),
    ).toBeDefined();
    const empty = person({
      draft: draft(["comingPositionFrom"], {
        comingPositionId: null,
        comingPositionFrom: day,
      }),
    });
    expect(column("positionId").liveWords?.(empty)).toBe("Engineer");
  });

  it("leaves a column of no dated detail as it is", () => {
    const name = column("preferredName");
    expect(withComingValue(name)).toBe(name);
  });

  it("is live as before a draft that plans it, and as approved beside a draft taking it back", () => {
    const [plannedLive] = livePeople([planned]);
    expect(plannedLive?.comingPositionId).toBeUndefined();
    const [backLive] = livePeople([
      person({
        draft: draft(["comingIsManagerFrom", "comingIsManager"], {
          comingIsManager: true,
          comingIsManagerFrom: day,
        }),
      }),
    ]);
    expect(backLive?.comingIsManager).toBe(true);
    expect(backLive?.comingIsManagerFrom).toBe(day);
    const [markPlannedLive] = livePeople([
      person({
        comingIsManager: true,
        comingIsManagerFrom: day,
        draft: draft(["comingIsManagerFrom", "comingIsManager"], {
          comingIsManager: null,
          comingIsManagerFrom: null,
        }),
      }),
    ]);
    expect(markPlannedLive?.comingIsManager).toBeUndefined();
  });

  it("is live as approved beside a draft taking back a planned Position", () => {
    const [back] = livePeople([
      person({
        draft: draft(["comingPositionFrom", "comingPositionId"], {
          comingPositionId: "senior",
          comingPositionFrom: day,
        }),
      }),
    ]);
    expect(back?.comingPositionId).toBe("senior");
    expect(back?.comingPositionFrom).toBe(day);
  });

  it("is worded on the Drafts page as one line, from the value before to the one after", () => {
    const words = (shown: Person) =>
      personDraftFields(
        shown,
        shown.draft as PersonDraft,
        [],
        [positions],
        now,
      ).map((field) => phraseText(fieldPhrase(field)));
    expect(words(planned)).toEqual([
      "Position from Engineer to Senior Engineer on Mar 1, 2027",
    ]);
    expect(
      words(
        person({
          draft: draft(["comingIsManagerFrom", "comingIsManager"], {
            comingIsManager: true,
            comingIsManagerFrom: day,
          }),
        }),
      ),
    ).toEqual(["Has reports from Yes to No on Mar 1, 2027"]);
    expect(
      words(
        person({
          comingIsManager: true,
          comingIsManagerFrom: day,
          draft: draft(["comingIsManagerFrom", "comingIsManager"], {
            comingIsManager: null,
            comingIsManagerFrom: null,
          }),
        }),
      ),
    ).toEqual(["Has reports from No to Yes on Mar 1, 2027"]);
    expect(
      words(
        person({
          draft: draft(["comingPositionFrom", "comingPositionId"], {
            comingPositionId: "gone",
            comingPositionFrom: day,
          }),
        }),
      ),
    ).toEqual([`Position from ${notShown} to Engineer on Mar 1, 2027`]);
  });

  it("is worded on the Drafts page by its days when a draft moves only the day", () => {
    const words = (shown: Person) =>
      personDraftFields(
        shown,
        shown.draft as PersonDraft,
        [],
        [positions],
        now,
      ).map((field) => phraseText(fieldPhrase(field)));
    expect(
      words(
        person({
          comingPositionId: "senior",
          comingPositionFrom: day,
          // As the server lists it: the coming value with its day.
          draft: draft(
            ["nextChange", "comingPositionId", "comingPositionFrom"],
            {
              comingPositionId: "senior",
              comingPositionFrom: "2027-02-01",
            },
          ),
        }),
      ),
    ).toEqual([
      "Position Senior Engineer moved from Feb 1, 2027 to Mar 1, 2027",
    ]);
    expect(
      words(
        person({
          comingIsManager: true,
          comingIsManagerFrom: day,
          draft: draft(["comingIsManagerFrom"], {
            comingIsManager: true,
            comingIsManagerFrom: "2027-02-01",
          }),
        }),
      ),
    ).toEqual(["Has reports Yes moved from Feb 1, 2027 to Mar 1, 2027"]);
  });

  it("names a replaced plan's day on the Drafts page when the new value comes on another", () => {
    const words = (shown: Person) =>
      personDraftFields(
        shown,
        shown.draft as PersonDraft,
        [],
        [positions],
        now,
      ).map((field) => phraseText(fieldPhrase(field)));
    const replacing = (from: string) =>
      words(
        person({
          comingPositionId: "eng",
          comingPositionFrom: from,
          positionId: "eng",
          draft: draft(["comingPositionId", "comingPositionFrom"], {
            comingPositionId: "senior",
            comingPositionFrom: "2027-04-01",
          }),
        }),
      );
    expect(replacing(day)).toEqual([
      "Position from Senior Engineer on Apr 1, 2027 to Engineer on Mar 1, 2027",
    ]);
    expect(replacing("2027-04-01")).toEqual([
      "Position from Senior Engineer to Engineer on Apr 1, 2027",
    ]);
  });
});

describe("a coming value in a column that changes over time", () => {
  const desk = {
    id: "f1",
    keyNumber: 1,
    name: "Desk",
    type: "text",
    listId: null,
    visibility: "general",
    multiple: false,
    required: false,
    dated: true,
  } as Field;
  const words = (shown: Person) =>
    personDraftFields(
      shown,
      shown.draft as PersonDraft,
      [desk],
      [positions],
      now,
    ).map((field) => phraseText(fieldPhrase(field)));
  const atDesk = (more: Partial<Person> = {}) =>
    person({ texts: { f1: "North 4-12" }, ...more });
  const changing = ["comingValue:f1", "comingValueFrom:f1"];

  it("is worded on the Drafts page as one line, from the value before to the one after", () => {
    expect(
      words(
        atDesk({
          comingValues: { links: {}, texts: { f1: "North 2" } },
          comingValuesFrom: { f1: day },
          draft: draft(changing, {}),
        }),
      ),
    ).toEqual(["Desk from North 4-12 to North 2 on Mar 1, 2027"]);
    expect(
      words(
        atDesk({
          draft: draft(changing, {
            comingValues: { links: {}, texts: { f1: "North 2" } },
            comingValuesFrom: { f1: day },
          }),
        }),
      ),
    ).toEqual(["Desk from North 2 to North 4-12 on Mar 1, 2027"]);
  });

  it("is live as before a draft that plans it", () => {
    const [onlyLive] = livePeople([
      atDesk({
        comingValues: { links: {}, texts: { f1: "North 2" } },
        comingValuesFrom: { f1: day },
        draft: draft(changing, {}),
      }),
    ]);
    expect([onlyLive?.comingValues, onlyLive?.comingValuesFrom]).toEqual([
      undefined,
      undefined,
    ]);
    const [plannedLive] = livePeople([
      atDesk({
        comingValues: {
          links: {},
          texts: { f1: "North 2", f2: "Kept" },
        },
        comingValuesFrom: { f1: day, f2: day },
        draft: draft(changing, {}),
      }),
    ]);
    expect([plannedLive?.comingValues, plannedLive?.comingValuesFrom]).toEqual([
      { links: {}, texts: { f2: "Kept" } },
      { f2: day },
    ]);
  });

  it("is live as approved beside a draft changing it", () => {
    const [movedLive] = livePeople([
      atDesk({
        comingValues: { links: {}, texts: { f1: "North 2" } },
        comingValuesFrom: { f1: "2027-04-01" },
        draft: draft(changing, {
          comingValues: { links: {}, texts: { f1: "South 1" } },
          comingValuesFrom: { f1: day },
        }),
      }),
    ]);
    expect([
      movedLive?.comingValues?.texts,
      movedLive?.comingValuesFrom,
    ]).toEqual([{ f1: "South 1" }, { f1: day }]);
  });

  it("says None for a value emptied from a later day", () => {
    expect(
      words(
        atDesk({
          comingValues: { links: {} },
          comingValuesFrom: { f1: day },
          draft: draft(changing, {}),
        }),
      ),
    ).toEqual(["Desk from North 4-12 to None on Mar 1, 2027"]);
  });
});

describe("values in columns that change over time, in words", () => {
  const dated = (id: string, name: string, type: string, more = {}) =>
    ({
      id,
      keyNumber: 1,
      name,
      type,
      listId: null,
      visibility: "general",
      multiple: false,
      required: false,
      dated: true,
      ...more,
    }) as Field;
  const desk = dated("f1", "Desk", "text");
  const remote = dated("f2", "Remote", "flag");
  const roles = dated("f3", "Roles", "choice", {
    listId: "positions",
    multiple: true,
  });
  const project = dated("f4", "Project", "record", { linkedTable: "projects" });
  const buddy = dated("f5", "Buddy", "record", { linkedTable: "people" });
  const effort = dated("f6", "Effort", "effort");
  const website = dated("f7", "Website", "link");
  const fields = [desk, remote, roles, project, buddy, effort, website];
  const columns = () =>
    columnsFor(fields, [positions], [], true, [person()]).filter(
      ({ field }) => field !== undefined,
    );
  const held = (more: object) => ({ links: {}, ...more });

  it("names a value, says null for an empty one, and gives none for one that can't be read", () => {
    const built = vi.fn(columns);
    const words = heldWords(built);

    expect(words("f1", held({ texts: { f1: "North 2" } }))).toBe("North 2");
    expect(words("f1", held({}))).toBeNull();
    expect(words("f2", held({ flags: { f2: false } }))).toBe("No");
    expect(words("f2", held({}))).toBe("No");
    expect(words("f3", held({ values: { f3: ["eng", "senior"] } }))).toBe(
      "Engineer, Senior Engineer",
    );
    expect(words("gone", held({ texts: { gone: "Here" } }))).toBeUndefined();
    expect(words("f4", held({ linked: { f4: ["p9"] } }))).toBeUndefined();
    expect(words("f5", held({ linked: { f5: ["sam"] } }))).toBe(
      "Sam Fictional",
    );
    expect(words("f6", held({ efforts: { f6: 13 } }))).toBe("13 h");
    expect(built).toHaveBeenCalledTimes(1);
  });

  it("names a column as the page does, and none not among those given", () => {
    const words = heldWords(columns);

    expect(words.columnName?.("f1")).toBe("Desk");
    expect(words.columnName?.("gone")).toBeUndefined();
  });

  it("draws a coming tick box's No, and several choices, in the details", () => {
    const column = (key: string) =>
      columns().find((each) => each.key === key) as Column;
    render(
      <MantineProvider theme={testTheme}>
        <p>
          {column("f2").detailFacts?.(
            person({
              flags: { f2: true },
              comingValues: held({ flags: { f2: false } }),
              comingValuesFrom: { f2: day },
            }),
          )}
          {column("f3").detailFacts?.(
            person({
              comingValues: held({ values: { f3: ["eng", "senior"] } }),
              comingValuesFrom: { f3: day },
            }),
          )}
        </p>
      </MantineProvider>,
    );

    expect(screen.getByText("No from Mar 1, 2027")).toBeDefined();
    expect(
      screen.getByText("Engineer, Senior Engineer from Mar 1, 2027"),
    ).toBeDefined();
  });

  it("draws an effort or a link emptied from a later day as None in the details", () => {
    const column = (key: string) =>
      columns().find((each) => each.key === key) as Column;
    render(
      <MantineProvider theme={testTheme}>
        <p>
          {column("f6").detailFacts?.(
            person({ efforts: { f6: 13 }, comingValuesFrom: { f6: day } }),
          )}
          {column("f7").detailFacts?.(
            person({
              links: { f7: { address: "https://example.com", text: "" } },
              comingValuesFrom: { f7: day },
            }),
          )}
        </p>
      </MantineProvider>,
    );

    expect(screen.getAllByText("None from Mar 1, 2027")).toHaveLength(2);
  });

  it("leaves off the Drafts page a coming value of a column not shown or of records not read", () => {
    const unread = person({
      draft: draft(["comingValue:f4", "comingValue:gone"], {}),
    });

    expect(
      personDraftFields(
        unread,
        unread.draft as PersonDraft,
        fields,
        [positions],
        now,
      ),
    ).toEqual([]);
  });

  it("keeps today's value live beside a draft changing only the coming one, and names both for its tip", () => {
    const column = columns().find(({ key }) => key === "f1") as Column;
    const planning = person({
      texts: { f1: "North 4-12" },
      comingValues: held({ texts: { f1: "North 2" } }),
      comingValuesFrom: { f1: day },
      draft: draft(["comingValue:f1", "comingValueFrom:f1"], {}),
    });

    expect(column.live(planning.draft as PersonDraft, planning)).toBe(
      "North 4-12",
    );
    expect(column.liveWords?.(planning)).toBe("North 4-12");
  });

  it("words a draft moving only the coming value's day on the Drafts page", () => {
    const moved = person({
      texts: { f1: "North 4-12" },
      comingValues: held({ texts: { f1: "North 2" } }),
      comingValuesFrom: { f1: day },
      draft: draft(["comingValueFrom:f1"], {
        comingValues: held({ texts: { f1: "North 2" } }),
        comingValuesFrom: { f1: "2027-02-01" },
      }),
    });

    expect(
      personDraftFields(
        moved,
        moved.draft as PersonDraft,
        fields,
        [positions],
        now,
      ).map((field) => phraseText(fieldPhrase(field))),
    ).toEqual(["Desk North 2 moved from Feb 1, 2027 to Mar 1, 2027"]);
  });
});
