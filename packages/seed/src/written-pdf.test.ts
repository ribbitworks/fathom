// SPDX-License-Identifier: Apache-2.0

// Tests for the PDF documents written for the seeded files: a page for each list of
// lines, each line drawn with its brackets escaped, a scan coded for the fax decoder, and a
// cross-reference table that finds every object.

import { describe, expect, it } from "vitest";
import { writtenPdf } from "./written-pdf.ts";

const pdf = writtenPdf([
  { lines: ["Fictional inspection", "Crane 2 (east quay)"] },
  {
    lines: ["Second page", "Path C:\\cranes"],
    scan: { width: 16, height: 8 },
  },
]).toString("latin1");

// Each object's number and where the cross-reference table says it starts.
function tableEntries(text: string): { number: number; at: number }[] {
  const start = Number(/startxref\n(\d+)/u.exec(text)?.[1]);
  const [, count = "0", ...rows] = text.slice(start).split("\n");
  return rows
    .slice(1, Number(count.split(" ")[1]))
    .map((row, index) => ({ number: index + 1, at: Number(row.slice(0, 10)) }));
}

describe("a written PDF", () => {
  it("starts as a PDF does and ends at its end-of-file mark", () => {
    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdf.endsWith("%%EOF\n")).toBe(true);
  });

  it("has a page for each list of lines", () => {
    expect(pdf).toContain("/Count 2");
    expect(pdf.match(/\/Type \/Page /gu)).toHaveLength(2);
  });

  it("draws each line under the last, escaping brackets and backslashes", () => {
    expect(pdf).toContain(
      "(Fictional inspection) Tj 0 -18 Td (Crane 2 \\(east quay\\)) Tj",
    );
    expect(pdf).toContain("(Path C:\\\\cranes) Tj");
  });

  it("draws a scan only on the page holding one", () => {
    expect(pdf.match(/\/Scan Do/gu)).toHaveLength(1);
    expect(pdf.match(/\/XObject << \/Scan \d+ 0 R >>/gu)).toHaveLength(1);
  });

  it("codes a scan's rows for the fax decoder, drawn with black and white swapped", () => {
    expect(pdf).toContain(
      "/Width 16 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 1 /Decode [1 0] /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns 16 /Rows 8 >> /Length 4 >>\nstream\n\xff\x00\x10\x01\nendstream",
    );
  });

  it("finds every object where its cross-reference entry says", () => {
    const entries = tableEntries(pdf);
    expect(entries).toHaveLength(8);
    for (const { number, at } of entries) {
      expect(pdf.slice(at).startsWith(`${String(number)} 0 obj\n`)).toBe(true);
    }
  });

  it("gives each stream its length in bytes", () => {
    for (const [, length, stream] of pdf.matchAll(
      /\/Length (\d+) >>\nstream\n([^]*?)\nendstream/gu,
    )) {
      expect(stream).toHaveLength(Number(length));
    }
  });
});
