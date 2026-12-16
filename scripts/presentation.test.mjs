// SPDX-License-Identifier: Apache-2.0

// Tests that the new-user presentation builds to one HTML file that stands alone: its pictures held
// inside it, and its links to Help going to pages that exist.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

const published = "https://github.com/ribbitworks/fathom/blob/main/";

describe("the built presentation", () => {
  let folder;
  let html;

  before(() => {
    folder = mkdtempSync(join(tmpdir(), "fathom-presentation-"));
    const file = join(folder, "slides.html");
    execFileSync("bash", ["scripts/presentation.sh", file], { stdio: "pipe" });
    html = readFileSync(file, "utf8");
  });

  after(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it("holds every picture inside it", () => {
    const pictures = [...html.matchAll(/<img[^>]* src="([^"]*)"/gu)];
    assert.ok(pictures.length > 0);
    assert.deepEqual(
      pictures.filter(([, source]) => !source.startsWith("data:image/")),
      [],
    );
  });

  it("links only to pages in the repository", () => {
    const links = [...html.matchAll(/<a[^>]* href="([^"]*)"/gu)].map(
      ([, address]) => address,
    );
    assert.ok(links.length > 0);
    assert.deepEqual(
      links.filter(
        (address) =>
          !address.startsWith(`${published}docs/help/`) ||
          !existsSync(address.slice(published.length)),
      ),
      [],
    );
  });
});
