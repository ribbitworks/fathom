// SPDX-License-Identifier: Apache-2.0

// Unit tests for the rules files follow: the type a name gives, a file's first bytes against its
// type, tidying a name, the words an upload is refused with, finding the file a record's row shows,
// and the files a change adds and removes.

import { describe, expect, it } from "vitest";
import {
  checkedUpload,
  isFileRecordKind,
  fileLimits,
  fileRefSchema,
  filesChanged,
  filesChangedIn,
  fileShown,
  type FileType,
  pastedFileName,
  pieceFitsType,
  signatureBytes,
  startsAsType,
  tidyName,
  tooManyFiles,
  typeOfName,
} from "./files.ts";

const bytesOf = (...parts: (string | number[])[]): Uint8Array =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === "string"
        ? Array.from(new TextEncoder().encode(part))
        : part,
    ),
  );

const zip = bytesOf([0x50, 0x4b, 0x03, 0x04], "rest of the archive");

// A small file of each type, as its own format starts.
const firstBytes: Record<FileType, Uint8Array> = {
  png: bytesOf([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a], "IHDR"),
  jpeg: bytesOf([0xff, 0xd8, 0xff, 0xe0], "JFIF"),
  gif: bytesOf("GIF89a", [1, 0, 1, 0]),
  webp: bytesOf("RIFF", [24, 0, 0, 0], "WEBPVP8 "),
  pdf: bytesOf("%PDF-1.7\n"),
  txt: bytesOf("Fictional notes\n"),
  md: bytesOf("# Fictional heading\n"),
  csv: bytesOf("Name,Site\nFictional,North\n"),
  docx: zip,
  xlsx: zip,
  pptx: zip,
};

const types = Object.keys(firstBytes) as FileType[];

describe("the type a name gives a file", () => {
  it.each([
    ["site-survey.pdf", "pdf"],
    ["Photo.JPG", "jpeg"],
    ["photo.jpeg", "jpeg"],
    ["Plan.Docx", "docx"],
    ["notes.md", "md"],
  ])("gives %s the type %s", (name, type) => {
    expect(typeOfName(name)).toBe(type);
  });

  it.each(["tool.exe", "report.pdf.exe", "README", "page.html", "logo.svg"])(
    "allows no type for %s",
    (name) => {
      expect(typeOfName(name)).toBeUndefined();
    },
  );
});

describe("a file's first bytes", () => {
  it.each(types)("accepts a %s that starts as one", (type) => {
    // The type is always one of the fixed types.
    // eslint-disable-next-line security/detect-object-injection
    expect(startsAsType(type, firstBytes[type])).toBe(true);
  });

  it.each([
    ["a program named as a picture", "png", bytesOf("MZ", [0x90, 0])],
    ["a web page named as a PDF", "pdf", bytesOf("<!DOCTYPE html>")],
    ["an SVG named as a picture", "png", bytesOf("<svg xmlns=")],
    ["a PDF named as a document", "docx", firstBytes.pdf],
    ["a WebP missing its second mark", "webp", bytesOf("RIFF", [0, 0, 0, 0])],
    ["text holding a null byte", "csv", bytesOf("Name", [0], "Site")],
  ] as const)("refuses %s", (_case, type, bytes) => {
    expect(startsAsType(type, bytes)).toBe(false);
  });

  it("accepts text in an older encoding", () => {
    expect(startsAsType("csv", bytesOf("Caf", [0xe9], ",Montr", [0xe9]))).toBe(
      true,
    );
  });

  it("reads no further than the longest signature", () => {
    expect(signatureBytes).toBe(12);
  });
});

describe("a piece as it arrives", () => {
  it("checks the first piece as its type starts", () => {
    expect(pieceFitsType("pdf", firstBytes.pdf, true)).toBe(true);
    expect(pieceFitsType("pdf", bytesOf("<!DOCTYPE html>"), true)).toBe(false);
  });

  it("refuses a later piece of text holding a null byte, and of nothing else", () => {
    expect(pieceFitsType("txt", bytesOf("more text"), false)).toBe(true);
    expect(pieceFitsType("txt", bytesOf("more", [0]), false)).toBe(false);
    expect(pieceFitsType("pdf", bytesOf("more", [0]), false)).toBe(true);
  });
});

describe("tidying a name", () => {
  it.each([
    ["../../etc/site-survey.pdf", "site-survey.pdf"],
    ["C:\\Users\\Fictional\\plan.docx", "plan.docx"],
    ["  notes.txt  ", "notes.txt"],
    ["line\nbreak.txt", "linebreak.txt"],
    ["invoice\u202Efdp.exe", "invoicefdp.exe"],
    ["写真 été.png", "写真 été.png"],
  ])("keeps %j as %j", (name, tidied) => {
    expect(tidyName(name)).toBe(tidied);
  });

  it.each(["", "   ", "folder/", "\u202E\u0007"])(
    "leaves nothing of %j",
    (name) => {
      expect(tidyName(name)).toBeUndefined();
    },
  );
});

describe("a file as a value names it", () => {
  const file = {
    id: "0f8fad5b-d9cb-469f-a165-70867728950e",
    name: "site-survey.pdf",
    type: "pdf",
    size: 4,
  };

  it("holds its identifier, name, type and size", () => {
    expect(fileRefSchema.parse(file)).toEqual(file);
  });

  it.each([
    ["a type not allowed", { type: "exe" }],
    ["no name", { name: "" }],
    ["no bytes", { size: 0 }],
  ])("refuses %s", (_case, change) => {
    expect(fileRefSchema.safeParse({ ...file, ...change }).success).toBe(false);
  });
});

describe("the file a row shows", () => {
  const file = (id: string) => ({
    id,
    name: "Fictional Survey.pdf",
    type: "pdf" as const,
    size: 1024,
  });
  const drafted = file("0b4c1f2e-7d1a-4e3b-9c5d-6f7a8b9c0d1e");
  const live = file("1c5d2a3f-8e2b-4f4c-8d6e-7a8b9c0d1e2f");
  const row = {
    files: { c1: [drafted] },
    draft: { live: { files: { c1: [live] } } },
  };

  it.each([
    ["in its values", "c1", drafted.id, drafted],
    ["in its live values beside a draft", "c1", live.id, live],
    ["in another column", "c2", drafted.id, undefined],
    ["unknown", "c1", "2d6e3b4a-9f3c-4a5d-8e7f-8b9c0d1e2f3a", undefined],
  ])("finds a file %s", (_case, columnId, fileId, found) => {
    expect(fileShown(row, columnId, fileId)).toEqual(found);
  });

  it("finds nothing in a row with no files", () => {
    expect(fileShown({}, "c1", drafted.id)).toBeUndefined();
  });
});

describe("checking an upload", () => {
  const called = "Fictional Attachments";

  it.each([
    ["no name", undefined, 9, `Choose a file with a name for ${called}.`],
    [
      "a name empty once tidied",
      "folder/\u202e ",
      9,
      `Choose a file with a name for ${called}.`,
    ],
    [
      "a name over 200 characters",
      `${"f".repeat(197)}.pdf`,
      9,
      `Choose a file with a shorter name for ${called}.`,
    ],
    [
      "an ending not allowed",
      "tool.exe",
      9,
      `Choose an image, PDF or document for ${called}, not tool.exe.`,
    ],
    [
      "no declared size",
      "notes.pdf",
      undefined,
      `Choose a file with something in it for ${called}, not notes.pdf.`,
    ],
    [
      "an empty file",
      "notes.txt",
      0,
      `Choose a file with something in it for ${called}, not notes.txt.`,
    ],
    [
      "a file over 10 MB",
      "site-survey.pdf",
      fileLimits.bytes + 1,
      `Choose a file up to 10 MB for ${called}, not site-survey.pdf.`,
    ],
  ])("refuses %s", (_case, name, size, refusal) => {
    expect(checkedUpload(called, name, size)).toEqual({ refusal });
  });

  it("keeps a tidied name of up to 200 characters, and the type its ending gives, up to 10 MB", () => {
    const longest = `${"f".repeat(196)}.pdf`;
    expect(
      checkedUpload(called, `folder/${longest}`, fileLimits.bytes),
    ).toEqual({ name: longest, type: "pdf", size: fileLimits.bytes });
  });

  it("names how many files a cell takes", () => {
    expect(tooManyFiles(called)).toBe(`${called} takes up to 10 files.`);
  });
});

describe("a download's kind of record", () => {
  it.each([
    ["person", true],
    ["row", true],
    ["employee", false],
    ["", false],
  ])("takes %s: %s", (kind, taken) => {
    expect(isFileRecordKind(kind)).toBe(taken);
  });
});

describe("the files a change adds and removes", () => {
  const file = (id: string, name: string) => ({
    id,
    name,
    type: "pdf" as const,
    size: 1024,
  });
  const survey = file("0b4c1f2e-7d1a-4e3b-9c5d-6f7a8b9c0d1e", "Survey.pdf");
  const flow = file("1c5d2a3f-8e2b-4f4c-8d6e-7a8b9c0d1e2f", "Flow.pdf");
  const newSurvey = file("2d6e3b4a-9f3c-4a5d-8e7f-8b9c0d1e2f3a", "Survey.pdf");

  it.each([
    ["added", [survey], [survey, flow], ["Flow.pdf"], []],
    ["removed", [survey, flow], [flow], [], ["Survey.pdf"]],
    ["added and removed", [survey], [flow], ["Flow.pdf"], ["Survey.pdf"]],
    ["neither, only moved", [survey, flow], [flow, survey], [], []],
    [
      "replaced by another of the same name",
      [survey],
      [newSurvey],
      ["Survey.pdf"],
      ["Survey.pdf"],
    ],
  ])("names files %s", (_case, before, after, added, removed) => {
    expect(filesChanged(before, after)).toEqual({ added, removed });
  });

  it("reads a record's files in a column, none where it holds none", () => {
    expect(
      filesChangedIn({}, { files: { c1: [survey], c2: [flow] } }, "c1"),
    ).toEqual({ added: ["Survey.pdf"], removed: [] });
    expect(filesChangedIn({ files: { c1: [survey] } }, {}, "c1")).toEqual({
      added: [],
      removed: ["Survey.pdf"],
    });
  });
});

describe("the name a pasted file is kept with", () => {
  it.each([
    ["image.png", "image/png", "Screenshot 2026-12-03 at 14.05.32.png"],
    ["image.jpg", "image/jpeg", "Screenshot 2026-12-03 at 14.05.32.jpg"],
    ["image.jpeg", "image/jpeg", "Screenshot 2026-12-03 at 14.05.32.jpg"],
    ["image.gif", "image/gif", "Screenshot 2026-12-03 at 14.05.32.gif"],
    ["image.webp", "image/webp", "Screenshot 2026-12-03 at 14.05.32.webp"],
  ])(
    "names an image the browser calls %s by when it was pasted",
    (name, mediaType, kept) => {
      expect(pastedFileName(name, mediaType, "2026-12-03 at 14.05.32")).toBe(
        kept,
      );
    },
  );

  it.each([
    ["site-plan.png", "image/png"],
    ["image.png", "image/jpeg"],
    ["image.pdf", "application/pdf"],
    ["image.svg", "image/svg+xml"],
  ])("keeps the name of %s, sent as %s", (name, mediaType) => {
    expect(pastedFileName(name, mediaType, "2026-12-03")).toBe(name);
  });
});
