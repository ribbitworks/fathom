// SPDX-License-Identifier: Apache-2.0

// Checks every class a TypeScript file names from a CSS module is defined in that module, since
// TypeScript can't, and a class that isn't defined quietly gives no class at all.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));

// A module imported by name, such as `import classes from "./pages.module.css"`.
const moduleImport =
  /import\s+(\w+)\s+from\s+["'](\.{1,2}\/[^"']+\.module\.css)["']/gu;

// The classes a CSS module defines, leaving out what its comments name.
export function definedClasses(css) {
  const code = css.replace(/\/\*[\s\S]*?\*\//gu, "");
  return new Set(
    [...code.matchAll(/\.(-?[_a-zA-Z][\w-]*)/gu)].map(([, name]) => name),
  );
}

// A file's code without its comments and quoted strings, whose words, such as a file's name like
// pages.module.css, would read as a module's class.
const codeOf = (source) =>
  source
    .replace(/\/\*[\s\S]*?\*\//gu, "")
    .replace(/\/\/.*$/gmu, "")
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/gu, '""');

// The classes a TypeScript file names from each CSS module it imports, by the module's path.
export function namedClasses(source) {
  const named = new Map();
  const uses = [...codeOf(source).matchAll(/\b(\w+)\.([A-Za-z_]\w*)/gu)];
  for (const [, binding, path] of source.matchAll(moduleImport)) {
    named.set(
      path,
      new Set(
        uses.filter(([, used]) => used === binding).map(([, , name]) => name),
      ),
    );
  }
  return named;
}

// Each class a file names that its module doesn't define, as "file: module .class".
export function undefinedClasses(file, source, readModule) {
  return [...namedClasses(source)].flatMap(([path, names]) => {
    const defined = definedClasses(readModule(path));
    return [...names]
      .filter((name) => !defined.has(name))
      .map((name) => `${file}: ${path} .${name}`);
  });
}

describe("CSS module classes", () => {
  it("finds a class a file names that its module doesn't define", () => {
    const source = [
      'import classes from "./pages.module.css";',
      '// Drawn as classes.module says, as "classes.inWords" does.',
      "const a = classes.timelineToday;",
      "const b = classes.visuallyHidden;",
    ].join("\n");
    const css =
      "/* .visuallyHidden was here */\n.timelineToday { left: 0.5rem; }";
    assert.deepEqual(
      undefinedClasses("timeline.tsx", source, () => css),
      ["timeline.tsx: ./pages.module.css .visuallyHidden"],
    );
  });

  it("are each defined in the module that a file names them from", () => {
    const files = execFileSync("git", ["ls-files", "*.ts", "*.tsx"], {
      cwd: repositoryRoot,
      encoding: "utf8",
    })
      .split("\n")
      .filter((file) => file !== "");
    const missing = files.flatMap((file) => {
      const source = readFileSync(join(repositoryRoot, file), "utf8");
      return undefinedClasses(file, source, (path) =>
        readFileSync(join(repositoryRoot, dirname(file), path), "utf8"),
      );
    });
    assert.deepEqual(missing, []);
  });
});
