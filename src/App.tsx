import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ClipboardPaste,
  Columns2,
  FileSpreadsheet,
  GitBranch,
  Grid3X3,
  LayoutList,
  Search,
  Share2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { SAMPLE_WORKBOOKS } from './data/sampleWorkbooks';
import { selectChart } from './engine/chartSelector';
import {
  ImportedSheet,
  parsePastedTableText,
  parseWorkbookBuffer,
} from './engine/fileImporter';
import { CellValue, ChartType } from './engine/types';
import { ChartRenderer } from './components/ChartRenderer';
import { CopilotLogo, CopilotPane } from './components/CopilotPane';
import { SpreadsheetGrid, colIndexToLetter } from './components/SpreadsheetGrid';
import { BenchmarkView, DecisionTreeView } from './components/BenchmarkAndTreeViews';

type RibbonView = 'sheet' | 'tree' | 'benchmark';

const EXCEL_TABS = ['File', 'Home', 'Insert', 'Page Layout', 'Formulas', 'Data', 'Review', 'View'];

export const App: React.FC = () => {
  const [workbookId, setWorkbookId] = useState<string>(SAMPLE_WORKBOOKS[0].id);
  const [sheetData, setSheetData] = useState<CellValue[][]>(() =>
    SAMPLE_WORKBOOKS[0].data.map((r) => [...r])
  );
  const [sheetTitle, setSheetTitle] = useState<string>(SAMPLE_WORKBOOKS[0].sheetName);
  const [prompt, setPrompt] = useState<string>(SAMPLE_WORKBOOKS[0].defaultPrompt);
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number }>({ row: 1, col: 1 });
  const [mckinseyMode, setMckinseyMode] = useState<boolean>(true);
  const [compareMode, setCompareMode] = useState<boolean>(true);
  const [copilotOpen, setCopilotOpen] = useState<boolean>(true);
  const [activeChartOverride, setActiveChartOverride] = useState<ChartType | null>(null);
  const [ribbonView, setRibbonView] = useState<RibbonView>('sheet');
  const [importedSheets, setImportedSheets] = useState<ImportedSheet[] | null>(null);
  const [activeImportedIdx, setActiveImportedIdx] = useState<number>(0);
  const [importBanner, setImportBanner] = useState<{ kind: 'info' | 'error'; text: string } | null>(
    null
  );
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [pasteModalOpen, setPasteModalOpen] = useState<boolean>(false);
  const [pasteText, setPasteText] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeWorkbook = useMemo(
    () => SAMPLE_WORKBOOKS.find((w) => w.id === workbookId) || SAMPLE_WORKBOOKS[0],
    [workbookId]
  );

  const decision = useMemo(() => selectChart(sheetData, prompt), [sheetData, prompt]);
  const displayedChartType: ChartType = activeChartOverride || decision.primary.chartType;

  const handleLoadWorkbook = (id: string) => {
    const wb = SAMPLE_WORKBOOKS.find((w) => w.id === id);
    if (!wb) return;
    setWorkbookId(wb.id);
    setImportedSheets(null);
    setImportBanner(null);
    setSheetData(wb.data.map((r) => [...r]));
    setSheetTitle(wb.sheetName);
    setPrompt(wb.defaultPrompt);
    setActiveChartOverride(null);
    setSelectedCell({ row: 1, col: 1 });
    setRibbonView('sheet');
  };

  const handleCellChange = (row: number, col: number, value: string) => {
    setSheetData((prev) => {
      const next = prev.map((r) => [...r]);
      while (next.length <= row) next.push([]);
      while (next[row].length <= col) next[row].push('');
      next[row][col] = value;
      return next;
    });
    setActiveChartOverride(null);
  };

  const handlePromptSubmit = (nextPrompt: string) => {
    setPrompt(nextPrompt);
    setActiveChartOverride(null);
  };

  const importFile = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const result = parseWorkbookBuffer(buffer, file.name);
      const activeSheet = result.sheets[result.activeSheetIndex];
      setImportedSheets(result.sheets);
      setActiveImportedIdx(result.activeSheetIndex);
      setSheetData(activeSheet.rows);
      setSheetTitle(result.title);
      setPrompt('Recommend the best chart for this uploaded sheet');
      setActiveChartOverride(null);
      setSelectedCell({ row: 1, col: 1 });
      setRibbonView('sheet');
      setImportBanner({
        kind: 'info',
        text: `Imported "${file.name}" (${activeSheet.name}: ${activeSheet.rows.length - 1} data rows × ${activeSheet.rows[0]?.length ?? 0} cols).`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to read this file. Try saving as .xlsx or .csv.';
      setImportBanner({ kind: 'error', text: `Import failed: ${message}` });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await importFile(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSelectImportedSheet = (idx: number) => {
    if (!importedSheets || !importedSheets[idx]) return;
    if (idx === activeImportedIdx) {
      setRibbonView('sheet');
      return;
    }
    const updatedSheets = importedSheets.map((sh, i) =>
      i === activeImportedIdx ? { ...sh, rows: sheetData.map((r) => [...r]) } : sh
    );
    setImportedSheets(updatedSheets);
    setActiveImportedIdx(idx);
    setSheetData(updatedSheets[idx].rows.map((r) => [...r]));
    setActiveChartOverride(null);
    setSelectedCell({ row: 1, col: 1 });
    setRibbonView('sheet');
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await importFile(file);
    }
  };

  const handleApplyPastedData = () => {
    try {
      const rows = parsePastedTableText(pasteText);
      setImportedSheets([{ name: 'Pasted_Data', rows }]);
      setActiveImportedIdx(0);
      setSheetData(rows);
      setSheetTitle('Pasted_Sheet');
      setPrompt('Recommend the best chart for this pasted table');
      setActiveChartOverride(null);
      setSelectedCell({ row: 1, col: 1 });
      setRibbonView('sheet');
      setPasteModalOpen(false);
      setPasteText('');
      setImportBanner({
        kind: 'info',
        text: `Loaded pasted table (${rows.length - 1} data rows × ${rows[0]?.length ?? 0} cols).`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not parse pasted data.';
      setImportBanner({ kind: 'error', text: message });
    }
  };

  const activeCellValue =
    sheetData[selectedCell.row]?.[selectedCell.col] !== undefined &&
    sheetData[selectedCell.row]?.[selectedCell.col] !== null
      ? String(sheetData[selectedCell.row][selectedCell.col])
      : '';

  const cellAddress = `${colIndexToLetter(selectedCell.col)}${selectedCell.row + 1}`;
  const suggestedPrompts = [activeWorkbook.defaultPrompt, ...activeWorkbook.alternatePrompts];

  // Quick status bar stats from primary metric column
  const statusMetric = decision.profile.primaryMetricCol;

  return (
    <div
      className="excel-app"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDraggingFile && (
        <div className="file-drop-overlay" onDragLeave={() => setIsDraggingFile(false)}>
          <div className="file-drop-card">
            <Upload size={28} />
            <strong>Drop your .xlsx, .xls, or .csv file here</strong>
            <span>ChartPicker will profile the sheet and recommend the optimal chart immediately</span>
          </div>
        </div>
      )}
      {/* 1. Microsoft 365 Excel Green Title Bar */}
      <header className="excel-titlebar">
        <div className="titlebar-left">
          <button className="titlebar-icon-btn" title="Microsoft 365 App Launcher">
            <Grid3X3 size={16} />
          </button>
          <div className="excel-brand-badge">
            <FileSpreadsheet size={16} />
            <span>Excel</span>
          </div>
          <div className="workbook-doc-title">
            <strong>{sheetTitle}.xlsx</strong>
            <span className="saved-pill">Saved</span>
          </div>
        </div>

        <div className="titlebar-search">
          <Search size={14} />
          <input
            type="text"
            readOnly
            value="Search (Alt+Q) — ChartPicker Copilot Prototype"
            aria-label="Excel Search"
          />
        </div>

        <div className="titlebar-right">
          <button
            className={`titlebar-copilot-btn ${copilotOpen ? 'active' : ''}`}
            onClick={() => setCopilotOpen(!copilotOpen)}
          >
            <CopilotLogo size={16} />
            <span>Copilot</span>
          </button>
          <button className="titlebar-share-btn" title="Share proposal prototype">
            <Share2 size={13} />
            <span>Share</span>
          </button>
          <div className="user-avatar" title="Darshana Venugopal — PM Proposal">
            DV
          </div>
        </div>
      </header>

      {/* 2. Excel Ribbon Tabs */}
      <nav className="excel-ribbon-tabs" aria-label="Excel Ribbon Tabs">
        <div className="ribbon-tab-list">
          {EXCEL_TABS.map((tab) => (
            <button
              key={tab}
              className={`ribbon-tab ${tab === 'Insert' && ribbonView === 'sheet' ? 'active' : ''}`}
              onClick={() => setRibbonView('sheet')}
            >
              {tab}
            </button>
          ))}
          <span className="ribbon-tab-divider" />
          <button
            className={`ribbon-tab ribbon-tab-special ${ribbonView === 'tree' ? 'active' : ''}`}
            onClick={() => setRibbonView('tree')}
          >
            <GitBranch size={13} />
            <span>Decision Tree (15)</span>
          </button>
          <button
            className={`ribbon-tab ribbon-tab-special ${ribbonView === 'benchmark' ? 'active' : ''}`}
            onClick={() => setRibbonView('benchmark')}
          >
            <LayoutList size={13} />
            <span>17-Case Benchmark</span>
          </button>
        </div>
      </nav>

      {/* 3. Excel Ribbon Toolbar */}
      <div className="excel-ribbon-bar">
        <div className="ribbon-group">
          <label className="ribbon-label" htmlFor="workbook-select">
            Sample Workbook (17 Scenarios)
          </label>
          <select
            id="workbook-select"
            className="fluent-select"
            value={workbookId}
            onChange={(e) => handleLoadWorkbook(e.target.value)}
          >
            {SAMPLE_WORKBOOKS.map((wb) => (
              <option key={wb.id} value={wb.id}>
                {wb.name}
              </option>
            ))}
          </select>
        </div>

        <div className="ribbon-sep" />

        <div className="ribbon-group ribbon-group-row">
          <input
            id="sheet-file-upload"
            ref={fileInputRef}
            type="file"
            className="sr-only-file-input"
            accept=".xlsx,.xls,.xlsm,.xlsb,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/tab-separated-values"
            onChange={handleFileUpload}
          />
          <label
            htmlFor="sheet-file-upload"
            className="ribbon-btn"
            title="Import a local .xlsx, .xls, .csv, or .tsv file (or drag & drop anywhere)"
          >
            <Upload size={15} />
            <span>Import .xlsx / .csv</span>
          </label>
          <button
            type="button"
            className="ribbon-btn"
            onClick={() => setPasteModalOpen(true)}
            title="Paste cells directly from Excel or CSV text"
          >
            <ClipboardPaste size={15} />
            <span>Paste Data</span>
          </button>
        </div>

        <div className="ribbon-sep" />

        <div className="ribbon-group ribbon-group-row">
          <button
            className={`ribbon-btn ${compareMode ? 'ribbon-btn-active' : ''}`}
            onClick={() => setCompareMode(!compareMode)}
            title="Compare Current Excel Copilot vs. Enhanced ChartPicker"
          >
            <Columns2 size={15} />
            <span>Before / After</span>
          </button>

          <button
            className={`ribbon-btn ${mckinseyMode ? 'ribbon-btn-active' : ''}`}
            onClick={() => setMckinseyMode(!mckinseyMode)}
            title="Toggle McKinsey Executive Thinking (Action Title + Focal Highlight)"
          >
            <Sparkles size={15} />
            <span>McKinsey Thinking</span>
          </button>

          <button
            className={`ribbon-btn ${copilotOpen ? 'ribbon-btn-copilot' : ''}`}
            onClick={() => setCopilotOpen(!copilotOpen)}
          >
            <BarChart3 size={15} />
            <span>ChartPicker Copilot</span>
          </button>
        </div>
      </div>

      {/* 4. Excel Formula Bar */}
      {importBanner && (
        <div
          className={`import-status-banner ${importBanner.kind === 'error' ? 'import-status-error' : 'import-status-info'}`}
          role="status"
        >
          <span>{importBanner.text}</span>
          <button
            type="button"
            className="import-banner-close"
            onClick={() => setImportBanner(null)}
            aria-label="Dismiss message"
          >
            <X size={13} />
          </button>
        </div>
      )}
      {ribbonView === 'sheet' && (
        <div className="excel-formula-bar">
          <div className="formula-name-box" title="Active Cell">
            {cellAddress}
          </div>
          <div className="formula-fx">fx</div>
          <input
            className="formula-input"
            value={activeCellValue}
            onChange={(e) => handleCellChange(selectedCell.row, selectedCell.col, e.target.value)}
            aria-label="Formula Bar"
          />
        </div>
      )}

      {/* 5. Main Workspace (Sheet + Charts on Left, Copilot Side Pane on Right) */}
      <div className="excel-workspace">
        <main className="excel-main-area">
          {ribbonView === 'tree' ? (
            <DecisionTreeView activeBranchId={decision.branchId} />
          ) : ribbonView === 'benchmark' ? (
            <BenchmarkView onOpenWorkbook={handleLoadWorkbook} />
          ) : (
            <div className="sheet-and-canvas">
              {/* Editable Excel Grid */}
              <section className="grid-section">
                <SpreadsheetGrid
                  data={sheetData}
                  selectedCell={selectedCell}
                  onSelectCell={(row, col) => setSelectedCell({ row, col })}
                  onChangeCell={handleCellChange}
                />
              </section>

              {/* Floating Excel Chart Canvas */}
              <section className={`chart-canvas-section ${compareMode ? 'split-view' : 'single-view'}`}>
                {compareMode && (
                  <ChartRenderer
                    decision={decision}
                    chartType={decision.baselineChart}
                    mckinseyMode={false}
                    isBaseline={true}
                  />
                )}
                <ChartRenderer
                  decision={decision}
                  chartType={displayedChartType}
                  mckinseyMode={mckinseyMode}
                  isBaseline={false}
                />
              </section>
            </div>
          )}
        </main>

        {copilotOpen && (
          <CopilotPane
            decision={decision}
            activeChartType={displayedChartType}
            prompt={prompt}
            suggestedPrompts={suggestedPrompts}
            mckinseyMode={mckinseyMode}
            compareMode={compareMode}
            onPromptSubmit={handlePromptSubmit}
            onSelectChartType={(ct) => setActiveChartOverride(ct)}
            onToggleMcKinsey={() => setMckinseyMode(!mckinseyMode)}
            onToggleCompare={() => setCompareMode(!compareMode)}
            onClose={() => setCopilotOpen(false)}
          />
        )}
      </div>

      {/* 6. Excel Sheet Tabs Bar */}
      <div className="excel-sheet-tabs">
        {importedSheets &&
          importedSheets.map((sh, idx) => (
            <button
              key={`imported-${sh.name}-${idx}`}
              className={`sheet-tab ${idx === activeImportedIdx && ribbonView === 'sheet' ? 'active' : ''}`}
              onClick={() => handleSelectImportedSheet(idx)}
            >
              {sh.name}
            </button>
          ))}
        {SAMPLE_WORKBOOKS.slice(0, 6).map((wb) => (
          <button
            key={wb.id}
            className={`sheet-tab ${!importedSheets && wb.id === workbookId && ribbonView === 'sheet' ? 'active' : ''}`}
            onClick={() => handleLoadWorkbook(wb.id)}
          >
            {wb.sheetName}
          </button>
        ))}
        <button className="sheet-tab sheet-tab-more" onClick={() => setRibbonView('benchmark')}>
          + All 17 Sheets
        </button>
      </div>

      {pasteModalOpen && (
        <div className="paste-modal-backdrop" onClick={() => setPasteModalOpen(false)}>
          <div className="paste-modal" onClick={(e) => e.stopPropagation()}>
            <div className="paste-modal-header">
              <strong>Paste Excel or CSV Data</strong>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPasteModalOpen(false)}
                aria-label="Close paste dialog"
              >
                <X size={15} />
              </button>
            </div>
            <p className="paste-modal-hint">
              Copy any range directly from Excel (Ctrl+C) and paste below, or paste CSV text with a header row.
            </p>
            <textarea
              className="paste-modal-textarea"
              rows={8}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Segment\tSales ($M)\tProfit Margin (%)\nEnterprise\t$42M\t24%\nMid-Market\t$28M\t19%\nSMB\t$16M\t11%'}
              autoFocus
            />
            <div className="paste-modal-actions">
              <button type="button" className="ribbon-btn" onClick={() => setPasteModalOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="ribbon-btn ribbon-btn-copilot"
                onClick={handleApplyPastedData}
              >
                Load &amp; Chart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Excel Bottom Status Bar */}
      <footer className="excel-statusbar">
        <div className="statusbar-left">
          <span className="status-ready-dot" />
          <span>Ready</span>
          <span className="status-sep">|</span>
          <span>ChartPicker Hybrid Engine: Deterministic Profiler + Decision Tree + Fact Gate</span>
        </div>
        <div className="statusbar-right">
          {statusMetric && (
            <>
              <span>Count: {statusMetric.numericValues.length}</span>
              <span>Average: {statusMetric.mean.toFixed(1)}</span>
              <span>Sum: {statusMetric.sum.toFixed(1)}</span>
            </>
          )}
          <span className="status-zoom">100%</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
