// SPDX-License-Identifier: Apache-2.0

// Checks the production Compose file's settings: the example lists each it reads, a server runs a
// release's published images, the log limits can be changed, the application runs behind the proxy
// with no development settings, and the networks keep the database apart. 'pnpm test:containers' tests the running containers.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { devNull } from "node:os";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const names = (text, pattern) =>
  new Set([...text.matchAll(pattern)].map((match) => match[1]));

// The production Compose file as Compose reads it with these settings alone, neither the shell's
// nor a deploy/.env file's.
const configWith = (settings = {}) =>
  JSON.parse(
    execFileSync(
      "docker",
      [
        "compose",
        "--file",
        fileURLToPath(new URL("../deploy/compose.yaml", import.meta.url)),
        "--env-file",
        devNull,
        "config",
        "--format",
        "json",
      ],
      {
        encoding: "utf8",
        env: {
          ...Object.fromEntries(
            Object.entries(process.env).filter(
              ([name]) => !name.startsWith("FATHOM_"),
            ),
          ),
          ...settings,
        },
      },
    ),
  );

const { services, networks } = configWith();
const imagesOf = (config) =>
  Object.fromEntries(
    Object.entries(config.services).map(([name, service]) => [
      name,
      service.image,
    ]),
  );

const servicesWhere = (predicate) =>
  Object.entries(services)
    .filter(([, service]) => predicate(service))
    .map(([name]) => name)
    .sort();

describe("Compose settings", () => {
  it("lists every setting the production Compose file reads, and no others", () => {
    const readByCompose = names(
      read("deploy/compose.yaml"),
      /\$\{(FATHOM_[A-Z_]+)/g,
    );
    const listed = names(
      read("deploy/compose.env.example"),
      /^(FATHOM_[A-Z_]+)=/gm,
    );
    assert.ok(readByCompose.size > 0);
    assert.deepEqual(listed, readByCompose);
  });

  it("runs linux/amd64 images unless told otherwise", () => {
    const platformsWith = (platform) => [
      ...new Set(
        Object.values(configWith({ FATHOM_PLATFORM: platform }).services).map(
          (service) => service.platform,
        ),
      ),
    ];
    assert.deepEqual(platformsWith(""), ["linux/amd64"]);
    assert.deepEqual(platformsWith("linux/arm64"), ["linux/arm64"]);
  });

  it("builds the images the security report scans for linux/amd64, whatever the shell has", () => {
    const platform = execFileSync(
      "bash",
      [
        "-c",
        'source scripts/lib.sh && docker() { printf "%s" "$FATHOM_PLATFORM"; } && compose_for_scan config',
      ],
      {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        encoding: "utf8",
        env: { ...process.env, FATHOM_PLATFORM: "linux/arm64" },
      },
    );
    assert.equal(platform, "linux/amd64");
  });

  it("runs a release's published images, by its registry and version", () => {
    assert.deepEqual(
      imagesOf(
        configWith({
          FATHOM_REGISTRY: "registry.example.test/team",
          FATHOM_IMAGE_TAG: "0.2.0",
        }),
      ),
      {
        app: "registry.example.test/team/fathom-app:0.2.0",
        migrate: "registry.example.test/team/fathom-app:0.2.0",
        postgres: "registry.example.test/team/fathom-postgres:0.2.0",
        proxy: "registry.example.test/team/fathom-proxy:0.2.0",
      },
    );
  });

  it("names the images built on this machine without a registry", () => {
    assert.deepEqual(imagesOf(configWith()), {
      app: "fathom-app:latest",
      migrate: "fathom-app:latest",
      postgres: "fathom-postgres:latest",
      proxy: "fathom-proxy:latest",
    });
  });

  it("caps each service's logs at 5 files of 20m unless told otherwise", () => {
    const logOptionsWith = (settings) => [
      ...new Set(
        Object.values(configWith(settings).services).map((service) =>
          JSON.stringify(service.logging.options),
        ),
      ),
    ];
    assert.deepEqual(logOptionsWith({}), [
      JSON.stringify({ "max-file": "5", "max-size": "20m" }),
    ]);
    assert.deepEqual(
      logOptionsWith({ FATHOM_LOG_MAX_SIZE: "5m", FATHOM_LOG_MAX_FILES: "3" }),
      [JSON.stringify({ "max-file": "3", "max-size": "5m" })],
    );
  });

  it("passes the server's log level through, info unless told otherwise", () => {
    assert.equal(services.app.environment.FATHOM_LOG_LEVEL, "info");
    assert.equal(
      configWith({ FATHOM_LOG_LEVEL: "warn" }).services.app.environment
        .FATHOM_LOG_LEVEL,
      "warn",
    );
  });

  // The server refuses the development limits behind the proxy or serving the built front end.
  it("runs the application behind the proxy, serving the built front end, with no development settings", () => {
    const { environment } = services.app;
    assert.equal(environment.FATHOM_PROXY_HOST, "proxy");
    assert.equal(environment.FATHOM_WEB_ROOT, "/app/web");
    assert.deepEqual(
      Object.keys(environment).filter((name) => name.startsWith("FATHOM_DEV_")),
      [],
    );
  });

  it("publishes only the proxy's port", () => {
    assert.deepEqual(
      servicesWhere((service) => (service.ports ?? []).length > 0),
      ["proxy"],
    );
  });

  it("leaves only the proxy on a network with a route out", () => {
    const internal = new Map(
      Object.entries(networks).map(([name, network]) => [
        name,
        network.internal === true,
      ]),
    );
    assert.deepEqual(
      servicesWhere((service) =>
        Object.keys(service.networks ?? {}).some(
          (network) => !internal.get(network),
        ),
      ),
      ["proxy"],
    );
  });

  it("shares the database's network only with the application and the migration run", () => {
    const network = Object.keys(services.postgres.networks);
    assert.equal(network.length, 1);
    assert.deepEqual(
      servicesWhere((service) =>
        Object.keys(service.networks ?? {}).includes(network[0]),
      ),
      ["app", "migrate", "postgres"],
    );
  });
});
