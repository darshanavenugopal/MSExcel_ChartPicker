# MSExcel_ChartPicker — Excel Copilot Chart Selection Prototype & Proposal

Working prototype and AI-native Product Manager proposal for enhancing **Microsoft Excel Copilot** chart selection—automatically recommending optimal native Excel and McKinsey-style executive charts from deterministic data semantics and user intent.

## Live Demo (GitHub Pages)
Once `main` is deployed via GitHub Actions (`.github/workflows/deploy.yml`), the zero-key interactive prototype is served at:
`https://darshanavenugopal.github.io/MSExcel_ChartPicker/`

## Why Current Excel Copilot Falls Short
Even when visualization skills are enabled, Excel Copilot frequently defaults to **unranked single-axis bar/column charts**:
- **5-segment % distributions** (summing to 100%) become vertical bars instead of a **Doughnut / Pie**.
- **Dual-unit multi-segment tables** (e.g., `Sales ($M)` + `Profit Margin (%)`) are plotted on one axis, crushing `%` values into invisible slivers instead of a **Dual-Axis Combo** or **Scatter** trade-off view.
- **Financial bridges, funnels, hierarchies, 80/20 root causes, and distributions** lose their analytical structure.

## Architecture: Deterministic Grounding + Bounded Judgment
![C4 Architecture Diagram](docs/diagrams/c4_architecture_diagram.png)

1. **Deterministic Sheet Profiler (`src/engine/profiler.ts`)** — Zero-LLM extraction of column types, units (`$` vs `%`), cardinality, sum-to-100%, unit/scale mismatch, dates, geo entities, hierarchy, bridge/funnel structure, correlation `r`, and verified `ProfilerFacts`.
2. **15-Branch Decision Tree & Guardrail Critic (`src/engine/chartSelector.ts`)** — Maps Zelazny/McKinsey analytical messages across 18 native Excel & executive chart types while explicitly disqualifying invalid charts (e.g., Pie on overlapping `% > 100%`, Pie on `n > 5` slices, single-axis Bar on `$` vs `%`).
3. **McKinsey Executive Thinking Layer + Fact Gate** — Applies message-first Action Titles, muted-gray + single-accent hierarchy, direct data labels, and a deterministic **Fact Verifier** that blocks any ungrounded number.

### Example Decision Flow: Sales ($) & Profit Margin (%) Across Segments
![Sales and Profit Decision Flow](docs/diagrams/sales_profit_decision_flow.png)

## Features
- **Production-faithful MS Excel Web + Copilot UX**: Fluent green title bar, ribbon, formula bar, editable spreadsheet grid, CSV/`.xlsx` upload (SheetJS), and right-hand Copilot side pane.
- **Before / After Comparison**: Side-by-side comparison of **Current Excel Copilot (Bar baseline)** vs. **Enhanced ChartPicker**.
- **17-Dataset Evaluation Benchmark**: Covers all 15 branches of the decision tree plus adversarial guardrail traps.
- **Zero API Keys Required**: Runs 100% client-side in <10ms.

## Local Development
```bash
npm install
npm test          # Runs 23 Vitest unit tests across all 17 benchmark datasets + guardrails
npm run dev       # Starts local Vite dev server
npm run build     # Type-checks and builds production bundle for GitHub Pages
```

See [docs/PROPOSAL.md](docs/PROPOSAL.md) for the full Product Manager proposal for the Microsoft Excel Copilot team.
