// SPDX-License-Identifier: Apache-2.0

// Checks every class a TypeScript file names from a CSS module is defined in that module, since
// TypeScript can't, and a class that isn't defined quietly gives no class at all; and that no module
// composes a class from another file, which copies that file's rules in after those meant to win.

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

// Modules passed on by a file that loads them together, such as
// `import { listClasses } from "./page-styles.ts"`.
const passedOnImport =
  /import\s+\{([^}]*)\}\s+from\s+["'](\.{1,2}\/[^"']*page-styles\.ts)["']/gu;

// The classes a CSS module defines, leaving out what its comments name.
function definedClasses(css) {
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

// The CSS modules a TypeScript file imports, by the name it gives each, with its path from the file.
function importedModules(source, read) {
  return [
    ...[...source.matchAll(moduleImport)].map(([, binding, path]) => [
      binding,
      path,
    ]),
    ...[...source.matchAll(passedOnImport)].flatMap(([, names, from]) => {
      const passedOn = new Map(importedModules(read(from), read));
      return names
        .split(",")
        .map((name) => name.trim())
        .filter((name) => name !== "")
        .map((name) => [name, join(dirname(from), passedOn.get(name) ?? name)]);
    }),
  ];
}

// Each class a file names that its module doesn't define, as "file: module .class".
function undefinedClasses(file, source, read) {
  const uses = [...codeOf(source).matchAll(/\b(\w+)\.([A-Za-z_]\w*)/gu)];
  return importedModules(source, read).flatMap(([binding, path]) => {
    const defined = definedClasses(read(path));
    const named = uses.filter(([, used]) => used === binding);
    return [...new Set(named.map(([, , name]) => name))]
      .filter((name) => !defined.has(name))
      .map((name) => `${file}: ${path} .${name}`);
  });
}

// Each class a CSS module composes from another file, as "file: composes ...".
const composedFromFiles = (file, css) =>
  [
    ...css
      .replace(/\/\*[\s\S]*?\*\//gu, "")
      .matchAll(/composes:[^;]*\bfrom\s+["'][^"']+["']/gu),
  ].map(([composes]) => `${file}: ${composes}`);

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

  it("finds a class named from the wrong one of the modules passed on together", () => {
    const files = new Map([
      [
        "./page-styles.ts",
        'import listClasses from "./lists.module.css";\nimport cellClasses from "./cells.module.css";',
      ],
      ["lists.module.css", ".choice { left: 0; }"],
      ["cells.module.css", ".plus { left: 0; }"],
    ]);
    const source = [
      'import { cellClasses, listClasses } from "./page-styles.ts";',
      "const a = [listClasses.choice, cellClasses.plus];",
      "const b = cellClasses.choice;",
    ].join("\n");
    assert.deepEqual(
      undefinedClasses("list.tsx", source, (path) => files.get(path)),
      ["list.tsx: cells.module.css .choice"],
    );
  });

  it("finds a class composed from another file, but not one from the same file", () => {
    const css = [
      '/* composes: control from "./notes.module.css"; */',
      '.more {\n  composes: control from "./notes.module.css";\n}',
      ".shown {\n  composes: more;\n}",
    ].join("\n");
    assert.deepEqual(composedFromFiles("layout.module.css", css), [
      'layout.module.css: composes: control from "./notes.module.css"',
    ]);
  });

  it("are never composed from another file", () => {
    const composed = execFileSync("git", ["ls-files", "*.module.css"], {
      cwd: repositoryRoot,
      encoding: "utf8",
    })
      .split("\n")
      .filter((file) => file !== "")
      .flatMap((file) =>
        composedFromFiles(
          file,
          readFileSync(join(repositoryRoot, file), "utf8"),
        ),
      );
    assert.deepEqual(composed, []);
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
