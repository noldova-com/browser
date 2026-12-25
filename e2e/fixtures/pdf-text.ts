/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A PDF of one page with one line of text.
export class PdfText {
  public static create(text: string): string {
    const drawn = `BT /F1 30 Tf 40 400 Td (${text}) Tj ET`;
    const objects = [
      "<</Type/Catalog/Pages 2 0 R>>",
      "<</Type/Pages/Kids[3 0 R]/Count 1>>",
      "<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 500]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>",
      `<</Length ${drawn.length}>>stream\n${drawn}\nendstream`,
      "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"
    ].map((t, index) => `${index + 1} 0 obj ${t} endobj\n`);
    const header = "%PDF-1.4\n";
    const rows = objects.map((_t, index) => `${String(header.length + objects.slice(0, index).join("").length).padStart(10, "0")} 00000 n \n`).join("");
    const body = `${header}${objects.join("")}`;
    return `${body}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${rows}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${body.length}\n%%EOF`;
  }
}
