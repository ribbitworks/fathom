// SPDX-License-Identifier: Apache-2.0

// PDF documents written here rather than copied from anywhere, for the seeded files: a page for each
// list of lines, any of which may hold a scan, so the UI tests can see pdf.js's decoder for scans
// draw it.

// A US Letter page, in points, and where its first line starts and how far apart lines are.
const pageWidth = 612;
const pageHeight = 792;
const margin = 72;
const fontSize = 12;
const lineGap = 18;

// A page's lines, and the size of a black scan under them, if it holds one.
export interface WrittenPage {
  lines: readonly string[];
  scan?: { width: number; height: number };
}

// Where a scan sits: under the lines, from the left margin.
const scanTop = 400;
const scanName = "/Scan";

// A line as a PDF string, its backslashes and brackets escaped.
const pdfString = (line: string) =>
  `(${line.replaceAll(/[\\()]/gu, (character) => `\\${character}`)})`;

// The drawing of a page's lines, each under the last, and its scan.
function pageStream({ lines, scan }: WrittenPage): string {
  const shown = lines
    .map((line, index) =>
      index === 0
        ? `${pdfString(line)} Tj`
        : `0 -${String(lineGap)} Td ${pdfString(line)} Tj`,
    )
    .join(" ");
  const text = `BT /F1 ${String(fontSize)} Tf ${String(margin)} ${String(pageHeight - margin)} Td ${shown} ET`;
  if (scan === undefined) return text;
  const { width, height } = scan;
  return `${text} q ${String(width)} 0 0 ${String(height)} ${String(margin)} ${String(scanTop - height)} cm ${scanName} Do Q`;
}

// A scan's rows in CCITT Group 4 fax coding: each row the same as the white one before it, one bit
// each, then the end of the block, as two end-of-line codes. Drawn with black and white swapped, it
// shows a black box, which only the fax decoder can draw.
function faxRows(rows: number): string {
  const endOfLine = "000000000001";
  const bits = "1".repeat(rows) + endOfLine + endOfLine;
  const padded = bits.padEnd(Math.ceil(bits.length / 8) * 8, "0");
  let bytes = "";
  for (let at = 0; at < padded.length; at += 8) {
    bytes += String.fromCharCode(Number.parseInt(padded.slice(at, at + 8), 2));
  }
  return bytes;
}

// A stream object: its dictionary's entries, its length, and what it holds.
const stream = (entries: readonly string[], data: string) =>
  `<< ${[...entries, `/Length ${String(data.length)}`].join(" ")} >>\nstream\n${data}\nendstream`;

// A page's objects, numbered from the one given: the page, its drawing, and its scan if it holds
// one.
function pageObjects(written: WrittenPage, page: number, font: number) {
  const { scan } = written;
  const scanned =
    scan === undefined
      ? ""
      : ` /XObject << ${scanName} ${String(page + 2)} 0 R >>`;
  return [
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${String(pageWidth)} ${String(pageHeight)}] /Contents ${String(page + 1)} 0 R /Resources << /Font << /F1 ${String(font)} 0 R >>${scanned} >> >>`,
    stream([], pageStream(written)),
    ...(scan === undefined
      ? []
      : [
          stream(
            [
              `/Type /XObject /Subtype /Image /Width ${String(scan.width)} /Height ${String(scan.height)}`,
              "/ColorSpace /DeviceGray /BitsPerComponent 1 /Decode [1 0] /Filter /CCITTFaxDecode",
              `/DecodeParms << /K -1 /Columns ${String(scan.width)} /Rows ${String(scan.height)} >>`,
            ],
            faxRows(scan.height),
          ),
        ]),
  ];
}

// A PDF with the pages given, in Helvetica, with its cross-reference table's offsets worked out.
// Lines are Latin-1, as the font's standard encoding reads them.
export function writtenPdf(pages: readonly WrittenPage[]): Buffer {
  const font = 3;
  // The pages' objects come after the catalogue, the page list and the font.
  const kids: number[] = [];
  const ofPages: string[] = [];
  for (const written of pages) {
    const page = font + 1 + ofPages.length;
    kids.push(page);
    ofPages.push(...pageObjects(written, page, font));
  }
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids.map((page) => `${String(page)} 0 R`).join(" ")}] /Count ${String(pages.length)} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...ofPages,
  ];
  let text = "%PDF-1.4\n";
  const offsets = objects.map((body, index) => {
    const at = text.length;
    text += `${String(index + 1)} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const table = text.length;
  text += `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n`;
  for (const at of offsets) {
    text += `${String(at).padStart(10, "0")} 00000 n \n`;
  }
  text += `trailer\n<< /Size ${String(objects.length + 1)} /Root 1 0 R >>\nstartxref\n${String(table)}\n%%EOF\n`;
  return Buffer.from(text, "latin1");
}
