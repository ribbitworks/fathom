// SPDX-License-Identifier: Apache-2.0

// Tests for counting wrong passwords at sign-in: the keys counted, the limits, the window, and giving
// back the attempt of a right password.

import { describe, expect, it } from "vitest";
import {
  type AttemptCounts,
  countAttempts,
  giveBackAttempts,
  signInCountedKeys,
  signInWindowMilliseconds,
} from "./sign-in-limit-rules.ts";

const limits = { perAddress: 3, perAccount: 2 };
const address = "192.0.2.1";
const email = "fictional.person@example.test";
const start = 1_000_000;

function keysOf(from = address, at = email) {
  return signInCountedKeys(from, at, limits);
}

function countsOf(fromAddress: number, atAccount: number): AttemptCounts {
  const [addressKey, accountKey] = keysOf().map(({ key }) => key);
  return new Map([
    [String(addressKey), { count: fromAddress, windowStart: start }],
    [String(accountKey), { count: atAccount, windowStart: start }],
  ]);
}

describe("signInCountedKeys", () => {
  it("counts against the address and against the account from that address", () => {
    expect(keysOf().map(({ most }) => most)).toEqual([3, 2]);
  });

  it("keeps the account's count apart for each address", () => {
    expect(keysOf()[1]?.key).not.toBe(keysOf("192.0.2.2")[1]?.key);
  });

  it("counts an account the same whatever the case and spaces of its email address", () => {
    expect(keysOf(address, " Fictional.Person@Example.TEST ")).toEqual(
      keysOf(),
    );
  });

  it("counts an IPv6 address as its /64 network", () => {
    expect(keysOf("2001:db8:1:2::1")).toEqual(keysOf("2001:db8:1:2:ffff::9"));
    expect(keysOf("2001:db8:1:2::1")).not.toEqual(keysOf("2001:db8:1:3::1"));
  });

  it("counts an IPv4 address written as IPv6 as the IPv4 address", () => {
    expect(keysOf("::ffff:192.0.2.1")).toEqual(keysOf("192.0.2.1"));
  });

  it("keeps no email address in a key", () => {
    expect(
      keysOf()
        .map(({ key }) => key)
        .join(" "),
    ).not.toContain("fictional");
  });
});

describe("countAttempts", () => {
  it("starts a window at the first attempt", () => {
    expect(countAttempts(keysOf(), new Map(), start)).toEqual(countsOf(1, 1));
  });

  it("adds an attempt within the window", () => {
    expect(countAttempts(keysOf(), countsOf(1, 1), start + 1)).toEqual(
      countsOf(2, 2),
    );
  });

  it("refuses an attempt once the account's limit from the address is reached", () => {
    expect(countAttempts(keysOf(), countsOf(1, 2), start + 1)).toBeUndefined();
  });

  it("refuses an attempt once the address's limit is reached", () => {
    expect(countAttempts(keysOf(), countsOf(3, 0), start + 1)).toBeUndefined();
  });

  it("starts again once the window has ended", () => {
    const now = start + signInWindowMilliseconds;
    expect(countAttempts(keysOf(), countsOf(3, 2), now)).toEqual(
      new Map(keysOf().map(({ key }) => [key, { count: 1, windowStart: now }])),
    );
  });
});

describe("giveBackAttempts", () => {
  it("gives back the attempt under each key", () => {
    expect(giveBackAttempts(countsOf(2, 1), countsOf(3, 1))).toEqual(
      countsOf(2, 0),
    );
  });

  it("leaves a key alone once its window has ended", () => {
    const [addressKey, accountKey] = keysOf().map(({ key }) => key);
    const stored = new Map([
      [String(addressKey), { count: 1, windowStart: start + 1 }],
      [String(accountKey), { count: 1, windowStart: start }],
    ]);
    expect(giveBackAttempts(countsOf(1, 1), stored)).toEqual(
      new Map([[String(accountKey), { count: 0, windowStart: start }]]),
    );
  });
});
