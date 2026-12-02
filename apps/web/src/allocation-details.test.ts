// SPDX-License-Identifier: Apache-2.0

// Tests for an allocation's months as its details list them, each run with its share in words, and
// the run Change opens on.

import { describe, expect, it } from "vitest";
import { allocationRuns, changeRun, runWords } from "./allocation-details.tsx";

const words = (months: Record<string, number | null>) =>
  allocationRuns(months).map(runWords);

describe("An allocation's runs in words", () => {
  it("names a run with no end from its first month", () => {
    expect(words({ "2026-11": 50 })).toEqual(["From Nov 2026, 50%"]);
  });

  it("ends a run the month before a stop, and names a one-month run once", () => {
    expect(words({ "2026-11": 50, "2027-02": null })).toEqual([
      "Nov 2026 to Jan 2027, 50%",
    ]);
    expect(words({ "2026-11": 50, "2026-12": null })).toEqual([
      "Nov 2026, 50%",
    ]);
  });

  it("lists each share in turn, and a run started again after a stop", () => {
    expect(
      words({
        "2026-11": 50,
        "2027-01": 100,
        "2027-03": null,
        "2027-06": 25,
      }),
    ).toEqual([
      "Nov 2026 to Dec 2026, 50%",
      "Jan 2027 to Feb 2027, 100%",
      "From Jun 2027, 25%",
    ]);
  });

  it("lists none for an allocation with no months", () => {
    expect(words({})).toEqual([]);
  });
});

describe("The run Change opens on", () => {
  const runs = allocationRuns({
    "2026-06": 25,
    "2026-09": null,
    "2027-01": 50,
    "2027-03": null,
    "2027-06": 100,
  });

  it("is the run in force, from the current month", () => {
    expect(changeRun(runs, "2027-02")).toEqual({
      run: { from: "2027-01", to: "2027-02", percentage: 50 },
      from: "2027-02",
    });
  });

  it("is the next run, from its first month, between runs", () => {
    expect(changeRun(runs, "2027-04")).toEqual({
      run: { from: "2027-06", percentage: 100 },
      from: "2027-06",
    });
  });

  it("is the last run, as it was, once the allocation has ended", () => {
    expect(changeRun(runs.slice(0, 2), "2027-04")).toEqual({
      run: { from: "2027-01", to: "2027-02", percentage: 50 },
      from: "2027-01",
    });
  });

  it("is none for an allocation with no months", () => {
    expect(changeRun([], "2027-04")).toBeUndefined();
  });
});
