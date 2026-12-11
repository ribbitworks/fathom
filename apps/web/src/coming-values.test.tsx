// SPDX-License-Identifier: Apache-2.0

// Tests for a person's coming Position and Has reports: in grey after today's value in their details,
// live beside a draft changing them, and as the Drafts page words that change.

import type { List, Person, PersonDraft } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fieldPhrase, notShown, personDraftFields } from "./draft-details.tsx";
import { withComingValue } from "./coming-values.tsx";
import { columnsFor } from "./people-grid.tsx";
import { livePeople } from "./people-live.ts";
import { phraseText } from "./phrase.tsx";
import { testTheme } from "./test-support.tsx";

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
      personDraftFields(shown, shown.draft as PersonDraft, [], [positions]).map(
        (field) => phraseText(fieldPhrase(field)),
      );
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
      personDraftFields(shown, shown.draft as PersonDraft, [], [positions]).map(
        (field) => phraseText(fieldPhrase(field)),
      );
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
});
