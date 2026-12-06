// SPDX-License-Identifier: Apache-2.0

// The settings the signed-in account keeps for itself, such as the sidebar's folded sections.

import {
  accountSettingsChangeSchema,
  accountSettingsSchema,
} from "@fathom/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import type { AccountSettingsAccess } from "../data/index.ts";

export function accountSettingsRoutes(
  settings: AccountSettingsAccess,
): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get(
      "/api/account-settings",
      { schema: { response: { 200: accountSettingsSchema } } },
      async (request) => settings.read(request.actor),
    );

    app.patch(
      "/api/account-settings",
      {
        schema: {
          body: accountSettingsChangeSchema,
          response: { 200: accountSettingsSchema },
        },
      },
      async (request) => settings.change(request.actor, request.body),
    );

    done();
  };
}
