// SPDX-License-Identifier: Apache-2.0

// Naming the records keys name, all those on a page at once, for its notes and messages, and listing
// the records to link with #. Any signed-in reader may ask; the data access layer names and lists
// only the records the reader is shown.

import {
  recordsToLinkSchema,
  namedRecordsRequestSchema,
  namedRecordsSchema,
} from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import type { DataAccess } from "../data/index.ts";

export function recordNameRoutes(data: DataAccess): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.post(
      "/api/records/named",
      {
        schema: {
          body: namedRecordsRequestSchema,
          response: { 200: namedRecordsSchema },
        },
      },
      async (request) => ({
        records: await data.nameRecords(request.actor, request.body.keys),
      }),
    );
    app.get(
      "/api/records/to-link",
      { schema: { response: { 200: recordsToLinkSchema } } },
      async (request) => ({
        records: await data.recordsToLink(request.actor),
      }),
    );
    done();
  };
}
