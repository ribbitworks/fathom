// SPDX-License-Identifier: Apache-2.0

// Tests for reading JSON from the API: the request it makes, and the errors for a failed response,
// an unanswered one and one in an unexpected shape; what kind of failure each is; which failures are
// refusals of a field; and uploading and reading a file.

import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  ApiError,
  describeProblem,
  type Failure,
  failureOf,
  fileAddress,
  getFile,
  getJson,
  NoAnswerError,
  refusalOf,
  refusedAmong,
  sendFile,
  sendJsonFor,
} from "./api.ts";
import { refusal } from "./test-refusal.ts";

const answerSchema = z.object({ answer: z.string() });

function serverAnswers(response: Response) {
  const fetch = vi.fn(() => Promise.resolve(response));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sending JSON that outlives the page", () => {
  it.each([
    ["sends on a short body", 10, true],
    ["leaves out one longer than browsers send on", 70_000, false],
  ])("%s", async (_case, length, keepalive) => {
    const fetch = serverAnswers(Response.json({ answer: "Fictional" }));
    await sendJsonFor(
      "POST",
      "/api/fictional",
      { text: "a".repeat(length) },
      answerSchema,
      { outlivesPage: true },
    );
    expect(JSON.stringify(fetch.mock.calls).includes("keepalive")).toBe(
      keepalive,
    );
  });
});

describe("reading JSON from the API", () => {
  it("asks for JSON and returns what the server answers", async () => {
    const fetch = serverAnswers(Response.json({ answer: "Fictional" }));
    await expect(getJson("/api/fictional", answerSchema)).resolves.toEqual({
      answer: "Fictional",
    });
    expect(fetch).toHaveBeenCalledWith("/api/fictional", {
      headers: { accept: "application/json" },
      signal: null,
    });
  });

  it("fails with the server's status and words when it refuses in words for users", async () => {
    serverAnswers(refusal(404, "No such fictional record"));
    await expect(getJson("/api/fictional", answerSchema)).rejects.toMatchObject(
      { status: 404, serverMessage: "No such fictional record" },
    );
  });

  it("keeps no words the server didn't write for users, such as a schema's", async () => {
    serverAnswers(
      refusal(400, "body/date Invalid ISO date", { worded: false }),
    );
    const refused = await getJson("/api/fictional", answerSchema).catch(
      (error: unknown) => error,
    );
    expect(refused).toMatchObject({ status: 400, serverMessage: undefined });
    expect(describeProblem(refused, "Fictional fallback.")).toBe(
      "Fictional fallback. Reload the page, then try again.",
    );
  });

  it("fails as unanswered when the server can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))),
    );
    await expect(getJson("/api/fictional", answerSchema)).rejects.toThrow(
      NoAnswerError,
    );
  });

  it("passes on a request called off as it is", async () => {
    const calledOff = new DOMException("Called off", "AbortError");
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(calledOff)),
    );
    const controller = new AbortController();
    controller.abort();
    await expect(
      getJson("/api/fictional", answerSchema, controller.signal),
    ).rejects.toBe(calledOff);
  });

  it.each([
    ["is not JSON", new Response("Not JSON", { status: 502 })],
    ["is JSON of another shape", Response.json("Bad Gateway", { status: 502 })],
  ])(
    "fails with the status alone when the server's answer %s",
    async (_case, answer) => {
      serverAnswers(answer);
      await expect(
        getJson("/api/fictional", answerSchema),
      ).rejects.toMatchObject({
        status: 502,
        message: "The server answered with status 502",
      });
    },
  );

  it("fails when the response is not in the expected shape", async () => {
    serverAnswers(Response.json({ answer: 42 }));
    await expect(getJson("/api/fictional", answerSchema)).rejects.toThrow();
  });
});

describe("a refusal of a field", () => {
  const refused = "A filled planned hire can't join or lead a team";

  it("names the field the server gives, before the one the change was made in", () => {
    expect(
      refusalOf(new ApiError(409, refused, { field: "name" }), "members"),
    ).toEqual({ reason: refused, field: "name" });
  });

  it("names the field the change was made in when the server gives none", () => {
    expect(refusalOf(new ApiError(400, refused), "members")).toEqual({
      reason: refused,
      field: "members",
    });
  });

  it("names no field when neither the server nor the change gives one", () => {
    expect(refusalOf(new ApiError(400, refused))).toEqual({ reason: refused });
  });

  it.each([
    ["a failure that refuses nothing", new ApiError(500, refused), "members"],
    ["no message of the server's", new ApiError(400), "members"],
    ["an error not from the server", new Error(refused), "members"],
  ])("is none for %s", (_case, error, about) => {
    expect(refusalOf(error, about)).toBeUndefined();
  });
});

describe("a refusal of rows asked for together", () => {
  const refusals = [
    { row: 0, error: "Fictional First is refused", field: "stateId" },
    { row: 1, error: "Fictional Second is refused" },
  ];

  it("names every row the server refused, read from its answer, though it names no field", async () => {
    serverAnswers(
      Response.json(
        { error: "Fictional First is refused", worded: true, refusals },
        { status: 400 },
      ),
    );
    const refused: unknown = await getJson(
      "/api/fictional",
      answerSchema,
    ).catch((error: unknown) => error);
    expect(refusalOf(refused as Error)).toEqual({
      reason: "Fictional First is refused",
      rows: [
        { row: 0, reason: "Fictional First is refused", field: "stateId" },
        { row: 1, reason: "Fictional Second is refused" },
      ],
    });
  });

  it("names rows sent apart from the others by their places among all asked", () => {
    const sent = new ApiError(400, "Refused", {
      field: "stateId",
      refusals,
    });
    let thrown: unknown;
    try {
      refusedAmong([1, 3])(sent);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as ApiError).refusals?.map(({ row }) => row)).toEqual([
      1, 3,
    ]);
    expect((thrown as ApiError).field).toBe("stateId");
  });

  it.each([
    ["any other error", new Error("Refused")],
    ["a refusal naming no row of several sent", new ApiError(400, "Refused")],
  ])("leaves %s as it is", (_case, error) => {
    expect(() => refusedAmong([1, 3])(error)).toThrow(error);
  });
});

describe("a file", () => {
  const uploaded = {
    id: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
    name: "site survey.pdf",
    type: "pdf",
    size: 4,
  };
  const place = {
    kind: "feature" as const,
    recordId: "r/1",
    columnId: "c1",
    fileId: uploaded.id,
  };

  it("is uploaded as its bytes, its name in a header, and returned as a value names it", async () => {
    const fetch = serverAnswers(Response.json(uploaded, { status: 201 }));
    const file = new File(["%PDF"], "site survey.pdf");
    await expect(sendFile("c/1", file)).resolves.toEqual(uploaded);
    expect(fetch).toHaveBeenCalledWith("/api/files/c%2F1", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/octet-stream",
        "x-file-name": "site%20survey.pdf",
      },
      body: file,
    });
  });

  it("fails with the server's refusal of an upload", async () => {
    serverAnswers(refusal(409, "Too many files added today"));
    await expect(
      sendFile("c1", new File(["%PDF"], "plan.pdf")),
    ).rejects.toMatchObject({
      status: 409,
      message: "Too many files added today",
    });
  });

  it("is read from its record's place, each part of the address kept whole", async () => {
    const fetch = serverAnswers(new Response("%PDF"));
    const blob = await getFile(place);
    await expect(blob.text()).resolves.toBe("%PDF");
    expect(fetch).toHaveBeenCalledWith(
      `/api/files/feature/r%2F1/c1/${uploaded.id}`,
      {},
    );
    expect(fileAddress(place)).toBe(
      `/api/files/feature/r%2F1/c1/${uploaded.id}`,
    );
  });

  it("fails with the server's refusal of a read", async () => {
    serverAnswers(refusal(404, "This file has been deleted."));
    await expect(getFile(place)).rejects.toMatchObject({
      status: 404,
      message: "This file has been deleted.",
    });
  });
});

describe("the kind of a failure", () => {
  it.each<[string, unknown, Failure]>([
    [
      "a refusal in the server's words",
      new ApiError(403, "This role can't see positions."),
      { kind: "worded refusal", words: "This role can't see positions." },
    ],
    [
      "a refusal with no words",
      new ApiError(400),
      { kind: "unworded refusal" },
    ],
    ["a missing permission", new ApiError(403), { kind: "not allowed" }],
    ["a session that ended", new ApiError(401), { kind: "signed out" }],
    ["too many requests", new ApiError(429), { kind: "too many requests" }],
    ["a server that failed", new ApiError(500), { kind: "no answer" }],
    [
      "a server that never answered",
      new NoAnswerError(new TypeError("Failed to fetch")),
      { kind: "no answer" },
    ],
    [
      "anything else, which is the page's own",
      new TypeError("Cannot read properties of undefined"),
      { kind: "fault in the page" },
    ],
  ])("is %s", (_case, error, failure) => {
    expect(failureOf(error)).toEqual(failure);
  });
});
