// SPDX-License-Identifier: Apache-2.0

// Unit tests for the rules files follow: the type a name gives, a file's first bytes against its
// type, and tidying a name.

import { describe, expect, it } from "vitest";
import {
  type FileType,
  pieceFitsType,
  signatureBytes,
  startsAsType,
  tidyName,
  typeOfName,
  fileRefSchema,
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
