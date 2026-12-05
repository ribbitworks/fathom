// SPDX-License-Identifier: Apache-2.0

// Uploading a file to a Files column, its bytes as the body and its name in a header, kept out of the
// request log, and downloading a file a record shows, always as an attachment. Each user's uploads and
// downloads under way are counted here, up to the limit, as Fathom runs as one process. The data
// access layer checks the actor's permissions.

import { fileLimits, type FileType } from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { Readable } from "node:stream";
import { z } from "zod";
import type { Actor } from "../access.ts";
import { isShownKind } from "../data/shown-records.ts";
import { ConflictError, NotFoundError } from "../errors.ts";
import { type FileAccess, noFile } from "../data/file-transfers.ts";

// Each part of an address is a UUID or a kind's word, so anything longer is refused unread.
const longestPart = 40;
const part = z.string().max(longestPart);
const uploadParams = z.object({ columnId: part });
const downloadParams = z.object({
  kind: part,
  recordId: part,
  columnId: part,
  fileId: part,
});

const imageTypes: readonly FileType[] = ["png", "jpeg", "gif", "webp"];

// A name in a header: plain letters for older readers, and the whole name encoded, so nothing in it,
// such as a quote or a line break, can end the header.
const disposition = (name: string) => {
  const plain = name.replace(/[^\x20-\x7e]|["\\]/gu, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/gu,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`;
};

const declaredSize = (header: string | undefined) => {
  if (header === undefined || !/^\d+$/u.test(header)) return undefined;
  return Number(header);
};

// A download is followed only from Fathom's own page, or typed in, so another site can't make a
// reader open a file, adding to the access history in their name. A browser too old to say is let
// through, as its request still needs the session.
const sameSite = (site: string | undefined) =>
  site === undefined || site === "same-origin" || site === "none";

// Node joins a custom header sent twice into one string, so it is never a list.
const header = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

export const tooManyAtOnce = "Too many files at once. Try again soon";

export function fileRoutes(files: FileAccess): FastifyPluginCallbackZod {
  const underWay = new Map<string, number>();

  // Counts a transfer as under way for its user, refused past the limit, and gives back what ends
  // it, which counts once however often it is called.
  const begin = (actor: Actor) => {
    const userId = actor.user.id;
    const held = underWay.get(userId) ?? 0;
    if (held >= fileLimits.atOnce) {
      throw new ConflictError(tooManyAtOnce);
    }
    underWay.set(userId, held + 1);
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      // Its user's count holds this transfer until now.
      const left = Number(underWay.get(userId)) - 1;
      if (left === 0) underWay.delete(userId);
      else underWay.set(userId, left);
    };
  };

  return (app, _options, done) => {
    // Only these routes take a raw body, which is read as it arrives, never held whole.
    app.addContentTypeParser(
      "application/octet-stream",
      (_request, payload, parsed) => {
        parsed(null, payload);
      },
    );

    app.post(
      "/api/files/:columnId",
      { schema: { params: uploadParams } },
      async (request, reply) => {
        const end = begin(request.actor);
        try {
          const file = await files.upload(
            request.actor,
            request.params.columnId,
            {
              name: header(request.headers["x-file-name"]),
              size: declaredSize(request.headers["content-length"]),
              body: request.body instanceof Readable ? request.body : undefined,
            },
          );
          return await reply.status(201).send(file);
        } finally {
          end();
        }
      },
    );

    app.get(
      "/api/files/:kind/:recordId/:columnId/:fileId",
      { schema: { params: downloadParams }, exposeHeadRoute: false },
      async (request, reply) => {
        const { kind, recordId, columnId, fileId } = request.params;
        const site = header(request.headers["sec-fetch-site"]);
        if (!isShownKind(kind) || !sameSite(site)) {
          throw new NotFoundError(noFile);
        }
        const end = begin(request.actor);
        // Before the read, as a reader who leaves while it runs ends the transfer then.
        reply.raw.once("close", end);
        try {
          const { file, bytes } = await files.open(
            request.actor,
            kind,
            recordId,
            columnId,
            fileId,
          );
          return await reply
            .headers({
              "content-type": imageTypes.includes(file.type)
                ? `image/${file.type}`
                : "application/octet-stream",
              "content-length": String(file.size),
              "content-disposition": disposition(file.name),
              "x-content-type-options": "nosniff",
              "cache-control": "private, no-store",
              "content-security-policy": "default-src 'none'; sandbox",
            })
            .send(Readable.from(bytes));
        } catch (error) {
          end();
          throw error;
        }
      },
    );
    done();
  };
}
