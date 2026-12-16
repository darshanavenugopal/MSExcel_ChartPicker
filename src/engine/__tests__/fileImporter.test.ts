import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  normalizeImportedRows,
  parsePastedTableText,
  parseWorkbookBuffer,
} from '../fileImporter';
import { selectChart } from '../chartSelector';

describe('fileImporter', () => {
  it('skips leading blank rows and single-cell title banners to find the true header row', () => {
    const raw = [
      [],
      ['FY26 Executive Sales Report'],
      [],
      ['', 'Segment', 'Sales ($M)', 'Profit Margin (%)'],
      ['', 'Enterprise', '$42M', '24%'],
      ['', 'Mid-Market', '$28M', '19%'],
      [],
    ];
    const clean = normalizeImportedRows(raw);
    expect(clean[0]).toEqual(['Segment', 'Sales ($M)', 'Profit Margin (%)']);
    expect(clean).toHaveLength(3);
    const decision = selectChart(clean);
    expect(decision.primary.chartType).toBe('combo_dual_axis');
  });

  it('parses UTF-8 CSV with BOM and feeds cleanly into selectChart', () => {
    const csv = '\uFEFFSegment,Share (%)\nEnterprise,42%\nMid-Market,28%\nSMB,18%\nConsumer,12%\n';
    const buf = new TextEncoder().encode(csv).buffer;
    const res = parseWorkbookBuffer(buf, 'segments.csv');
    expect(res.title).toBe('segments');
    expect(res.sheets).toHaveLength(1);
    const decision = selectChart(res.sheets[0].rows);
    expect(decision.primary.chartType).toBe('donut');
  });

  it('parses multi-sheet .xlsx workbooks and skips cover sheets with <2 columns', () => {
    const wb = XLSX.utils.book_new();
    const cover = XLSX.utils.aoa_to_sheet([['Notes'], ['Confidential Q4 Deck']]);
    const data = XLSX.utils.aoa_to_sheet([
      ['Region', 'Sales ($M)', 'Profit Margin (%)'],
      ['North', '$30M', '22%'],
      ['South', '$20M', '15%'],
      ['West', '$45M', '28%'],
    ]);
    XLSX.utils.book_append_sheet(wb, cover, 'Cover');
    XLSX.utils.book_append_sheet(wb, data, 'Regional_Sales');
    const arrayBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const res = parseWorkbookBuffer(arrayBuf, 'q4-report.xlsx');
    expect(res.sheets).toHaveLength(2);
    expect(res.sheets[res.activeSheetIndex].name).toBe('Regional_Sales');
    expect(selectChart(res.sheets[res.activeSheetIndex].rows).primary.chartType).toBe(
      'combo_dual_axis'
    );
  });

  it('parses tab-separated paste directly from Excel', () => {
    const tsv = 'Segment\tShare (%)\nEnterprise\t45%\nSMB\t35%\nConsumer\t20%';
    const rows = parsePastedTableText(tsv);
    expect(rows).toHaveLength(4);
    expect(selectChart(rows).primary.chartType).toBe('donut');
  });

  it('parses tab-separated paste directly from Excel without splitting $1,234,567 or rewriting 1-2 as dates', () => {
    const tsv = 'SKU\tRevenue\n1-2\t$1,234,567\n1-3\t$2,345,678\n1-4\t$987,654';
    const rows = parsePastedTableText(tsv);
    expect(rows).toHaveLength(4);
    expect(rows[1]).toEqual(['1-2', '$1,234,567']);
    expect(rows[2]).toEqual(['1-3', '$2,345,678']);
  });

  it('throws a clear error on empty workbooks instead of failing silently', () => {
    const buf = new TextEncoder().encode('OnlyHeader\n').buffer;
    expect(() => parseWorkbookBuffer(buf, 'empty.csv')).toThrow(/No chartable table found/);
  });
});
