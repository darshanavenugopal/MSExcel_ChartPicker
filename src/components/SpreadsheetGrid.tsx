import React from 'react';
import { CellValue } from '../engine/types';

interface SpreadsheetGridProps {
  data: CellValue[][];
  selectedCell: { row: number; col: number };
  onSelectCell: (row: number, col: number) => void;
  onChangeCell: (row: number, col: number, value: string) => void;
}

export function colIndexToLetter(idx: number): string {
  let n = idx;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export const SpreadsheetGrid: React.FC<SpreadsheetGridProps> = ({
  data,
  selectedCell,
  onSelectCell,
  onChangeCell,
}) => {
  const dataCols = Math.max(...data.map((r) => r.length), 1);
  const displayCols = Math.max(dataCols + 2, 7);
  const displayRows = Math.max(data.length + 3, 14);

  return (
    <div className="excel-grid-scroll">
      <table className="excel-grid-table">
        <thead>
          <tr>
            <th className="excel-corner-cell" />
            {Array.from({ length: displayCols }).map((_, cIdx) => (
              <th
                key={cIdx}
                className={`excel-col-header ${selectedCell.col === cIdx ? 'header-active' : ''}`}
              >
                {colIndexToLetter(cIdx)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: displayRows }).map((_, rIdx) => (
            <tr key={rIdx}>
              <td className={`excel-row-header ${selectedCell.row === rIdx ? 'header-active' : ''}`}>
                {rIdx + 1}
              </td>
              {Array.from({ length: displayCols }).map((__, cIdx) => {
                const raw = data[rIdx]?.[cIdx];
                const val = raw !== null && raw !== undefined ? String(raw) : '';
                const isSelected = selectedCell.row === rIdx && selectedCell.col === cIdx;
                const isHeaderRow = rIdx === 0 && cIdx < dataCols;
                const isInTable = rIdx < data.length && cIdx < dataCols;
                const looksNumeric =
                  !isHeaderRow && /^[\s$€£+-]*\d[\d,.\s%KMB]*$/i.test(val.trim());

                return (
                  <td
                    key={cIdx}
                    className={`excel-cell ${isSelected ? 'cell-selected' : ''} ${
                      isHeaderRow ? 'cell-table-header' : ''
                    } ${isInTable && !isHeaderRow ? 'cell-table-body' : ''}`}
                    onClick={() => onSelectCell(rIdx, cIdx)}
                  >
                    <input
                      className={`excel-cell-input ${looksNumeric ? 'align-right' : 'align-left'}`}
                      value={val}
                      onFocus={() => onSelectCell(rIdx, cIdx)}
                      onChange={(e) => onChangeCell(rIdx, cIdx, e.target.value)}
                      aria-label={`Cell ${colIndexToLetter(cIdx)}${rIdx + 1}`}
                    />
                    {isSelected && <span className="excel-fill-handle" />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
