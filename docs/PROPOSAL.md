# PM Proposal: Enhancing Microsoft Excel Copilot Chart Selection

## 1. Problem Statement
When users ask Excel Copilot to visualize structured ranges, Copilot defaults heavily to **unranked single-axis bar/column charts**—even when visualization skills are active:
- Part-to-whole `%` distributions (`n = 2..5`, summing to 100%) render as bars instead of **Doughnut / Pie**.
- Dual-unit tables (e.g., `Sales ($M)` and `Profit Margin (%)` across segments) render on a single axis, flattening `%` into invisible slivers.
- Executive analytical structures (financial bridges, sales funnels, 2-level hierarchies, 80/20 Pareto root causes, distributions, and 2-period shifts) are flattened into generic bars.

## 2. Architectural Recommendation: Hybrid Profiler + Skill + Critic
| Option | Verdict | Rationale |
|---|---|---|
| **Model Fine-Tuning Alone** | Not Recommended | Expensive, opaque, hard to audit, and still regresses to safe bar-chart defaults on ambiguous ranges. |
| **Prompt / Visualization Skill Alone** | Insufficient | Without deterministic table profiling, LLMs misread sum-to-100% constraints, unit mismatches, and cardinality limits. |
| **Hybrid: Deterministic Profiler + Decision Skill + Critic** | **Recommended** | Separates **deterministic truth** (units, sums, guardrails, fact verification) from **bounded judgment** (prompt intent, trade-off vs. comparison framing, executive headline phrasing). |

![C4 Architecture](diagrams/c4_architecture_diagram.png)

## 3. Open-Source SLM Mapping for Production Excel Copilot
| Pipeline Step | Prototype (Zero-Key Static App) | Production Microsoft Excel Copilot |
|---|---|---|
| Sheet Profiling & Statistics | Deterministic TypeScript | **No LLM** — Native Excel Calc / C++ range profiler |
| Guardrail Critic & Fact Gate | Deterministic TypeScript | **No LLM** — Deterministic disqualification rules + numeric fact gate |
| Prompt Intent Classification | Weighted keyword & rule scorer | **Open-Source SLM**: `Phi-4-mini (3.8B)` or `Qwen2.5-7B-Instruct` with strict JSON schema decoding (local ONNX or Azure AI Foundry) |
| McKinsey Action Title & Rationale | Grounded fact-slot templates | **Open-Source SLM**: `Phi-4-mini` / `Llama-3.1-8B-Instruct` constrained strictly to `ProfilerFacts` JSON |
| Optional Visual Clutter Critic | Cardinality & label rules | **Open-Source VLM**: `Phi-3.5-Vision` or `Qwen2.5-VL-7B` |

## 4. Hallucination Prevention & Grounding
1. **Data/Language Separation**: Models never compute totals, shares, margins, or correlations from raw cells; the deterministic Sheet Profiler emits `ProfilerFacts` JSON.
2. **Constrained Schema Decoding**: Only valid Excel chart enum IDs and exact sheet column names are selectable.
3. **Post-Generation Fact Gate**: Every numeric token in an Action Title is verified against `ProfilerFacts` before rendering.
4. **Full Audit Trail**: The Copilot side pane surfaces profiler signals, fired branch ID, and disqualified charts with rule IDs (`G-UNIT-MISMATCH`, `G-RATE-PIE`, `G-CARD-PIE`, `G-SUM-PIE`).

## 5. McKinsey Thinking Layer (Applied Across All Charts)
Rather than limiting "McKinsey style" to specific templates, the prototype applies Gene Zelazny's *Say It With Charts* + Pyramid Principle across every chart:
- **Message-first selection** (Component, Item, Time Series, Distribution, Correlation, Bridge, Funnel, Hierarchy, Geo).
- **Action Title** stating the quantified takeaway rather than a topic label.
- **Focal-point hierarchy**: neutral gray context + single accent color on the focal series/segment + direct data labels.

## 6. Evaluation Benchmark & Rollout
- **17-Dataset Benchmark** (`src/data/sampleWorkbooks.ts`) verified by automated Vitest suite (`23/23` assertions passing).
- **Rollout Phases**:
  1. **Phase 1 (Shadow Evaluation)**: Run Deterministic Profiler + Guardrail Critic in telemetry against existing Copilot chart telemetry to quantify bar-default misfires.
  2. **Phase 2 (Copilot Side-Pane Launch)**: Ship ChartPicker with 1-click runner-up switcher, rationale, and optional Executive/McKinsey polish toggle.
  3. **Phase 3 (On-Device SLM)**: Pair with local ONNX `Phi-4-mini` for zero-latency nuanced prompt parsing and grounded executive headlines.
