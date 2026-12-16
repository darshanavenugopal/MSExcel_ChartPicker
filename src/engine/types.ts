export type CellValue = string | number | null | undefined;

export type ChartType =
  | 'donut'
  | 'pie'
  | 'horizontal_bar'
  | 'clustered_column'
  | 'stacked_column'
  | 'stacked_bar_100'
  | 'combo_dual_axis'
  | 'line'
  | 'stacked_area'
  | 'slopegraph'
  | 'waterfall'
  | 'marimekko'
  | 'funnel'
  | 'histogram'
  | 'boxplot'
  | 'pareto'
  | 'scatter'
  | 'bubble'
  | 'treemap'
  | 'sunburst'
  | 'radar'
  | 'filled_map';

export type AnalyticalMessage =
  | 'part_to_whole'
  | 'part_to_whole_hierarchy'
  | 'part_to_whole_2d'
  | 'item_comparison'
  | 'multi_series_comparison'
  | 'time_series_trend'
  | 'time_series_composition'
  | 'before_after_shift'
  | 'bridge_variance'
  | 'stage_conversion'
  | 'distribution'
  | 'pareto_80_20'
  | 'correlation'
  | 'multi_attribute_profile'
  | 'geospatial';

export type ColumnKind = 'categorical' | 'numeric' | 'date' | 'geo';
export type NumericUnit = 'currency' | 'percent' | 'count' | 'ratio' | 'raw';

export interface ColumnProfile {
  name: string;
  index: number;
  kind: ColumnKind;
  unit: NumericUnit;
  currencySymbol?: string;
  scaleSuffix?: string; // e.g., 'M', 'K', 'B'
  numericValues: number[];
  rawValues: string[];
  min: number;
  max: number;
  sum: number;
  mean: number;
  median: number;
  stdDev: number;
  hasNegatives: boolean;
  cardinality: number;
  uniqueValues: string[];
  isMonotonicIncreasing: boolean;
  isMonotonicDecreasing: boolean;
  looksLikeRate: boolean;
  looksLikeNormalizedScore: boolean;
}

export interface ProfilerFacts {
  rowCount: number;
  primaryMetricName: string;
  primaryCategoryName: string;
  topLabel: string;
  topValue: number;
  topValueFormatted: string;
  bottomLabel: string;
  bottomValue: number;
  bottomValueFormatted: string;
  total: number;
  totalFormatted: string;
  topSharePct: number;
  top2SharePct: number;
  secondaryMetricName?: string;
  secondaryTopLabel?: string;
  secondaryTopValueFormatted?: string;
  secondaryBottomLabel?: string;
  secondaryBottomValueFormatted?: string;
  secondaryGapFormatted?: string;
  correlationR?: number;
  outlierLabel?: string;
  outlierDetail?: string;
  bridgeStartFormatted?: string;
  bridgeEndFormatted?: string;
  bridgeDeltaFormatted?: string;
  funnelConversionPct?: number;
  verifiedNumbers: string[];
}

export interface DataProfile {
  headers: string[];
  rows: CellValue[][];
  rowCount: number;
  colCount: number;
  columns: ColumnProfile[];
  categoricalCols: ColumnProfile[];
  numericCols: ColumnProfile[];
  dateCols: ColumnProfile[];
  geoCols: ColumnProfile[];
  primaryCategoryCol: ColumnProfile | null;
  primaryMetricCol: ColumnProfile | null;
  secondaryMetricCol: ColumnProfile | null;
  sumsTo100: boolean;
  isOverlappingPercent: boolean;
  hasUnitMismatch: boolean;
  hasBridgeStructure: boolean;
  hasFunnelStructure: boolean;
  hasHierarchy: boolean;
  hasTwoPeriodColumns: boolean;
  hasGroupedDistribution: boolean;
  has2DCompositionMatrix: boolean;
  correlationR: number | null;
  facts: ProfilerFacts;
}

export type FocusHint = 'top' | 'bottom' | 'outlier' | 'trend' | 'tradeoff' | 'share' | 'default';

export interface IntentResult {
  prompt: string;
  inferredMessage: AnalyticalMessage | null;
  explicitChartHint: ChartType | null;
  focusHint: FocusHint;
  matchedKeywords: string[];
  confidence: number;
}

export interface ChartCandidate {
  chartType: ChartType;
  label: string;
  excelCategory: string;
  score: number;
  reasons: string[];
  isGuardrailAdjusted?: boolean;
  adjustmentNote?: string;
}

export interface RejectedChart {
  chartType: ChartType;
  label: string;
  reason: string;
  ruleId: string;
}

export interface FactVerification {
  verified: boolean;
  checkedTokens: string[];
  ungroundedTokens: string[];
}

export interface McKinseySynthesis {
  actionTitle: string;
  descriptiveTitle: string;
  subtitle: string;
  focalLabel: string;
  focalIndex: number;
  keyCallout: string;
  rationale: string;
  factVerification: FactVerification;
}

export interface ChartDecision {
  primary: ChartCandidate;
  alternatives: ChartCandidate[];
  rejected: RejectedChart[];
  message: AnalyticalMessage;
  messageLabel: string;
  branchId: string;
  branchRule: string;
  profile: DataProfile;
  intent: IntentResult;
  synthesis: McKinseySynthesis;
  baselineChart: ChartType;
  baselineFailureReason: string;
}

export interface SampleWorkbook {
  id: string;
  name: string;
  sheetName: string;
  category: string;
  defaultPrompt: string;
  alternatePrompts: string[];
  expectedChart: ChartType;
  baselineTrap: string;
  description: string;
  data: CellValue[][];
}

export const CHART_METADATA: Record<ChartType, { label: string; excelCategory: string }> = {
  donut: { label: 'Doughnut Chart', excelCategory: 'Pie / Doughnut' },
  pie: { label: 'Pie Chart', excelCategory: 'Pie / Doughnut' },
  horizontal_bar: { label: 'Clustered Bar (Horizontal)', excelCategory: 'Bar' },
  clustered_column: { label: 'Clustered Column', excelCategory: 'Column' },
  stacked_column: { label: 'Stacked Column', excelCategory: 'Column' },
  stacked_bar_100: { label: '100% Stacked Bar', excelCategory: 'Bar' },
  combo_dual_axis: { label: 'Combo (Column + Line, Dual Axis)', excelCategory: 'Combo' },
  line: { label: 'Line Chart', excelCategory: 'Line' },
  stacked_area: { label: 'Stacked Area Chart', excelCategory: 'Area' },
  slopegraph: { label: 'Slopegraph (2-Period Shift)', excelCategory: 'Line / Executive' },
  waterfall: { label: 'Waterfall (Bridge)', excelCategory: 'Waterfall' },
  marimekko: { label: 'Marimekko (2D Composition)', excelCategory: 'Executive / Mekko' },
  funnel: { label: 'Funnel Chart', excelCategory: 'Funnel' },
  histogram: { label: 'Histogram', excelCategory: 'Statistic' },
  boxplot: { label: 'Box & Whisker', excelCategory: 'Statistic' },
  pareto: { label: 'Pareto (Column + Cumulative %)', excelCategory: 'Statistic / Combo' },
  scatter: { label: 'Scatter (XY)', excelCategory: 'X Y (Scatter)' },
  bubble: { label: 'Bubble Chart', excelCategory: 'X Y (Scatter)' },
  treemap: { label: 'Treemap', excelCategory: 'Hierarchy' },
  sunburst: { label: 'Sunburst', excelCategory: 'Hierarchy' },
  radar: { label: 'Radar Chart', excelCategory: 'Radar' },
  filled_map: { label: 'Filled Map (Choropleth)', excelCategory: 'Maps' },
};

export const MESSAGE_LABELS: Record<AnalyticalMessage, string> = {
  part_to_whole: 'Part-to-Whole (Static Composition)',
  part_to_whole_hierarchy: 'Part-to-Whole (Hierarchical)',
  part_to_whole_2d: 'Part-to-Whole (2D Multi-Group)',
  item_comparison: 'Item Comparison (Ranking)',
  multi_series_comparison: 'Multi-Series Comparison',
  time_series_trend: 'Time Series (Trend)',
  time_series_composition: 'Time Series (Composition Over Time)',
  before_after_shift: 'Before vs. After (2-Period Shift)',
  bridge_variance: 'Bridge / Variance (Start -> End)',
  stage_conversion: 'Stage Conversion / Drop-Off',
  distribution: 'Frequency Distribution',
  pareto_80_20: 'Root-Cause Prioritization (80/20)',
  correlation: 'Correlation / Trade-Off',
  multi_attribute_profile: 'Multi-Attribute Profile',
  geospatial: 'Geospatial Distribution',
};
