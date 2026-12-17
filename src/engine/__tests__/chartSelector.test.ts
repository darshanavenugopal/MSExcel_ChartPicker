import { describe, expect, it } from 'vitest';
import { SAMPLE_WORKBOOKS } from '../../data/sampleWorkbooks';
import { selectChart, verifyFactsInText } from '../chartSelector';

describe('ChartPicker Decision Tree — 17-Dataset Benchmark', () => {
  for (const wb of SAMPLE_WORKBOOKS) {
    it(`selects ${wb.expectedChart} for "${wb.name}" and passes Fact Gate`, () => {
      const decision = selectChart(wb.data, wb.defaultPrompt);
      expect(decision.primary.chartType).toBe(wb.expectedChart);
      expect(decision.synthesis.factVerification.verified).toBe(true);
      expect(decision.synthesis.factVerification.ungroundedTokens).toEqual([]);
      expect(decision.synthesis.actionTitle.length).toBeGreaterThan(10);
    });
  }
});

describe('Complex Scenario: Sales ($) & Profit Margin (%) Across Multiple Segments', () => {
  const salesProfit = SAMPLE_WORKBOOKS.find((w) => w.id === 'sales-profit-segments')!;

  it('chooses Dual-Axis Combo by default and rejects Single-Axis Bar + Pie', () => {
    const decision = selectChart(salesProfit.data, 'Show sales and profit % across segments');
    expect(decision.profile.hasUnitMismatch).toBe(true);
    expect(decision.primary.chartType).toBe('combo_dual_axis');
    expect(decision.rejected.some((r) => r.chartType === 'clustered_column' && r.ruleId === 'G-UNIT-MISMATCH')).toBe(true);
    expect(decision.rejected.some((r) => r.chartType === 'pie' && r.ruleId === 'G-RATE-PIE')).toBe(true);
    expect(decision.synthesis.actionTitle).toContain('Enterprise');
    expect(decision.synthesis.actionTitle).toContain('$42M');
    expect(decision.synthesis.actionTitle).toContain('24%');
  });

  it('switches to Scatter Plot when prompt asks about margin vs volume trade-off / outliers', () => {
    const decision = selectChart(
      salesProfit.data,
      'Which segments are high-margin vs high-volume? Highlight outliers'
    );
    expect(decision.primary.chartType).toBe('scatter');
    expect(decision.alternatives.some((a) => a.chartType === 'combo_dual_axis')).toBe(true);
    expect(decision.synthesis.factVerification.verified).toBe(true);
  });

  it('switches to Marimekko when prompt asks for 2D revenue share and margin', () => {
    const decision = selectChart(
      salesProfit.data,
      'Show revenue share and margin in a 2D Marimekko view'
    );
    expect(decision.primary.chartType).toBe('marimekko');
    expect(decision.synthesis.factVerification.verified).toBe(true);
  });
});

describe('Guardrail Critic & Fact Verifier', () => {
  it('blocks Pie/Donut when overlapping % responses sum > 105%', () => {
    const survey = SAMPLE_WORKBOOKS.find((w) => w.id === 'overlapping-survey')!;
    const decision = selectChart(survey.data, 'Show % distribution of features');
    expect(decision.profile.isOverlappingPercent).toBe(true);
    expect(decision.primary.chartType).toBe('horizontal_bar');
    expect(decision.rejected.some((r) => r.chartType === 'pie' && r.ruleId === 'G-SUM-PIE')).toBe(true);
  });

  it('blocks Pie/Donut when 12 segments exceed readability threshold', () => {
    const highCard = SAMPLE_WORKBOOKS.find((w) => w.id === 'high-cardinality-segments')!;
    const decision = selectChart(highCard.data, highCard.defaultPrompt);
    expect(decision.primary.chartType).toBe('horizontal_bar');
    expect(decision.primary.isGuardrailAdjusted).toBe(true);
    expect(decision.rejected.some((r) => r.chartType === 'pie' && r.ruleId === 'G-CARD-PIE')).toBe(true);
  });

  it('catches ungrounded hallucinated numbers in Fact Gate', () => {
    const check = verifyFactsInText('Enterprise grew 99% to $42M', ['42', '24', '6']);
    expect(check.verified).toBe(false);
    expect(check.ungroundedTokens).toContain('99');
  });
});

describe('Regression Edge Cases (Review Fixes)', () => {
  it('preserves row alignment when a metric column has blank cells', () => {
    const data = [
      ['Segment', 'Revenue ($M)'],
      ['Alpha', '$10M'],
      ['Beta', ''],
      ['Gamma', '$50M'],
    ];
    const decision = selectChart(data);
    expect(decision.profile.facts.topLabel).toBe('Gamma');
    expect(decision.profile.facts.topValue).toBe(50);
    expect(decision.profile.primaryMetricCol?.numericValues).toHaveLength(3);
    expect(Number.isNaN(decision.profile.primaryMetricCol?.numericValues[1] ?? 0)).toBe(true);
  });

  it('normalizes mixed K and M currency scales before ranking', () => {
    const data = [
      ['Segment', 'Revenue'],
      ['SMB', '$900K'],
      ['Enterprise', '$2M'],
      ['Startup', '$450K'],
    ];
    const decision = selectChart(data);
    expect(decision.profile.facts.topLabel).toBe('Enterprise');
    expect(decision.profile.facts.topValueFormatted).toBe('$2M');
  });

  it('does not misclassify year-like numeric counts (2015, 2020, 2030) as dates', () => {
    const data = [
      ['Region', 'Orders'],
      ['North', 2015],
      ['South', 2020],
      ['West', 2030],
    ];
    const decision = selectChart(data);
    expect(decision.profile.dateCols).toHaveLength(0);
    expect(decision.profile.numericCols).toHaveLength(1);
    expect(decision.profile.facts.topLabel).toBe('West');
  });

  it('does not bypass prerequisites for slopegraph or map prompts on incompatible data', () => {
    const oneMetric = [
      ['Segment', 'Revenue ($M)'],
      ['A', '$10M'],
      ['B', '$20M'],
      ['C', '$30M'],
    ];
    expect(selectChart(oneMetric, 'Show before and after slopegraph').primary.chartType).not.toBe('slopegraph');
    expect(selectChart(oneMetric, 'Show as a filled map').primary.chartType).not.toBe('filled_map');
  });

  it('credits separate leaders accurately in dual-axis action titles', () => {
    const data = [
      ['Segment', 'Sales ($M)', 'Profit Margin (%)'],
      ['Enterprise', '$42M', '15%'],
      ['Public Sector', '$12M', '28%'],
      ['Consumer', '$18M', '6%'],
    ];
    const decision = selectChart(data, 'Show sales and profit % by segment');
    expect(decision.synthesis.actionTitle).toContain('Enterprise leads Sales ($M) ($42M)');
    expect(decision.synthesis.actionTitle).toContain('Public Sector leads Profit Margin (%) (28%)');
    expect(decision.synthesis.factVerification.verified).toBe(true);
  });

  it('recognizes Fiscal Year header with four-digit years as a time series', () => {
    const data = [
      ['Fiscal Year', 'Revenue ($M)'],
      [2020, 10],
      [2021, 14],
      [2022, 19],
      [2023, 25],
      [2024, 31],
      [2025, 38],
    ];
    const decision = selectChart(data);
    expect(decision.profile.dateCols).toHaveLength(1);
    expect(decision.primary.chartType).toBe('line');
  });

  it('uses header scale suffix ($M) for bare numbers when column mixes suffixes', () => {
    const data = [
      ['Segment', 'Revenue ($M)'],
      ['Enterprise', 2],
      ['SMB', '$900K'],
    ];
    const decision = selectChart(data);
    expect(decision.profile.facts.topLabel).toBe('Enterprise');
    expect(decision.profile.primaryMetricCol?.numericValues[0]).toBeCloseTo(2);
    expect(decision.profile.primaryMetricCol?.numericValues[1]).toBeCloseTo(0.9);
  });

  it('flags differing K/M currency scales across columns as a unit mismatch', () => {
    const data = [
      ['Region', 'Revenue ($M)', 'Support Cost ($K)'],
      ['North', '$2M', '$900K'],
      ['South', '$3.5M', '$750K'],
      ['West', '$1.8M', '$620K'],
    ];
    const decision = selectChart(data);
    expect(decision.profile.hasUnitMismatch).toBe(true);
    expect(decision.primary.chartType).toBe('combo_dual_axis');
    expect(decision.alternatives.some((a) => a.chartType === 'marimekko')).toBe(false);
  });

  it('does not interpret scenario letter B in Plan B Cost ($) as billions', () => {
    const data = [
      ['Item', 'Plan B Cost ($)'],
      ['Server', 120],
      ['Storage', '$200K'],
    ];
    const decision = selectChart(data);
    expect(decision.profile.facts.topLabel).toBe('Storage');
  });

  it('does not classify Response Time (ms) readings near 2000 as dates', () => {
    const data = [
      ['Endpoint', 'Response Time (ms)'],
      ['/api/v1/search', 1950],
      ['/api/v1/orders', 2010],
      ['/api/v1/auth', 2040],
    ];
    const decision = selectChart(data);
    expect(decision.profile.dateCols).toHaveLength(0);
    expect(decision.profile.numericCols).toHaveLength(1);
  });

  it('keeps 3-metric bubble requests in the bubble branch even when currency scales differ', () => {
    const data = [
      ['Channel', 'Ad Spend ($K)', 'Revenue ($M)', 'Market Size'],
      ['Search', '$120K', '$2.4M', 80],
      ['Social', '$90K', '$1.5M', 65],
      ['Display', '$60K', '$0.9M', 40],
      ['Email', '$30K', '$1.1M', 55],
    ];
    const decision = selectChart(data, 'Show a bubble chart of spend vs revenue sized by market size');
    expect(decision.primary.chartType).toBe('bubble');
  });

  it('understands "segment % distribution by sales & profit in the same chart" for Sales ($) + Profit (%)', () => {
    const wb = SAMPLE_WORKBOOKS.find((w) => w.id === 'sales-profit-segments')!;
    const decision = selectChart(
      wb.data,
      'Show segment % distribution by sales & profit in the same chart'
    );
    expect(decision.primary.chartType).toBe('marimekko');
  });

  it('understands "segment % distribution by sales & profit in the same chart" for Sales ($) + Profit ($)', () => {
    const data = [
      ['Segment', 'Sales ($)', 'Profit ($)'],
      ['Enterprise', 480000, 134400],
      ['Mid-Market', 310000, 65100],
      ['SMB', 190000, 26600],
      ['Consumer', 140000, 11200],
    ];
    const decision = selectChart(
      data,
      'segment % distribution by sales & profit in the same chart'
    );
    expect(decision.primary.chartType).toBe('stacked_bar_100');
  });

  it('projects named columns and aggregates duplicate segment rows from wide transactional sheets', () => {
    const data = [
      ['Order ID', 'Region', 'Segment', 'Sales ($)', 'Profit ($)', 'Units'],
      ['ORD-1', 'West', 'Enterprise', 1200, 360, 10],
      ['ORD-2', 'East', 'Enterprise', 800, 240, 8],
      ['ORD-3', 'West', 'SMB', 600, 90, 12],
      ['ORD-4', 'South', 'SMB', 400, 60, 6],
      ['ORD-5', 'North', 'Consumer', 500, 50, 15],
    ];
    const decision = selectChart(
      data,
      'show segment % distribution by sales & profit in the same chart'
    );
    expect(decision.profile.rowCount).toBe(3);
    expect(decision.profile.primaryCategoryCol?.name).toBe('Segment');
    expect(decision.profile.numericCols.map((c) => c.name)).toEqual(['Sales ($)', 'Profit ($)']);
    expect(decision.primary.chartType).toBe('stacked_bar_100');
  });

  it('honors explicit chart-modification prompts unless blocked by guardrails', () => {
    const wb = SAMPLE_WORKBOOKS.find((w) => w.id === 'sales-profit-segments')!;
    const barDecision = selectChart(wb.data, 'change to horizontal bar chart');
    expect(barDecision.primary.chartType).toBe('horizontal_bar');

    // Pie is still blocked for dual-unit Sales $ + Profit %
    const pieDecision = selectChart(wb.data, 'make it a pie chart');
    expect(pieDecision.primary.chartType).not.toBe('pie');
    expect(pieDecision.rejected.some((r) => r.chartType === 'pie')).toBe(true);
  });

  it('does not classify batch codes like 1-Decaf-2025 as dates', () => {
    const data = [
      ['Batch', 'Yield'],
      ['1-Decaf-2025', 92],
      ['2-Decaf-2025', 88],
      ['3-Decaf-2025', 95],
    ];
    const decision = selectChart(data);
    expect(decision.profile.dateCols).toHaveLength(0);
  });
});
