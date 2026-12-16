import { AnalyticalMessage, ChartType, FocusHint, IntentResult } from './types';

interface IntentRule {
  keywords: RegExp;
  message?: AnalyticalMessage;
  chartHint?: ChartType;
  focusHint?: FocusHint;
  weight: number;
}

const INTENT_RULES: IntentRule[] = [
  // Explicit chart hints
  { keywords: /\b(donut|doughnut)\b/i, chartHint: 'donut', message: 'part_to_whole', weight: 0.9 },
  { keywords: /\bpie\b/i, chartHint: 'pie', message: 'part_to_whole', weight: 0.9 },
  { keywords: /\b(waterfall|bridge|ebitda\s+bridge|variance\s+bridge)\b/i, chartHint: 'waterfall', message: 'bridge_variance', weight: 0.95 },
  { keywords: /\b(marimekko|mekko|variable[\s-]width)\b/i, chartHint: 'marimekko', message: 'part_to_whole_2d', weight: 0.95 },
  { keywords: /\b(pareto|80[\s/-]?20|cumulative\s*%?|root\s*cause)\b/i, chartHint: 'pareto', message: 'pareto_80_20', weight: 0.95 },
  { keywords: /\b(funnel|conversion\s+drop|pipeline\s+stages?)\b/i, chartHint: 'funnel', message: 'stage_conversion', weight: 0.9 },
  { keywords: /\b(histogram|frequency\s+distribution|bin(s|ning)?)\b/i, chartHint: 'histogram', message: 'distribution', weight: 0.9 },
  { keywords: /\b(box\s*(&|and)?\s*whisker|boxplot|quartile|iqr|spread\s+by)\b/i, chartHint: 'boxplot', message: 'distribution', weight: 0.9 },
  { keywords: /\b(treemap|sunburst|hierarchy|nested)\b/i, chartHint: 'treemap', message: 'part_to_whole_hierarchy', weight: 0.9 },
  { keywords: /\b(slopegraph|before\s*(vs\.?|and)\s*after|shift\s+from)\b/i, chartHint: 'slopegraph', message: 'before_after_shift', weight: 0.9 },
  { keywords: /\b(scatter)\b/i, chartHint: 'scatter', message: 'correlation', focusHint: 'tradeoff', weight: 0.92 },
  { keywords: /\b(quadrant|trade[\s-]?off|high[\s-]margin\s*vs|correlat|relationship\s+between|outlier)\b/i, message: 'correlation', focusHint: 'tradeoff', weight: 0.9 },
  { keywords: /\b(bubble)\b/i, chartHint: 'bubble', message: 'correlation', focusHint: 'tradeoff', weight: 0.92 },
  { keywords: /\b(combo|dual[\s-]?axis|secondary\s+axis)\b/i, chartHint: 'combo_dual_axis', message: 'multi_series_comparison', weight: 0.9 },
  { keywords: /\b(radar|spider)\b/i, chartHint: 'radar', message: 'multi_attribute_profile', weight: 0.85 },
  { keywords: /\b(map|choropleth|geo(graphic|spatial)?|by\s+state|by\s+country)\b/i, chartHint: 'filled_map', message: 'geospatial', weight: 0.9 },

  // Analytical message intents
  { keywords: /\b(share|%\s*distribution|percentage\s+distribution|part[\s-]to[\s-]whole|segment\s+mix|composition|breakdown\s+of\s+100)\b/i, message: 'part_to_whole', focusHint: 'share', weight: 0.8 },
  { keywords: /\b(2d\s+share|revenue\s+share\s+and\s+margin|mix\s+and\s+profit|market\s+share\s+by\s+region)\b/i, message: 'part_to_whole_2d', focusHint: 'share', weight: 0.88 },
  { keywords: /\b(trend|over\s+time|monthly|quarterly|trajectory|growth\s+curve)\b/i, message: 'time_series_trend', focusHint: 'trend', weight: 0.8 },
  { keywords: /\b(mix\s+over\s+time|composition\s+over\s+time|stacked\s+area)\b/i, message: 'time_series_composition', focusHint: 'trend', weight: 0.85 },
  { keywords: /\b(rank|ranking|top\s+\d+|compare\s+items|leaderboard)\b/i, message: 'item_comparison', focusHint: 'top', weight: 0.75 },
  { keywords: /\b(lowest|lagging|bleeding|worst|bottom|underperform)\b/i, focusHint: 'bottom', weight: 0.6 },
];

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

  return {
    prompt: trimmed,
    inferredMessage: bestMessage,
    explicitChartHint: bestChartHint,
    focusHint,
    matchedKeywords: Array.from(new Set(matchedKeywords)),
    confidence: Math.max(bestMessageWeight, bestChartWeight),
  };
}
