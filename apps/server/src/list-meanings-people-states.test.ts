// SPDX-License-Identifier: Apache-2.0

// Tests for the states a person can have from the hiring states' meanings, against a PostgreSQL
// server of their own.

import type { Person } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, generalReader, testPosition, unique } from "./test-app.ts";
import {
  addStates,
  approve,
  approver,
  choiceUrl,
  closeListMeaningTests,
  editor,
  open,
  readList,
  retire,
  send,
  startListMeaningTests,
  states,
  test,
} from "./test-list-meanings.ts";

beforeAll(startListMeaningTests);
afterAll(closeListMeaningTests);

describe("people's states", () => {
  const person = (details: object) => ({
    preferredName: unique("Fictional Person"),
    employeeId: unique("S"),
    positionId: testPosition,
    ...details,
  });
  // The first state offered with each meaning a person can have.
  async function firstOf(meaning: "hired" | "left"): Promise<string> {
    const list = await readList(states.id);
    return String(
      list.choices.find(
        (choice) => choice.meaning === meaning && !choice.retired,
      )?.id,
    );
  }

  async function addPerson(details: object): Promise<string> {
    const response = await send("POST", "/api/people", {
      people: [
        {
          preferredName: unique("Fictional Person"),
          employeeId: unique("S"),
          positionId: testPosition,
          startDate: "2020-01-01",
          ...details,
        },
      ],
    });
    expect(response.statusCode, response.body).toBe(201);
    const [id = ""] = response.json<{ ids: string[] }>().ids;
    expect((await approve({ people: [id] })).statusCode).toBe(200);
    return id;
  }

  async function stateSeen(id: string): Promise<string | undefined> {
    const response = await send("GET", "/api/people", undefined, approver);
    return response
      .json<{ people: Person[] }>()
      .people.find((person) => person.id === id)?.stateId;
  }

  it("shows each person a state of the meaning their end date gives them, their own while it has it", async () => {
    const label = unique("Fictional Resigned");
    const {
      choices: [added],
    } = await addStates([{ label, meaning: "left" }]);
    const resigned = String(added?.id);
    expect((await approve({ choices: [resigned] })).statusCode).toBe(200);
    const current = await addPerson({});
    const leaver = await addPerson({ endDate: "2021-01-01" });
    const chosen = await addPerson({
      endDate: "2021-01-01",
      stateId: resigned,
    });
    expect(await stateSeen(current)).toBe(await firstOf("hired"));
    expect(await stateSeen(leaver)).toBe(await firstOf("left"));
    expect(await stateSeen(chosen)).toBe(resigned);
    // A state of the other meaning stands for the first of the meaning the end date gives.
    const back = await send("PATCH", `/api/people/${chosen}`, {
      endDate: null,
    });
    expect(back.statusCode, back.body).toBe(200);
    expect((await approve({ people: [chosen] })).statusCode).toBe(200);
    expect(await stateSeen(chosen)).toBe(await firstOf("hired"));
    const changed = await send("PATCH", `/api/people/${leaver}`, {
      stateId: resigned,
    });
    expect(changed.statusCode, changed.body).toBe(200);
    expect((await approve({ people: [leaver] })).statusCode).toBe(200);
    expect(await stateSeen(leaver)).toBe(resigned);
  });

  it("refuses a state of another meaning than the end date gives, naming the person and State, or one for planned hires", async () => {
    const left = await firstOf("left");
    const hired = await firstOf("hired");
    const add = (...people: object[]) =>
      send("POST", "/api/people", { people });
    const leftTooSoon = person({ stateId: left });
    const early = await add(leftTooSoon);
    expect(early.statusCode).toBe(400);
    expect(early.json()).toMatchObject({
      error: `${leftTooSoon.preferredName} hasn't left, so choose a Hired state for State.`,
      field: "stateId",
    });
    const stillHired = person({ endDate: "2021-01-01", stateId: hired });
    const late = await add(stillHired);
    expect(late.statusCode).toBe(400);
    expect(errorOf(late)).toBe(
      `${stillHired.preferredName} has left, so choose a Left state for State.`,
    );
    const hiring = await add(person({ stateId: open }));
    expect(hiring.statusCode).toBe(400);
    expect(errorOf(hiring)).toBe("That state is for planned hires.");
  });

  it("refuses people added together by naming each one refused, with its row and field, adding none", async () => {
    const hired = await firstOf("hired");
    const people = [
      person({ endDate: "2021-01-01", stateId: hired }),
      person({ stateId: hired }),
      person({ endDate: "2021-02-01", stateId: hired }),
    ];
    const [first = "", second = "", third = ""] = people.map(
      ({ preferredName }) => preferredName,
    );
    const refused = await send("POST", "/api/people", { people });
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({
      error: `${first} has left, so choose a Left state for State.`,
      field: "stateId",
      refusals: [
        {
          row: 0,
          field: "stateId",
          error: `${first} has left, so choose a Left state for State.`,
        },
        {
          row: 2,
          field: "stateId",
          error: `${third} has left, so choose a Left state for State.`,
        },
      ],
    });
    const listed = await send("GET", "/api/people");
    expect(listed.body).not.toContain(second);
  });

  it("keeps planned hires out of Left, and refuses a state meaning Left while a hire is in it", async () => {
    const left = await firstOf("left");
    const refused = await send("POST", "/api/planned-hires", {
      hires: [{ positionId: testPosition, stateId: left }],
    });
    expect(refused.statusCode).toBe(400);
    const label = unique("Fictional Screening");
    const {
      choices: [added],
    } = await addStates([{ label, meaning: "open" }]);
    const id = String(added?.id);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
    const hire = await send("POST", "/api/planned-hires", {
      hires: [{ positionId: testPosition, stateId: id }],
    });
    expect(hire.statusCode).toBe(201);
    const leaving = await send("PUT", choiceUrl(id), {
      label,
      meaning: "left",
    });
    expect(leaving.statusCode).toBe(409);
    expect(errorOf(leaving)).toBe(
      "Planned hires are in this state, so this state can't mean Left. Move them to another state first.",
    );
    await send("POST", "/api/unpublished/discard");
  });

  async function addLeftState(): Promise<string> {
    const {
      choices: [added],
    } = await addStates([
      { label: unique("Fictional Laid Off"), meaning: "left" },
    ]);
    const id = String(added?.id);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
    return id;
  }

  const seenBy = async (who: { cookie: string }, id: string) =>
    (
      await send("GET", "/api/people", undefined, {
        id: "",
        cookie: who.cookie,
      })
    )
      .json<{ people: Person[] }>()
      .people.find((person) => person.id === id);

  it("checks a state against the end date the editor sees, and shows each reader the state their dates give", async () => {
    const person = await addPerson({});
    const drafted = await send("PATCH", `/api/people/${person}`, {
      endDate: "2021-01-01",
    });
    expect(drafted.statusCode, drafted.body).toBe(200);
    const generalOnly = await test.signedIn(["people:view", "people:edit"]);
    const planner = await test.signedIn(generalReader);
    expect((await seenBy(planner, person))?.stateId).toBe(
      await firstOf("hired"),
    );
    expect((await seenBy(editor, person))?.stateId).toBe(await firstOf("left"));
    // Offered Hired from the live date, the editor's choice is not refused for the draft's date.
    const chosen = await send(
      "PATCH",
      `/api/people/${person}`,
      { stateId: await firstOf("hired") },
      generalOnly,
    );
    expect(chosen.statusCode, chosen.body).toBe(200);
    // Someone only drafted to be added has no live dates, so their drafted ones are used.
    const added = await send(
      "POST",
      "/api/people",
      {
        people: [
          {
            preferredName: unique("Fictional Person"),
            employeeId: unique("S"),
            positionId: testPosition,
          },
        ],
      },
      generalOnly,
    );
    const [newcomer = ""] = added.json<{ ids: string[] }>().ids;
    const newState = await send(
      "PATCH",
      `/api/people/${newcomer}`,
      { stateId: await firstOf("left") },
      generalOnly,
    );
    expect(newState.statusCode).toBe(400);
    await send("POST", "/api/unpublished/discard", undefined, generalOnly);
  });

  it("shows a draft's old state as the row showed it", async () => {
    const resigned = await addLeftState();
    const leaver = await addPerson({ endDate: "2021-01-01" });
    const changed = await send("PATCH", `/api/people/${leaver}`, {
      stateId: resigned,
    });
    expect(changed.statusCode, changed.body).toBe(200);
    const row = await seenBy(editor, leaver);
    expect(row?.stateId).toBe(resigned);
    expect(row?.draft?.changed).toContain("stateId");
    expect(row?.draft?.live.stateId).toBe(await firstOf("left"));
    await send("DELETE", `/api/people/${leaver}/draft`);
  });

  it("shows the state a drafted end date gives beside the live one", async () => {
    const current = await addPerson({});
    const changed = await send("PATCH", `/api/people/${current}`, {
      endDate: "2021-01-01",
    });
    expect(changed.statusCode, changed.body).toBe(200);
    const row = await seenBy(editor, current);
    expect(row?.stateId).toBe(await firstOf("left"));
    expect(row?.draft?.changed).toContain("stateId");
    expect(row?.draft?.live.stateId).toBe(await firstOf("hired"));
    expect(row?.draft?.madeBy).not.toBeNull();
    expect(row?.draft?.changedBy?.stateId).toBe(row?.draft?.madeBy);
    await send("DELETE", `/api/people/${current}/draft`);
  });

  it("keeps a state people have, live or in a draft, from being removed, and keeps it on them once retired", async () => {
    const kept = await addLeftState();
    const leaver = await addPerson({ endDate: "2021-01-01", stateId: kept });
    const live = await send("DELETE", choiceUrl(kept));
    expect(live.statusCode).toBe(409);
    expect(errorOf(live)).toBe(
      "This choice cannot be removed while it is in use; retire it instead",
    );
    const drafting = await addLeftState();
    const other = await addPerson({ endDate: "2021-01-01" });
    expect(
      (await send("PATCH", `/api/people/${other}`, { stateId: drafting }))
        .statusCode,
    ).toBe(200);
    expect((await send("DELETE", choiceUrl(drafting))).statusCode).toBe(409);
    await send("DELETE", `/api/people/${other}/draft`);
    expect((await retire(kept)).statusCode).toBe(200);
    expect((await approve({ choices: [kept] })).statusCode).toBe(200);
    const again = await send("PATCH", `/api/people/${leaver}`, {
      stateId: kept,
    });
    expect(again.statusCode, again.body).toBe(200);
  });
});
