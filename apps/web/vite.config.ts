// SPDX-License-Identifier: Apache-2.0

// Vite and Vitest settings for the front end. In development mode, Vite serves the page over HTTPS
// with the development certificate and forwards API requests to the server, so the browser sees one
// origin. Tests run in a simulated browser and require full test coverage.

import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import type { SecureServerOptions } from "node:http2";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { z } from "zod";

const environment = process.env;
const folder = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// 'pnpm dev' sets the certificate and the server's port; tests and builds do not need them. WebKit
// drops a connection offering Node's unlimited HTTP/2 streams once a second context opens.
function https() {
  const certFile = environment.FATHOM_TLS_CERT_FILE;
  const keyFile = environment.FATHOM_TLS_KEY_FILE;
  if (certFile === undefined || keyFile === undefined) return {};
  // The paths come from the development scripts, not from users of the application.
  return {
    https: {
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      cert: readFileSync(certFile),
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      key: readFileSync(keyFile),
      settings: { maxConcurrentStreams: 100 },
    } satisfies SecureServerOptions,
  };
}

// 'pnpm dev' names the copy of the repository and the branch it runs from, for the page to show;
// tests and builds have neither.
function devLabel() {
  const clone = environment.FATHOM_DEV_CLONE;
  const branch = environment.FATHOM_DEV_BRANCH;
  return clone === undefined || branch === undefined ? null : { clone, branch };
}

// The release, commit and commit date that scripts/lib.sh reads from git, for Help's About box.
// Builds without the scripts have none, and tests never do, whatever the shell running them holds.
function build() {
  if (environment.VITEST !== undefined)
    return { version: "", commit: "", date: "" };
  return {
    version: environment.FATHOM_VERSION ?? "",
    commit: environment.FATHOM_COMMIT ?? "",
    date: environment.FATHOM_COMMIT_DATE ?? "",
  };
}

// pdf.js finds its image decoders by their own names in one folder, so they keep their names, in a
// folder named for pdf.js's version, as browsers keep what the build's folder holds for a year.
const pdfjsVersion = z.object({ version: z.string() }).parse(
  JSON.parse(
    // A fixed path within the front end's own installed packages.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    readFileSync(folder("node_modules/pdfjs-dist/package.json"), "utf8"),
  ),
).version;
const imageDecoder = /_nowasm_fallback\.js$/u;
const assetName = ({ names }: { names: readonly string[] }) =>
  names.some((name) => imageDecoder.test(name))
    ? `assets/pdfjs-${pdfjsVersion}/[name][extname]`
    : "assets/[name]-[hash][extname]";

// Dates, names, and counts are shown in the computer's language, so tests fix one. Each test process reads it
// as it starts, so it is set here, before Vitest starts them.
if (environment.VITEST !== undefined) environment.LC_ALL = "en_US.UTF-8";

export default defineConfig({
  plugins: [react()],
  // Under Vitest, a Vite server a test starts has other settings than 'pnpm dev', so sharing the
  // folder would replace, then remove, the packages 'pnpm dev' prepared.
  cacheDir:
    environment.VITEST === undefined
      ? "node_modules/.vite"
      : "node_modules/.vite-tests",
  // Loaded only on demand, so bundled at start: found later, Vite reloads every page mid-load. The
  // password checker's packages are the shared package's, so they are found through it.
  optimizeDeps: {
    include: [
      "pdfjs-dist",
      "@fathom/shared > @zxcvbn-ts/core",
      "@fathom/shared > @zxcvbn-ts/language-common",
      "@fathom/shared > @zxcvbn-ts/language-en",
    ],
  },
  define: {
    FATHOM_DEV_LABEL: JSON.stringify(devLabel()),
    FATHOM_BUILD: JSON.stringify(build()),
  },
  server: {
    ...https(),
    port: Number(environment.FATHOM_DEV_PORT ?? "8443"),
    strictPort: true,
    open: environment.FATHOM_DEV_OPEN !== "false",
    // Vite would otherwise serve any file in the workspace, including the private .dev/ and private/
    // folders, so it may serve only the front end, the shared package, the Help pages the front end
    // builds in, and installed packages.
    fs: {
      strict: true,
      allow: [
        folder("."),
        folder("../../packages/shared"),
        folder("../../docs/help"),
        folder("../../node_modules"),
      ],
    },
    proxy: {
      // The server's certificate is checked; 'pnpm dev' trusts mkcert's certificate authority.
      "/api": {
        target: `https://127.0.0.1:${environment.FATHOM_PORT ?? "8444"}`,
        secure: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // One bundle, fetched once over an organization's own network and then cached, suits an
    // internal tool better than splitting it; Mantine and the router make it larger than Vite's
    // default limit.
    chunkSizeWarningLimit: 1000,
    rolldownOptions: { output: { assetFileNames: assetName } },
  },
  test: {
    // Each package keeps its own cache of compiled modules, as packages' tests start at once and
    // would otherwise race to write the one cache at the repository's root.
    fsModuleCachePath: "node_modules/.vitest-cache",
    environment: "jsdom",
    // Dates and times are shown in the computer's time zone, so tests fix one.
    env: { TZ: "UTC" },
    setupFiles: ["src/test-setup.ts"],
    // Each test may take up to 20 seconds, twice the longest wait for the page in test-setup.ts, so a
    // busy computer slows the tests without failing them.
    testTimeout: 20_000,
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      // main.tsx only starts the page in the browser, and the test-* helpers and the tests' shared
      // fictional data only serve the tests; the parts main.tsx puts together are tested.
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/main.tsx",
        "src/test-*.{ts,tsx}",
        "src/people-note-fixtures.ts",
      ],
      thresholds: {
        branches: 100,
        functions: 100,
        lines: 100,
        statements: 100,
      },
    },
  },
});
