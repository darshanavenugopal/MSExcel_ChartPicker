import React from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { SAMPLE_WORKBOOKS } from '../data/sampleWorkbooks';
import { selectChart } from '../engine/chartSelector';
import { CHART_METADATA } from '../engine/types';

interface DecisionTreeViewProps {
  activeBranchId: string;
}

const DECISION_TREE_ROWS = [
  { id: 'B1', msg: 'Part-to-Whole (Static)', signals: '1 cat + positive numeric; sums to ~100%; 2 <= n <= 5', primary: 'Doughnut / Pie', guardrail: 'n > 5 or negatives -> Horizontal Bar or Top-5 + "Other"' },
  { id: 'B2', msg: 'Part-to-Whole (Hierarchy)', signals: '2-3 nested categorical levels + positive numeric', primary: 'Treemap / Sunburst', guardrail: 'Flat Pie blocked (destroys hierarchy)' },
  { id: 'B3', msg: 'Part-to-Whole (2D Matrix)', signals: '2 categorical dims comparing mix & group total size', primary: 'Marimekko / 100% Stacked Bar', guardrail: 'Multiple Pies blocked' },
  { id: 'B4', msg: 'Item Comparison (Ranking)', signals: '1 cat + 1 independent metric (or overlapping % > 105%)', primary: 'Horizontal Bar / Clustered Column', guardrail: 'Pie/Donut blocked when sum != 100%' },
  { id: 'B5-DUAL', msg: 'Multi-Metric (Unit Mismatch)', signals: '1 cat + 2 numeric series with $ vs % mismatch (e.g. Sales & Profit %)', primary: 'Combo (Column + Line, Dual Axis)', guardrail: 'Single-axis Bar & Pie blocked; n > 10 -> Scatter' },
  { id: 'B6', msg: 'Time Series (Trend)', signals: 'Monotonic date axis + 1-5 numeric series', primary: 'Line (n >= 6) / Column (n <= 5)', guardrail: 'Pie blocked; >5 series highlights focal line' },
  { id: 'B7', msg: 'Time Series (Composition)', signals: 'Date axis + 3+ additive positive series', primary: 'Stacked Area', guardrail: '<= 6 discrete periods -> Stacked Column' },
  { id: 'B8', msg: 'Before vs. After (2-Period)', signals: '1 cat (n <= 10) + 2 period columns (e.g. FY25 vs FY26)', primary: 'Slopegraph', guardrail: 'n > 10 -> Diverging Delta Bar' },
  { id: 'B9', msg: 'Bridge / Variance', signals: 'Start total -> +/- drivers -> End total', primary: 'Waterfall (Bridge)', guardrail: 'Signed deltas block Pie & standard Column' },
  { id: 'B10', msg: 'Stage Conversion', signals: '3-8 ordered stages with monotonically decreasing counts', primary: 'Funnel', guardrail: 'Non-monotonic -> Horizontal Bar' },
  { id: 'B11', msg: 'Frequency Distribution', signals: 'Raw continuous variable (n >= 15) or grouped (2-8 groups)', primary: 'Histogram / Box & Whisker', guardrail: 'Raw row-by-row Bar chart blocked' },
  { id: 'B12', msg: 'Root-Cause (80/20)', signals: 'Defect/issue categories + counts', primary: 'Pareto (Sorted Bar + Cum %)', guardrail: 'Auto-sorted desc + 80% threshold line' },
  { id: 'B13', msg: 'Correlation / Trade-Off', signals: '2-3 continuous numeric metrics (or trade-off/outlier intent)', primary: 'Scatter (XY) / Bubble', guardrail: 'Bar/Pie blocked; Bubble capped at n <= 30' },
  { id: 'B14', msg: 'Multi-Attribute Profile', signals: '1-3 entities across 5-8 normalized (0-100) dimensions', primary: 'Radar', guardrail: '>3 entities -> Clustered Horizontal Bar' },
  { id: 'B15', msg: 'Geospatial Distribution', signals: 'Recognized US states / regions + numeric metric', primary: 'Filled Map (Choropleth)', guardrail: 'Pair with Horizontal Bar for exact rank' },
];

export const DecisionTreeView: React.FC<DecisionTreeViewProps> = ({ activeBranchId }) => {
  return (
    <div className="proposal-panel">
      <div className="proposal-panel-header">
        <div>
          <h2>Excel ChartPicker — 15-Branch Decision Tree</h2>
          <p>
            Deterministic sheet profiling + Zelazny/McKinsey analytical message classification + Guardrail Critic.
            Active workbook branch is highlighted in Excel green.
          </p>
        </div>
      </div>
      <div className="proposal-table-wrap">
        <table className="proposal-table">
          <thead>
            <tr>
              <th>Branch</th>
              <th>Analytical Message</th>
              <th>Profiler Signals</th>
              <th>Primary Excel Chart</th>
              <th>Guardrail / Fallback</th>
            </tr>
          </thead>
          <tbody>
            {DECISION_TREE_ROWS.map((row) => {
              const isActive = activeBranchId.startsWith(row.id);
              return (
                <tr key={row.id} className={isActive ? 'active-branch-row' : ''}>
                  <td>
                    <span className={`branch-pill ${isActive ? 'branch-pill-active' : ''}`}>{row.id}</span>
                  </td>
                  <td><strong>{row.msg}</strong></td>
                  <td>{row.signals}</td>
                  <td><span className="chart-winner-tag">{row.primary}</span></td>
                  <td>{row.guardrail}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface BenchmarkViewProps {
  onOpenWorkbook: (id: string) => void;
}

export const BenchmarkView: React.FC<BenchmarkViewProps> = ({ onOpenWorkbook }) => {
  const results = SAMPLE_WORKBOOKS.map((wb) => {
    const decision = selectChart(wb.data, wb.defaultPrompt);
    const passed = decision.primary.chartType === wb.expectedChart && decision.synthesis.factVerification.verified;
    return { wb, decision, passed };
  });
  const passCount = results.filter((r) => r.passed).length;

  return (
    <div className="proposal-panel">
      <div className="proposal-panel-header">
        <div>
          <h2>17-Dataset Excel Copilot Evaluation Benchmark</h2>
          <p>
            Live client-side execution across all 17 canonical and adversarial datasets comparing Current Excel Copilot
            (bar-heavy baseline) against Enhanced ChartPicker.
          </p>
        </div>
        <div className="benchmark-kpi-box">
          <div className="benchmark-kpi-num">
            {passCount}/{results.length}
          </div>
          <div className="benchmark-kpi-label">Pass + Fact Gate Verified</div>
        </div>
      </div>

      <div className="proposal-table-wrap">
        <table className="proposal-table">
          <thead>
            <tr>
              <th>Dataset</th>
              <th>Category</th>
              <th>Current Copilot Trap</th>
              <th>Enhanced ChartPicker</th>
              <th>Branch</th>
              <th>Fact Gate</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {results.map(({ wb, decision, passed }) => (
              <tr key={wb.id}>
                <td><strong>{wb.name}</strong></td>
                <td>{wb.category}</td>
                <td className="trap-cell">{wb.baselineTrap}</td>
                <td>
                  <span className="chart-winner-tag">
                    {CHART_METADATA[decision.primary.chartType].label}
                  </span>
                </td>
                <td><code>{decision.branchId}</code></td>
                <td>
                  <span className={`pass-badge ${passed ? 'pass-ok' : 'pass-fail'}`}>
                    <CheckCircle2 size={13} /> {passed ? 'Verified' : 'Check'}
                  </span>
                </td>
                <td>
                  <button className="open-sheet-btn" onClick={() => onOpenWorkbook(wb.id)}>
                    Open <ExternalLink size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
