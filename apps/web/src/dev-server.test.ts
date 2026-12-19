// SPDX-License-Identifier: Apache-2.0

// Tests for Vite's development server: it serves the front end's own files, and refuses files
// elsewhere in the repository, such as the development secrets in .dev/ and the private/ folder.

// @vitest-environment node

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer, resolveConfig, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const webFolder = join(import.meta.dirname, "..");
const repositoryRoot = join(webFolder, "..", "..");
let server: ViteDevServer;
let url: string;
// A fictional file outside the front end, in the repository's git-ignored .tmp/ folder.
let outsideFolder: string;
let outsideFile: string;

beforeAll(async () => {
  mkdirSync(join(repositoryRoot, ".tmp"), { recursive: true });
  outsideFolder = mkdtempSync(join(repositoryRoot, ".tmp", "dev-server-"));
  outsideFile = join(outsideFolder, "outside.txt");
  writeFileSync(outsideFile, "fictional-outside-marker");
  // A free port, without opening the browser. Bound to one address, since localhost can resolve to
  // ::1 and 127.0.0.1, and fetch gives up on the first after 250 milliseconds when the machine is
  // busy, then finds nothing listening on the second.
  server = await createServer({
    root: webFolder,
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0, open: false },
  });
  await server.listen();
  url = String(server.resolvedUrls?.local[0]);
});

afterAll(async () => {
  await server.close();
  rmSync(outsideFolder, { recursive: true, force: true });
});

describe("development server", () => {
  it("keeps its prepared packages apart from those 'pnpm dev' prepared", () => {
    expect(server.config.cacheDir).toBe(
      join(webFolder, "node_modules", ".vite-tests"),
    );
  });

  it("serves the front end's own files", async () => {
    expect((await fetch(`${url}src/app.tsx`)).status).toBe(200);
  });

  it("refuses files elsewhere in the repository", async () => {
    for (const file of [join(repositoryRoot, "package.json"), outsideFile]) {
      const response = await fetch(`${url}@fs${file}`);
      expect(response.status).toBe(403);
      expect(await response.text()).not.toContain("fictional-outside-marker");
    }
  });
});

describe("development server over HTTPS", () => {
  it("offers at most 100 streams at once, so WebKit keeps a second browser context's connection", async () => {
    // Given the certificate 'pnpm dev' names, read only when a server starts
    const certificate = join(outsideFolder, "certificate.pem");
    writeFileSync(certificate, "fictional");
    vi.stubEnv("FATHOM_TLS_CERT_FILE", certificate);
    vi.stubEnv("FATHOM_TLS_KEY_FILE", certificate);
    // When Vite reads the settings
    const config = await resolveConfig({ root: webFolder }, "serve").finally(
      () => vi.unstubAllEnvs(),
    );
    // Then its HTTP/2 server is held to 100 streams
    expect(config.server.https).toMatchObject({
      settings: { maxConcurrentStreams: 100 },
    });
  });
});
