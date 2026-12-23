// A copy of backend/src/utils/csv.ts, so the browser can read a CSV file before sending anything.
// Keep the two in step.
// Reads CSV text (as saved by Excel or Google Sheets) into rows of cells.
// Handles quoted cells, commas and line breaks inside quotes, and "" for a quote mark.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  // Excel often starts UTF-8 files with an invisible byte-order mark.
  const input = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"' && input[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  // Last line, if the file doesn't end with a line break.
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  // Drop completely empty lines (Excel adds ",,,," rows sometimes).
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

// Turns rows into objects keyed by the header row, e.g. { admission_no: "PGS001", ... }.
// Headers are matched loosely: "Admission No" and "admission_no" are the same.
export function csvToRecords(rows: string[][]): Record<string, string>[] {
  const [header, ...body] = rows;
  if (!header) return [];
  const keys = header.map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  return body.map((cells) => {
    const record: Record<string, string> = {};
    keys.forEach((key, i) => {
      if (key) record[key] = (cells[i] ?? "").trim();
    });
    return record;
  });
}
