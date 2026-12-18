// SPDX-License-Identifier: Apache-2.0

// The rules for counting wrong passwords at sign-in: what is counted together, and when an attempt is
// refused.

import { createHash } from "node:crypto";
import { normalizeIP } from "@better-auth/core/utils/ip";
import type { WrongSignInLimits } from "../config.ts";

// No longer than Better Auth's longest window, a minute, since it deletes rows older than that from
// the table that holds these counts.
export const signInWindowMilliseconds = 60_000;

// Attempts counted in a window, which starts at the first of them.
export interface AttemptCount {
  count: number;
  windowStart: number;
}

export interface CountedKey {
  key: string;
  most: number;
}

// Guesses at an account count against that account only from the address they come from, so nobody
// can stop an account's holder signing in from elsewhere. An IPv6 address counts as its /64 network,
// as Better Auth counts it, since one client usually holds the whole network. The email address is
// kept only as a hash, as the counts are stored, and someone may type a password in its place.
export function signInCountedKeys(
  clientAddress: string,
  email: string,
  limits: WrongSignInLimits,
): CountedKey[] {
  const address = normalizeIP(clientAddress);
  const account = createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex");
  return [
    { key: `wrong sign-ins from ${address}`, most: limits.perAddress },
    {
      key: `wrong sign-ins at ${account} from ${address}`,
      most: limits.perAccount,
    },
  ];
}

export type AttemptCounts = ReadonlyMap<string, AttemptCount>;

function countAttempt(
  stored: AttemptCount | undefined,
  most: number,
  now: number,
): AttemptCount | undefined {
  const current =
    stored === undefined || now - stored.windowStart >= signInWindowMilliseconds
      ? { count: 0, windowStart: now }
      : stored;
  return current.count >= most
    ? undefined
    : { count: current.count + 1, windowStart: current.windowStart };
}

// Counts an attempt under every key before its password is checked, so attempts made at once can't
// all slip under the limit. Returns undefined, counting nothing, when any key's limit is reached.
export function countAttempts(
  keys: readonly CountedKey[],
  stored: AttemptCounts,
  now: number,
): AttemptCounts | undefined {
  const counted = new Map<string, AttemptCount>();
  for (const { key, most } of keys) {
    const next = countAttempt(stored.get(key), most, now);
    if (next === undefined) return undefined;
    counted.set(key, next);
  }
  return counted;
}

// A right password doesn't count, so its attempt is given back under each key, unless that key's
// window has ended since.
export function giveBackAttempts(
  counted: AttemptCounts,
  stored: AttemptCounts,
): AttemptCounts {
  const givenBack = new Map<string, AttemptCount>();
  for (const [key, attempt] of stored) {
    if (counted.get(key)?.windowStart === attempt.windowStart) {
      givenBack.set(key, { ...attempt, count: Math.max(attempt.count - 1, 0) });
    }
  }
  return givenBack;
}
