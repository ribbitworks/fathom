// SPDX-License-Identifier: Apache-2.0

// Requests to Fathom's API, and how failed ones are handled.

import {
  type FileRecordKind,
  type FileRef,
  fileRefSchema,
} from "@fathom/shared";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const unauthorized = 401;
const conflictStatus = 409;
const firstServerError = 500;
const maximumRetries = 2;

// A failed request, with the server's status, its message for users when it gave one, Better
// Auth's code for the problem when it gave one, the field the server's refusal is about, when it
// named one, and the whole answer, for a refusal that says more, such as which values to keep.
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  // The server's own message for users, when it gave one.
  readonly serverMessage: string | undefined;
  readonly field: string | undefined;
  readonly body: unknown;

  constructor(
    status: number,
    message?: string,
    code?: string,
    field?: string,
    body?: unknown,
  ) {
    super(message ?? `The server answered with status ${String(status)}`);
    this.status = status;
    this.code = code;
    this.serverMessage = message;
    this.field = field;
    this.body = body;
  }
}

// Whether the server refused a request as conflicting with a record it has, such as a name taken.
export const isConflict = (error: unknown): boolean =>
  error instanceof ApiError && error.status === conflictStatus;

const failureSchema = z.object({
  error: z.string().optional(),
  code: z.string().optional(),
  field: z.string().optional(),
});

async function failure(response: Response): Promise<ApiError> {
  const answer: unknown = await response.json().catch(() => ({}));
  const body = failureSchema.safeParse(answer);
  const { error, code, field } = body.success ? body.data : {};
  return new ApiError(response.status, error, code, field, answer);
}

export function isSignedOut(error: unknown): boolean {
  return error instanceof ApiError && error.status === unauthorized;
}

// Whether the server may have done what a failed request asked: its answer was lost on the way, or a
// proxy gave up waiting for it.
export const mayHaveBeenDone = (error: unknown): boolean =>
  !(error instanceof ApiError) || error.status > firstServerError;

// Server errors and lost connections may pass, so are tried again; the server's refusals will not.
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status < firstServerError)
    return false;
  return failureCount < maximumRetries;
}

// Reads JSON from the API, checked against the given schema.
export async function getJson<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  // Ends the request once its answer is no longer wanted.
  signal?: AbortSignal,
): Promise<z.infer<Schema>> {
  const response = await fetch(path, {
    headers: { accept: "application/json" },
    signal: signal ?? null,
  });
  if (!response.ok) throw await failure(response);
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
  const response = await fetch(path, {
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
  if (!response.ok) throw await failure(response);
  return response;
}

// Sends JSON to the API with a method that changes data.
export async function sendJson(
  method: Method,
  path: string,
  body: object,
): Promise<void> {
  await send(method, path, body);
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

async function remove(path: string): Promise<Response> {
  const response = await fetch(path, {
    method: "DELETE",
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw await failure(response);
  return response;
}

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
  const response = await fetch(`/api/files/${encodeURIComponent(columnId)}`, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/octet-stream",
      "x-file-name": encodeURIComponent(file.name),
    },
    body: file,
  });
  if (!response.ok) throw await failure(response);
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
  const response = await fetch(fileAddress(place));
  if (!response.ok) throw await failure(response);
  return response.blob();
}

export const forbidden = 403;
export const notFoundStatus = 404;
const tooManyRequests = 429;
// The server's answers refusing the values given, such as a name another record has.
const refusedValues = new Set([400, 409]);

// Whether the server refused a request for its values, changing nothing.
export const isRefused = (error: unknown): boolean =>
  error instanceof ApiError && refusedValues.has(error.status);

// A value the server refused: why, and the field it is about.
export interface Refusal {
  reason: string;
  field: string;
}

// The server's refusal of one value given, which belongs under its field, as any refused value
// does; undefined for every other failure, which a notification names. A change made in one field
// gives it, for a refusal the server names no field for.
export function refusalOf(error: Error, about?: string): Refusal | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const field = error.field ?? about;
  return refusedValues.has(error.status) &&
    error.serverMessage !== undefined &&
    field !== undefined
    ? { reason: error.serverMessage, field }
    : undefined;
}

export const notAllowedMessage =
  "Not allowed for this account. Its roles may have changed.";

// Puts a failed request plainly for users: the server's own message when it refused the request for
// a reason the user can act on, and otherwise a plain sentence, never a raw error.
export function describeProblem(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.status === forbidden) return notAllowedMessage;
  if (error.status === tooManyRequests) {
    return "Too many requests. Wait a minute, then try again.";
  }
  const isRefusal = error.status >= 400 && error.status < firstServerError;
  return isRefusal && error.serverMessage !== undefined
    ? error.serverMessage
    : fallback;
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
