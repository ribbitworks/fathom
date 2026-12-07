// SPDX-License-Identifier: Apache-2.0

// Tests for the PNG images drawn from boxes of colour for the seeded files: a valid PNG of the size
// given, whose pixels take the colour of the last box over them.

import { crc32, inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { drawnPng } from "./drawn-png.ts";

const white = [255, 255, 255] as const;
const sea = [43, 143, 181] as const;
const rust = [190, 90, 40] as const;

const drawing = drawnPng(6, 4, [
  { x: 0, y: 0, width: 6, height: 4, colour: white },
  { x: 1, y: 1, width: 3, height: 2, colour: sea },
  { x: 3, y: 2, width: 9, height: 9, colour: rust },
]);

// A box reaching past the top and left edges, drawn over a white background.
const corner = drawnPng(3, 3, [
  { x: 0, y: 0, width: 3, height: 3, colour: white },
  { x: -2, y: -2, width: 3, height: 3, colour: sea },
]);

// Each chunk after the signature, by its type, with what it holds and whether its check matches.
function chunksOf(png: Buffer) {
  const chunks: { type: string; data: Buffer; checked: boolean }[] = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    const typed = png.subarray(at + 4, at + 8 + length);
    chunks.push({
      type: typed.subarray(0, 4).toString("latin1"),
      data: typed.subarray(4),
      checked: png.readUInt32BE(at + 8 + length) === crc32(typed),
    });
    at += 12 + length;
  }
  return chunks;
}

const pixelOf = (x: number, y: number, png = drawing, width = 6) => {
  const pixels = inflateSync(
    chunksOf(png).find(({ type }) => type === "IDAT")?.data ?? Buffer.alloc(0),
  );
  const at = y * (1 + width * 3) + 1 + x * 3;
  return [...pixels.subarray(at, at + 3)];
};

describe("a drawn PNG", () => {
  it("starts with a PNG's signature", () => {
    expect([...drawing.subarray(0, 8)]).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
  });

  it("holds its header, its pixels and its end, each checked", () => {
    const chunks = chunksOf(drawing);
    expect(chunks.map(({ type }) => type)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect(chunks.every(({ checked }) => checked)).toBe(true);
  });

  it("is the size given, in 8-bit colour", () => {
    const header = chunksOf(drawing)[0]?.data ?? Buffer.alloc(0);
    expect(header.readUInt32BE(0)).toBe(6);
    expect(header.readUInt32BE(4)).toBe(4);
    expect([...header.subarray(8)]).toEqual([8, 2, 0, 0, 0]);
  });

  it("gives each pixel the colour of the last box over it", () => {
    expect(pixelOf(0, 0)).toEqual(white);
    expect(pixelOf(1, 1)).toEqual(sea);
    expect(pixelOf(3, 2)).toEqual(rust);
  });

  it("leaves out the part of a box beyond its top and left edges", () => {
    expect(pixelOf(0, 0, corner, 3)).toEqual(sea);
    expect(pixelOf(1, 0, corner, 3)).toEqual(white);
    expect(pixelOf(0, 1, corner, 3)).toEqual(white);
    expect(pixelOf(2, 2, corner, 3)).toEqual(white);
  });

  it("leaves out the part of a box beyond its right and bottom edges", () => {
    expect(pixelOf(5, 3)).toEqual(rust);
    expect(
      inflateSync(chunksOf(drawing)[1]?.data ?? Buffer.alloc(0)),
    ).toHaveLength(4 * (1 + 6 * 3));
  });
});
