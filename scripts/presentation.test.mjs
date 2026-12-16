// SPDX-License-Identifier: Apache-2.0

// Tests that the new-user presentation builds to one HTML file that stands alone: its pictures held
// inside it, and its links to Help going to pages that exist.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { pictureHeld } from "./presentation.config.mjs";

const repository = new URL("../", import.meta.url);
const script = fileURLToPath(new URL("presentation.sh", import.meta.url));
const published = "https://github.com/ribbitworks/fathom/blob/main/";

describe("the built presentation", () => {
  let folder;
  let html;

  before(() => {
    folder = mkdtempSync(join(tmpdir(), "fathom-presentation-"));
    const file = join(folder, "slides.html");
    execFileSync("bash", [script, file], { stdio: "pipe" });
    html = readFileSync(file, "utf8");
  });

  after(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it("holds every picture inside it", () => {
    const onSlides = [...html.matchAll(/<img[^>]* src="([^"]*)"/gu)];
    // Marp draws a picture beside the words as a background.
    const besideWords = [
      ...html.matchAll(/background-image:\s*url\((?:&quot;|["'])?([^)]*)\)/gu),
    ];
    assert.ok(onSlides.length > 0);
    assert.ok(besideWords.length > 0);
    assert.deepEqual(
      [...onSlides, ...besideWords]
        .map(([, source]) => source)
        .filter((source) => !source.startsWith("data:image/")),
      [],
    );
  });

  it("is drawn in Fathom's theme", () => {
    assert.match(html, /data-theme="fathom"/u);
    assert.match(html, /#0b6a87/iu);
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
          !existsSync(new URL(address.slice(published.length), repository)),
      ),
      [],
    );
  });
});

describe("a picture the presentation can't hold", () => {
  it("stops the build when it is neither PNG nor SVG", () => {
    assert.throws(() => pictureHeld("theme.css"), /neither PNG nor SVG/u);
  });

  it("stops the build when its file is missing", () => {
    assert.throws(() => pictureHeld("screens/missing.png"), /ENOENT/u);
  });
});
