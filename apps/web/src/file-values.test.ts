// SPDX-License-Identifier: Apache-2.0

// Tests for a Files cell's value, which holds each file whole.

import { describe, expect, it } from "vitest";
import { fileIdsIn, fileNamesIn, filesIn, filesValue } from "./file-values.ts";

const survey = {
  id: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
  name: "site-survey.pdf",
  type: "pdf",
  size: 2048,
} as const;
const photo = {
  id: "7c1e9d24-5a3b-4e8f-b2d6-91f0a4c3e5b7",
  name: "crane.png",
  type: "png",
  size: 512,
} as const;

describe("a Files cell's value", () => {
  it("gives back the files it was made from, in order", () => {
    expect(filesIn(filesValue([survey, photo]))).toEqual([survey, photo]);
  });

  it("names its files, and gives their identifiers", () => {
    const value = filesValue([survey, photo]);
    expect(fileNamesIn(value)).toEqual(["site-survey.pdf", "crane.png"]);
    expect(fileIdsIn(value)).toEqual([survey.id, photo.id]);
  });

  it("is the same for the same files, however their details were ordered", () => {
    const reordered = {
      size: survey.size,
      type: survey.type,
      name: survey.name,
      id: survey.id,
    };
    expect(filesValue([reordered])).toEqual(filesValue([survey]));
  });

  it("holds no file for an empty value, or for text that names none", () => {
    expect(filesIn([])).toEqual([]);
    expect(filesIn(null)).toEqual([]);
    expect(filesIn(["not a file", "{}", "[1]"])).toEqual([]);
  });
});
