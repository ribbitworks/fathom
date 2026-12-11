// SPDX-License-Identifier: Apache-2.0

// Tests of the reads a page's Record columns and lookups make, and what they give.

import { type Field, startingEffortConversions } from "@fathom/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  useLinkable,
  useLinkedFields,
  useLookupTexts,
} from "./linkable-reads.ts";
import type { LookupReads } from "./lookup-texts.ts";
import { person, site, sites } from "./test-people-grid.tsx";
import { activity, plan, project } from "./test-projects-page.tsx";
import {
  fictionalRelease,
  fictionalStream,
  streamsAnswer,
} from "./test-releases.ts";
import { noPlanColumns, serverAnswers } from "./test-support.tsx";

const effort: Field = {
  ...site,
  id: "f2",
  name: "Fictional Effort",
  type: "effort",
  listId: null,
};

const lookupOf = (linkedTable: Field["linkedTable"], lookupShows = "name") => ({
  type: "lookup" as const,
  linkedTable,
  lookupShows,
});

const lookups = [
  lookupOf("people"),
  lookupOf("projects"),
  lookupOf("schedules"),
  lookupOf("feature_teams"),
];

const team = {
  id: "t1",
  keyNumber: 1,
  name: "Fictional Harbour Team",
  leadId: null,
  colour: null,
  members: [],
  names: {},
};

const picks = {
  owners: [],
  statuses: [],
  featureStatuses: [],
  priorities: [],
  sizes: [],
  risks: [],
  featureTeams: [],
};

const projectId = project().id;

const lookingUp = (
  fields: Parameters<typeof useLookupTexts>[0],
  given?: Parameters<typeof useLookupTexts>[2],
) => {
  const client = new QueryClient();
  return renderHook(() => useLookupTexts(fields, "both", given), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
};

describe("useLookupTexts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads what each lookup's table is worded from, and words its records", async () => {
    // Given a server holding people with an Effort column, the plan, schedules and teams
    const fetch = serverAnswers({
      "GET /api/people": () =>
        Response.json({
          people: [person("p1")],
          fields: [site, effort],
          order: [],
        }),
      "GET /api/lists": () => Response.json({ lists: [sites] }),
      "GET /api/projects": () => Response.json(plan()),
      "GET /api/projects/choices": () => Response.json(picks),
      "GET /api/release-streams": streamsAnswer([
        fictionalStream({ id: "s1" }),
      ]),
      "GET /api/feature-teams": () => Response.json({ teams: [team] }),
      "GET /api/effort-conversions": () =>
        Response.json(startingEffortConversions),
    });
    // When a page's lookups show a column of each
    const { result } = lookingUp(lookups);
    // Then each table's records are worded once read, with the conversions read too
    await waitFor(() => {
      expect(result.current("people", "preferredName")?.("p1")).toBe(
        "Fictional p1",
      );
      expect(result.current("projects", "name")?.(projectId)).toBe(
        "Fictional Project",
      );
      expect(result.current("schedules", "name")?.("s1")).toBe(
        "Fictional Majors",
      );
      expect(result.current("feature_teams", "name")?.("t1")).toBe(
        "Fictional Harbour Team",
      );
      expect(fetch).toHaveBeenCalledWith(
        "/api/effort-conversions",
        expect.anything(),
      );
    });
  });

  it("reads the plan and its conversions for a lookup of a release's activities", async () => {
    // Given a server holding a release, and an activity in it on the plan
    const fetch = serverAnswers({
      "GET /api/projects": () =>
        Response.json(plan({ activities: [activity({ releaseId: "r1" })] })),
      "GET /api/release-streams": streamsAnswer([
        fictionalStream({
          id: "s1",
          releases: [fictionalRelease({ id: "r1" })],
        }),
      ]),
      "GET /api/effort-conversions": () =>
        Response.json(startingEffortConversions),
    });
    // When a page's lookup shows a release's activities
    const { result } = lookingUp([lookupOf("releases", "activityIds")]);
    // Then the release names its activity, read from the plan with the conversions
    await waitFor(() => {
      expect(result.current("releases", "activityIds")?.("r1")).toBe(
        "Fictional Migration",
      );
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/effort-conversions",
      expect.anything(),
    );
  });

  it("reads neither the plan nor its conversions for a lookup of a release's name", async () => {
    // Given a server holding a release
    const fetch = serverAnswers({
      "GET /api/release-streams": streamsAnswer([
        fictionalStream({
          id: "s1",
          releases: [fictionalRelease({ id: "r1", name: "Fictional 1.0" })],
        }),
      ]),
    });
    // When a page's lookup shows a release's name
    const { result } = lookingUp([lookupOf("releases")]);
    // Then the release is named without the plan or the conversions being read
    await waitFor(() => {
      expect(result.current("releases", "name")?.("r1")).toBe("Fictional 1.0");
    });
    const asked = fetch.mock.calls.map(([url]) => url);
    expect(asked).not.toContain("/api/projects");
    expect(asked).not.toContain("/api/effort-conversions");
  });

  it("reads nothing the page gives", () => {
    // Given a page giving every read
    const fetch = serverAnswers({});
    const given: LookupReads = {
      people: [person("p1")],
      hiresFilled: {},
      peopleColumns: { fields: [effort], order: [] },
      lists: [],
      plan: plan(),
      picks,
      streams: [fictionalStream({ id: "s1" })],
      streamColumns: {
        releaseColumns: noPlanColumns,
        scheduleColumns: noPlanColumns,
      },
      teams: [team],
      conversions: startingEffortConversions,
    };
    // When its lookups are worded
    const { result } = lookingUp(lookups, given);
    // Then they are worded from what it gives, with nothing read
    expect(result.current("people", "preferredName")?.("p1")).toBe(
      "Fictional p1",
    );
    expect(result.current("feature_teams", "name")?.("t1")).toBe(
      "Fictional Harbour Team",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads nothing without a lookup, or when told not to read", () => {
    const fetch = serverAnswers({});
    const { result } = lookingUp(undefined);
    expect(result.current("people", "preferredName")).toBeUndefined();
    lookingUp(lookups, { read: false });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("useLinkedFields", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const linkedFieldsOf = (table: Parameters<typeof useLinkedFields>[0]) => {
    const client = new QueryClient();
    return renderHook(() => useLinkedFields(table), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
  };

  it("reads only the columns added to the table followed, and gives them for it alone", async () => {
    // Given a server holding the columns added to People and to Releases
    const fetch = serverAnswers({
      "GET /api/people": () =>
        Response.json({ people: [], fields: [site], order: [] }),
      "GET /api/release-streams": streamsAnswer([]),
    });
    // When a lookup follows a Record column to People
    const { result } = linkedFieldsOf("people");
    // Then People's columns are given for People, and none for another table
    await waitFor(() => {
      expect(result.current("people")).toEqual([site]);
    });
    expect(result.current("releases")).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reads the schedules' columns for Releases, and the plan's for Projects", async () => {
    const fetch = serverAnswers({
      "GET /api/release-streams": streamsAnswer([]),
      "GET /api/projects": () => Response.json(plan()),
    });
    linkedFieldsOf("releases");
    linkedFieldsOf("projects");
    await waitFor(() => {
      expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
        "/api/projects",
        "/api/release-streams",
      ]);
    });
  });

  it("reads nothing for feature teams, which take no columns, or while no lookup is set up", () => {
    const fetch = serverAnswers({});
    const { result } = linkedFieldsOf("feature_teams");
    linkedFieldsOf(undefined);
    expect(result.current("feature_teams")).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("useLinkable", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads the records of the tables linked, but the page's own", async () => {
    // Given a server holding teams and people
    const fetch = serverAnswers({
      "GET /api/feature-teams": () => Response.json({ teams: [team] }),
    });
    const client = new QueryClient();
    // When a page of people has Record columns linking to teams and to people
    const { result } = renderHook(
      () =>
        useLinkable(
          [{ linkedTable: "feature_teams" }, { linkedTable: "people" }],
          { own: ["people"] },
        ),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    // Then it offers the teams read, and leaves people to the page
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        "/api/feature-teams",
        expect.anything(),
      );
    });
    expect(Object.keys(result.current)).toEqual(["feature_teams"]);
    expect(fetch.mock.calls.map(([url]) => url)).not.toContain("/api/people");
  });
});
