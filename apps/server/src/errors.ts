// SPDX-License-Identifier: Apache-2.0

// Errors that tell the client what was wrong with its request, each with its HTTP status. The error
// handler sends their messages, which hold no internal details, and marks those written for users.

import { STATUS_CODES } from "node:http";
import type { Refusal, RowRefusal } from "@fathom/shared";

// A status's plain name, such as Forbidden, for a refusal with no words written for users.
const statusNames = new Map(Object.entries(STATUS_CODES));

export const statusName = (statusCode: number): string =>
  statusNames.get(String(statusCode)) ?? "Refused";

// An answer refusing a request in words written for users, which the page shows as they are.
export const wordedRefusal = (message: string) =>
  ({ error: message, worded: true }) satisfies Refusal;

export class RequestError extends Error {
  readonly statusCode: number;
  // The field of the request the refusal is about, where it is about one, such as a name another
  // record has, so the page can name the refusal under that field.
  readonly field: string | undefined;
  // What the refusal answers beside its message, such as the values a page asks the user to choose
  // between.
  readonly details: Readonly<Record<string, unknown>> | undefined;
  // Whether its message was written for users, rather than its status's plain name.
  readonly worded: boolean;

  constructor(
    statusCode: number,
    message: string | undefined,
    {
      field,
      details,
    }: {
      field?: string | undefined;
      details?: Readonly<Record<string, unknown>>;
    } = {},
  ) {
    super(message ?? statusName(statusCode));
    this.worded = message !== undefined;
    this.statusCode = statusCode;
    this.field = field;
    this.details = details;
  }
}

export class BadRequestError extends RequestError {
  constructor(message: string, field?: string) {
    super(400, message, { field });
  }
}

export class ForbiddenError extends RequestError {
  constructor(message?: string) {
    super(403, message);
  }
}

export class NotFoundError extends RequestError {
  constructor(message?: string) {
    super(404, message);
  }
}

export class ConflictError extends RequestError {
  constructor(message: string, field?: string) {
    super(409, message, { field });
  }
}

// Whether an error refuses the values asked for, in words for users, rather than the request as a
// whole, such as one the role may not make.
const refusesValues = (error: unknown): error is RequestError =>
  error instanceof RequestError &&
  error.worded &&
  (error.statusCode === 400 || error.statusCode === 409);

// Refuses the rows given, if any, all together where more than one row was asked for: as the first
// one's refusal, naming each row refused with its place, field and words, by row and then in the
// order found. A refusal of the request as a whole, rather than of a row's values, is given alone, as
// is the first where one row was asked.
export function refuseRows(found: readonly RowRefused[], asked: number): void {
  const refused = found.toSorted((one, other) => one.row - other.row);
  const [first] = refused;
  if (first === undefined) return;
  const whole = refused.find(({ error }) => !refusesValues(error));
  if (asked === 1 || whole !== undefined) throw (whole ?? first).error;
  const refusals: RowRefusal[] = refused.map(({ row, error }) => ({
    row,
    error: error.message,
    ...(error.field === undefined ? {} : { field: error.field }),
  }));
  const { statusCode, message, field, details } = first.error;
  throw new RequestError(statusCode, message, {
    field,
    details: { ...details, refusals },
  });
}

// A row asked for together with others, refused for its values.
export interface RowRefused {
  row: number;
  error: RequestError;
}

// The refusal of values a check makes, if it makes one; any other failure ends at once.
export async function refusalOf(
  check: () => Promise<unknown>,
): Promise<RequestError | undefined> {
  try {
    await check();
    return undefined;
  } catch (error) {
    if (!refusesValues(error)) throw error;
    return error;
  }
}

// A row that passed its checks, by its place among those asked for, with what it made.
export interface RowPassed<Made> {
  row: number;
  made: Made;
}

// Checks rows asked for together in turn, going on past any whose values are refused, and gives those
// that passed with the refusals, so the checks that follow on the rows that passed are refused
// together with them.
export async function rowsChecked<Row, Made>(
  rows: readonly Row[],
  check: (row: Row, index: number) => Promise<Made> | Made,
): Promise<{ passed: RowPassed<Made>[]; refused: RowRefused[] }> {
  const passed: RowPassed<Made>[] = [];
  const refused: RowRefused[] = [];
  // In turn, since a transaction runs one query at a time. Going on past a refusal is safe only while
  // no refusal of values comes from a failed statement, which would end the transaction; each is
  // found in what was read.
  for (const [index, row] of rows.entries()) {
    const error = await refusalOf(async () => {
      passed.push({ row: index, made: await check(row, index) });
    });
    if (error !== undefined) refused.push({ row: index, error });
  }
  return { passed, refused };
}

// The refusals of rows checked among some of those asked for, named by their places among all of
// them. A refusal of a row not checked is a fault, since dropping it would let that row be saved.
export const refusedAmong = (
  checked: readonly { row: number }[],
  refused: readonly RowRefused[],
): RowRefused[] =>
  refused.map(({ row, error }) => {
    const asked = checked.at(row);
    if (asked === undefined) {
      throw new Error(`Row ${String(row)} was not among those checked`);
    }
    return { row: asked.row, error };
  });

// The rows asked for whose value is refused, each with its value's refusal, where a value checked once
// for every row that has it, such as a choice, is refused.
export const refusedByValue = (
  values: readonly string[],
  refusals: ReadonlyMap<string, RequestError>,
): RowRefused[] =>
  values.flatMap((value, row) => {
    const error = refusals.get(value);
    return error === undefined ? [] : [{ row, error }];
  });

// Checks rows asked for together in turn, going on past any whose values are refused so every one
// refused is named at once, then refuses those together; any other failure ends at once.
export async function eachRowChecked<Row, Made>(
  rows: readonly Row[],
  check: (row: Row, index: number) => Promise<Made> | Made,
): Promise<Made[]> {
  const { passed, refused } = await rowsChecked(rows, check);
  refuseRows(refused, rows.length);
  return passed.map(({ made }) => made);
}
