import { AnalyticalMessage, CellValue, ChartType, FocusHint, IntentResult } from './types';

interface IntentRule {
  keywords: RegExp;
  message?: AnalyticalMessage;
  chartHint?: ChartType;
  focusHint?: FocusHint;
  weight: number;
}

const INTENT_RULES: IntentRule[] = [
  // Explicit chart hints (ordered specific -> general)
  { keywords: /\b(100\s*%\s*stacked|percent\s+stacked|normalized\s+stacked)\b/i, chartHint: 'stacked_bar_100', message: 'part_to_whole_2d', focusHint: 'share', weight: 0.96 },
  { keywords: /\b(stacked\s+area|area\s+chart|area\s+graph)\b/i, chartHint: 'stacked_area', message: 'time_series_composition', focusHint: 'trend', weight: 0.94 },
  { keywords: /\b(stacked\s+column|stacked\s+bar)\b/i, chartHint: 'stacked_column', message: 'multi_series_comparison', weight: 0.93 },
  { keywords: /\b(horizontal\s+bar|bar\s+chart|bar\s+graph)\b/i, chartHint: 'horizontal_bar', message: 'item_comparison', weight: 0.91 },
  { keywords: /\b(clustered\s+column|column\s+chart|vertical\s+bar|grouped\s+bar)\b/i, chartHint: 'clustered_column', message: 'item_comparison', weight: 0.91 },
  { keywords: /\b(line\s+chart|line\s+graph)\b/i, chartHint: 'line', message: 'time_series_trend', focusHint: 'trend', weight: 0.91 },
  { keywords: /\b(donut|doughnut)\b/i, chartHint: 'donut', message: 'part_to_whole', weight: 0.92 },
  { keywords: /\bpie\b/i, chartHint: 'pie', message: 'part_to_whole', weight: 0.92 },
  { keywords: /\b(waterfall|bridge|ebitda\s+bridge|variance\s+bridge)\b/i, chartHint: 'waterfall', message: 'bridge_variance', weight: 0.95 },
  { keywords: /\b(marimekko|mekko|variable[\s-]width)\b/i, chartHint: 'marimekko', message: 'part_to_whole_2d', weight: 0.95 },
  { keywords: /\b(pareto|80[\s/-]?20|cumulative\s*%?|root\s*cause)\b/i, chartHint: 'pareto', message: 'pareto_80_20', weight: 0.95 },
  { keywords: /\b(funnel|conversion\s+drop|pipeline\s+stages?)\b/i, chartHint: 'funnel', message: 'stage_conversion', weight: 0.92 },
  { keywords: /\b(histogram|frequency\s+distribution|bin(s|ning)?)\b/i, chartHint: 'histogram', message: 'distribution', weight: 0.92 },
  { keywords: /\b(box\s*(&|and)?\s*whisker|boxplot|quartile|iqr|spread\s+by)\b/i, chartHint: 'boxplot', message: 'distribution', weight: 0.92 },
  { keywords: /\b(sunburst)\b/i, chartHint: 'sunburst', message: 'part_to_whole_hierarchy', weight: 0.93 },
  { keywords: /\b(treemap|hierarchy|nested)\b/i, chartHint: 'treemap', message: 'part_to_whole_hierarchy', weight: 0.92 },
  { keywords: /\b(slopegraph|before\s*(vs\.?|and)\s*after|shift\s+from)\b/i, chartHint: 'slopegraph', message: 'before_after_shift', weight: 0.92 },
  { keywords: /\b(scatter)\b/i, chartHint: 'scatter', message: 'correlation', focusHint: 'tradeoff', weight: 0.92 },
  { keywords: /\b(quadrant|trade[\s-]?off|high[\s-]margin\s*vs|correlat|relationship\s+between|outlier)\b/i, message: 'correlation', focusHint: 'tradeoff', weight: 0.9 },
  { keywords: /\b(bubble)\b/i, chartHint: 'bubble', message: 'correlation', focusHint: 'tradeoff', weight: 0.93 },
  { keywords: /\b(combo|dual[\s-]?axis|secondary\s+axis|column\s+and\s+line|bar\s+and\s+line)\b/i, chartHint: 'combo_dual_axis', message: 'multi_series_comparison', weight: 0.93 },
  { keywords: /\b(radar|spider)\b/i, chartHint: 'radar', message: 'multi_attribute_profile', weight: 0.88 },
  { keywords: /\b(map|choropleth|geo(graphic|spatial)?|by\s+state|by\s+country)\b/i, chartHint: 'filled_map', message: 'geospatial', weight: 0.92 },

  // Analytical message intents
  { keywords: /\b(share|%\s*distribution|percentage\s+distribution|percent\s+distribution|part[\s-]to[\s-]whole|segment\s+mix|composition|breakdown|distribution)\b/i, message: 'part_to_whole', focusHint: 'share', weight: 0.8 },
  { keywords: /\b(2d\s+share|revenue\s+share\s+and\s+margin|mix\s+and\s+profit|market\s+share\s+by\s+region)\b/i, message: 'part_to_whole_2d', focusHint: 'share', weight: 0.89 },
  { keywords: /\b(trend|over\s+time|monthly|quarterly|trajectory|growth\s+curve)\b/i, message: 'time_series_trend', focusHint: 'trend', weight: 0.8 },
  { keywords: /\b(mix\s+over\s+time|composition\s+over\s+time)\b/i, message: 'time_series_composition', focusHint: 'trend', weight: 0.85 },
  { keywords: /\b(rank|ranking|top\s+\d+|compare\s+items|leaderboard)\b/i, message: 'item_comparison', focusHint: 'top', weight: 0.75 },
  { keywords: /\b(lowest|lagging|bleeding|worst|bottom|underperform)\b/i, focusHint: 'bottom', weight: 0.6 },
];

const SHARE_LANGUAGE =
  /\b(share|distribution|breakdown|mix|composition|split|part[\s-]to[\s-]whole)\b|%\s*(?:distribution|share|breakdown|mix|split|of\b)/i;
const MULTI_METRIC_SAME_CHART =
  /(\bsales\b.*\b(profit|margin)\b|\b(profit|margin)\b.*\bsales\b|\brevenue\b.*\b(profit|margin)\b|\b(profit|margin)\b.*\brevenue\b|\bsame\s+chart\b|\bone\s+chart\b|\btogether\b|\bboth\b|\bby\s+[a-z0-9\s]+\s*(&|and)\s*[a-z0-9\s]+)/i;

export function classifyIntent(prompt: string): IntentResult {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return {
      prompt: '',
      inferredMessage: null,
      explicitChartHint: null,
      focusHint: 'default',
      matchedKeywords: [],
      confidence: 0,
    };
  }

  let bestMessage: AnalyticalMessage | null = null;
  let bestMessageWeight = 0;
  let bestChartHint: ChartType | null = null;
  let bestChartWeight = 0;
  let focusHint: FocusHint = 'default';
  const matchedKeywords: string[] = [];

  for (const rule of INTENT_RULES) {
    const match = trimmed.match(rule.keywords);
    if (match) {
      matchedKeywords.push(match[0]);
      if (rule.message && rule.weight > bestMessageWeight) {
        bestMessage = rule.message;
        bestMessageWeight = rule.weight;
      }
      if (rule.chartHint && rule.weight > bestChartWeight) {
        bestChartHint = rule.chartHint;
        bestChartWeight = rule.weight;
      }
      if (rule.focusHint && focusHint === 'default') {
        focusHint = rule.focusHint;
      }
    }
  }

  // Compositional natural-language check:
  // e.g. "segment % distribution by sales & profit in the same chart"
  if (
    !bestChartHint &&
    SHARE_LANGUAGE.test(trimmed) &&
    MULTI_METRIC_SAME_CHART.test(trimmed) &&
    bestMessageWeight < 0.89
  ) {
    bestMessage = 'part_to_whole_2d';
    bestMessageWeight = 0.89;
    focusHint = 'share';
    matchedKeywords.push('% distribution (multi-metric)');
  }

  return {
    prompt: trimmed,
    inferredMessage: bestMessage,
    explicitChartHint: bestChartHint,
    focusHint,
    matchedKeywords: Array.from(new Set(matchedKeywords)),
    confidence: Math.max(bestMessageWeight, bestChartWeight),
  };
}

function normalizeHeaderForMatch(header: string): string {
  return header
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function promptMatchScore(promptLower: string, header: string): number {
  const norm = normalizeHeaderForMatch(header);
  if (!norm) return 0;
  if (new RegExp(`\\b${norm.replace(/\s+/g, '\\s+')}s?\\b`, 'i').test(promptLower)) {
    return 2;
  }
  const words = norm.split(' ').filter((w) => w.length >= 3);
  if (words.length === 0) return 0;
  return words.some((w) => new RegExp(`\\b${w}s?\\b`, 'i').test(promptLower)) ? 1 : 0;
}

function headerUnitScale(header: string): number {
  const m = header.match(
    /\((?:[^)]*?)(?:(?:[$€£¥]|usd|eur|gbp|jpy|inr|cad|aud)\s*|\b)(k|m|b)\b[^)]*\)/i
  );
  if (!m) return 1;
  const suffix = m[1].toUpperCase();
  if (suffix === 'K') return 1e3;
  if (suffix === 'M') return 1e6;
  if (suffix === 'B') return 1e9;
  return 1;
}

function parseSimpleNumber(v: CellValue, colScale = 1): number {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim();
  if (!s) return Number.NaN;
  const neg = /^\(.*\)$/.test(s);
  const cleaned = s.replace(/[(),$€£¥%\s]/g, '');
  const m = cleaned.match(/^([+-]?\d+(?:\.\d+)?)([kmb])?$/i);
  if (!m) return Number.NaN;
  let num = parseFloat(m[1]);
  const suffix = (m[2] || '').toUpperCase();
  if (suffix === 'K') num = (num * 1e3) / colScale;
  else if (suffix === 'M') num = (num * 1e6) / colScale;
  else if (suffix === 'B') num = (num * 1e9) / colScale;
  return neg ? -Math.abs(num) : num;
}

/**
 * If a user prompt explicitly names specific columns from a wider sheet
 * (e.g. "segment % distribution by sales & profit" on a 7-column export),
 * projects the table to those columns and aggregates duplicate category rows.
 */
export function projectSheetForPrompt(rawData: CellValue[][], prompt: string): CellValue[][] {
  if (!prompt.trim() || rawData.length < 3) return rawData;
  const headers = rawData[0].map((h) => String(h ?? '').trim());
  const dataRows = rawData.slice(1);
  // Only project wide sheets (4+ columns) so 2-3 column tables (like Region/Product/Revenue
  // or Segment/Sales/Profit%) never lose an implicitly needed column.
  if (headers.length < 4) return rawData;

  const promptLower = prompt.toLowerCase();
  const matched: { idx: number; score: number }[] = [];
  headers.forEach((h, idx) => {
    const score = promptMatchScore(promptLower, h);
    if (score > 0) {
      matched.push({ idx, score });
    }
  });

  if (matched.length < 2) return rawData;

  // Classify matched columns into categorical vs numeric
  const isNumericCol = (colIdx: number) => {
    const nonEmpty = dataRows
      .map((r) => r[colIdx])
      .filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    if (nonEmpty.length === 0) return false;
    const numCount = nonEmpty.filter((v) => !Number.isNaN(parseSimpleNumber(v))).length;
    return numCount / nonEmpty.length >= 0.7;
  };

  const allMatchedCat = matched.filter((m) => !isNumericCol(m.idx));
  const matchedNum = matched.filter((m) => isNumericCol(m.idx)).map((m) => m.idx);

  if (allMatchedCat.length === 0 || matchedNum.length === 0) return rawData;

  // Prefer exact full-header matches (score 2) over weak partial-word matches (score 1)
  const hasExactCat = allMatchedCat.some((m) => m.score === 2);
  const keptCat = (hasExactCat ? allMatchedCat.filter((m) => m.score === 2) : allMatchedCat).map(
    (m) => m.idx
  );

  // Preserve all matched dimensions (e.g. Region + Product hierarchy, or Month + Region)
  const selectedCols = [...keptCat, ...matchedNum];
  const needsProjection = selectedCols.length < headers.length;

  // Only aggregate duplicate rows when projecting to a single grouping dimension
  const catIdx = keptCat[0];
  const catValues = dataRows.map((r) => String(r[catIdx] ?? '').trim()).filter(Boolean);
  const uniqueCats = new Set(catValues);
  const hasDuplicateCategories =
    keptCat.length === 1 && uniqueCats.size >= 1 && uniqueCats.size < catValues.length;

  if (!needsProjection && !hasDuplicateCategories) return rawData;

  if (!hasDuplicateCategories) {
    return [
      selectedCols.map((c) => rawData[0][c]),
      ...dataRows.map((r) => selectedCols.map((c) => r[c] ?? '')),
    ];
  }

  // Aggregate duplicate rows by category (sum values in header unit scale, average % rate columns)
  const isPercentCol = matchedNum.map((c) => {
    const h = headers[c].toLowerCase();
    return h.includes('%') || h.includes('margin') || h.includes('rate') || h.includes('pct');
  });
  const colScales = matchedNum.map((c) => headerUnitScale(headers[c]));

  const groups = new Map<string, { sums: number[]; counts: number[] }>();
  for (const r of dataRows) {
    const rawKey = String(r[catIdx] ?? '').trim();
    const hasNumeric = matchedNum.some((colIdx, mIdx) => !Number.isNaN(parseSimpleNumber(r[colIdx], colScales[mIdx])));
    if (!rawKey && !hasNumeric) continue;
    const key = rawKey || '(Unassigned)';
    let entry = groups.get(key);
    if (!entry) {
      entry = {
        sums: new Array(matchedNum.length).fill(0),
        counts: new Array(matchedNum.length).fill(0),
      };
      groups.set(key, entry);
    }
    matchedNum.forEach((colIdx, mIdx) => {
      const val = parseSimpleNumber(r[colIdx], colScales[mIdx]);
      if (!Number.isNaN(val)) {
        entry!.sums[mIdx] += val;
        entry!.counts[mIdx] += 1;
      }
    });
  }

  const outRows: CellValue[][] = [selectedCols.map((c) => rawData[0][c])];
  for (const [cat, entry] of groups.entries()) {
    const row: CellValue[] = [cat];
    matchedNum.forEach((_, mIdx) => {
      const cnt = entry.counts[mIdx];
      if (cnt === 0) {
        row.push('');
      } else if (isPercentCol[mIdx]) {
        row.push(`${(entry.sums[mIdx] / cnt).toFixed(1)}%`);
      } else {
        row.push(Number(entry.sums[mIdx].toPrecision(12)));
      }
    });
    outRows.push(row);
  }

  return outRows;
}
