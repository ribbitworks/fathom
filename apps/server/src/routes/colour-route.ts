// SPDX-License-Identifier: Apache-2.0

// The route setting a record's colour, which no draft changes, so it is saved at once and answers
// with nothing. The data access layer checks the actor's permissions.

import { colourChangeSchema, type PaletteColour } from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Actor } from "../access.ts";

type App = Parameters<FastifyPluginCallbackZod>[0];

const noContent = 204;
const idParams = z.object({ id: z.uuid() });

// Sets the colour of the record at the path given with its id, such as /api/features.
export function colourRoute(
  app: App,
  path: string,
  setColour: (
    actor: Actor,
    id: string,
    colour: PaletteColour | null,
  ) => Promise<void>,
): void {
  app.put(
    `${path}/:id/colour`,
    { schema: { params: idParams, body: colourChangeSchema } },
    async (request, reply) => {
      await setColour(request.actor, request.params.id, request.body.colour);
      return reply.status(noContent).send();
    },
  );
}
