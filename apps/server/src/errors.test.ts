// SPDX-License-Identifier: Apache-2.0

// Tests of the server's refusals: which are worded for users, and how one with no words is named.

import { describe, expect, it } from "vitest";
import {
  BadRequestError,
  ConflictError,
  eachRowChecked,
  ForbiddenError,
  NotFoundError,
  RequestError,
  refuseRows,
  refusedAmong,
  refusedByValue,
  rowsChecked,
  statusName,
  wordedRefusal,
} from "./errors.ts";

describe("a refusal", () => {
  it("is worded for users when it is given words", () => {
    const refused = new ForbiddenError("This role can't see positions.");
    expect([refused.message, refused.worded]).toEqual([
      "This role can't see positions.",
      true,
    ]);
  });

  it.each<[string, RequestError, string]>([
    ["a missing permission", new ForbiddenError(), "Forbidden"],
    ["a missing record", new NotFoundError(), "Not Found"],
  ])(
    "is named by its status alone for %s with no words",
    (_case, refused, name) => {
      expect([refused.message, refused.worded]).toEqual([name, false]);
    },
  );

  it("keeps the field it is about", () => {
    expect(new ConflictError("Another has that name", "name").field).toBe(
      "name",
    );
  });
});

describe("a status's plain name", () => {
  it("is the name the status has", () => {
    expect(statusName(409)).toBe("Conflict");
  });

  it("is Refused for a status with no name", () => {
    expect(statusName(499)).toBe("Refused");
  });
});

describe("a worded refusal's answer", () => {
  it("holds the words and says they are for users", () => {
    expect(wordedRefusal("Try again.")).toEqual({
      error: "Try again.",
      worded: true,
    });
  });
});

describe("rows asked for together", () => {
  // Checks each row, refusing those named, as a missing record where it says so.
  const check = (row: string) => {
    if (row === "gone") throw new NotFoundError();
    if (row.startsWith("refused")) {
      throw row === "refused here"
        ? new BadRequestError(`${row} is refused`, "name")
        : new ConflictError(`${row} is refused`);
    }
    return row.toUpperCase();
  };
  const thrown = async (rows: string[]) =>
    eachRowChecked(rows, check).then(
      () => undefined,
      (error: unknown) => error as RequestError,
    );

  it("gives what each row makes when none is refused", async () => {
    await expect(eachRowChecked(["a", "b"], check)).resolves.toEqual([
      "A",
      "B",
    ]);
  });

  it("names every row refused, with its field, as the first's refusal", async () => {
    const refused = await thrown(["refused here", "fine", "refused there"]);
    expect(refused).toBeInstanceOf(RequestError);
    expect([refused?.statusCode, refused?.message, refused?.field]).toEqual([
      400,
      "refused here is refused",
      "name",
    ]);
    expect(refused?.details).toEqual({
      refusals: [
        { row: 0, error: "refused here is refused", field: "name" },
        { row: 2, error: "refused there is refused" },
      ],
    });
  });

  it("gives a single row's refusal as it is", async () => {
    const refused = await thrown(["refused here"]);
    expect(refused).toBeInstanceOf(BadRequestError);
    expect(refused?.details).toBeUndefined();
  });

  it("ends at once on a refusal of the request as a whole", async () => {
    const refused = await thrown(["refused here", "gone", "refused there"]);
    expect(refused).toBeInstanceOf(NotFoundError);
  });

  it("keeps what the first refusal answers beside its words", () => {
    const first = new RequestError(409, "Taken", {
      field: "name",
      details: { kept: ["a"] },
    });
    let refused: unknown;
    try {
      refuseRows(
        [
          { row: 1, error: first },
          { row: 2, error: new ConflictError("Also taken") },
        ],
        3,
      );
    } catch (error) {
      refused = error;
    }
    expect((refused as RequestError).details).toEqual({
      kept: ["a"],
      refusals: [
        { row: 1, error: "Taken", field: "name" },
        { row: 2, error: "Also taken" },
      ],
    });
  });

  it("gives what each row passed makes beside the refusals, for checks that follow", async () => {
    const { passed, refused } = await rowsChecked(
      ["a", "refused there", "b"],
      check,
    );
    expect(passed).toEqual([
      { row: 0, made: "A" },
      { row: 2, made: "B" },
    ]);
    expect(refused.map(({ row, error }) => [row, error.message])).toEqual([
      [1, "refused there is refused"],
    ]);
  });

  it("names rows refused by later checks in the order of the rows, the first row's leading", () => {
    let refused: unknown;
    try {
      refuseRows(
        [
          { row: 2, error: new BadRequestError("Missing") },
          { row: 0, error: new ConflictError("Taken", "employeeId") },
          { row: 2, error: new ConflictError("Also taken") },
        ],
        3,
      );
    } catch (error) {
      refused = error;
    }
    expect((refused as RequestError).message).toBe("Taken");
    expect((refused as RequestError).details).toEqual({
      refusals: [
        { row: 0, error: "Taken", field: "employeeId" },
        { row: 2, error: "Missing" },
        { row: 2, error: "Also taken" },
      ],
    });
  });

  it("names the rows refused among those checked by their places among all asked", () => {
    const taken = new ConflictError("Taken");
    expect(
      refusedAmong([{ row: 1 }, { row: 3 }], [{ row: 1, error: taken }]),
    ).toEqual([{ row: 3, error: taken }]);
  });

  it("fails on a refusal of a row not among those checked", () => {
    const taken = new ConflictError("Someone already has that ID.");
    expect(() =>
      refusedAmong([{ row: 1 }], [{ row: 1, error: taken }]),
    ).toThrow("Row 1 was not among those checked");
  });

  it("refuses every row with a value refused, and only those", () => {
    const missing = new BadRequestError("Choose a position");
    expect(
      refusedByValue(["p1", "p2", "p1"], new Map([["p1", missing]])),
    ).toEqual([
      { row: 0, error: missing },
      { row: 2, error: missing },
    ]);
  });

  it("refuses nothing when no row is refused", () => {
    expect(() => {
      refuseRows([], 2);
    }).not.toThrow();
  });
});
