export interface ParsedTabularData {
  delimiter: "," | "\t";
  headers: string[];
  rows: Record<string, string>[];
}

export function detectDelimiter(rawText: string): "," | "\t" {
  const firstLine = rawText.split(/\r?\n/)[0] ?? "";
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  return tabCount >= commaCount && tabCount > 0 ? "\t" : ",";
}

export function parseDelimitedRecords(
  rawText: string,
  delimiter: "," | "\t"
): string[][] {
  const text = rawText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if (ch === "\r" && next === "\n") {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell !== ""));
}

function stripMarkdownCodeFence(rawText: string): string {
  const trimmed = rawText.replace(/^\uFEFF/, "").trim();
  const lines = trimmed.split(/\r?\n/);
  if (lines.length >= 2 && /^\s*```[a-zA-Z0-9_-]*\s*$/.test(lines[0])) {
    const endIdx =
      lines.length >= 3 && /^\s*```\s*$/.test(lines[lines.length - 1])
        ? lines.length - 1
        : lines.length;
    return lines.slice(1, endIdx).join("\n");
  }
  return rawText;
}

export function parseTabularInput(
  rawText: string,
  forcedDelimiter?: "," | "\t"
): ParsedTabularData {
  const cleanedText = stripMarkdownCodeFence(rawText);
  const delimiter = forcedDelimiter ?? detectDelimiter(cleanedText);
  const matrix = parseDelimitedRecords(cleanedText, delimiter);
  if (matrix.length === 0) {
    return { delimiter, headers: [], rows: [] };
  }

  const rawHeaders = matrix[0];
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h, idx) => {
    const base = h || `Column ${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });

  const rows: Record<string, string>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const cells = matrix[r];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = cells[c] ?? "";
    }
    rows.push(obj);
  }

  return { delimiter, headers, rows };
}

export function serializeCsvRow(cells: Array<string | number | boolean | null | undefined>): string {
  return cells
    .map((cell) => {
      const str = cell === null || cell === undefined ? "" : String(cell);
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    })
    .join(",");
}
