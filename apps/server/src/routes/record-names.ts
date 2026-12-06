// SPDX-License-Identifier: Apache-2.0

// Naming the records keys name, all those on a page at once, for its notes and messages. Any
// signed-in reader may ask; the data access layer names only the records the reader is shown.

import { namedRecordsRequestSchema, namedRecordsSchema } from "@fathom/shared";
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
    done();
  };
}
