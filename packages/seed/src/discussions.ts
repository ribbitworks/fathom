// SPDX-License-Identifier: Apache-2.0

// A fictional discussion on a feature, its messages posted through the data access layer as the
// personas would, some of them mentioning another persona.

import { type Database, messages, users } from "@fathom/db";
import { createDataAccess } from "@fathom/server/data";
import { mentionMarkdown } from "@fathom/shared";
import { and, eq, inArray } from "drizzle-orm";
import { accountDomain } from "./accounts.ts";
import { actorOf } from "./drafts.ts";
import { featureId } from "./projects.ts";

const discussed = { kind: "feature", id: featureId("offline-sync") } as const;

const persona = (name: string) => `${name}@${accountDomain}`;

// Each message by its writer, with the persona it mentions, if any, put where the words name them.
const seededMessages = [
  {
    writer: persona("product.manager"),
    mentions: persona("team.member"),
    words: (mention: string) =>
      `The yard tablets lose signal near the cranes. ${mention}, can sync hold a full day's changes?`,
  },
  {
    writer: persona("team.member"),
    mentions: persona("feature.lead"),
    words: (mention: string) =>
      `It holds a day's changes in testing. ${mention}, the conflict screen still needs a decision.`,
  },
  {
    writer: persona("feature.lead"),
    mentions: undefined,
    words: () => "Agreed; I'll bring two options to Thursday's review.",
  },
] as const;

// Each seeded message's writer and words, the mentions naming their personas' accounts.
async function seededWords(database: Database) {
  const named = new Map(
    (
      await database
        .select({ id: users.id, email: users.email, name: users.name })
        .from(users)
        .where(
          inArray(
            users.email,
            seededMessages.flatMap(({ mentions }) => mentions ?? []),
          ),
        )
    ).map((user) => [user.email, user]),
  );
  return seededMessages.map(({ writer, mentions, words }) => {
    const mentioned = mentions === undefined ? undefined : named.get(mentions);
    return {
      writer,
      body: words(
        mentioned === undefined
          ? ""
          : mentionMarkdown(mentioned.id, mentioned.name),
      ),
    };
  });
}

const seeded = (bodies: readonly string[]) =>
  and(
    eq(messages.subjectKind, discussed.kind),
    eq(messages.subjectId, discussed.id),
    inArray(messages.body, [...bodies]),
  );

// Posts the discussion unless its messages are already there. Returns whether it posted it.
export async function seedDiscussions(database: Database): Promise<boolean> {
  const posting = await seededWords(database);
  const bodies = posting.map(({ body }) => body);
  if ((await database.$count(messages, seeded(bodies))) > 0) return false;
  const data = createDataAccess(database);
  for (const { writer, body } of posting) {
    await data.discussions.post(
      await actorOf(database, writer),
      discussed,
      body,
    );
  }
  return true;
}

// Removes the seeded messages, with their mentions, leaving any others on the feature; the change
// history keeps their entries.
export async function unseedDiscussions(database: Database): Promise<void> {
  const bodies = (await seededWords(database)).map(({ body }) => body);
  await database.delete(messages).where(seeded(bodies));
}
