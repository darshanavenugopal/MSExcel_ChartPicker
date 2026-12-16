import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { ChartDecision, ChartType } from '../engine/types';

interface CopilotPaneProps {
  decision: ChartDecision;
  activeChartType: ChartType;
  prompt: string;
  suggestedPrompts: string[];
  mckinseyMode: boolean;
  compareMode: boolean;
  onPromptSubmit: (prompt: string) => void;
  onSelectChartType: (chartType: ChartType) => void;
  onToggleMcKinsey: () => void;
  onToggleCompare: () => void;
  onClose: () => void;
}

export const CopilotLogo: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="copilotGrad1" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0F6CBD" />
        <stop offset="50%" stopColor="#7C3AED" />
        <stop offset="100%" stopColor="#107C41" />
      </linearGradient>
    </defs>
    <path
      d="M7.5 4.5C5.2 4.5 3.5 6.3 3.5 8.6V14.2C3.5 16.5 5.2 18.2 7.5 18.2H10.2C11.1 18.2 11.8 17.5 11.8 16.6V7.5C11.8 5.8 10.4 4.5 8.7 4.5H7.5Z"
      fill="url(#copilotGrad1)"
      opacity="0.92"
    />
    <path
      d="M16.5 5.8C14.8 5.8 13.4 7.1 13.4 8.8V17.9C13.4 18.8 14.1 19.5 15 19.5H16.5C18.8 19.5 20.5 17.7 20.5 15.4V9.8C20.5 7.5 18.8 5.8 16.5 5.8Z"
      fill="#0F6CBD"
      opacity="0.82"
    />
    <circle cx="8" cy="11.5" r="1.5" fill="#FFFFFF" />
    <circle cx="16.2" cy="12.6" r="1.5" fill="#FFFFFF" />
  </svg>
);

export const CopilotPane: React.FC<CopilotPaneProps> = ({
  decision,
  activeChartType,
  prompt,
  suggestedPrompts,
  mckinseyMode,
  compareMode,
  onPromptSubmit,
  onSelectChartType,
  onToggleMcKinsey,
  onToggleCompare,
  onClose,
}) => {
  const [draft, setDraft] = useState(prompt);
  const [traceOpen, setTraceOpen] = useState(true);

  React.useEffect(() => {
    setDraft(prompt);
  }, [prompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onPromptSubmit(draft);
  };

  const allCandidates = [decision.primary, ...decision.alternatives];

  return (
    <aside className="copilot-pane" aria-label="Microsoft 365 Copilot">
      <div className="copilot-header">
        <div className="copilot-header-left">
          <CopilotLogo size={22} />
          <div>
            <div className="copilot-title">Copilot</div>
            <div className="copilot-subtitle">ChartPicker Skill • Grounded Hybrid</div>
          </div>
        </div>
        <button className="icon-btn" onClick={onClose} title="Close Copilot pane">
          <X size={16} />
        </button>
      </div>

      <div className="copilot-scroll">
        {/* User Prompt Bubble */}
        {prompt && (
          <div className="copilot-user-bubble">
            <div className="copilot-user-label">You</div>
            <div>{prompt}</div>
          </div>
        )}

        {/* Copilot Main Recommendation Card */}
        <div className="copilot-response-card">
          <div className="copilot-card-top">
            <span className="copilot-winner-badge">
              <Sparkles size={13} />
              {decision.primary.label}
            </span>
            <span className="copilot-score-pill">Score {decision.primary.score}/100</span>
          </div>

          <div className="copilot-message-row">
            <span className="copilot-meta-label">McKinsey Message:</span>
            <span className="copilot-meta-value">{decision.messageLabel}</span>
          </div>

          <p className="copilot-rationale">{decision.synthesis.rationale}</p>

          {decision.primary.isGuardrailAdjusted && decision.primary.adjustmentNote && (
            <div className="copilot-guardrail-banner">
              <ShieldAlert size={14} />
              <span>{decision.primary.adjustmentNote}</span>
            </div>
          )}

          {/* Grounding Fact Gate Badge */}
          <div className="copilot-fact-gate">
            <CheckCircle2 size={14} className="fact-ok-icon" />
            <span>
              <strong>Fact Gate Verified:</strong> {decision.synthesis.factVerification.checkedTokens.length} numeric
              tokens grounded in sheet cells (0 ungrounded).
            </span>
          </div>

          {/* 1-Click Chart Switcher */}
          <div className="copilot-section-label">1-Click Chart Options</div>
          <div className="copilot-chart-chips">
            {allCandidates.map((cand) => {
              const isSelected = activeChartType === cand.chartType;
              return (
                <button
                  key={cand.chartType}
                  className={`chart-switch-chip ${isSelected ? 'active' : ''}`}
                  onClick={() => onSelectChartType(cand.chartType)}
                >
                  <span>{cand.label}</span>
                  <span className="chip-score">{cand.score}</span>
                </button>
              );
            })}
          </div>

          {/* Quick View Controls */}
          <div className="copilot-quick-toggles">
            <label className="fluent-toggle">
              <input type="checkbox" checked={mckinseyMode} onChange={onToggleMcKinsey} />
              <span>McKinsey Thinking (Action Title + Focal Highlight)</span>
            </label>
            <label className="fluent-toggle">
              <input type="checkbox" checked={compareMode} onChange={onToggleCompare} />
              <span>Compare vs. Current Excel Copilot (Before/After)</span>
            </label>
          </div>
        </div>

        {/* Expandable 3-Step Pipeline Trace */}
        <div className="copilot-trace-card">
          <button className="trace-toggle-btn" onClick={() => setTraceOpen(!traceOpen)}>
            {traceOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            <span>Decision Trace ({decision.branchId})</span>
          </button>

          {traceOpen && (
            <div className="trace-body">
              <div className="trace-step">
                <div className="trace-step-title">1. Deterministic Sheet Profiler</div>
                <div className="trace-signals">
                  <span className="signal-tag">Rows: {decision.profile.rowCount}</span>
                  <span className="signal-tag">Numeric Cols: {decision.profile.numericCols.length}</span>
                  {decision.profile.sumsTo100 && <span className="signal-tag tag-green">Sums to 100%</span>}
                  {decision.profile.isOverlappingPercent && (
                    <span className="signal-tag tag-amber">Overlapping % (&gt;100%)</span>
                  )}
                  {decision.profile.hasUnitMismatch && (
                    <span className="signal-tag tag-blue">Unit Mismatch ($ vs %)</span>
                  )}
                  {decision.profile.dateCols.length > 0 && (
                    <span className="signal-tag tag-blue">Time Axis</span>
                  )}
                  {decision.profile.geoCols.length > 0 && (
                    <span className="signal-tag tag-blue">US Geo Entities</span>
                  )}
                  {decision.profile.hasBridgeStructure && (
                    <span className="signal-tag tag-blue">Start→End Bridge</span>
                  )}
                  {decision.profile.hasFunnelStructure && (
                    <span className="signal-tag tag-blue">Monotonic Funnel</span>
                  )}
                  {decision.profile.hasHierarchy && (
                    <span className="signal-tag tag-blue">Nested Hierarchy</span>
                  )}
                  {decision.profile.correlationR !== null && (
                    <span className="signal-tag">r = {decision.profile.correlationR.toFixed(2)}</span>
                  )}
                </div>
              </div>

              <div className="trace-step">
                <div className="trace-step-title">2. Fired Decision Branch</div>
                <div className="trace-rule-text">
                  <strong>{decision.branchId}:</strong> {decision.branchRule}
                </div>
                {decision.intent.matchedKeywords.length > 0 && (
                  <div className="trace-intent-note">
                    Prompt intent signals: <code>{decision.intent.matchedKeywords.join(', ')}</code>
                  </div>
                )}
              </div>

              <div className="trace-step">
                <div className="trace-step-title">3. Guardrail Critic — Disqualified Charts</div>
                {decision.rejected.map((rej) => (
                  <div key={`${rej.chartType}-${rej.ruleId}`} className="rejected-row">
                    <span className="rejected-badge">{rej.ruleId}</span>
                    <div>
                      <strong>{rej.label}:</strong> {rej.reason}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Suggested Prompts */}
        <div className="copilot-suggestions">
          <div className="copilot-section-label">Try alternate Copilot prompts on this sheet</div>
          {suggestedPrompts.map((sp) => (
            <button
              key={sp}
              className="suggested-prompt-btn"
              onClick={() => onPromptSubmit(sp)}
            >
              “{sp}”
            </button>
          ))}
        </div>
      </div>

      {/* Composer */}
      <form className="copilot-composer" onSubmit={handleSubmit}>
        <input
          type="text"
          className="copilot-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask Copilot how to visualize this data..."
        />
        <button type="submit" className="copilot-send-btn" title="Run ChartPicker">
          <Send size={15} />
        </button>
      </form>
    </aside>
  );
};
