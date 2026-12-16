import React from 'react';
import { DataProfile } from '../engine/types';
import { formatMetricValue } from '../engine/profiler';

const MCKINSEY_PALETTE = ['#0F6CBD', '#475569', '#94A3B8', '#CBD5E1', '#64748B', '#107C41'];
const OFFICE_PALETTE = ['#4472C4', '#ED7D31', '#70AD47', '#FFC000', '#5B9BD5', '#A5A5A5'];

// Authentic US Tile-Grid coordinates (row, col) for all 50 states + DC
const US_TILE_GRID: Record<string, { code: string; row: number; col: number }> = {
  alaska: { code: 'AK', row: 0, col: 0 },
  maine: { code: 'ME', row: 0, col: 10 },
  vermont: { code: 'VT', row: 1, col: 9 },
  'new hampshire': { code: 'NH', row: 1, col: 10 },
  washington: { code: 'WA', row: 2, col: 0 },
  idaho: { code: 'ID', row: 2, col: 1 },
  montana: { code: 'MT', row: 2, col: 2 },
  'north dakota': { code: 'ND', row: 2, col: 3 },
  minnesota: { code: 'MN', row: 2, col: 4 },
  wisconsin: { code: 'WI', row: 2, col: 5 },
  michigan: { code: 'MI', row: 2, col: 6 },
  'new york': { code: 'NY', row: 2, col: 8 },
  massachusetts: { code: 'MA', row: 2, col: 9 },
  'rhode island': { code: 'RI', row: 2, col: 10 },
  oregon: { code: 'OR', row: 3, col: 0 },
  nevada: { code: 'NV', row: 3, col: 1 },
  wyoming: { code: 'WY', row: 3, col: 2 },
  'south dakota': { code: 'SD', row: 3, col: 3 },
  iowa: { code: 'IA', row: 3, col: 4 },
  illinois: { code: 'IL', row: 3, col: 5 },
  indiana: { code: 'IN', row: 3, col: 6 },
  ohio: { code: 'OH', row: 3, col: 7 },
  pennsylvania: { code: 'PA', row: 3, col: 8 },
  'new jersey': { code: 'NJ', row: 3, col: 9 },
  connecticut: { code: 'CT', row: 3, col: 10 },
  california: { code: 'CA', row: 4, col: 0 },
  utah: { code: 'UT', row: 4, col: 1 },
  colorado: { code: 'CO', row: 4, col: 2 },
  nebraska: { code: 'NE', row: 4, col: 3 },
  missouri: { code: 'MO', row: 4, col: 4 },
  kentucky: { code: 'KY', row: 4, col: 5 },
  'west virginia': { code: 'WV', row: 4, col: 6 },
  virginia: { code: 'VA', row: 4, col: 7 },
  maryland: { code: 'MD', row: 4, col: 8 },
  delaware: { code: 'DE', row: 4, col: 9 },
  arizona: { code: 'AZ', row: 5, col: 1 },
  'new mexico': { code: 'NM', row: 5, col: 2 },
  kansas: { code: 'KS', row: 5, col: 3 },
  arkansas: { code: 'AR', row: 5, col: 4 },
  tennessee: { code: 'TN', row: 5, col: 5 },
  'north carolina': { code: 'NC', row: 5, col: 6 },
  'south carolina': { code: 'SC', row: 5, col: 7 },
  'district of columbia': { code: 'DC', row: 5, col: 8 },
  oklahoma: { code: 'OK', row: 6, col: 3 },
  louisiana: { code: 'LA', row: 6, col: 4 },
  mississippi: { code: 'MS', row: 6, col: 5 },
  alabama: { code: 'AL', row: 6, col: 6 },
  georgia: { code: 'GA', row: 6, col: 7 },
  hawaii: { code: 'HI', row: 7, col: 0 },
  texas: { code: 'TX', row: 7, col: 3 },
  florida: { code: 'FL', row: 7, col: 8 },
};

export const MarimekkoChart: React.FC<{ profile: DataProfile; mckinseyMode: boolean }> = ({
  profile,
  mckinseyMode,
}) => {
  const catCol = profile.primaryCategoryCol;
  const numCols = profile.numericCols;
  if (!catCol || numCols.length === 0) return null;

  const palette = mckinseyMode ? MCKINSEY_PALETTE : OFFICE_PALETTE;
  const width = 680;
  const height = 310;
  const padL = 48;
  const padR = 20;
  const padT = 32;
  const padB = 54;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  // Dual-unit mode (e.g., Sales $ as width, Profit Margin % as height)
  if (profile.hasUnitMismatch && numCols.length === 2) {
    const salesCol = numCols[0];
    const marginCol = numCols[1];
    const rows = catCol.rawValues.map((label, i) => ({
      label,
      sales: Math.max(0, salesCol.numericValues[i] || 0),
      margin: Math.max(0, marginCol.numericValues[i] || 0),
    }));
    rows.sort((a, b) => b.sales - a.sales);
    const totalSales = rows.reduce((a, r) => a + r.sales, 0) || 1;
    const maxMargin = Math.max(...rows.map((r) => r.margin), 1) * 1.15;

    let cursorX = padL;
    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="custom-svg-chart">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + innerH * (1 - t);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748B">
                {Math.round(maxMargin * t)}%
              </text>
            </g>
          );
        })}
        {rows.map((r, i) => {
          const barW = Math.max(24, (r.sales / totalSales) * innerW - 4);
          const barH = (r.margin / maxMargin) * innerH;
          const x = cursorX;
          const y = padT + innerH - barH;
          cursorX += barW + 4;
          const sharePct = Math.round((r.sales / totalSales) * 100);
          const fill = mckinseyMode ? (i === 0 ? '#0F6CBD' : '#94A3B8') : palette[i % palette.length];
          return (
            <g key={r.label}>
              <rect x={x} y={y} width={barW} height={barH} fill={fill} rx={2} />
              <text x={x + barW / 2} y={y - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#0F172A">
                {formatMetricValue(r.margin, marginCol)}
              </text>
              <text x={x + barW / 2} y={y + Math.min(barH / 2 + 4, barH - 8)} textAnchor="middle" fontSize="10" fill="#FFFFFF" fontWeight="600">
                {formatMetricValue(r.sales, salesCol)}
              </text>
              <text x={x + barW / 2} y={height - padB + 16} textAnchor="middle" fontSize="10.5" fill="#1E293B" fontWeight="600">
                {r.label.length > 11 ? `${r.label.slice(0, 10)}…` : r.label}
              </text>
              <text x={x + barW / 2} y={height - padB + 30} textAnchor="middle" fontSize="9.5" fill="#64748B">
                {sharePct}% share
              </text>
            </g>
          );
        })}
        <text x={padL} y={18} fontSize="10.5" fill="#64748B">
          Width = {salesCol.name} share • Height = {marginCol.name}
        </text>
      </svg>
    );
  }

  // Standard 2D Marimekko (rows = groups, columns = additive sub-segments)
  const groups = catCol.rawValues.map((label, rIdx) => {
    const segs = numCols.map((c) => ({
      name: c.name.replace(/\s*\([^)]*\)/g, ''),
      value: Math.max(0, c.numericValues[rIdx] || 0),
    }));
    const total = segs.reduce((a, s) => a + s.value, 0);
    return { label, segs, total };
  });
  const grandTotal = groups.reduce((a, g) => a + g.total, 0) || 1;

  let cursorX = padL;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="custom-svg-chart">
      {groups.map((g) => {
        const colW = Math.max(36, (g.total / grandTotal) * innerW - 4);
        const x = cursorX;
        cursorX += colW + 4;
        let cursorY = padT + innerH;
        const shareOfTotal = Math.round((g.total / grandTotal) * 100);
        return (
          <g key={g.label}>
            {g.segs.map((s, sIdx) => {
              const segH = g.total > 0 ? (s.value / g.total) * innerH : 0;
              cursorY -= segH;
              const pct = g.total > 0 ? Math.round((s.value / g.total) * 100) : 0;
              return (
                <g key={s.name}>
                  <rect
                    x={x}
                    y={cursorY}
                    width={colW}
                    height={Math.max(0, segH - 1)}
                    fill={palette[sIdx % palette.length]}
                  />
                  {segH >= 20 && colW >= 42 && (
                    <text
                      x={x + colW / 2}
                      y={cursorY + segH / 2 + 4}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#FFFFFF"
                      fontWeight="600"
                    >
                      {pct}%
                    </text>
                  )}
                </g>
              );
            })}
            <text x={x + colW / 2} y={padT - 8} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#0F172A">
              {formatMetricValue(g.total, numCols[0])} ({shareOfTotal}%)
            </text>
            <text x={x + colW / 2} y={height - padB + 16} textAnchor="middle" fontSize="10.5" fill="#1E293B" fontWeight="600">
              {g.label}
            </text>
          </g>
        );
      })}
      {/* Legend */}
      <g transform={`translate(${padL}, ${height - 16})`}>
        {numCols.map((c, i) => (
          <g key={c.name} transform={`translate(${i * 115}, 0)`}>
            <rect width="10" height="10" fill={palette[i % palette.length]} rx={2} />
            <text x="14" y="9" fontSize="10" fill="#334155">
              {c.name.replace(/\s*\([^)]*\)/g, '')}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
};

export const SlopegraphChart: React.FC<{ profile: DataProfile; mckinseyMode: boolean }> = ({
  profile,
  mckinseyMode,
}) => {
  const catCol = profile.primaryCategoryCol;
  const c1 = profile.numericCols[0];
  const c2 = profile.numericCols[1];
  if (!catCol || !c1 || !c2) return null;

  const width = 660;
  const height = 310;
  const leftX = 180;
  const rightX = 480;
  const padT = 40;
  const padB = 30;
  const innerH = height - padT - padB;

  const items = catCol.rawValues.map((label, i) => {
    const v1 = c1.numericValues[i] || 0;
    const v2 = c2.numericValues[i] || 0;
    const pctChange = v1 !== 0 ? ((v2 - v1) / Math.abs(v1)) * 100 : 0;
    return { label, v1, v2, pctChange };
  });

  const allVals = items.flatMap((it) => [it.v1, it.v2]);
  const minVal = Math.min(...allVals) * 0.85;
  const maxVal = Math.max(...allVals) * 1.05;
  const span = maxVal - minVal || 1;
  const yOf = (v: number) => padT + innerH * (1 - (v - minVal) / span);

  // Highlight fastest grower in McKinsey mode
  const maxGrowthIdx = items.reduce(
    (best, cur, idx) => (cur.pctChange > items[best].pctChange ? idx : best),
    0
  );

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="custom-svg-chart">
      <line x1={leftX} y1={padT - 8} x2={leftX} y2={height - padB + 8} stroke="#CBD5E1" strokeWidth="1.5" />
      <line x1={rightX} y1={padT - 8} x2={rightX} y2={height - padB + 8} stroke="#CBD5E1" strokeWidth="1.5" />
      <text x={leftX} y={20} textAnchor="middle" fontSize="12" fontWeight="700" fill="#334155">
        {c1.name}
      </text>
      <text x={rightX} y={20} textAnchor="middle" fontSize="12" fontWeight="700" fill="#334155">
        {c2.name}
      </text>

      {items.map((it, i) => {
        const y1 = yOf(it.v1);
        const y2 = yOf(it.v2);
        const isFocal = i === maxGrowthIdx;
        const stroke = mckinseyMode
          ? isFocal
            ? '#0F6CBD'
            : '#94A3B8'
          : OFFICE_PALETTE[i % OFFICE_PALETTE.length];
        const sw = isFocal ? 3 : 1.8;
        const sign = it.pctChange >= 0 ? '+' : '';
        return (
          <g key={it.label}>
            <line x1={leftX} y1={y1} x2={rightX} y2={y2} stroke={stroke} strokeWidth={sw} />
            <circle cx={leftX} cy={y1} r={isFocal ? 5 : 3.5} fill={stroke} />
            <circle cx={rightX} cy={y2} r={isFocal ? 5 : 3.5} fill={stroke} />
            <text
              x={leftX - 10}
              y={y1 + 4}
              textAnchor="end"
              fontSize="11"
              fontWeight={isFocal ? '700' : '500'}
              fill={isFocal ? '#0F6CBD' : '#334155'}
            >
              {it.label} ({formatMetricValue(it.v1, c1)})
            </text>
            <text
              x={rightX + 10}
              y={y2 + 4}
              textAnchor="start"
              fontSize="11"
              fontWeight={isFocal ? '700' : '500'}
              fill={isFocal ? '#0F6CBD' : '#334155'}
            >
              {formatMetricValue(it.v2, c2)} ({sign}{Math.round(it.pctChange)}%)
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const USFilledMapChart: React.FC<{ profile: DataProfile; mckinseyMode: boolean }> = ({
  profile,
  mckinseyMode,
}) => {
  const geoCol = profile.geoCols[0] || profile.primaryCategoryCol;
  const valCol = profile.primaryMetricCol;
  if (!geoCol || !valCol) return null;

  const valueByCode = new Map<string, { state: string; value: number }>();
  geoCol.rawValues.forEach((raw, i) => {
    const key = raw.trim().toLowerCase();
    const tile =
      US_TILE_GRID[key] ||
      Object.values(US_TILE_GRID).find((t) => t.code.toLowerCase() === key);
    if (tile) {
      valueByCode.set(tile.code, { state: raw, value: valCol.numericValues[i] || 0 });
    }
  });

  const values = Array.from(valueByCode.values()).map((v) => v.value);
  const minVal = values.length ? Math.min(...values) : 0;
  const maxVal = values.length ? Math.max(...values) : 1;
  const span = maxVal - minVal || 1;

  const tileSize = 46;
  const gap = 4;
  const padX = 24;
  const padY = 16;
  const width = padX * 2 + 11 * (tileSize + gap);
  const height = padY * 2 + 8 * (tileSize + gap) + 26;

  const colorFor = (v: number) => {
    const t = (v - minVal) / span;
    if (mckinseyMode) {
      if (t >= 0.8) return '#0F6CBD';
      if (t >= 0.55) return '#3B82F6';
      if (t >= 0.3) return '#93C5FD';
      return '#DBEAFE';
    }
    if (t >= 0.8) return '#107C41';
    if (t >= 0.55) return '#2B9A5D';
    if (t >= 0.3) return '#7BC49B';
    return '#C6E7D4';
  };

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="custom-svg-chart">
      {Object.values(US_TILE_GRID).map((tile) => {
        const x = padX + tile.col * (tileSize + gap);
        const y = padY + tile.row * (tileSize + gap);
        const entry = valueByCode.get(tile.code);
        const fill = entry ? colorFor(entry.value) : '#F1F5F9';
        const isDark = entry ? (entry.value - minVal) / span >= 0.5 : false;
        return (
          <g key={tile.code}>
            <rect
              x={x}
              y={y}
              width={tileSize}
              height={tileSize}
              rx={5}
              fill={fill}
              stroke={entry ? '#FFFFFF' : '#E2E8F0'}
              strokeWidth={1.2}
            />
            <text
              x={x + tileSize / 2}
              y={y + (entry ? 19 : 27)}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill={isDark ? '#FFFFFF' : '#334155'}
            >
              {tile.code}
            </text>
            {entry && (
              <text
                x={x + tileSize / 2}
                y={y + 34}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                fill={isDark ? '#E0F2FE' : '#0F172A'}
              >
                {formatMetricValue(entry.value, valCol)}
              </text>
            )}
          </g>
        );
      })}
      <g transform={`translate(${padX}, ${height - 20})`}>
        <text x={0} y={10} fontSize="10" fill="#64748B">
          Low ({formatMetricValue(minVal, valCol)})
        </text>
        {[0, 0.35, 0.65, 1].map((t, idx) => (
          <rect
            key={t}
            x={95 + idx * 24}
            y={0}
            width={22}
            height={11}
            rx={2}
            fill={colorFor(minVal + t * span)}
          />
        ))}
        <text x={198} y={10} fontSize="10" fill="#64748B">
          High ({formatMetricValue(maxVal, valCol)})
        </text>
      </g>
    </svg>
  );
};
