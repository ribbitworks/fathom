// SPDX-License-Identifier: Apache-2.0

// Settings for the whole of Fathom: the time zone that decides which day is today, for everyone,
// on every screen and in the server, the password settings, and the classes of built-in details.

import { z } from "zod";
import { dataClassesSchema } from "./data-classes.ts";
import { passwordSettingsSchema } from "./passwords.ts";
import { unknownTimeZone } from "./refusal-words.ts";
import { weekdaySchema } from "./working-week.ts";

export const defaultTimeZone = "America/Vancouver";

// The current names of time zones that Chromium and Node list by an older name, so a zone can be
// found by the name people know it by, such as Kolkata.
const currentNames: ReadonlyMap<string, string> = new Map([
  ["Africa/Asmera", "Africa/Asmara"],
  ["America/Buenos_Aires", "America/Argentina/Buenos_Aires"],
  ["America/Catamarca", "America/Argentina/Catamarca"],
  ["America/Coral_Harbour", "America/Atikokan"],
  ["America/Cordoba", "America/Argentina/Cordoba"],
  ["America/Godthab", "America/Nuuk"],
  ["America/Indianapolis", "America/Indiana/Indianapolis"],
  ["America/Jujuy", "America/Argentina/Jujuy"],
  ["America/Louisville", "America/Kentucky/Louisville"],
  ["America/Mendoza", "America/Argentina/Mendoza"],
  ["Asia/Calcutta", "Asia/Kolkata"],
  ["Asia/Katmandu", "Asia/Kathmandu"],
  ["Asia/Rangoon", "Asia/Yangon"],
  ["Asia/Saigon", "Asia/Ho_Chi_Minh"],
  ["Atlantic/Faeroe", "Atlantic/Faroe"],
  ["Europe/Kiev", "Europe/Kyiv"],
  ["Pacific/Enderbury", "Pacific/Kanton"],
  ["Pacific/Ponape", "Pacific/Pohnpei"],
  ["Pacific/Truk", "Pacific/Chuuk"],
]);

// The time zones offered for choosing, by name, with UTC, which some browsers leave out, and the
// current name of any listed by an older one, which stays offered for a setting saved with it.
// Offsets, such as +05:00, are not offered, since PostgreSQL reads them the other way round.
export function timeZoneChoices(): string[] {
  const listed = Intl.supportedValuesOf("timeZone");
  const current = listed.flatMap((zone) => {
    const name = currentNames.get(zone);
    return name !== undefined && knowsTimeZone(name) ? [name] : [];
  });
  return [...new Set([...listed, ...current, "UTC"])].sort();
}

// Whether dates can be worked out in a time zone here, which a browser with older time zone data
// may not manage for a name added since.
export function knowsTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

// A named time zone, in the spelling the list gives it when it is listed, or as given otherwise: a
// browser may list a name the server's runtime knows but leaves out of its list, such as an alias
// like Asia/Ulan_Bator. Offsets, such as +05:00, are refused, since PostgreSQL reads them the other
// way round.
export function namedTimeZone(text: string): string | undefined {
  const asked = text.trim();
  const listed = timeZoneChoices().find(
    (zone) => zone.toLowerCase() === asked.toLowerCase(),
  );
  if (listed !== undefined) return listed;
  if (!knowsTimeZone(asked)) return undefined;
  const resolved = new Intl.DateTimeFormat("en", {
    timeZone: asked,
  }).resolvedOptions().timeZone;
  return /^[+-]/.test(resolved) ? undefined : asked;
}

export const timeZoneSchema = z.string().transform((text, context) => {
  const zone = namedTimeZone(text);
  if (zone !== undefined) return zone;
  context.addIssue({
    code: "custom",
    message: unknownTimeZone,
  });
  return z.NEVER;
});

// Each time zone's way of writing a day's parts, made once, since making one is slow and a page
// asks for the day of many moments.
const dayFormats = new Map<string, Intl.DateTimeFormat>();

function dayFormat(timeZone: string): Intl.DateTimeFormat {
  const kept = dayFormats.get(timeZone);
  if (kept !== undefined) return kept;
  const made = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  dayFormats.set(timeZone, made);
  return made;
}

// The day a moment falls on in a time zone, such as 2026-11-05, put together from its parts, since
// no language's own way of writing days is sure to stay in this form.
export function dayIn(timeZone: string, moment: Date = new Date()): string {
  const parts = dayFormat(timeZone).formatToParts(moment);
  return (["year", "month", "day"] as const)
    .flatMap((type) =>
      parts.filter((part) => part.type === type).map(({ value }) => value),
    )
    .join("-");
}

export const timeZoneSettingSchema = z.object({ timeZone: z.string() });

export type TimeZoneSetting = z.infer<typeof timeZoneSettingSchema>;

// The classes the organization keeps its built-in details in travel with the settings, since every
// screen needs them to know which pages and views a role gets; so do the working days, which a
// calculated column counts working days by.
export const settingsSchema = timeZoneSettingSchema.extend({
  passwords: passwordSettingsSchema,
  dataClasses: dataClassesSchema,
  workingDays: z.array(weekdaySchema),
});

export type Settings = z.infer<typeof settingsSchema>;

export const timeZoneRequestSchema = z.object({ timeZone: timeZoneSchema });

export type TimeZoneRequest = z.input<typeof timeZoneRequestSchema>;
