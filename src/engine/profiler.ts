import {
  CellValue,
  ColumnKind,
  ColumnProfile,
  DataProfile,
  NumericUnit,
  ProfilerFacts,
} from './types';

const US_STATES = new Set([
  'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut',
  'delaware', 'florida', 'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa',
  'kansas', 'kentucky', 'louisiana', 'maine', 'maryland', 'massachusetts', 'michigan',
  'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska', 'nevada', 'new hampshire',
  'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio',
  'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota',
  'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington', 'west virginia',
  'wisconsin', 'wyoming', 'district of columbia',
  'al', 'ak', 'az', 'ar', 'ca', 'co', 'ct', 'de', 'fl', 'ga', 'hi', 'id', 'il', 'in',
  'ia', 'ks', 'ky', 'la', 'me', 'md', 'ma', 'mi', 'mn', 'ms', 'mo', 'mt', 'ne', 'nv',
  'nh', 'nj', 'nm', 'ny', 'nc', 'nd', 'oh', 'ok', 'or', 'pa', 'ri', 'sc', 'sd', 'tn',
  'tx', 'ut', 'vt', 'va', 'wa', 'wv', 'wi', 'wy', 'dc',
]);

const MONTH_TOKEN =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const DATE_PATTERNS = [
  new RegExp(`^${MONTH_TOKEN}[\\s\\-']*\\d{2,4}$`, 'i'),
  new RegExp(`^\\d{1,2}[-/\\s]${MONTH_TOKEN}[-/\\s]\\d{2,4}$`, 'i'),
  new RegExp(`^${MONTH_TOKEN}$`, 'i'),
  /^q[1-4][\s\-']*\d{2,4}$/i,
  /^fy\d{2,4}$/i,
  /^\d{4}-\d{2}(-\d{2})?$/,
  /^\d{1,2}\/\d{1,2}\/\d{2,4}$/,
  /^(week|wk|month|mo|day|year|yr)\s*\d+$/i,
];

const PURE_YEAR_PATTERN = /^(19|20)\d{2}$/;

const PERIOD_HEADER_PATTERN = /^(fy\d{2,4}|(19|20)\d{2}|q[1-4]\s*\d{2,4}|before|after|prior|current|baseline|target)$/i;

interface ParsedNumber {
  value: number;
  unitHint: NumericUnit | null;
  currencySymbol?: string;
  scaleSuffix?: string;
}

export function parseNumericCell(raw: CellValue): ParsedNumber | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    if (Number.isNaN(raw) || !Number.isFinite(raw)) return null;
    return { value: raw, unitHint: null };
  }
  const str = String(raw).trim();
  if (!str) return null;

  // Reject pure date strings like 2025-01 or 01/15/2025
  if (/^\d{4}-\d{2}/.test(str) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(str)) {
    return null;
  }

  let cleaned = str.replace(/,/g, '');
  let unitHint: NumericUnit | null = null;
  let currencySymbol: string | undefined;
  let scaleSuffix: string | undefined;

  if (cleaned.includes('%')) {
    unitHint = 'percent';
    cleaned = cleaned.replace(/%/g, '');
  }
  const currencyMatch = cleaned.match(/([$€£¥])/);
  if (currencyMatch) {
    unitHint = 'currency';
    currencySymbol = currencyMatch[1];
    cleaned = cleaned.replace(/[$€£¥]/g, '');
  }
  const suffixMatch = cleaned.match(/([KMB])$/i);
  if (suffixMatch) {
    scaleSuffix = suffixMatch[1].toUpperCase();
    cleaned = cleaned.slice(0, -1);
  }

  const num = Number(cleaned);
  if (Number.isNaN(num) || !Number.isFinite(num)) return null;
  return { value: num, unitHint, currencySymbol, scaleSuffix };
}

export function formatMetricValue(val: number, col?: ColumnProfile | null): string {
  const abs = Math.abs(val);
  const rounded = abs >= 100 ? Math.round(val).toLocaleString('en-US') : Number(val.toFixed(1)).toString();
  if (!col) return rounded;
  if (col.unit === 'percent') {
    return `${Number(val.toFixed(1))}%`;
  }
  if (col.unit === 'currency') {
    const sym = col.currencySymbol || '$';
    const suffix = col.scaleSuffix || '';
    const sign = val < 0 ? '-' : '';
    const absRounded = abs >= 100 ? Math.round(abs).toLocaleString('en-US') : Number(abs.toFixed(1)).toString();
    return `${sign}${sym}${absRounded}${suffix}`;
  }
  return rounded;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function computeStdDev(values: number[], mean: number): number {
  if (values.length < 2) return 0;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function computePearsonR(xs: number[], ys: number[]): number | null {
  const len = Math.min(xs.length, ys.length);
  const pairedX: number[] = [];
  const pairedY: number[] = [];
  for (let i = 0; i < len; i++) {
    if (!Number.isNaN(xs[i]) && !Number.isNaN(ys[i])) {
      pairedX.push(xs[i]);
      pairedY.push(ys[i]);
    }
  }
  const n = pairedX.length;
  if (n < 3) return null;
  const meanX = pairedX.reduce((a, b) => a + b, 0) / n;
  const meanY = pairedY.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = pairedX[i] - meanX;
    const dy = pairedY[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return null;
  return num / Math.sqrt(denX * denY);
}

function inferUnitFromHeader(header: string, cellHints: (NumericUnit | null)[], currencySymbol?: string, scaleSuffix?: string): {
  unit: NumericUnit;
  currencySymbol?: string;
  scaleSuffix?: string;
  looksLikeRate: boolean;
} {
  const h = header.toLowerCase();
  const hasPercentHint = cellHints.some((u) => u === 'percent');
  const hasCurrencyHint = cellHints.some((u) => u === 'currency');

  const isRateHeader = /(margin|rate|ratio|conversion|retention|churn|growth|yoy|roi|ctr|yield|profit\s*%)/i.test(h);
  const isPercentHeader = /(%|percent|pct|share|mix|distribution|margin|rate)/i.test(h);
  const isCurrencyHeader = /(\$|€|£|revenue|sales|arr|ebitda|profit(?!\s*%)|cost|spend|budget|price|value|mrr)/i.test(h);

  let inferredScale = scaleSuffix;
  if (!inferredScale) {
    if (/\(\$m\)|\(\$mm\)|\bm\b/i.test(h)) inferredScale = 'M';
    else if (/\(\$k\)|\bk\b/i.test(h)) inferredScale = 'K';
    else if (/\(\$b\)|\bb\b/i.test(h)) inferredScale = 'B';
  }

  if (hasPercentHint || (isPercentHeader && !hasCurrencyHint)) {
    return { unit: 'percent', looksLikeRate: isRateHeader };
  }
  if (hasCurrencyHint || isCurrencyHeader) {
    return {
      unit: 'currency',
      currencySymbol: currencySymbol || '$',
      scaleSuffix: inferredScale,
      looksLikeRate: false,
    };
  }
  if (/(count|tickets|orders|users|leads|deals|units|customers|visitors|signups)/i.test(h)) {
    return { unit: 'count', looksLikeRate: false };
  }
  return { unit: 'raw', looksLikeRate: isRateHeader };
}

function isDateColumn(header: string, rawValues: string[]): boolean {
  if (rawValues.length === 0) return false;
  const h = header.toLowerCase();
  const headerSuggestsDate =
    /\b(date|month|quarter|year|period|week|day|fy)\b/i.test(h) &&
    !/\b(ms|sec|min|hour|hr|duration|latency|response|delivery|cycle)\b/i.test(h);
  const matchCount = rawValues.filter(
    (v) =>
      DATE_PATTERNS.some((p) => p.test(v.trim())) ||
      (headerSuggestsDate && PURE_YEAR_PATTERN.test(v.trim()))
  ).length;
  const ratio = matchCount / rawValues.length;
  return ratio >= 0.75 || (headerSuggestsDate && ratio >= 0.5);
}

function isGeoColumn(header: string, rawValues: string[]): boolean {
  if (rawValues.length < 3) return false;
  const h = header.toLowerCase();
  const geoHeader = /(state|country|region|territory|location|province)/i.test(h);
  const matchCount = rawValues.filter((v) => US_STATES.has(v.trim().toLowerCase())).length;
  const ratio = matchCount / rawValues.length;
  return ratio >= 0.7 || (geoHeader && ratio >= 0.5);
}

export function profileSheet(rawData: CellValue[][]): DataProfile {
  const nonEmptyRows = rawData.filter((r) => r && r.some((c) => c !== null && c !== undefined && String(c).trim() !== ''));
  const headers = (nonEmptyRows[0] || []).map((h, i) => (h !== null && h !== undefined && String(h).trim() ? String(h).trim() : `Column ${i + 1}`));
  const rows = nonEmptyRows.slice(1);
  const rowCount = rows.length;
  const colCount = headers.length;

  const columns: ColumnProfile[] = headers.map((name, colIdx) => {
    const rawValues = rows.map((r) => (r[colIdx] !== null && r[colIdx] !== undefined ? String(r[colIdx]).trim() : ''));
    const nonEmptyRaw = rawValues.filter((v) => v !== '');

    const parsed = rows.map((r) => parseNumericCell(r[colIdx]));
    const validParsed = parsed.filter((p): p is ParsedNumber => p !== null);
    const numericRatio = nonEmptyRaw.length > 0 ? validParsed.length / nonEmptyRaw.length : 0;

    let kind: ColumnKind = 'categorical';
    if (isDateColumn(name, nonEmptyRaw)) {
      kind = 'date';
    } else if (numericRatio >= 0.8 && nonEmptyRaw.length > 0) {
      kind = 'numeric';
    } else if (isGeoColumn(name, nonEmptyRaw)) {
      kind = 'geo';
    }

    // Normalize mixed K/M/B scale suffixes in the same column to a single canonical scale
    const SCALE_MULT: Record<string, number> = { '': 1, K: 1e3, M: 1e6, B: 1e9 };
    const SCALE_ORDER = ['', 'K', 'M', 'B'];
    let headerScale = '';
    if (/\(\s*\$?\s*(?:m|mm|mn|millions?)\s*\)|\$\s*m\b|\bin\s+millions?\b/i.test(name)) headerScale = 'M';
    else if (/\(\s*\$?\s*(?:k|thousands?)\s*\)|\$\s*k\b|\bin\s+thousands?\b/i.test(name)) headerScale = 'K';
    else if (/\(\s*\$?\s*(?:b|bn|billions?)\s*\)|\$\s*b\b|\bin\s+billions?\b/i.test(name)) headerScale = 'B';

    const distinctScales = new Set(validParsed.map((p) => p.scaleSuffix || headerScale));
    let canonicalScale: string | undefined =
      validParsed.find((p) => p.scaleSuffix)?.scaleSuffix || headerScale || undefined;
    if (distinctScales.size > 1) {
      let maxRank = 0;
      for (const sc of distinctScales) {
        const rank = SCALE_ORDER.indexOf(sc);
        if (rank > maxRank) maxRank = rank;
      }
      canonicalScale = SCALE_ORDER[maxRank] || undefined;
    }
    const targetDivisor = SCALE_MULT[canonicalScale || ''] || 1;

    // Keep numericValues row-aligned with rows/labels (NaN for blank cells)
    const numericValues =
      kind === 'numeric'
        ? parsed.map((p) => {
            if (!p) return Number.NaN;
            if (distinctScales.size <= 1) return p.value;
            const mult = SCALE_MULT[p.scaleSuffix || headerScale] || 1;
            return (p.value * mult) / targetDivisor;
          })
        : [];
    const validNumbers = numericValues.filter((v) => !Number.isNaN(v));
    const sum = validNumbers.reduce((a, b) => a + b, 0);
    const mean = validNumbers.length > 0 ? sum / validNumbers.length : 0;
    const min = validNumbers.length > 0 ? Math.min(...validNumbers) : 0;
    const max = validNumbers.length > 0 ? Math.max(...validNumbers) : 0;
    const median = computeMedian(validNumbers);
    const stdDev = computeStdDev(validNumbers, mean);
    const hasNegatives = validNumbers.some((v) => v < 0);

    const uniqueValues = Array.from(new Set(nonEmptyRaw));
    const cardinality = uniqueValues.length;

    let isMonotonicIncreasing = validNumbers.length >= 3;
    let isMonotonicDecreasing = validNumbers.length >= 3;
    for (let i = 1; i < validNumbers.length; i++) {
      if (validNumbers[i] < validNumbers[i - 1]) isMonotonicIncreasing = false;
      if (validNumbers[i] > validNumbers[i - 1]) isMonotonicDecreasing = false;
    }

    const firstCurrency = validParsed.find((p) => p.currencySymbol)?.currencySymbol;
    const unitInfo =
      kind === 'numeric'
        ? inferUnitFromHeader(name, validParsed.map((p) => p.unitHint), firstCurrency, canonicalScale)
        : { unit: 'raw' as NumericUnit, looksLikeRate: false };

    const looksLikeNormalizedScore =
      kind === 'numeric' &&
      !hasNegatives &&
      max <= 100 &&
      min >= 0 &&
      /(score|rating|index|capability|maturity)/i.test(name);

    return {
      name,
      index: colIdx,
      kind,
      unit: unitInfo.unit,
      currencySymbol: unitInfo.currencySymbol,
      scaleSuffix: unitInfo.scaleSuffix,
      numericValues,
      rawValues,
      min,
      max,
      sum,
      mean,
      median,
      stdDev,
      hasNegatives,
      cardinality,
      uniqueValues,
      isMonotonicIncreasing,
      isMonotonicDecreasing,
      looksLikeRate: unitInfo.looksLikeRate,
      looksLikeNormalizedScore,
    };
  });

  const categoricalCols = columns.filter((c) => c.kind === 'categorical');
  const numericCols = columns.filter((c) => c.kind === 'numeric');
  const dateCols = columns.filter((c) => c.kind === 'date');
  const geoCols = columns.filter((c) => c.kind === 'geo');

  const primaryCategoryCol = categoricalCols[0] || geoCols[0] || dateCols[0] || null;
  const primaryMetricCol = numericCols[0] || null;
  const secondaryMetricCol = numericCols[1] || null;

  // Part-to-whole sum-to-100% check
  let sumsTo100 = false;
  let isOverlappingPercent = false;
  if (primaryMetricCol && !primaryMetricCol.hasNegatives && !primaryMetricCol.looksLikeRate && rowCount >= 2) {
    const s = primaryMetricCol.sum;
    if ((s >= 96 && s <= 104) || (s >= 0.96 && s <= 1.04)) {
      sumsTo100 = true;
    } else if (primaryMetricCol.unit === 'percent' && s > 105) {
      isOverlappingPercent = true;
    }
  }

  // Unit / scale mismatch across first two numeric columns
  let hasUnitMismatch = false;
  if (primaryMetricCol && secondaryMetricCol) {
    const differentUnits = primaryMetricCol.unit !== secondaryMetricCol.unit;
    const differentCurrencyScale =
      primaryMetricCol.unit === 'currency' &&
      secondaryMetricCol.unit === 'currency' &&
      (primaryMetricCol.scaleSuffix || '') !== (secondaryMetricCol.scaleSuffix || '');
    const scaleRatio =
      Math.max(Math.abs(primaryMetricCol.max), 0.0001) /
      Math.max(Math.abs(secondaryMetricCol.max), 0.0001);
    const extremeScaleGap = scaleRatio > 15 || scaleRatio < 1 / 15;
    if (
      differentCurrencyScale ||
      (differentUnits &&
        (primaryMetricCol.unit === 'percent' ||
          secondaryMetricCol.unit === 'percent' ||
          extremeScaleGap))
    ) {
      hasUnitMismatch = true;
    }
  }

  // Bridge / Waterfall detection
  let hasBridgeStructure = false;
  if (primaryCategoryCol && primaryMetricCol && numericCols.length === 1 && rowCount >= 4 && primaryMetricCol.hasNegatives) {
    const firstLabel = (primaryCategoryCol.rawValues[0] || '').toLowerCase();
    const lastLabel = (primaryCategoryCol.rawValues[rowCount - 1] || '').toLowerCase();
    const startMatch = /(start|begin|open|q[1-4]|fy\d{2}|base|prior|initial)/i.test(firstLabel);
    const endMatch = /(end|close|total|net|q[1-4]|fy\d{2}|final|ending)/i.test(lastLabel);
    if (startMatch && endMatch) {
      hasBridgeStructure = true;
    }
  }

  // Funnel detection
  let hasFunnelStructure = false;
  if (
    primaryCategoryCol &&
    primaryMetricCol &&
    numericCols.length === 1 &&
    rowCount >= 3 &&
    rowCount <= 8 &&
    !primaryMetricCol.hasNegatives &&
    primaryMetricCol.isMonotonicDecreasing &&
    !sumsTo100
  ) {
    const headerOrLabels = `${primaryCategoryCol.name} ${primaryCategoryCol.rawValues.join(' ')}`.toLowerCase();
    if (/(stage|funnel|pipeline|lead|visit|mql|sql|demo|proposal|closed|won|signup|convert|step)/i.test(headerOrLabels)) {
      hasFunnelStructure = true;
    }
  }

  // Hierarchy detection (2+ categorical columns where col 0 groups col 1)
  const hasHierarchy =
    categoricalCols.length >= 2 &&
    numericCols.length >= 1 &&
    !numericCols[0].hasNegatives &&
    categoricalCols[0].cardinality >= 2 &&
    categoricalCols[0].cardinality < rowCount &&
    categoricalCols[1].cardinality >= 2;

  // Two-period before/after detection (1 category + 2 numeric columns with period headers)
  const hasTwoPeriodColumns =
    categoricalCols.length === 1 &&
    dateCols.length === 0 &&
    numericCols.length === 2 &&
    !hasUnitMismatch &&
    PERIOD_HEADER_PATTERN.test(numericCols[0].name.trim()) &&
    PERIOD_HEADER_PATTERN.test(numericCols[1].name.trim());

  // Grouped raw distribution (e.g., 4 carriers x 15 orders each -> Box & Whisker)
  const hasGroupedDistribution =
    categoricalCols.length === 1 &&
    numericCols.length === 1 &&
    rowCount >= 20 &&
    categoricalCols[0].cardinality >= 2 &&
    categoricalCols[0].cardinality <= 8 &&
    rowCount / categoricalCols[0].cardinality >= 5;

  // 2D Composition Matrix (1 category + 3+ positive numeric columns with same unit representing sub-segment mix)
  const has2DCompositionMatrix =
    categoricalCols.length === 1 &&
    dateCols.length === 0 &&
    numericCols.length >= 3 &&
    numericCols.every((c) => !c.hasNegatives && c.unit === numericCols[0].unit) &&
    rowCount >= 3 &&
    rowCount <= 7;

  // Correlation between first 2 numeric cols
  const correlationR =
    primaryMetricCol && secondaryMetricCol
      ? computePearsonR(primaryMetricCol.numericValues, secondaryMetricCol.numericValues)
      : null;

  // Build verified ProfilerFacts for zero-hallucination grounding
  const facts = buildProfilerFacts({
    rowCount,
    primaryCategoryCol,
    primaryMetricCol,
    secondaryMetricCol,
    hasBridgeStructure,
    hasFunnelStructure,
    correlationR,
  });

  return {
    headers,
    rows,
    rowCount,
    colCount,
    columns,
    categoricalCols,
    numericCols,
    dateCols,
    geoCols,
    primaryCategoryCol,
    primaryMetricCol,
    secondaryMetricCol,
    sumsTo100,
    isOverlappingPercent,
    hasUnitMismatch,
    hasBridgeStructure,
    hasFunnelStructure,
    hasHierarchy,
    hasTwoPeriodColumns,
    hasGroupedDistribution,
    has2DCompositionMatrix,
    correlationR,
    facts,
  };
}

function buildProfilerFacts(args: {
  rowCount: number;
  primaryCategoryCol: ColumnProfile | null;
  primaryMetricCol: ColumnProfile | null;
  secondaryMetricCol: ColumnProfile | null;
  hasBridgeStructure: boolean;
  hasFunnelStructure: boolean;
  correlationR: number | null;
}): ProfilerFacts {
  const {
    rowCount,
    primaryCategoryCol,
    primaryMetricCol,
    secondaryMetricCol,
    hasBridgeStructure,
    hasFunnelStructure,
    correlationR,
  } = args;

  const verifiedNumbers: string[] = [];
  const register = (s: string) => {
    const matches = s.match(/-?\d+(\.\d+)?/g);
    if (matches) verifiedNumbers.push(...matches);
  };

  if (!primaryMetricCol || primaryMetricCol.numericValues.length === 0) {
    return {
      rowCount,
      primaryMetricName: 'Value',
      primaryCategoryName: primaryCategoryCol?.name || 'Item',
      topLabel: 'N/A',
      topValue: 0,
      topValueFormatted: '0',
      bottomLabel: 'N/A',
      bottomValue: 0,
      bottomValueFormatted: '0',
      total: 0,
      totalFormatted: '0',
      topSharePct: 0,
      top2SharePct: 0,
      verifiedNumbers: ['0'],
    };
  }

  const vals = primaryMetricCol.numericValues;
  const labels = primaryCategoryCol ? primaryCategoryCol.rawValues : vals.map((_, i) => `Row ${i + 1}`);
  const pairs = vals
    .map((v, i) => ({ label: labels[i] || `Row ${i + 1}`, value: v, idx: i }))
    .filter((p) => !Number.isNaN(p.value));
  if (pairs.length === 0) {
    return {
      rowCount,
      primaryMetricName: primaryMetricCol.name,
      primaryCategoryName: primaryCategoryCol?.name || 'Item',
      topLabel: 'N/A',
      topValue: 0,
      topValueFormatted: '0',
      bottomLabel: 'N/A',
      bottomValue: 0,
      bottomValueFormatted: '0',
      total: 0,
      totalFormatted: '0',
      topSharePct: 0,
      top2SharePct: 0,
      verifiedNumbers: ['0'],
    };
  }
  const sorted = [...pairs].sort((a, b) => b.value - a.value);

  const top = sorted[0];
  const bottom = sorted[sorted.length - 1];
  const total = primaryMetricCol.sum;
  const positiveTotal = pairs.filter((p) => p.value > 0).reduce((a, p) => a + p.value, 0);
  const topSharePct = positiveTotal > 0 ? Number(((top.value / positiveTotal) * 100).toFixed(1)) : 0;
  const top2SharePct =
    positiveTotal > 0 && sorted.length >= 2
      ? Number((((sorted[0].value + sorted[1].value) / positiveTotal) * 100).toFixed(1))
      : topSharePct;

  const topValueFormatted = formatMetricValue(top.value, primaryMetricCol);
  const bottomValueFormatted = formatMetricValue(bottom.value, primaryMetricCol);
  const totalFormatted = formatMetricValue(total, primaryMetricCol);

  register(topValueFormatted);
  register(bottomValueFormatted);
  register(totalFormatted);
  register(String(topSharePct));
  register(String(top2SharePct));
  register(String(rowCount));
  for (const p of pairs) register(formatMetricValue(p.value, primaryMetricCol));
  for (const lbl of labels) register(lbl);

  const facts: ProfilerFacts = {
    rowCount,
    primaryMetricName: primaryMetricCol.name,
    primaryCategoryName: primaryCategoryCol?.name || 'Category',
    topLabel: top.label,
    topValue: top.value,
    topValueFormatted,
    bottomLabel: bottom.label,
    bottomValue: bottom.value,
    bottomValueFormatted,
    total,
    totalFormatted,
    topSharePct,
    top2SharePct,
    verifiedNumbers,
  };

  if (secondaryMetricCol && secondaryMetricCol.numericValues.length === vals.length) {
    const sVals = secondaryMetricCol.numericValues;
    const sPairs = sVals
      .map((v, i) => ({ label: labels[i] || `Row ${i + 1}`, value: v, idx: i }))
      .filter((p) => !Number.isNaN(p.value));
    if (sPairs.length > 0) {
      const sSorted = [...sPairs].sort((a, b) => b.value - a.value);
      const sTop = sSorted[0];
      const sBot = sSorted[sSorted.length - 1];
      const gap = Number((sTop.value - sBot.value).toFixed(1));
      const gapSuffix = secondaryMetricCol.unit === 'percent' ? 'pp' : '';

      facts.secondaryMetricName = secondaryMetricCol.name;
      facts.secondaryTopLabel = sTop.label;
      facts.secondaryTopValueFormatted = formatMetricValue(sTop.value, secondaryMetricCol);
      facts.secondaryBottomLabel = sBot.label;
      facts.secondaryBottomValueFormatted = formatMetricValue(sBot.value, secondaryMetricCol);
      facts.secondaryGapFormatted = `${gap}${gapSuffix}`;

      register(facts.secondaryTopValueFormatted);
      register(facts.secondaryBottomValueFormatted);
      register(facts.secondaryGapFormatted);
      for (const sp of sPairs) register(formatMetricValue(sp.value, secondaryMetricCol));

      // Simple residual outlier check (e.g., low volume but high margin)
      const meanX = primaryMetricCol.mean;
      const meanY = secondaryMetricCol.mean;
      const outlierCandidate = pairs.find(
        (p) => p.value < meanX && !Number.isNaN(sVals[p.idx]) && sVals[p.idx] > meanY
      );
      if (outlierCandidate) {
        const sValFmt = formatMetricValue(sVals[outlierCandidate.idx], secondaryMetricCol);
        facts.outlierLabel = outlierCandidate.label;
        facts.outlierDetail = `${outlierCandidate.label} (${formatMetricValue(outlierCandidate.value, primaryMetricCol)}, ${sValFmt})`;
        register(sValFmt);
      }
    }
  }

  if (correlationR !== null) {
    facts.correlationR = Number(correlationR.toFixed(2));
    register(String(facts.correlationR));
  }

  if (hasBridgeStructure && vals.length >= 2) {
    const startVal = vals[0];
    const endVal = vals[vals.length - 1];
    const delta = endVal - startVal;
    facts.bridgeStartFormatted = formatMetricValue(startVal, primaryMetricCol);
    facts.bridgeEndFormatted = formatMetricValue(endVal, primaryMetricCol);
    facts.bridgeDeltaFormatted = `${delta >= 0 ? '+' : ''}${formatMetricValue(delta, primaryMetricCol)}`;
    register(facts.bridgeStartFormatted);
    register(facts.bridgeEndFormatted);
    register(facts.bridgeDeltaFormatted);
  }

  if (hasFunnelStructure && vals.length >= 2 && vals[0] > 0) {
    const conv = Number(((vals[vals.length - 1] / vals[0]) * 100).toFixed(1));
    facts.funnelConversionPct = conv;
    register(String(conv));
  }

  return facts;
}
