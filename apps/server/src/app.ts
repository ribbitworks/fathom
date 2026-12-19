// SPDX-License-Identifier: Apache-2.0

// Builds Fathom's HTTPS application: its security hooks, sign-in, the API routes and the built
// front end.

import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyError, type FastifyReply } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import type { Database } from "@fathom/db";
import {
  type AuthConfig,
  productionLimits,
  type RequestLimits,
  type TlsConfig,
} from "./config.ts";
import { createAuth } from "./data/auth.ts";
import { savedAtSameMoment } from "./data/changes.ts";
import { RequestError, statusName, wordedRefusal } from "./errors.ts";
import type { DataAccess } from "./data/index.ts";
import { type LogLevel, loggerOptions, type LogStream } from "./logging.ts";
import type { Actor } from "./access.ts";
import { createAccountAdministration } from "./data/accounts.ts";
import { createRoleAdministration } from "./data/role-administration.ts";
import { accountRoutes } from "./routes/accounts.ts";
import { roleRoutes } from "./routes/roles.ts";
import { authRoutes, readActor } from "./routes/auth.ts";
import { createSignInLimiter } from "./data/sign-in-limits.ts";
import { dataClassRoutes } from "./routes/data-classes.ts";
import { discussionRoutes } from "./routes/discussions.ts";
import { mentionRoutes } from "./routes/mentions.ts";
import { draftRoutes } from "./routes/drafts.ts";
import { fileRoutes } from "./routes/files.ts";
import { greetingRoutes } from "./routes/greeting.ts";
import { settingsRoutes } from "./routes/settings.ts";
import { allocationRoutes } from "./routes/allocations.ts";
import { planningSettingsRoutes } from "./routes/planning-settings.ts";
import { exportRoutes } from "./routes/exports.ts";
import { goRoutes } from "./routes/go.ts";
import { recordNameRoutes } from "./routes/record-names.ts";
import { historyRoutes } from "./routes/history.ts";
import { listRoutes } from "./routes/lists.ts";
import { peopleRoutes } from "./routes/people.ts";
import { hireRoutes } from "./routes/hires.ts";
import { projectRoutes } from "./routes/projects.ts";
import { tableColumnRoutes } from "./routes/table-columns.ts";
import { activityRoutes } from "./routes/activities.ts";
import { featureTeamRoutes } from "./routes/feature-teams.ts";
import { releaseRoutes } from "./routes/releases.ts";
import { undoRoutes } from "./routes/undo.ts";
import { privatePageRoutes } from "./routes/private-pages.ts";
import { viewRoutes } from "./routes/views.ts";
import { accountSettingsRoutes } from "./routes/account-settings.ts";
import { unpublishedRoutes } from "./routes/unpublished.ts";
import { pageFallback, webRoutes } from "./routes/web.ts";

const badRequest = 400;
const unauthorized = 401;
const forbidden = 403;
const notFound = 404;
const conflict = 409;
const internalServerError = 500;
// Fathom's proxy passes connections through without reading requests, so the server itself must end
// requests that never finish.
const requestTimeoutMilliseconds = 30_000;
// Requests that Fastify cannot route, such as malformed URLs, are answered before any hook runs, so
// they get these headers instead of helmet's, and are not rate limited; answering them takes less
// work than counting them. Their responses carry no content to allow, so the policy allows nothing.
const unroutableRequestHeaders = {
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
};

// Requests with these methods only read, so they need no check of where they come from.
const readOnlyMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export interface AppOptions {
  data: DataAccess;
  // The database sign-in keeps its accounts and sessions in, and its settings, including the origin
  // users reach Fathom at, the only one allowed to send requests that change data.
  database: Database;
  auth: AuthConfig;
  tls: TlsConfig;
  // Tests pass their own stream to read the logs.
  logStream: LogStream;
  logLevel?: LogLevel | undefined;
  // The folder holding the built front end; without it, only the API is served.
  webRoot?: string | undefined;
  limits?: RequestLimits;
}

function createFastify(options: AppOptions) {
  try {
    return Fastify({
      https: { cert: options.tls.cert, key: options.tls.key },
      requestTimeout: requestTimeoutMilliseconds,
      logger: loggerOptions(options.logStream, options.logLevel),
      // A plain answer, like other bad requests, without echoing the URL.
      frameworkErrors: (_error, _request, reply: FastifyReply) => {
        void reply
          .headers(unroutableRequestHeaders)
          .status(badRequest)
          .send({ error: "Bad Request" });
      },
    }).withTypeProvider<ZodTypeProvider>();
  } catch (error) {
    throw new Error(
      "The HTTPS certificate or private key is not valid; check FATHOM_TLS_CERT_FILE and FATHOM_TLS_KEY_FILE",
      { cause: error },
    );
  }
}

export async function buildApp(options: AppOptions) {
  const app = createFastify(options);
  const limits = options.limits ?? productionLimits;
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Scripts, styles, and fonts come only from Fathom itself, which has no internet access. Inline
  // styles are allowed too, since many UI components set them; inline scripts never are.
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        "style-src": ["'self'", "'unsafe-inline'"],
        "font-src": ["'self'"],
      },
    },
  });
  // Every routable request is counted before anything else is done with it, including unknown paths
  // and requests whose body cannot be read.
  await app.register(rateLimit, {
    global: false,
    max: limits.requestsPerMinute,
    timeWindow: "1 minute",
  });
  app.addHook("onRequest", app.rateLimit());
  // Browsers name the page a request comes from, so a request that changes data from any other
  // site's page is refused, which stops cross-site request forgery.
  app.addHook("onRequest", (request, reply, done) => {
    if (
      readOnlyMethods.has(request.method) ||
      request.headers.origin === options.auth.publicUrl
    ) {
      done();
      return;
    }
    request.log.warn(
      { origin: request.headers.origin },
      "Refused a change from an address other than FATHOM_PUBLIC_URL",
    );
    void reply
      .status(forbidden)
      .send(wordedRefusal(`Open Fathom at ${options.auth.publicUrl}.`));
  });

  // A refusal worded for users keeps its words; any other is named by its status alone, and a server
  // error is logged, so neither schema nor internal text ever reaches the browser.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (savedAtSameMoment(error)) {
      return reply
        .status(conflict)
        .send(
          wordedRefusal(
            "Someone else saved a change at the same moment. Try again.",
          ),
        );
    }
    const statusCode = error.statusCode ?? internalServerError;
    if (statusCode >= internalServerError) {
      request.log.error({ err: error }, "Request failed");
      return reply
        .status(internalServerError)
        .send({ error: "Internal Server Error" });
    }
    // Only a refusal of Fathom's own has words for users, says which field it is about, or answers
    // more. Any other, such as a schema's, is named by its status alone.
    if (!(error instanceof RequestError))
      return reply.status(statusCode).send({ error: statusName(statusCode) });
    const { field, details, message, worded } = error;
    return reply.status(statusCode).send({
      ...details,
      ...(worded ? wordedRefusal(message) : { error: message }),
      ...(field === undefined ? {} : { field }),
    });
  });
  const page =
    options.webRoot === undefined ? undefined : pageFallback(options.webRoot);
  app.setNotFoundHandler(
    (request, reply) =>
      page?.(request, reply) ??
      reply.status(notFound).send({ error: "Not Found" }),
  );

  app.decorateRequest("actor", null as unknown as Actor);
  app.decorateRequest("sessionId", "");

  // Better Auth reports only warnings and errors, each logged with its own level alongside.
  const auth = createAuth(options.database, options.auth, {
    log: (level, message) => {
      app.log.warn({ authLevel: level }, message);
    },
  });
  // Every API request needs a signed-in user, apart from signing in and asking who is signed in.
  // Checked before the request is read, so a signed-out client learns nothing from validation. A
  // user still signing in with a password Fathom generated may do nothing else until they change
  // it, which, like reading the session and signing out, is one of the open requests.
  app.addHook("onRequest", async (request, reply) => {
    const route = request.routeOptions.url ?? "";
    const open =
      !route.startsWith("/api/") ||
      route.startsWith("/api/auth/") ||
      route === "/api/session";
    if (open) return undefined;
    const actor = await readActor(auth, options.data, request, reply);
    if (actor === null) {
      return reply.status(unauthorized).send({ error: "Unauthorized" });
    }
    if (actor.mustChangePassword) {
      return reply
        .status(forbidden)
        .send(wordedRefusal("The password must be changed before continuing."));
    }
    request.actor = actor;
    request.sessionId = actor.sessionId;
    return undefined;
  });
  await app.register(
    authRoutes(
      auth,
      options.data,
      options.auth.publicUrl,
      createSignInLimiter(
        options.database,
        limits.wrongSignInsPerMinute,
        app.log,
      ),
    ),
  );
  await app.register(
    accountRoutes(createAccountAdministration(options.database, auth)),
  );
  await app.register(roleRoutes(createRoleAdministration(options.database)));
  await app.register(historyRoutes(options.data));
  await app.register(goRoutes(options.data));
  await app.register(recordNameRoutes(options.data));
  await app.register(exportRoutes(options.data));
  await app.register(listRoutes(options.data.lists));
  await app.register(draftRoutes(options.data.drafts));
  await app.register(peopleRoutes(options.data.people));
  await app.register(viewRoutes(options.data.views));
  await app.register(accountSettingsRoutes(options.data.accountSettings));
  await app.register(privatePageRoutes(options.data.privatePages));
  await app.register(fileRoutes(options.data.files));
  await app.register(discussionRoutes(options.data.discussions));
  await app.register(mentionRoutes(options.data.mentions));
  await app.register(hireRoutes(options.data.hires));
  await app.register(featureTeamRoutes(options.data.featureTeams));
  await app.register(
    releaseRoutes(
      options.data.releases,
      options.data.records,
      options.data.projects,
    ),
  );
  await app.register(projectRoutes(options.data.projects));
  await app.register(
    tableColumnRoutes("releases", options.data.releaseColumns),
  );
  await app.register(
    tableColumnRoutes("schedules", options.data.scheduleColumns),
  );
  await app.register(
    tableColumnRoutes("customers", options.data.customerColumns),
  );
  await app.register(
    tableColumnRoutes("projects", options.data.projectColumns),
  );
  await app.register(
    tableColumnRoutes("milestones", options.data.milestoneColumns),
  );
  await app.register(
    tableColumnRoutes("proposals", options.data.proposalColumns),
  );
  await app.register(
    tableColumnRoutes("features", options.data.featureColumns),
  );
  await app.register(
    activityRoutes(options.data.activities, options.data.projects),
  );
  await app.register(
    tableColumnRoutes("activities", options.data.activityColumns),
  );
  await app.register(undoRoutes(options.data));
  await app.register(unpublishedRoutes(options.data.unpublished));
  await app.register(greetingRoutes(options.data));
  await app.register(settingsRoutes(options.data));
  await app.register(dataClassRoutes(options.data));
  await app.register(planningSettingsRoutes(options.data));
  await app.register(allocationRoutes(options.data));
  if (options.webRoot !== undefined) {
    await app.register(webRoutes(options.webRoot));
  }
  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;

declare module "fastify" {
  interface FastifyRequest {
    // Who is making the request, and the session they make it in. Set for every route that requires
    // sign-in, before its handler.
    actor: Actor;
    sessionId: string;
  }
}
