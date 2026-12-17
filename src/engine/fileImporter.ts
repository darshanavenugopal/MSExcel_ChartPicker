import * as XLSX from 'xlsx';
import { CellValue } from './types';

export interface ImportedSheet {
  name: string;
  rows: CellValue[][];
}

export interface ImportedWorkbookResult {
  title: string;
  sheets: ImportedSheet[];
  activeSheetIndex: number;
}

function isBlankCell(v: CellValue): boolean {
  return v === null || v === undefined || String(v).trim() === '';
}

function looksNumericCell(v: CellValue): boolean {
  const s = String(v ?? '').trim();
  if (!s) return false;
  return /^[$€£¥+-]?\s*\d[\d,]*(?:\.\d+)?\s*[kmb%]?$/i.test(s);
}

/**
 * Cleans raw 2D sheet rows:
 * - removes completely empty rows
 * - skips single-cell title banners above a multi-column text header row
 * - trims empty leading/trailing columns
 * - pads ragged rows to uniform width
 */
export function normalizeImportedRows(rawRows: CellValue[][]): CellValue[][] {
  const nonEmptyRows = rawRows
    .map((row) => (Array.isArray(row) ? row.map((c) => (c === null || c === undefined ? '' : c)) : []))
    .filter((row) => row.some((c) => !isBlankCell(c)));

  if (nonEmptyRows.length === 0) return [];

  // Detect single-cell title banner rows before the actual multi-column text header
  let headerIdx = 0;
  const maxScan = Math.min(5, nonEmptyRows.length - 1);
  for (let i = 0; i < maxScan; i++) {
    const filledCount = nonEmptyRows[i].filter((c) => !isBlankCell(c)).length;
    if (filledCount >= 2) {
      headerIdx = i;
      break;
    }
    const nextCells = nonEmptyRows[i + 1].filter((c) => !isBlankCell(c));
    const nextLooksLikeHeader = nextCells.length >= 2 && nextCells.every((c) => !looksNumericCell(c));
    if (filledCount === 1 && nextLooksLikeHeader) {
      headerIdx = i + 1;
      break;
    }
  }

  const sliced = nonEmptyRows.slice(headerIdx);
  if (sliced.length === 0) return [];

  // Find first and last non-empty column across all remaining rows
  let maxLen = 0;
  for (const r of sliced) {
    if (r.length > maxLen) maxLen = r.length;
  }

  let firstCol = maxLen;
  let lastCol = -1;
  for (const r of sliced) {
    for (let c = 0; c < r.length; c++) {
      if (!isBlankCell(r[c])) {
        if (c < firstCol) firstCol = c;
        if (c > lastCol) lastCol = c;
      }
    }
  }

  if (lastCol < firstCol) return [];

  const width = lastCol - firstCol + 1;
  return sliced.map((r) => {
    const out: CellValue[] = [];
    for (let c = 0; c < width; c++) {
      const val = r[firstCol + c];
      out.push(val === null || val === undefined ? '' : val);
    }
    return out;
  });
}

export function parseWorkbookBuffer(buffer: ArrayBuffer, fileName: string): ImportedWorkbookResult {
  const isTextFile = /\.(csv|tsv|txt)$/i.test(fileName);
  let wb: XLSX.WorkBook;

  if (isTextFile) {
    const bytes = new Uint8Array(buffer);
    let encoding = 'utf-8';
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      encoding = 'utf-16le';
    } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      encoding = 'utf-16be';
    }
    const decoder = new TextDecoder(encoding);
    const rawText = decoder.decode(bytes).replace(/^\uFEFF/, '');
    wb = XLSX.read(rawText, { type: 'string' });
  } else {
    wb = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  }

  const visibleSheets: ImportedSheet[] = [];
  const allSheets: ImportedSheet[] = [];
  wb.SheetNames.forEach((sheetName, idx) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const rawRows = XLSX.utils.sheet_to_json<CellValue[]>(ws, {
      header: 1,
      raw: false,
      defval: '',
    });
    const rows = normalizeImportedRows(rawRows);
    if (rows.length >= 2) {
      const sheetObj = { name: sheetName, rows };
      allSheets.push(sheetObj);
      const hiddenFlag = wb.Workbook?.Sheets?.[idx]?.Hidden;
      if (!hiddenFlag) {
        visibleSheets.push(sheetObj);
      }
    }
  });
  const sheets = visibleSheets.length > 0 ? visibleSheets : allSheets;

  if (sheets.length === 0) {
    throw new Error(
      'No chartable table found (need at least 1 header row and 1 data row). Check that the file is not empty or password-protected.'
    );
  }

  // Prefer the first sheet with at least 2 columns
  const bestIdx = sheets.findIndex((s) => (s.rows[0]?.length ?? 0) >= 2);
  return {
    title: fileName.replace(/\.(xlsx|xls|xlsm|xlsb|csv|tsv|txt)$/i, ''),
    sheets,
    activeSheetIndex: bestIdx >= 0 ? bestIdx : 0,
  };
}

export function parsePastedTableText(text: string): CellValue[][] {
  const withoutBom = text.replace(/^\uFEFF/, '');
  if (!withoutBom.trim()) {
    throw new Error('Paste at least a header row and one data row (CSV or copied directly from Excel).');
  }

  // Detect tab-delimited Excel paste by checking for unquoted tabs on the first non-empty line
  const firstLine = withoutBom.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
  const hasUnquotedTab = firstLine.replace(/"[^"]*"/g, '').includes('\t');

  // raw: true prevents SheetJS from rewriting product codes like "1-2" into dates or "=..." into empty formulas
  const wb = XLSX.read(withoutBom, {
    type: 'string',
    raw: true,
    ...(hasUnquotedTab ? { FS: '\t' } : {}),
  });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<CellValue[]>(ws, {
    header: 1,
    raw: false,
    defval: '',
  });
  const rows = normalizeImportedRows(rawRows);
  if (rows.length < 2) {
    throw new Error('Need at least 1 header row and 1 data row.');
  }
  return rows;
}
