// SPDX-License-Identifier: Apache-2.0

// Errors that tell the client what was wrong with its request, each with its HTTP status. The error
// handler sends their messages, which hold no internal details, and marks those written for users.

import { STATUS_CODES } from "node:http";
import type { Refusal } from "@fathom/shared";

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
