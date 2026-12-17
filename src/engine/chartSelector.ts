import { classifyIntent, projectSheetForPrompt } from './intentClassifier';
import { profileSheet } from './profiler';
import {
  AnalyticalMessage,
  CHART_METADATA,
  CellValue,
  ChartCandidate,
  ChartDecision,
  ChartType,
  DataProfile,
  FactVerification,
  IntentResult,
  MESSAGE_LABELS,
  McKinseySynthesis,
  RejectedChart,
} from './types';

function makeCandidate(
  chartType: ChartType,
  score: number,
  reasons: string[],
  opts?: { isGuardrailAdjusted?: boolean; adjustmentNote?: string }
): ChartCandidate {
  return {
    chartType,
    label: CHART_METADATA[chartType].label,
    excelCategory: CHART_METADATA[chartType].excelCategory,
    score,
    reasons,
    ...opts,
  };
}

function makeRejection(chartType: ChartType, reason: string, ruleId: string): RejectedChart {
  return {
    chartType,
    label: CHART_METADATA[chartType].label,
    reason,
    ruleId,
  };
}

export function verifyFactsInText(text: string, verifiedNumbers: string[]): FactVerification {
  const tokens = text.match(/-?\d+(\.\d+)?/g) || [];
  const allowed = new Set(verifiedNumbers.map((n) => String(Number(n))));
  const ungroundedTokens: string[] = [];

  for (const tok of tokens) {
    const normalized = String(Number(tok));
    if (!allowed.has(normalized) && !allowed.has(tok)) {
      ungroundedTokens.push(tok);
    }
  }

  return {
    verified: ungroundedTokens.length === 0,
    checkedTokens: tokens,
    ungroundedTokens,
  };
}

function buildMcKinseySynthesis(
  chart: ChartCandidate,
  message: AnalyticalMessage,
  profile: DataProfile,
  intent: IntentResult
): McKinseySynthesis {
  const f = profile.facts;
  const descriptiveTitle = `${f.primaryMetricName}${f.secondaryMetricName ? ` & ${f.secondaryMetricName}` : ''} by ${f.primaryCategoryName}`;

  let actionTitle = descriptiveTitle;
  let subtitle = `${MESSAGE_LABELS[message]} • ${chart.label}`;
  let focalLabel = f.topLabel;
  let focalIndex = profile.primaryCategoryCol
    ? Math.max(0, profile.primaryCategoryCol.rawValues.indexOf(f.topLabel))
    : 0;
  let keyCallout = `Top: ${f.topLabel} (${f.topValueFormatted})`;

  if (intent.focusHint === 'bottom') {
    focalLabel = f.bottomLabel;
    focalIndex = profile.primaryCategoryCol
      ? Math.max(0, profile.primaryCategoryCol.rawValues.indexOf(f.bottomLabel))
      : 0;
  } else if (intent.focusHint === 'outlier' && f.outlierLabel) {
    focalLabel = f.outlierLabel;
    focalIndex = profile.primaryCategoryCol
      ? Math.max(0, profile.primaryCategoryCol.rawValues.indexOf(f.outlierLabel))
      : 0;
  }

  switch (message) {
    case 'part_to_whole':
      actionTitle = `${f.topLabel} leads at ${f.topSharePct}% share; top 2 segments capture ${f.top2SharePct}%`;
      keyCallout = `Top 2 = ${f.top2SharePct}% of total`;
      break;
    case 'part_to_whole_hierarchy':
      actionTitle = `${f.topLabel} dominates total ${f.primaryMetricName} (${f.totalFormatted})`;
      keyCallout = `Total: ${f.totalFormatted}`;
      break;
    case 'part_to_whole_2d':
      actionTitle = `${f.topLabel} anchors ${f.primaryMetricName} (${f.topValueFormatted}) across segment mix`;
      keyCallout = `Leader: ${f.topLabel} (${f.topValueFormatted})`;
      break;
    case 'multi_series_comparison':
      if (
        profile.hasUnitMismatch &&
        f.secondaryMetricName &&
        f.secondaryTopLabel &&
        f.secondaryTopValueFormatted &&
        f.secondaryBottomLabel &&
        f.secondaryBottomValueFormatted
      ) {
        if (f.secondaryTopLabel === f.topLabel) {
          actionTitle = `${f.topLabel} leads ${f.primaryMetricName} (${f.topValueFormatted}) & ${f.secondaryMetricName} (${f.secondaryTopValueFormatted}); ${f.secondaryBottomLabel} lags at ${f.secondaryBottomValueFormatted}`;
        } else {
          actionTitle = `${f.topLabel} leads ${f.primaryMetricName} (${f.topValueFormatted}), while ${f.secondaryTopLabel} leads ${f.secondaryMetricName} (${f.secondaryTopValueFormatted}); ${f.secondaryBottomLabel} lags at ${f.secondaryBottomValueFormatted}`;
        }
        keyCallout = `${f.secondaryGapFormatted} margin spread`;
      } else {
        actionTitle = `${f.topLabel} leads ${f.primaryMetricName} at ${f.topValueFormatted} vs. ${f.bottomLabel} (${f.bottomValueFormatted})`;
        keyCallout = `Leader: ${f.topLabel}`;
      }
      break;
    case 'correlation':
      if (f.secondaryMetricName && f.outlierDetail) {
        actionTitle = `${f.topLabel} leads volume (${f.topValueFormatted}) & ${f.secondaryMetricName}; ${f.outlierDetail} outperforms on efficiency`;
        keyCallout = f.correlationR !== undefined ? `r = ${f.correlationR}` : `Outlier: ${f.outlierLabel}`;
      } else if (f.correlationR !== undefined) {
        actionTitle = `${f.primaryMetricName} & ${f.secondaryMetricName || 'Metric 2'} move together (r = ${f.correlationR}); ${f.topLabel} leads at ${f.topValueFormatted}`;
        keyCallout = `r = ${f.correlationR}`;
      }
      break;
    case 'time_series_trend':
      actionTitle = `${f.primaryMetricName} peaks in ${f.topLabel} at ${f.topValueFormatted} (low: ${f.bottomValueFormatted} in ${f.bottomLabel})`;
      keyCallout = `Peak: ${f.topValueFormatted}`;
      break;
    case 'time_series_composition':
      actionTitle = `${f.primaryMetricName} reaches ${f.topValueFormatted} in ${f.topLabel} as mix shifts across ${f.rowCount} periods`;
      keyCallout = `${f.rowCount} periods tracked`;
      break;
    case 'before_after_shift':
      actionTitle = `${f.topLabel} remains largest (${f.topValueFormatted}) across both periods; ${f.bottomLabel} trails at ${f.bottomValueFormatted}`;
      keyCallout = `2-period comparison`;
      break;
    case 'bridge_variance':
      actionTitle = `${f.primaryMetricName} moves from ${f.bridgeStartFormatted || f.bottomValueFormatted} to ${f.bridgeEndFormatted || f.topValueFormatted} (${f.bridgeDeltaFormatted || 'net change'})`;
      keyCallout = `Net: ${f.bridgeDeltaFormatted || f.topValueFormatted}`;
      break;
    case 'stage_conversion':
      actionTitle = `Pipeline narrows from ${f.topValueFormatted} (${f.topLabel}) to ${f.bottomValueFormatted} (${f.bottomLabel}) — ${f.funnelConversionPct ?? 0}% end-to-end`;
      keyCallout = `${f.funnelConversionPct ?? 0}% conversion`;
      break;
    case 'distribution':
      actionTitle = `${f.primaryMetricName} across ${f.rowCount} records ranges from ${f.bottomValueFormatted} to ${f.topValueFormatted}`;
      keyCallout = `n = ${f.rowCount} observations`;
      break;
    case 'pareto_80_20':
      actionTitle = `${f.topLabel} (${f.topSharePct}%) and #2 drive ${f.top2SharePct}% of total ${f.primaryMetricName}`;
      keyCallout = `Top 2 = ${f.top2SharePct}%`;
      break;
    case 'geospatial':
      actionTitle = `${f.topLabel} leads all regions at ${f.topValueFormatted} (${f.topSharePct}% of ${f.totalFormatted} total)`;
      keyCallout = `#1: ${f.topLabel}`;
      break;
    case 'multi_attribute_profile':
      actionTitle = `${f.topLabel} scores highest at ${f.topValueFormatted} across ${f.rowCount} capability dimensions`;
      keyCallout = `Top score: ${f.topValueFormatted}`;
      break;
    default:
      actionTitle = `${f.topLabel} ranks #1 in ${f.primaryMetricName} at ${f.topValueFormatted} (${f.bottomLabel} lowest at ${f.bottomValueFormatted})`;
      keyCallout = `#1: ${f.topLabel}`;
      break;
  }

  // Post-generation Fact Gate
  const verifiedPool = [...f.verifiedNumbers, '1', '2', '80', '20', '100'];
  const verification = verifyFactsInText(actionTitle, verifiedPool);
  if (!verification.verified) {
    actionTitle = `${f.topLabel} leads ${f.primaryMetricName} at ${f.topValueFormatted}`;
  }

  const finalVerification = verifyFactsInText(actionTitle, verifiedPool);

  return {
    actionTitle,
    descriptiveTitle,
    subtitle,
    focalLabel,
    focalIndex,
    keyCallout,
    rationale: chart.reasons.join(' '),
    factVerification: finalVerification,
  };
}

export function selectChart(rawData: CellValue[][], prompt = ''): ChartDecision {
  const effectiveData = projectSheetForPrompt(rawData, prompt);
  const profile = profileSheet(effectiveData);
  const intent = classifyIntent(prompt);

  const candidates: ChartCandidate[] = [];
  const rejected: RejectedChart[] = [];

  const n = profile.rowCount;
  const numCols = profile.numericCols.length;
  const hasDate = profile.dateCols.length >= 1;
  const hasGeo = profile.geoCols.length >= 1;

  let message: AnalyticalMessage = 'item_comparison';
  let branchId = 'B4';
  let branchRule = 'Item Comparison (Ranking)';
  let baselineFailureReason = 'Current Excel Copilot defaults to a generic unranked vertical column chart without executive hierarchy.';

  // ── BRANCH 9: Bridge / Waterfall ─────────────────────────────────────────────
  if (
    profile.hasBridgeStructure ||
    (intent.inferredMessage === 'bridge_variance' &&
      profile.primaryCategoryCol !== null &&
      numCols >= 1 &&
      n >= 3)
  ) {
    message = 'bridge_variance';
    branchId = 'B9';
    branchRule = 'Ordered Start -> +/- Drivers -> End variance structure';
    candidates.push(
      makeCandidate('waterfall', 96, [
        'Detected Start-to-End bridge structure with positive and negative variance drivers.',
        'Waterfall preserves cumulative running totals from opening to closing value.',
      ]),
      makeCandidate('horizontal_bar', 68, ['Can show individual driver deltas, though loses cumulative running total.'])
    );
    rejected.push(
      makeRejection('pie', 'Negative variance drivers cannot be plotted in a Pie/Donut.', 'G-NEG-PIE'),
      makeRejection('clustered_column', 'Standard column chart fails to connect cumulative start-to-end totals.', 'G-BRIDGE-COL')
    );
    baselineFailureReason = 'Current Copilot plots signed variance steps as disconnected vertical bars from zero, hiding the cumulative bridge.';
  }
  // ── BRANCH 10: Stage Conversion / Funnel ─────────────────────────────────────
  else if (
    profile.hasFunnelStructure ||
    (intent.inferredMessage === 'stage_conversion' &&
      profile.primaryCategoryCol !== null &&
      numCols === 1 &&
      n >= 3 &&
      !profile.primaryMetricCol?.hasNegatives)
  ) {
    message = 'stage_conversion';
    branchId = 'B10';
    branchRule = 'Ordered pipeline stages with monotonically decreasing counts';
    candidates.push(
      makeCandidate('funnel', 95, [
        `Detected ${n} ordered stages with monotonically decreasing volume (${profile.facts.funnelConversionPct ?? 0}% end-to-end conversion).`,
        'Funnel highlights stage-to-stage drop-off immediately.',
      ]),
      makeCandidate('horizontal_bar', 74, ['Alternative ranked view if exact bar length comparison is prioritized.'])
    );
    rejected.push(
      makeRejection('pie', 'Funnel stages are sequential subsets of the top stage, not mutually exclusive parts of 100%.', 'G-FUNNEL-PIE')
    );
    baselineFailureReason = 'Current Copilot renders sequential conversion stages as a generic bar chart without stage-to-stage drop-off cues.';
  }
  // ── BRANCH 15: Geospatial ────────────────────────────────────────────────────
  else if (hasGeo) {
    message = 'geospatial';
    branchId = 'B15';
    branchRule = 'Recognized geographic entities (US states / regions) + numeric metric';
    candidates.push(
      makeCandidate('filled_map', 94, [
        `Detected ${profile.geoCols[0]?.cardinality || n} recognized geographic regions.`,
        'Filled Map (Choropleth) reveals regional clusters and spatial concentration at a glance.',
      ]),
      makeCandidate('horizontal_bar', 82, ['Pair with sorted Horizontal Bar when exact rank differences between states matter.'])
    );
    rejected.push(
      makeRejection('pie', `Too many geographic regions (${n}) for a readable Pie/Donut.`, 'G-CARD-PIE')
    );
    baselineFailureReason = 'Current Copilot defaults to a crowded vertical bar chart with rotated state labels instead of a native Filled Map.';
  }
  // ── BRANCH 2: Hierarchical Part-to-Whole ─────────────────────────────────────
  else if (
    profile.hasHierarchy ||
    (intent.inferredMessage === 'part_to_whole_hierarchy' &&
      profile.categoricalCols.length >= 2 &&
      numCols >= 1 &&
      !profile.primaryMetricCol?.hasNegatives)
  ) {
    message = 'part_to_whole_hierarchy';
    branchId = 'B2';
    branchRule = '2+ nested categorical dimensions + positive additive metric';
    const depth = profile.categoricalCols.length;
    candidates.push(
      makeCandidate(depth >= 3 ? 'sunburst' : 'treemap', 94, [
        `Detected ${depth}-level category hierarchy (${profile.categoricalCols.map((c) => c.name).join(' -> ')}).`,
        'Treemap encodes both parent-group total and nested child share in a compact area layout.',
      ]),
      makeCandidate('sunburst', 84, ['Sunburst rings emphasize multi-level parent-to-child nesting.']),
      makeCandidate('stacked_column', 72, ['Stacked Column simplifies comparison of parent totals across groups.'])
    );
    rejected.push(
      makeRejection('pie', 'Flat Pie/Donut destroys the 2-level parent-child hierarchy.', 'G-HIER-PIE')
    );
    baselineFailureReason = 'Current Copilot flattens nested Region -> Category tables into a cluttered multi-label column chart.';
  }
  // ── BRANCH 11: Distribution (Histogram / Box & Whisker) ──────────────────────
  else if (
    profile.hasGroupedDistribution ||
    (numCols === 1 && profile.categoricalCols.length === 0 && !hasDate && n >= 15) ||
    intent.inferredMessage === 'distribution'
  ) {
    message = 'distribution';
    branchId = 'B11';
    if (profile.hasGroupedDistribution || intent.explicitChartHint === 'boxplot') {
      branchRule = 'Continuous metric repeated across 2-8 groups (n >= 20)';
      candidates.push(
        makeCandidate('boxplot', 95, [
          `Detected ${n} observations across ${profile.categoricalCols[0]?.cardinality || 0} groups.`,
          'Box & Whisker reveals median, interquartile range (IQR), skew, and outliers simultaneously.',
        ]),
        makeCandidate('histogram', 72, ['Histogram shows overall frequency shape without group-level quartiles.'])
      );
      rejected.push(
        makeRejection('clustered_column', 'Column chart of raw observations either plots 60 unreadable bars or hides spread/outliers behind a mean.', 'G-DIST-BAR')
      );
      baselineFailureReason = 'Current Copilot averages or plots individual rows as bars, completely hiding variance and outliers.';
    } else {
      branchRule = 'Single raw continuous numeric variable (n >= 15)';
      candidates.push(
        makeCandidate('histogram', 95, [
          `Detected ${n} raw numeric observations with no categorical grouping.`,
          'Histogram bins values to expose distribution shape, skew, and tail concentration.',
        ]),
        makeCandidate('boxplot', 76, ['Compact quartile summary highlighting median and outliers.'])
      );
      rejected.push(
        makeRejection('clustered_column', `Plotting ${n} individual transaction rows as bars creates visual noise instead of frequency bins.`, 'G-HIST-BAR'),
        makeRejection('pie', 'Continuous raw observations cannot be represented as Pie slices.', 'G-HIST-PIE')
      );
      baselineFailureReason = 'Current Copilot plots raw transaction rows as 60 tiny unbinned bars instead of a frequency Histogram.';
    }
  }
  // ── BRANCH 12: Pareto (80/20 Root Cause) ─────────────────────────────────────
  else if (
    intent.inferredMessage === 'pareto_80_20' ||
    (profile.primaryCategoryCol && /(cause|defect|issue|ticket|complaint|error|reason|failure)/i.test(profile.primaryCategoryCol.name) && numCols === 1 && !profile.sumsTo100)
  ) {
    message = 'pareto_80_20';
    branchId = 'B12';
    branchRule = 'Defect/root-cause categories + counts -> 80/20 prioritization';
    candidates.push(
      makeCandidate('pareto', 95, [
        'Detected root-cause / defect count table suited for 80/20 prioritization.',
        'Pareto combines descending frequency bars with a cumulative % curve and 80% threshold.',
      ]),
      makeCandidate('horizontal_bar', 78, ['Clean ranked comparison without the cumulative 80% curve.'])
    );
    rejected.push(
      makeRejection('pie', 'Pie chart cannot display the cumulative 80% prioritization threshold.', 'G-PARETO-PIE')
    );
    baselineFailureReason = 'Current Copilot outputs an unsorted column chart with no cumulative % curve, forcing manual 80/20 calculation.';
  }
  // ── BRANCH 6 & 7: Time Series (Trend / Composition / Dual-Unit Combo) ────────
  else if (hasDate) {
    if (profile.hasUnitMismatch) {
      message = 'multi_series_comparison';
      branchId = 'B5-TIME';
      branchRule = 'Time axis + 2 metrics with mismatched units/scales ($ vs %)';
      candidates.push(
        makeCandidate('combo_dual_axis', 97, [
          `Detected unit/scale mismatch (${profile.primaryMetricCol?.name} vs. ${profile.secondaryMetricCol?.name}) over time.`,
          'Combo Chart plots volume ($) as columns on Primary Y and rate (%) as a line on Secondary Y.',
        ]),
        makeCandidate('line', 62, ['Dual-axis Line works, though volume ($) is clearer as columns.'])
      );
      rejected.push(
        makeRejection('clustered_column', 'Single-axis Clustered Column crushes % margin values into invisible slivers next to $ revenue.', 'G-UNIT-MISMATCH'),
        makeRejection('pie', 'Time-series trends cannot be shown on a Pie/Donut.', 'G-TIME-PIE')
      );
      baselineFailureReason = 'Current Copilot places $ Revenue and % Margin on a single bar axis, making Margin % unreadable.';
    } else if (
      intent.inferredMessage === 'time_series_composition' ||
      (numCols >= 3 && profile.numericCols.every((c) => !c.hasNegatives && c.unit === profile.numericCols[0].unit) && n >= 6)
    ) {
      message = 'time_series_composition';
      branchId = 'B7';
      branchRule = 'Time axis + 3+ additive positive series showing mix over time';
      candidates.push(
        makeCandidate('stacked_area', 94, [
          `Detected ${numCols} additive series across ${n} time periods.`,
          'Stacked Area shows both total growth trajectory and each segment’s evolving share.',
        ]),
        makeCandidate('stacked_column', 82, ['Preferred when emphasizing discrete period totals over continuous flow.']),
        makeCandidate('line', 74, ['Use multi-line if comparing individual series slopes matters more than the total.'])
      );
      rejected.push(
        makeRejection('pie', 'Pie charts show a single static snapshot and cannot represent composition across time.', 'G-TIME-PIE')
      );
      baselineFailureReason = 'Current Copilot generates a dense clustered bar chart across 8 quarters, obscuring both total growth and mix shift.';
    } else {
      message = 'time_series_trend';
      branchId = 'B6';
      branchRule = 'Monotonic date/time axis + 1-5 numeric series';
      const preferLine = n >= 6;
      candidates.push(
        makeCandidate(preferLine ? 'line' : 'clustered_column', 95, [
          `Detected ${n} sequential time periods (${profile.dateCols[0]?.name}).`,
          preferLine
            ? 'Line Chart emphasizes continuous trajectory, inflection points, and momentum.'
            : 'Column Chart fits <= 5 discrete periods cleanly.',
        ]),
        makeCandidate(preferLine ? 'clustered_column' : 'line', 75, ['Alternative discrete-period framing.'])
      );
      rejected.push(
        makeRejection('pie', 'Never use Pie/Donut for time-series trends.', 'G-TIME-PIE')
      );
      baselineFailureReason = 'Current Copilot frequently picks vertical bars for 24-month series, creating crowded bars that hide trend slope.';
    }
  }
  // ── BRANCH 8: Before vs. After (2-Period Shift) ──────────────────────────────
  else if (
    profile.hasTwoPeriodColumns ||
    (intent.inferredMessage === 'before_after_shift' &&
      profile.primaryCategoryCol !== null &&
      numCols >= 2)
  ) {
    message = 'before_after_shift';
    branchId = 'B8';
    branchRule = '1 category (n <= 10) + exactly 2 time-period columns';
    candidates.push(
      makeCandidate('slopegraph', 94, [
        `Detected 2-period comparison (${profile.primaryMetricCol?.name} vs. ${profile.secondaryMetricCol?.name}) across ${n} items.`,
        'Slopegraph immediately exposes both rank crossovers and steepness of change.',
      ]),
      makeCandidate('horizontal_bar', 81, ['Clustered Bar offers exact side-by-side magnitude comparison.'])
    );
    rejected.push(
      makeRejection('pie', 'Pie/Donut cannot compare before-and-after changes across items.', 'G-2P-PIE')
    );
    baselineFailureReason = 'Current Copilot draws paired vertical bars that make rank shifts and rate-of-change hard to scan.';
  }
  // ── BRANCH 5 / 13: Multi-Metric Unit Mismatch (e.g., Sales $ & Profit % by Segment) ──
  else if (
    profile.hasUnitMismatch &&
    profile.primaryCategoryCol &&
    !(
      profile.numericCols.length >= 3 &&
      profile.categoricalCols.length <= 1 &&
      intent.explicitChartHint !== 'scatter' &&
      (intent.explicitChartHint === 'bubble' || intent.inferredMessage === 'correlation')
    )
  ) {
    const canMarimekko = profile.secondaryMetricCol?.unit === 'percent';
    const wantsScatter =
      intent.inferredMessage === 'correlation' ||
      intent.explicitChartHint === 'scatter' ||
      intent.focusHint === 'tradeoff' ||
      n > 10;
    const wants2D =
      canMarimekko &&
      (intent.inferredMessage === 'part_to_whole_2d' || intent.explicitChartHint === 'marimekko');

    if (wantsScatter) {
      message = 'correlation';
      branchId = 'B13-MISMATCH';
      branchRule = n > 10
        ? 'Unit mismatch with high cardinality (n > 10) -> Guardrail downgrades Combo to Scatter'
        : 'Sales ($) vs. Profit (%) trade-off / quadrant intent';
      candidates.push(
        makeCandidate(
          'scatter',
          96,
          [
            `Detected dual-unit metrics (${profile.primaryMetricCol?.name} vs. ${profile.secondaryMetricCol?.name}) with trade-off/outlier intent.`,
            'Scatter Plot maps Volume on X and Rate (%) on Y with median quadrants to expose high-margin outliers.',
          ],
          n > 10
            ? {
                isGuardrailAdjusted: true,
                adjustmentNote: `Cardinality guardrail (n=${n} > 10) downgraded Combo to Scatter for clarity.`,
              }
            : undefined
        ),
        makeCandidate('combo_dual_axis', 86, ['Combo Chart (Column + Line) compares exact segment rankings side-by-side.'])
      );
      if (canMarimekko) {
        candidates.push(
          makeCandidate('marimekko', 74, ['Variable-width view emphasizing revenue share alongside margin.'])
        );
      }
    } else if (wants2D) {
      message = 'part_to_whole_2d';
      branchId = 'B3-MISMATCH';
      branchRule = '2D revenue share + profitability intent';
      candidates.push(
        makeCandidate('marimekko', 94, [
          'Prompt asks for 2D revenue share + profitability across segments.',
          'Marimekko encodes segment share via bar width and profitability via height.',
        ]),
        makeCandidate('combo_dual_axis', 89, ['Native Excel Combo (Column + Line) is cleanest for exact dual-unit reading.']),
        makeCandidate('scatter', 83, ['Scatter highlights high-margin vs. high-volume quadrants.'])
      );
    } else {
      message = 'multi_series_comparison';
      branchId = 'B5-DUAL';
      branchRule = '1 category + 2 numeric metrics with unit/scale mismatch ($ vs %)';
      candidates.push(
        makeCandidate('combo_dual_axis', 97, [
          `Detected unit/scale mismatch: ${profile.primaryMetricCol?.name} (${profile.primaryMetricCol?.unit}) vs. ${profile.secondaryMetricCol?.name} (${profile.secondaryMetricCol?.unit}, rate not summing to 100%).`,
          'Combo Chart plots volume ($) as descending Clustered Columns (Primary Y) and Profit % as Line with Markers (Secondary Y).',
        ]),
        makeCandidate('scatter', 88, ['1-click trade-off view: plots Sales (X) vs. Profit % (Y) with quadrant medians to spot high-margin outliers.'])
      );
      if (canMarimekko) {
        candidates.push(
          makeCandidate('marimekko', 76, ['Executive 2D view encoding revenue share as width and profit % as height.'])
        );
      }
    }

    rejected.push(
      makeRejection(
        'clustered_column',
        `Single-axis Clustered Column crushes ${profile.secondaryMetricCol?.name} (${profile.secondaryMetricCol?.min}%–${profile.secondaryMetricCol?.max}%) into invisible slivers next to ${profile.primaryMetricCol?.name}.`,
        'G-UNIT-MISMATCH'
      ),
      makeRejection(
        'pie',
        `${profile.secondaryMetricCol?.name} is a rate (margin %), not mutually exclusive parts summing to 100%, and 2 metrics cannot fit in one Pie.`,
        'G-RATE-PIE'
      ),
      makeRejection(
        'line',
        'Dual-axis Line + Line implies continuous progression across discrete segments; volume ($) belongs in columns.',
        'G-CAT-LINE'
      )
    );
    baselineFailureReason = `Current Copilot plots ${profile.primaryMetricCol?.name} and ${profile.secondaryMetricCol?.name} on one bar axis, making Profit % visually unreadable.`;
  }
  // ── BRANCH 13: Pure Correlation / Scatter / Bubble ───────────────────────────
  else if (
    (numCols >= 2 && profile.categoricalCols.length <= 1 && (intent.inferredMessage === 'correlation' || (numCols >= 3 && profile.numericCols[0].unit !== profile.numericCols[2].unit) || (profile.categoricalCols.length === 0 && numCols >= 2) || (numCols === 3 && n >= 8 && !profile.has2DCompositionMatrix)))
  ) {
    message = 'correlation';
    branchId = 'B13';
    const isBubble = numCols >= 3 && n <= 30 && intent.explicitChartHint !== 'scatter';
    branchRule = isBubble
      ? '3 continuous numeric metrics (X, Y, Size) -> Bubble Chart'
      : '2 continuous numeric metrics -> Scatter (XY)';
    candidates.push(
      makeCandidate(isBubble ? 'bubble' : 'scatter', 95, [
        `Detected ${numCols} continuous numeric dimensions (${profile.numericCols.map((c) => c.name).join(', ')}).`,
        isBubble
          ? 'Bubble Chart encodes X vs. Y correlation while scaling bubble area by the 3rd metric.'
          : 'Scatter Plot exposes correlation, clusters, and outliers directly.',
      ]),
      makeCandidate(isBubble ? 'scatter' : 'combo_dual_axis', 80, ['Simpler 2-variable relationship view without bubble overlap.'])
    );
    rejected.push(
      makeRejection('clustered_column', 'Bar/Column charts cannot plot X-vs-Y continuous correlation.', 'G-CORR-BAR'),
      makeRejection('pie', 'Pie/Donut cannot encode multi-variable correlation.', 'G-CORR-PIE')
    );
    baselineFailureReason = 'Current Copilot renders 3 correlated metrics as clustered bars per entity, hiding the X-vs-Y relationship completely.';
  }
  // ── BRANCH 3: 2D Multi-Group Composition (Marimekko / 100% Stacked) ──────────
  else if (
    profile.has2DCompositionMatrix ||
    (intent.inferredMessage === 'part_to_whole_2d' && numCols >= 2)
  ) {
    message = 'part_to_whole_2d';
    branchId = 'B3';
    if (!profile.has2DCompositionMatrix && numCols >= 2) {
      const metricNames = profile.numericCols.map((c) => c.name).join(' & ');
      const hasAnyNegatives = profile.numericCols.some((c) => c.hasNegatives);
      if (hasAnyNegatives) {
        branchRule = 'Multi-metric comparison with negative values -> Clustered Column (blocks 100% Stacked)';
        candidates.push(
          makeCandidate('clustered_column', 94, [
            `Detected negative values across ${metricNames}; Clustered Column preserves exact positive and loss-making values accurately.`,
          ]),
          makeCandidate('horizontal_bar', 82, ['Horizontal Bar clearly compares signed values across segments.'])
        );
        rejected.push(
          makeRejection(
            'stacked_bar_100',
            '100% Stacked Bar cannot accurately represent negative / loss-making values as part-to-whole % shares.',
            'G-NEG-100'
          )
        );
      } else {
        branchRule = 'Multi-metric % distribution across segments in the same chart';
        candidates.push(
          makeCandidate('stacked_bar_100', 95, [
            `Computes each segment's % share across ${metricNames} side-by-side in one normalized 100% chart.`,
            'Native Excel 100% Stacked Bar makes it easy to spot segments that contribute a disproportionate share of profit vs. sales.',
          ]),
          makeCandidate('marimekko', 88, [
            `Encodes segment share of ${profile.primaryMetricCol?.name || 'primary metric'} and secondary composition in one 2D chart.`,
          ]),
          makeCandidate('clustered_column', 80, ['Clustered Column shows exact absolute values side-by-side instead of % shares.'])
        );
      }
    } else {
      branchRule = '2 categorical dimensions (rows x sub-segment columns) comparing composition & total size';
      candidates.push(
        makeCandidate('marimekko', 94, [
          `Detected ${n} groups x ${numCols} additive sub-segments.`,
          'Marimekko encodes both group total size (width) and internal % mix (height) in one executive view.',
        ]),
        makeCandidate('stacked_bar_100', 89, ['Native Excel 100% Stacked Bar simplifies pure % mix comparison across equal-width groups.']),
        makeCandidate('stacked_column', 80, ['Stacked Column emphasizes absolute totals across groups.'])
      );
    }
    rejected.push(
      makeRejection('pie', `Requires ${n} separate Pie charts to compare composition across groups—hard to scan.`, 'G-MULTI-PIE')
    );
    baselineFailureReason = 'Current Copilot outputs a dense clustered bar chart with 12–20 thin bars, obscuring both total market size and % mix.';
  }
  // ── BRANCH 14: Multi-Attribute Profile (Radar) ───────────────────────────────
  else if (
    intent.inferredMessage === 'multi_attribute_profile' ||
    (numCols >= 2 && numCols <= 3 && n >= 5 && n <= 8 && profile.numericCols.every((c) => c.looksLikeNormalizedScore))
  ) {
    message = 'multi_attribute_profile';
    branchId = 'B14';
    branchRule = '1-3 entities scored across 5-8 normalized dimensions (0-100)';
    candidates.push(
      makeCandidate('radar', 90, [
        `Detected ${numCols} entities across ${n} normalized score dimensions.`,
        'Radar Chart highlights relative strengths and capability gaps.',
      ]),
      makeCandidate('horizontal_bar', 84, ['Clustered Horizontal Bar allows more exact numeric comparison.'])
    );
    rejected.push(
      makeRejection('pie', 'Normalized scores across dimensions do not represent parts of a whole.', 'G-SCORE-PIE')
    );
    baselineFailureReason = 'Current Copilot defaults to ungrouped vertical bars without profile shape comparison.';
  }
  // ── BRANCH 1: Part-to-Whole (% Distribution / Segments) ──────────────────────
  else if (
    profile.sumsTo100 ||
    (intent.inferredMessage === 'part_to_whole' &&
      !profile.isOverlappingPercent &&
      !profile.primaryMetricCol?.hasNegatives &&
      !(profile.primaryMetricCol?.unit === 'percent' && !profile.sumsTo100))
  ) {
    message = 'part_to_whole';
    branchId = 'B1';
    if (n >= 2 && n <= 5) {
      branchRule = '1 category + positive values summing to ~100%, low cardinality (2 <= n <= 5)';
      candidates.push(
        makeCandidate('donut', 96, [
          `Values sum to ${profile.primaryMetricCol?.sum.toFixed(0)}% across ${n} mutually exclusive segments (ideal 2–5 slice range).`,
          'Doughnut Chart communicates part-to-whole % share immediately with a clean center KPI callout.',
        ]),
        makeCandidate('pie', 88, ['Classic Pie alternative for 2–4 segments.']),
        makeCandidate('horizontal_bar', 78, ['Use sorted Horizontal Bar if sub-1% precision comparison matters most.'])
      );
      rejected.push(
        makeRejection(
          'clustered_column',
          'Current Copilot default: vertical bars force readers to mentally sum heights to see % share of total.',
          'G-SHARE-BAR'
        )
      );
      baselineFailureReason = 'Current Excel Copilot ignores part-to-whole semantics and outputs a Bar chart even for a 5-segment % distribution.';
    } else {
      // Cardinality Guardrail (n > 5)
      branchRule = `Part-to-whole with high cardinality (n = ${n} > 5) -> Guardrail blocks raw Pie/Donut`;
      candidates.push(
        makeCandidate(
          'horizontal_bar',
          94,
          [
            `Values sum to ${profile.primaryMetricCol?.sum.toFixed(0)}%, but n = ${n} segments exceeds the 5-slice readability threshold.`,
            'Guardrail Critic routes to sorted Horizontal Bar with direct % labels to prevent tiny, unreadable slices.',
          ],
          {
            isGuardrailAdjusted: true,
            adjustmentNote: `Blocked ${n}-slice Pie/Donut; auto-switched to sorted Horizontal Bar (or Top-5 + "Other" Donut).`,
          }
        ),
        makeCandidate('donut', 79, ['Available with automatic Top-5 + "Other" tail aggregation.'], {
          isGuardrailAdjusted: true,
          adjustmentNote: 'Groups smallest segments into "Other" to keep <= 6 slices.',
        }),
        makeCandidate('treemap', 74, ['Space-filling alternative for 8–20 additive shares.'])
      );
      rejected.push(
        makeRejection(
          'pie',
          `Disqualified by Cardinality Guardrail: ${n} slices create sliver clutter and overlapping labels (max 5–6 slices).`,
          'G-CARD-PIE'
        )
      );
      baselineFailureReason = 'Current Copilot either draws an unsorted vertical bar chart with slanted labels or an unreadable 12-slice pie.';
    }
  }
  // ── BRANCH 4: Item Comparison / Ranking (including Overlapping % Guardrail) ──
  else {
    message = numCols >= 2 ? 'multi_series_comparison' : 'item_comparison';
    branchId = 'B4';
    const hasLongLabels = (profile.primaryCategoryCol?.rawValues || []).some((v) => v.length > 14);
    const useHorizontal = n > 7 || hasLongLabels || profile.isOverlappingPercent;
    branchRule = profile.isOverlappingPercent
      ? 'Overlapping percentages (sum > 105%) -> Guardrail blocks Pie/Donut -> Horizontal Bar'
      : 'Independent categorical comparison -> Sorted Bar / Column';

    candidates.push(
      makeCandidate(
        useHorizontal ? 'horizontal_bar' : 'clustered_column',
        93,
        profile.isOverlappingPercent
          ? [
              `Percentages sum to ${profile.primaryMetricCol?.sum.toFixed(0)}% (non-exclusive / overlapping responses).`,
              'Sorted Horizontal Bar compares independent adoption rates accurately without implying a 100% total.',
            ]
          : [
              `Independent metric across ${n} categories.`,
              useHorizontal
                ? 'Sorted Horizontal Bar keeps long category labels horizontal and easy to scan.'
                : 'Sorted Clustered Column cleanly ranks <= 7 short categories.',
            ],
        profile.isOverlappingPercent
          ? {
              isGuardrailAdjusted: true,
              adjustmentNote: `Sum is ${profile.primaryMetricCol?.sum.toFixed(0)}% (> 100%) — Pie/Donut blocked.`,
            }
          : undefined
      ),
      makeCandidate(useHorizontal ? 'clustered_column' : 'horizontal_bar', 78, ['Alternative orientation.'])
    );

    if (profile.isOverlappingPercent) {
      rejected.push(
        makeRejection(
          'pie',
          `Blocked by Sum-to-100% Guardrail: values sum to ${profile.primaryMetricCol?.sum.toFixed(0)}% (multi-select / overlapping), so Pie/Donut is mathematically invalid.`,
          'G-SUM-PIE'
        ),
        makeRejection(
          'donut',
          `Blocked by Sum-to-100% Guardrail: overlapping % responses cannot form a closed 100% ring.`,
          'G-SUM-DONUT'
        )
      );
      baselineFailureReason = `Naive skills see "%" in the header and wrongly suggest a Pie chart even though multi-select responses sum to ${Math.round(profile.primaryMetricCol?.sum ?? 0)}%.`;
    } else {
      rejected.push(
        makeRejection('pie', 'Independent metrics do not form a meaningful part-to-whole 100% total.', 'G-NONSHARE-PIE')
      );
    }
  }

  // Honor explicit user chart-modification requests unless blocked by a guardrail
  if (intent.explicitChartHint) {
    const requested = intent.explicitChartHint;
    const alreadyCandidate = candidates.some((c) => c.chartType === requested);
    const isBlocked = rejected.some(
      (r) =>
        r.chartType === requested ||
        (!alreadyCandidate && requested === 'donut' && r.chartType === 'pie') ||
        (!alreadyCandidate && requested === 'pie' && r.chartType === 'donut')
    );
    const hasAnyNegatives = profile.numericCols.some((c) => c.hasNegatives);
    const structurallyOk =
      (requested === 'horizontal_bar' && numCols >= 1) ||
      (requested === 'clustered_column' && numCols >= 1) ||
      (requested === 'stacked_column' && numCols >= 2 && !profile.hasUnitMismatch) ||
      (requested === 'stacked_bar_100' && numCols >= 2 && !profile.hasUnitMismatch && !hasAnyNegatives) ||
      (requested === 'line' && numCols >= 1 && !profile.hasUnitMismatch) ||
      (requested === 'stacked_area' && numCols >= 2 && !profile.hasUnitMismatch) ||
      (requested === 'combo_dual_axis' && numCols >= 2) ||
      (requested === 'scatter' && numCols >= 2) ||
      (requested === 'bubble' && numCols >= 3) ||
      (requested === 'marimekko' && numCols >= 2 && profile.primaryCategoryCol !== null) ||
      ((requested === 'donut' || requested === 'pie') &&
        numCols === 1 &&
        n >= 2 &&
        n <= 8 &&
        !profile.primaryMetricCol?.hasNegatives &&
        !profile.isOverlappingPercent &&
        !(profile.primaryMetricCol?.unit === 'percent' && !profile.sumsTo100));

    if (!isBlocked && structurallyOk) {
      const existing = candidates.find((c) => c.chartType === requested);
      if (existing) {
        existing.score = 98;
        existing.reasons = [
          `Updated to requested ${existing.label} per your prompt.`,
          ...existing.reasons,
        ];
      } else {
        candidates.push(
          makeCandidate(requested, 98, [
            `Updated to requested ${CHART_METADATA[requested].label} per your prompt.`,
            'Passed all mathematical and visual guardrails for the active dataset.',
          ])
        );
      }
    }
  }

  // Sort candidates by score descending
  candidates.sort((a, b) => b.score - a.score);
  const primary = candidates[0];
  const alternatives = candidates.slice(1);

  const synthesis = buildMcKinseySynthesis(primary, message, profile, intent);

  return {
    primary,
    alternatives,
    rejected,
    message,
    messageLabel: MESSAGE_LABELS[message],
    branchId,
    branchRule,
    profile,
    intent,
    synthesis,
    baselineChart: 'clustered_column',
    baselineFailureReason,
  };
}
