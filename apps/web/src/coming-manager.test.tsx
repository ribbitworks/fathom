// SPDX-License-Identifier: Apache-2.0

// Tests for a person's coming manager: in words after today's manager, as live beside a draft that
// changes it, in the Reports to column, and as the Drafts page words that change.

import type { Person, PersonDraft } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { comingWords, liveWithComing } from "./coming-manager.tsx";
import { fieldPhrase, personDraftFields } from "./draft-details.tsx";
import { notShown } from "./people-rows.ts";
import { livePeople } from "./people-live.ts";
import { columnsFor } from "./people-grid.tsx";
import { phraseText } from "./phrase.tsx";
import { testTheme } from "./test-support.tsx";

const now = "2026-06-15";

const person = (id: string, details: Partial<Person> = {}): Person => ({
  id,
  keyNumber: 1,
  preferredName: `Person ${id}`,
  employeeId: `E${id}`,
  values: {},
  links: {},
  ...details,
});

const lena = person("lena", { preferredName: "Lena Fictional" });
const ana = person("ana", { preferredName: "Ana Fictional" });
const day = "2027-03-01";

const draft = (live: Partial<PersonDraft["live"]>): PersonDraft => ({
  action: "changed",
  // As People sends it: the coming manager moves Next change too, which adds no words of its own.
  changed: ["comingFrom", "comingManagerId", "nextChange"],
  state: "waiting",
  madeBy: null,
  madeAt: null,
  live: { values: {}, links: {}, ...live },
});

const reporting = (details: Partial<Person>) =>
  person("sam", {
    manager: { id: "lena", preferredName: "Lena Fictional" },
    ...details,
  });

describe("a person's coming manager", () => {
  it("is worded with its day, or as no manager", () => {
    const coming = reporting({
      comingManager: { id: "ana", preferredName: "Ana Fictional" },
      comingFrom: day,
    });
    expect(comingWords(coming)).toBe("Ana Fictional from Mar 1, 2027");
    expect(
      comingWords(reporting({ comingManager: null, comingFrom: day })),
    ).toBe("No manager from Mar 1, 2027");
    expect(comingWords(reporting({}))).toBeUndefined();
  });

  it("is named with today's manager before a draft changing only it, for the draft's tip", () => {
    const takenBack = reporting({
      draft: draft({ comingManagerId: "ana", comingFrom: day }),
    });
    expect(liveWithComing(takenBack, [lena, ana])).toBe(
      "Lena Fictional, Ana Fictional from Mar 1, 2027",
    );
    const planned = reporting({
      draft: draft({ comingManagerId: null, comingFrom: null }),
    });
    expect(liveWithComing(planned, [lena, ana])).toBe("Lena Fictional");
    expect(
      liveWithComing(
        person("sam", {
          manager: null,
          draft: draft({ comingManagerId: null, comingFrom: day }),
        }),
        [],
      ),
    ).toBe("No manager, No manager from Mar 1, 2027");
    expect(liveWithComing(takenBack, [])).toBe(
      `Lena Fictional, ${notShown} from Mar 1, 2027`,
    );
    expect(liveWithComing(reporting({}), [])).toBeUndefined();
    expect(
      liveWithComing(
        reporting({
          draft: { ...draft({}), changed: ["managerId", "comingFrom"] },
        }),
        [],
      ),
    ).toBeUndefined();
    expect(
      liveWithComing(
        reporting({ draft: { ...draft({}), changed: ["preferredName"] } }),
        [],
      ),
    ).toBeUndefined();
  });

  it("is live as before a draft that plans one", () => {
    const planned = reporting({
      comingManager: { id: "ana", preferredName: "Ana Fictional" },
      comingFrom: day,
      draft: draft({ comingManagerId: null, comingFrom: null }),
    });
    const [live] = livePeople([planned, lena, ana]);
    expect(live?.comingFrom).toBeUndefined();
    expect(live?.comingManager).toBeUndefined();
    expect(live?.manager?.id).toBe("lena");
  });

  it("is live as approved beside a draft taking it back, named as not shown when unseen", () => {
    const takenBack = reporting({
      draft: draft({ comingManagerId: "gone", comingFrom: day }),
    });
    const [live] = livePeople([takenBack, lena]);
    expect(live?.comingFrom).toBe(day);
    expect(live?.comingManager).toEqual({
      id: "gone",
      preferredName: notShown,
    });
  });

  it("is live as no manager beside a draft, when approved to report to nobody", () => {
    const [live] = livePeople([
      reporting({ draft: draft({ comingManagerId: null, comingFrom: day }) }),
    ]);
    expect(live?.comingManager).toBeNull();
    expect(live?.comingFrom).toBe(day);
  });

  it("is worded on the Drafts page as one line, from the manager before to the one after", () => {
    const words = (shown: Person) =>
      personDraftFields(shown, shown.draft as PersonDraft, [], [], now, [
        lena,
        ana,
      ]).map((field) => phraseText(fieldPhrase(field)));

    expect(
      words(
        reporting({
          comingManager: { id: "ana", preferredName: "Ana Fictional" },
          comingFrom: day,
          draft: draft({ comingManagerId: null, comingFrom: null }),
        }),
      ),
    ).toEqual([
      "Reports to from Lena Fictional to Ana Fictional on Mar 1, 2027",
    ]);
    expect(
      words(
        reporting({
          draft: draft({ comingManagerId: "ana", comingFrom: day }),
        }),
      ),
    ).toEqual([
      "Reports to from Ana Fictional to Lena Fictional on Mar 1, 2027",
    ]);
    expect(
      words(
        person("sam", {
          manager: null,
          comingManager: null,
          comingFrom: day,
          draft: draft({ comingManagerId: "ana", comingFrom: day }),
        }),
      ),
    ).toEqual(["Reports to from Ana Fictional to No manager on Mar 1, 2027"]);
    const unnamed = reporting({
      draft: draft({ comingManagerId: "ana", comingFrom: day }),
    });
    expect(
      personDraftFields(unnamed, unnamed.draft as PersonDraft, [], [], now).map(
        (field) => phraseText(fieldPhrase(field)),
      ),
    ).toEqual([`Reports to from ${notShown} to ${notShown} on Mar 1, 2027`]);
  });

  it("is worded on the Drafts page by its days when a draft moves only the day", () => {
    const moved = reporting({
      comingManager: { id: "ana", preferredName: "Ana Fictional" },
      comingFrom: day,
      draft: {
        ...draft({ comingManagerId: "ana", comingFrom: "2027-02-01" }),
        changed: ["comingFrom", "nextChange"],
      },
    });

    expect(
      personDraftFields(moved, moved.draft as PersonDraft, [], [], now, [
        lena,
        ana,
      ]).map((field) => phraseText(fieldPhrase(field))),
    ).toEqual([
      "Reports to Ana Fictional moved from Feb 1, 2027 to Mar 1, 2027",
    ]);
    const listed = {
      ...moved,
      draft: {
        ...(moved.draft as PersonDraft),
        changed: ["comingFrom", "comingManagerId", "nextChange"],
      },
    };
    expect(
      personDraftFields(listed, listed.draft, [], [], now, [lena, ana]).map(
        (field) => phraseText(fieldPhrase(field)),
      ),
    ).toEqual([
      "Reports to Ana Fictional moved from Feb 1, 2027 to Mar 1, 2027",
    ]);
  });

  it("is worded on the Drafts page by its days when a draft moves only the day of No manager", () => {
    const leaving = reporting({
      comingManager: null,
      comingFrom: day,
      draft: draft({ comingManagerId: null, comingFrom: "2027-02-01" }),
    });

    expect(
      personDraftFields(leaving, leaving.draft as PersonDraft, [], [], now).map(
        (field) => phraseText(fieldPhrase(field)),
      ),
    ).toEqual(["Reports to No manager moved from Feb 1, 2027 to Mar 1, 2027"]);
  });

  it("is worded on the Drafts page as a change between two managers not shown", () => {
    const unseen = reporting({
      comingManager: { id: "gone", preferredName: "Gone Fictional" },
      comingFrom: day,
      draft: draft({ comingManagerId: "away", comingFrom: "2027-02-01" }),
    });

    expect(
      personDraftFields(unseen, unseen.draft as PersonDraft, [], [], now).map(
        (field) => phraseText(fieldPhrase(field)),
      ),
    ).toEqual([
      `Reports to from ${notShown} on Feb 1, 2027 to ${notShown} on Mar 1, 2027`,
    ]);
  });
});

describe("the Reports to column with a coming manager", () => {
  const reportsTo = () => {
    const column = columnsFor([], [], [], true, [lena, ana]).find(
      ({ key }) => key === "managerId",
    );
    if (column === undefined) throw new Error("No Reports to column");
    return column;
  };

  it("draws the coming manager in grey after today's in the details alone, and nothing with none coming", () => {
    const column = reportsTo();
    expect(column.facts).toBeUndefined();
    render(
      <MantineProvider theme={testTheme}>
        <p>
          {column.detailFacts?.(
            reporting({
              comingManager: { id: "ana", preferredName: "Ana Fictional" },
              comingFrom: day,
            }),
          )}
          {column.detailFacts?.(reporting({}))}
        </p>
      </MantineProvider>,
    );
    expect(
      screen.getByText("Ana Fictional from Mar 1, 2027").closest("p")
        ?.textContent,
    ).toBe("Ana Fictional from Mar 1, 2027");
  });

  it("keeps today's manager live beside a draft changing only the coming one", () => {
    const column = reportsTo();
    const planned = draft({ managerId: null });
    expect(column.live(planned, reporting({}))).toEqual(["lena"]);
    expect(column.live(planned)).toEqual([]);
    expect(
      column.live(
        {
          ...planned,
          changed: ["managerId"],
          live: { ...planned.live, managerId: "ana" },
        },
        reporting({}),
      ),
    ).toEqual(["ana"]);
  });
});
