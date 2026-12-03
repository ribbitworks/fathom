// SPDX-License-Identifier: Apache-2.0

// Answers a change already saved with what a page then reads, such as the rows it touched.

import type { FastifyRequest } from "fastify";
import type { Actor } from "../access.ts";
import type { ChangeSetId } from "../data/changes.ts";

// Left without what can't be read, since the change is saved all the same; the page then reads its
// data again.
export async function answerWith<Read extends object>(
  { log }: Pick<FastifyRequest, "log">,
  changeSetId: ChangeSetId,
  read: () => Promise<Read>,
): Promise<{ changeSetId: ChangeSetId } & Partial<Read>> {
  try {
    return { ...(await read()), changeSetId };
  } catch (error) {
    log.error({ err: error }, "Data not read after a change");
    return { changeSetId } as { changeSetId: ChangeSetId } & Partial<Read>;
  }
}

// Answers a save with the rows it touched, as the access given reads them.
export const rowsAnswers =
  <Row extends object>({
    savedRows,
  }: {
    savedRows: (
      actor: Actor,
      changeSetId: ChangeSetId,
      saved: readonly string[],
    ) => Promise<Row>;
  }) =>
  (
    request: FastifyRequest,
    changeSetId: ChangeSetId,
    saved: readonly string[],
  ) =>
    answerWith(request, changeSetId, () =>
      savedRows(request.actor, changeSetId, saved),
    );
