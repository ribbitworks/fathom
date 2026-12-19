// SPDX-License-Identifier: Apache-2.0

// Runs installations of Fathom for the container tests, as deploy/compose.yaml runs them, with
// throwaway secrets and a throwaway certificate in a folder of their own.

import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { request } from "node:https";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cloneName } from "../../packages/test-utils/src/clone.ts";

export const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));

// The release, commit and commit date, and the platform, read through scripts/lib.sh as the scripts
// read them, so these images are the same as those 'pnpm stack:up' builds and share their tag.
const [version, commit, commitDate, platform] = execFileSync(
  "bash",
  [
    "-c",
    'source scripts/lib.sh && printf "%s\\n" "$FATHOM_VERSION" "$FATHOM_COMMIT" "$FATHOM_COMMIT_DATE" "$(own_platform)"',
  ],
  { cwd: repositoryRoot, encoding: "utf8" },
).split("\n");

export const built = { version, commit, commitDate };

// Where releases' images are published, and the processor they're built for, as a server runs them.
export const releaseImages = {
  registry: process.env.FATHOM_REGISTRY ?? "ghcr.io/ribbitworks",
  platform: "linux/amd64",
};

// Whether a release's images are published, each found in the registry without pulling it.
export function releaseImagesPublished(
  version,
  registry = releaseImages.registry,
) {
  return ["fathom-app", "fathom-postgres", "fathom-proxy"].every((image) => {
    try {
      execFileSync(
        "docker",
        ["manifest", "inspect", `${registry}/${image}:${version}`],
        { stdio: "ignore" },
      );
      return true;
    } catch {
      return false;
    }
  });
}

// Built here, so named without a registry, never as a published release's.
export const builtImages = {
  composeFile: join(repositoryRoot, "deploy/compose.yaml"),
  registry: "",
  tag: process.env.FATHOM_IMAGE_TAG ?? cloneName("latest", repositoryRoot),
  platform,
};

// The secrets an installation needs, each random.
export function writeSecrets(secrets) {
  mkdirSync(secrets);
  for (const name of [
    "postgres_superuser_password",
    "fathom_migrator_password",
    "fathom_app_password",
    "fathom_auth_secret",
  ]) {
    writeFileSync(join(secrets, name), randomBytes(24).toString("base64url"));
  }
}

export function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port: found } = probe.address();
      probe.close(() => resolve(found));
    });
  });
}

// A folder for one test file's installations, with their secrets and certificate, and a free port.
export async function prepareFolder(name) {
  // Inside the repository's git-ignored .tmp/ folder, which every container runtime can share.
  mkdirSync(join(repositoryRoot, ".tmp"), { recursive: true });
  const folder = mkdtempSync(join(repositoryRoot, ".tmp", `${name}-`));
  writeSecrets(join(folder, "secrets"));
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=DNS:localhost,IP:127.0.0.1",
      "-keyout",
      join(folder, "key.pem"),
      "-out",
      join(folder, "cert.pem"),
    ],
    { stdio: "ignore" },
  );
  // The containers' users must be able to read the secrets, which never leave this folder.
  chmodSync(folder, 0o755);
  for (const file of ["key.pem", "cert.pem"])
    chmodSync(join(folder, file), 0o644);
  return {
    folder,
    certificate: readFileSync(join(folder, "cert.pem"), "utf8"),
    port: await freePort(),
  };
}

// An installation: a Compose project, its secrets and its images, in a prepared folder.
export function installation(
  { folder, port },
  project,
  {
    secrets = join(folder, "secrets"),
    images = builtImages,
    extraFiles = [],
  } = {},
) {
  return { folder, port, project, secrets, images, extraFiles };
}

// Settings for both Compose and deploy/backup.sh, which runs Compose itself.
export function composeEnvironment({ folder, port, project, secrets, images }) {
  return {
    ...process.env,
    COMPOSE_PROJECT_NAME: project,
    FATHOM_SECRETS_DIR: secrets,
    FATHOM_TLS_CERT: join(folder, "cert.pem"),
    FATHOM_TLS_KEY: join(folder, "key.pem"),
    FATHOM_HTTPS_PORT: String(port),
    FATHOM_PUBLIC_URL: `https://localhost:${String(port)}`,
    FATHOM_REGISTRY: images.registry,
    FATHOM_IMAGE_TAG: images.tag,
    FATHOM_SECURITY_FIXES_DATE:
      process.env.FATHOM_SECURITY_FIXES_DATE ??
      new Date().toISOString().slice(0, 10),
    FATHOM_VERSION: version,
    FATHOM_COMMIT: commit,
    FATHOM_COMMIT_DATE: commitDate,
    FATHOM_PLATFORM: images.platform,
  };
}

// A whole database's dump, or a schema's, held at once.
export const largestOutput = 256 * 1024 * 1024;

export function compose(target, ...args) {
  return execFileSync(
    "docker",
    [
      "compose",
      "--project-name",
      target.project,
      "--file",
      target.images.composeFile,
      ...target.extraFiles.flatMap((file) => ["--file", file]),
      ...args,
    ],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: composeEnvironment(target),
      maxBuffer: largestOutput,
    },
  );
}

// Runs a PostgreSQL command in the database container as the given role, whose password is one of
// its secrets.
export function asDatabaseRole(target, role, command, ...args) {
  const passwordFile =
    role === "postgres" ? "postgres_superuser_password" : `${role}_password`;
  return compose(
    target,
    "exec",
    "-T",
    "postgres",
    "sh",
    "-c",
    `PGPASSWORD="$(cat /run/secrets/${passwordFile})" "$@"`,
    "sh",
    command,
    "--username",
    role,
    "--dbname",
    "fathom",
    ...args,
  );
}

// Runs SQL in the database container as the given role.
export function sql(target, statements, role = "fathom_migrator") {
  return asDatabaseRole(
    target,
    role,
    "psql",
    "--no-psqlrc",
    "--quiet",
    "--tuples-only",
    "--no-align",
    "--set",
    "ON_ERROR_STOP=1",
    "--command",
    statements,
  ).trim();
}

// Sends a request to an installation over HTTPS, trusting only its certificate.
export function httpsRequest(
  { port },
  certificate,
  path,
  { method = "GET", headers = {}, body } = {},
) {
  return new Promise((resolve, reject) => {
    request(
      { host: "localhost", port, path, method, headers, ca: certificate },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => (text += chunk));
        response.on("end", () =>
          resolve({
            statusCode: response.statusCode,
            headers: response.headers,
            body: text,
          }),
        );
      },
    )
      .on("error", reject)
      .end(body);
  });
}
