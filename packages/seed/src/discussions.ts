// SPDX-License-Identifier: Apache-2.0

// Fictional discussions on seeded records, posted through the server's data access layer as the
// personas who would write them, so each is recorded as in use: on the plan's records by the
// planning roles, and on a person and a planned hire by those who see Person discussions. One is
// edited and one deleted after it is posted, and some mention another persona. The Engineering
// Director is mentioned three times, having read the person's discussion since, so their Mentions
// page, count and Overview hold new and read mentions alike.

import { type Database, discussionReads, messages, users } from "@fathom/db";
import type { FictionalOrganization } from "@fathom/fixtures";
import { type DiscussedKind, mentionMarkdown } from "@fathom/shared";
import { createDataAccess } from "@fathom/server/data";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { accountDomain, personaAccounts } from "./accounts.ts";
import { actorOf } from "./drafts.ts";
import { present } from "./seeded-planning.ts";
import { customerId, featureId, projectId } from "./projects.ts";
import { releaseId, streamId } from "./releases.ts";

const by = (persona: string) => `${persona}@${accountDomain}`;
const productManager = by("product.manager");
const projectManager = by("project.manager");
const engineeringManager = by("engineering.manager");
const featureLead = by("feature.lead");
const director = by("engineering.director");
const operations = by("engineering.operations.manager");
const teamMember = by("team.member");

// What its author did to a message once it was posted: changed its words, or deleted it.
type Afterwards = { editedTo: string } | "deleted";

// A message's words, or words mentioning a persona, by email address, where they name them.
type Words = string | { mentions: string; words: (mention: string) => string };

interface SeededDiscussion {
  kind: DiscussedKind;
  id: string;
  // Each message's author, by email address, and words, oldest first, with any change after.
  messages: readonly (readonly [string, Words, Afterwards?])[];
  // Whether the Engineering Director reads it once it is posted.
  readByDirector?: true;
}

function seededDiscussions(
  organization: FictionalOrganization,
): SeededDiscussion[] {
  const platform = { name: "Platform" };
  // The fixtures have people still working and hires not yet filled. The last open hire is one the
  // seed's drafts leave alone.
  const person = present(
    organization.people.find(
      ({ endDate, isManager }) => endDate === null && !isManager,
    ),
    "person still working",
  );
  const hire = present(
    organization.hires
      .filter(
        ({ filledBy, meaning }) => filledBy === null && meaning === "open",
      )
      .at(-1),
    "open planned hire",
  );
  return [
    {
      kind: "feature",
      id: featureId("offline-sync"),
      messages: [
        [
          projectManager,
          "Field crews asked whether photos sync too. Out of scope for now?",
        ],
        [
          engineeringManager,
          {
            mentions: teamMember,
            words: (mention) =>
              `Out of scope. ${mention}, can sync hold a full day's changes without them?`,
          },
        ],
        [
          projectManager,
          {
            mentions: featureLead,
            words: (mention) =>
              `${mention}, conflict handling needs a decision before the release locks. Last change wins, or ask?`,
          },
        ],
        [
          engineeringManager,
          "**Ask.** Crews change the same work order offline more often than we thought:\n\n- two crews on one berth\n- a supervisor closing it from the office",
        ],
        [director, "Agreed. Raise the effort and draft it for approval."],
      ],
    },
    {
      kind: "feature",
      id: featureId("mobile-approvals"),
      messages: [
        [featureLead, "Mobile apps can take this from the second week."],
        [
          productManager,
          {
            mentions: director,
            words: (mention) =>
              `Thanks. ${mention}, the customer asked for it by spring.`,
          },
        ],
      ],
    },
    {
      kind: "project",
      id: projectId("crane-control"),
      messages: [
        [projectManager, "The harbour wants a demo before the summer peak."],
        [engineeringManager, "A demo in May works if the sync lands first."],
        [
          projectManager,
          "I'll set the milestone for early May.",
          { editedTo: "I'll set the milestone for mid-May." },
        ],
      ],
    },
    {
      kind: "customer",
      id: customerId("harbour"),
      messages: [
        [productManager, "Their IT team tests on a copy for two weeks first."],
        [projectManager, "Meant for another customer, sorry.", "deleted"],
        [projectManager, "Noted in the plan; releases go out on Tuesdays."],
      ],
    },
    {
      kind: "release",
      id: releaseId(platform, "harbor-2"),
      messages: [
        [director, "Is the scope settled for this release?"],
        [
          productManager,
          {
            mentions: director,
            words: (mention) =>
              `${mention}, settled, but for the reporting fix, which may move.`,
          },
        ],
      ],
    },
    {
      kind: "schedule",
      id: streamId(platform),
      messages: [
        [engineeringManager, "Should the halves pattern start next quarter?"],
        [director, "Yes, once this quarter's release ships."],
      ],
    },
    {
      kind: "person",
      id: person.id,
      messages: [
        [
          operations,
          {
            mentions: director,
            words: (mention) =>
              `${mention}, moving to the platform team next month, as agreed.`,
          },
        ],
        [director, "Confirmed. Their manager knows."],
      ],
      readByDirector: true,
    },
    {
      kind: "hire",
      id: hire.id,
      messages: [
        [director, "Interviews start once the role is approved."],
        [operations, "The posting goes up on Monday."],
      ],
    },
  ];
}

// The seeded discussions with each message's words as posted, the mentions naming their personas'
// accounts.
async function seededWords(
  database: Database,
  organization: FictionalOrganization,
) {
  const discussions = seededDiscussions(organization);
  const mentioned = discussions.flatMap(({ messages: posted }) =>
    posted.flatMap(([, words]) =>
      typeof words === "string" ? [] : [words.mentions],
    ),
  );
  const named = new Map(
    (
      await database
        .select({ id: users.id, email: users.email, name: users.name })
        .from(users)
        .where(inArray(users.email, mentioned))
    ).map((user) => [user.email, user]),
  );
  const wordsOf = (words: Words) => {
    if (typeof words === "string") return words;
    const persona = present(named.get(words.mentions), "persona mentioned");
    return words.words(mentionMarkdown(persona.id, persona.name));
  };
  return discussions.map((discussion) => ({
    ...discussion,
    messages: discussion.messages.map(
      ([email, words, afterwards]) =>
        [email, wordsOf(words), afterwards] as const,
    ),
  }));
}

// The seed's messages on a seeded record: written by a persona in the seed's words, as posted or as
// changed after, or deleted. Any other, such as one written by hand, isn't the seed's.
function seededOn(
  discussion: Awaited<ReturnType<typeof seededWords>>[number],
  personas: ReturnType<typeof personaIds>,
) {
  const bodies = discussion.messages.flatMap(([, body, afterwards]) =>
    afterwards === undefined || afterwards === "deleted"
      ? [body]
      : [body, afterwards.editedTo],
  );
  return and(
    eq(messages.subjectKind, discussion.kind),
    eq(messages.subjectId, discussion.id),
    inArray(messages.authorId, personas),
    or(inArray(messages.body, bodies), isNull(messages.body)),
  );
}

const personaIds = (database: Database) =>
  database
    .select({ id: users.id })
    .from(users)
    .where(
      inArray(
        users.email,
        personaAccounts.map(({ email }) => email),
      ),
    );

// Posts each seeded discussion whose messages aren't there yet. Returns whether it posted any.
export async function seedDiscussions(
  database: Database,
  organization: FictionalOrganization,
): Promise<boolean> {
  const data = createDataAccess(database);
  let posted = false;
  for (const discussion of await seededWords(database, organization)) {
    if (
      (await database.$count(
        messages,
        seededOn(discussion, personaIds(database)),
      )) > 0
    )
      continue;
    const subject = { kind: discussion.kind, id: discussion.id };
    let newest = "";
    for (const [email, body, afterwards] of discussion.messages) {
      const actor = await actorOf(database, email);
      const answer = await data.discussions.post(actor, subject, body);
      newest = present(answer.messages.at(-1), "message posted").id;
      if (afterwards === undefined) continue;
      await (afterwards === "deleted"
        ? data.discussions.remove(actor, newest)
        : data.discussions.edit(actor, newest, afterwards.editedTo));
    }
    if (discussion.readByDirector === true) {
      await data.discussions.markRead(
        await actorOf(database, director),
        subject,
        newest,
      );
    }
    posted = true;
  }
  return posted;
}

// Removes the seed's messages, with their mentions, and how far the personas had read, before
// their accounts are deactivated, leaving any other message. The change history keeps the words,
// as it keeps every change.
export async function unseedDiscussions(
  database: Database,
  organization: FictionalOrganization,
): Promise<void> {
  for (const discussion of await seededWords(database, organization)) {
    await database
      .delete(messages)
      .where(seededOn(discussion, personaIds(database)));
  }
  await database
    .delete(discussionReads)
    .where(inArray(discussionReads.userId, personaIds(database)));
}
