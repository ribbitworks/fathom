// SPDX-License-Identifier: Apache-2.0

// Checks on a request's address and headers that several routes share.

import type { FastifyRequest } from "fastify";
import { z } from "zod";

// Longer than any ID, key or kind's word, so a longer part of an address is refused unread.
const longestPart = 40;

export const addressPart = z.string().max(longestPart);

// Node joins a custom header sent twice into one string, so it is never a list.
export const header = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

// Whether a request came from Fathom's own page, or was typed in, so another site can't make a
// reader read something, adding to the access history in their name. A browser too old to say is
// let through, as its request still needs the session.
export function fromFathom(request: FastifyRequest): boolean {
  const site = header(request.headers["sec-fetch-site"]);
  return site === undefined || site === "same-origin" || site === "none";
}
