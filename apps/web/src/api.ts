// SPDX-License-Identifier: Apache-2.0

// Requests to Fathom's API, and how failed ones are handled.

import {
  type FileRecordKind,
  type FileRef,
  fileRefSchema,
  refusalSchema,
  type RowRefusal,
} from "@fathom/shared";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { z } from "zod";

// What a failed change says when the server gave no message of its own.
export const changeFailed = "Fathom could not make this change.";

const unauthorized = 401;
const conflictStatus = 409;
const firstServerError = 500;
const maximumRetries = 2;

// A failed request, with the server's status, its words for users when it gave some, Better
// Auth's code for the problem when it gave one, the field the server's refusal is about, when it
// named one, and the whole answer, for a refusal that says more, such as which values to keep.
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  // The server's own words for users, when it gave some.
  readonly serverMessage: string | undefined;
  readonly field: string | undefined;
  readonly body: unknown;
  readonly refusals: readonly RowRefusal[] | undefined;

  constructor(
    status: number,
    message?: string,
    {
      code,
      field,
      body,
      refusals,
    }: {
      code?: string | undefined;
      field?: string | undefined;
      body?: unknown;
      refusals?: readonly RowRefusal[] | undefined;
    } = {},
  ) {
    super(message ?? `The server answered with status ${String(status)}`);
    this.status = status;
    this.code = code;
    this.serverMessage = message;
    this.field = field;
    this.body = body;
    this.refusals = refusals;
  }
}

// Whether the server refused a request as conflicting with a record it has, such as a name taken.
export const isConflict = (error: unknown): boolean =>
  error instanceof ApiError && error.status === conflictStatus;

// A request the server never answered, such as when the connection is lost.
export class NoAnswerError extends Error {
  constructor(cause: unknown) {
    super("The server did not answer", { cause });
  }
}

const failureSchema = refusalSchema
  .partial({ error: true })
  .extend({ code: z.string().optional() });

// The server's refusal; its message is kept only when the server wrote it for users.
async function failure(response: Response): Promise<ApiError> {
  const answer: unknown = await response.json().catch(() => ({}));
  const body = failureSchema.safeParse(answer);
  const { error, worded, code, field, refusals } = body.success
    ? body.data
    : {};
  return new ApiError(response.status, worded ? error : undefined, {
    code,
    field,
    body: answer,
    refusals: worded ? refusals : undefined,
  });
}

// Asks the server, throwing an ApiError for a refusal, and a NoAnswerError when it never answers,
// unless the request was called off.
export async function askServer(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  let response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    if (init.signal?.aborted === true) throw error;
    throw new NoAnswerError(error);
  }
  if (!response.ok) throw await failure(response);
  return response;
}

export const isSignedOut = (error: unknown): boolean =>
  failureOf(error).kind === "signed out";

// Whether the server may have done what a failed request asked: its answer was lost on the way, or a
// proxy gave up waiting for it.
export const mayHaveBeenDone = (error: unknown): boolean =>
  !(error instanceof ApiError) || error.status > firstServerError;

// Server errors and lost connections may pass, so are tried again; the server's refusals will not.
export function shouldRetry(failureCount: number, error: unknown): boolean {
  const { kind } = failureOf(error);
  if (kind !== "no answer" && kind !== "fault in the page") return false;
  return failureCount < maximumRetries;
}

// Reads JSON from the API, checked against the given schema.
export async function getJson<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  // Ends the request once its answer is no longer wanted.
  signal?: AbortSignal,
): Promise<z.infer<Schema>> {
  const response = await askServer(path, {
    headers: { accept: "application/json" },
    signal: signal ?? null,
  });
  return schema.parse(await response.json());
}

type Method = "POST" | "PUT" | "PATCH";

interface Sending {
  // Whether the browser still sends it once the page closes.
  outlivesPage?: boolean;
}

// The longest body sent on after the page closes: browsers refuse more than 64 KiB at a time.
const longestOutliving = 60_000;

async function send(
  method: Method,
  path: string,
  body: object,
  { outlivesPage = false }: Sending = {},
): Promise<Response> {
  const text = JSON.stringify(body);
  return askServer(path, {
    method,
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: text,
    ...(outlivesPage && text.length <= longestOutliving
      ? { keepalive: true }
      : {}),
  });
}

// Sends JSON to the API with a method that changes data.
export async function sendJson(
  method: Method,
  path: string,
  body: object,
  sending?: Sending,
): Promise<void> {
  await send(method, path, body, sending);
}

// Sends JSON to the API with a method that changes data, and returns the answer, checked against
// the given schema.
export async function sendJsonFor<Schema extends z.ZodType>(
  method: Method,
  path: string,
  body: object,
  schema: Schema,
  sending?: Sending,
): Promise<z.infer<Schema>> {
  return schema.parse(await (await send(method, path, body, sending)).json());
}

const remove = (path: string): Promise<Response> =>
  askServer(path, {
    method: "DELETE",
    headers: { accept: "application/json" },
  });

// Asks the API to remove something, and returns its answer, checked against the given schema.
export async function sendDeleteFor<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
): Promise<z.infer<Schema>> {
  return schema.parse(await (await remove(path)).json());
}

// Uploads a file to a column, returning it as a value names it; nobody can open it until a save
// names it.
export async function sendFile(columnId: string, file: File): Promise<FileRef> {
  const response = await askServer(
    `/api/files/${encodeURIComponent(columnId)}`,
    {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/octet-stream",
        "x-file-name": encodeURIComponent(file.name),
      },
      body: file,
    },
  );
  return fileRefSchema.parse(await response.json());
}

// The place of a file on a record: the record's kind as the download names it, its own ID, the
// column and the file.
export interface FilePlace {
  kind: FileRecordKind;
  recordId: string;
  columnId: string;
  fileId: string;
}

// Where a file shown on a record is downloaded from.
export const fileAddress = ({ kind, recordId, columnId, fileId }: FilePlace) =>
  ["/api/files", kind, recordId, columnId, fileId]
    .map((part, index) => (index === 0 ? part : encodeURIComponent(part)))
    .join("/");

// Reads a file shown on a record.
export async function getFile(place: FilePlace): Promise<Blob> {
  const response = await askServer(fileAddress(place));
  return response.blob();
}

export const forbidden = 403;
export const notFoundStatus = 404;
const tooManyRequests = 429;
// The server's answers refusing the values given, such as a name another record has.
const refusedValues = new Set([400, 409]);

// A value the server refused: why, the field it is about where it names one, and every row
// refused where several were asked for together, each by its place among them.
export interface Refusal {
  reason: string;
  field?: string;
  rows?: readonly RowRefused[];
}

export interface RowRefused {
  row: number;
  reason: string;
  field?: string;
}

// The server's refusal of the values given, which belongs under their field or row, as any refused
// value does; undefined for every other failure, which a notification names. A change made in one
// field gives it, for a refusal the server names no field for.
export function refusalOf(error: Error, about?: string): Refusal | undefined {
  if (!(error instanceof ApiError)) return undefined;
  if (!refusedValues.has(error.status) || error.serverMessage === undefined) {
    return undefined;
  }
  const field = error.field ?? about;
  const rows = error.refusals?.map(({ row, error: reason, field: at }) => ({
    row,
    reason,
    ...(at === undefined ? {} : { field: at }),
  }));
  return {
    reason: error.serverMessage,
    ...(field === undefined ? {} : { field }),
    ...(rows === undefined ? {} : { rows }),
  };
}

// A refusal of rows sent apart from the others asked for with them, its rows named by their places
// among all those asked, as given in the order sent; the server names no row where one was sent.
export const refusedAmong =
  (places: readonly number[]) =>
  (error: unknown): never => {
    if (!(error instanceof ApiError) || error.serverMessage === undefined) {
      throw error;
    }
    const refusals =
      error.refusals ??
      (places.length === 1
        ? [
            {
              row: 0,
              error: error.serverMessage,
              ...(error.field === undefined ? {} : { field: error.field }),
            },
          ]
        : undefined);
    if (refusals === undefined) throw error;
    throw new ApiError(error.status, error.serverMessage, {
      code: error.code,
      field: error.field,
      body: error.body,
      // The server names rows only among those sent.
      refusals: refusals.map((refusal) => ({
        ...refusal,
        row: places.at(refusal.row) as number,
      })),
    });
  };

export const notAllowedMessage =
  "Not allowed for this account. Its roles may have changed, so reload the page.";

// What kind of failure an error is, so each kind is put the same way wherever it shows: a refusal
// in the server's own words, one with none, a missing permission, a session that ended, too many
// requests, a server that didn't answer or failed, or a fault in the page itself.
export type Failure =
  | { kind: "worded refusal"; words: string }
  | {
      kind:
        | "unworded refusal"
        | "not allowed"
        | "signed out"
        | "too many requests"
        | "no answer"
        | "fault in the page";
    };

export function failureOf(error: unknown): Failure {
  if (error instanceof NoAnswerError) return { kind: "no answer" };
  if (!(error instanceof ApiError)) return { kind: "fault in the page" };
  if (error.status === unauthorized) return { kind: "signed out" };
  if (error.status >= firstServerError) return { kind: "no answer" };
  if (error.serverMessage !== undefined)
    return { kind: "worded refusal", words: error.serverMessage };
  if (error.status === forbidden) return { kind: "not allowed" };
  if (error.status === tooManyRequests) return { kind: "too many requests" };
  return { kind: "unworded refusal" };
}

// What to do next after a failure the server gave no words for.
const nextStep = {
  "unworded refusal": "Reload the page, then try again.",
  "signed out": "Sign in again, then try again.",
  "no answer": "Try again in a moment.",
  "fault in the page": "Reload the page, then try again.",
} as const;

// Puts a failed request plainly for users: the server's own words when it gave some, and otherwise
// the fallback naming what failed, without what to do next, for a place that offers it itself, such
// as a page's Try again; never a raw error.
export function problemWords(error: unknown, fallback: string): string {
  const failure = failureOf(error);
  switch (failure.kind) {
    case "worded refusal":
      return failure.words;
    case "not allowed":
      return notAllowedMessage;
    case "too many requests":
      return "Too many requests. Wait a minute, then try again.";
    case "unworded refusal":
    case "signed out":
    case "no answer":
    case "fault in the page":
      return fallback;
  }
}

// A failed request's words, then, where the server gave none, what to do next.
export function describeProblem(error: unknown, fallback: string): string {
  const failure = failureOf(error);
  switch (failure.kind) {
    case "unworded refusal":
    case "signed out":
    case "no answer":
    case "fault in the page":
      return `${fallback} ${nextStep[failure.kind]}`;
    default:
      return problemWords(error, fallback);
  }
}

// How long a read is used as it stands, so a panel opened beside a page, or straight after its row
// was pointed at, uses what was just read rather than reading it again. A change marks it old at once.
export const freshFor = 10_000;

// A read of something as it is today, or as of a chosen day, keeping what is shown while another
// day's loads, with any more of the address's terms the read asks for, each part of its key.
export const dayQuery =
  <Schema extends z.ZodType>(name: string, path: string, schema: Schema) =>
  (day: string | undefined, asked: Readonly<Record<string, string>> = {}) => {
    const terms = new URLSearchParams({
      ...(day === undefined ? {} : { on: day }),
      ...asked,
    }).toString();
    return queryOptions({
      queryKey: [
        name,
        ...(day === undefined ? [] : [day]),
        ...(Object.keys(asked).length === 0 ? [] : [asked]),
      ],
      queryFn: () => getJson(terms === "" ? path : `${path}?${terms}`, schema),
      placeholderData: keepPreviousData,
    });
  };
