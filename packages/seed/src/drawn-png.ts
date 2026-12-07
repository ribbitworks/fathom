// SPDX-License-Identifier: Apache-2.0

// PNG images drawn from boxes of colour, so the seeded files hold pictures made here rather than
// copied from anywhere.

import { crc32, deflateSync } from "node:zlib";

// A box of colour, by its left and top edges, its width and height in pixels, and its red, green
// and blue.
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  colour: readonly [number, number, number];
}

const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const bitsPerColour = 8;
const truecolour = 2;
const bytesPerPixel = 3;
const headerLength = 13;
const numberLength = 4;

// A chunk: its length, its type, what it holds, and a check of its type and what it holds.
function chunk(type: string, data: Buffer): Buffer {
  const typed = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const length = Buffer.alloc(numberLength);
  length.writeUInt32BE(data.length);
  const check = Buffer.alloc(numberLength);
  check.writeUInt32BE(crc32(typed));
  return Buffer.concat([length, typed, check]);
}

// A PNG of the size given, each pixel the colour of the last box over it, the first box usually
// the background; a box's part beyond the edges is left out.
export function drawnPng(
  width: number,
  height: number,
  boxes: readonly Box[],
): Buffer {
  const rowLength = 1 + width * bytesPerPixel;
  // Each row starts with its filter, none, which a new buffer's zero already is.
  const pixels = Buffer.alloc(rowLength * height);
  for (const box of boxes) {
    for (
      let y = Math.max(box.y, 0);
      y < Math.min(box.y + box.height, height);
      y++
    ) {
      for (
        let x = Math.max(box.x, 0);
        x < Math.min(box.x + box.width, width);
        x++
      ) {
        pixels.set(box.colour, y * rowLength + 1 + x * bytesPerPixel);
      }
    }
  }
  const header = Buffer.alloc(headerLength);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, numberLength);
  header.writeUInt8(bitsPerColour, 2 * numberLength);
  header.writeUInt8(truecolour, 2 * numberLength + 1);
  return Buffer.concat([
    signature,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
