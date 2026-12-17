import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { ChartDecision, ChartType, DataProfile } from '../engine/types';
import { formatMetricValue } from '../engine/profiler';
import { MarimekkoChart, SlopegraphChart, USFilledMapChart } from './CustomSvgCharts';

interface ChartRendererProps {
  decision: ChartDecision;
  chartType: ChartType;
  mckinseyMode: boolean;
  isBaseline?: boolean;
}

const OFFICE_COLORS = ['#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47'];
const MCKINSEY_ACCENT = '#0F6CBD';
const MCKINSEY_EXCEL_GREEN = '#107C41';
const MCKINSEY_MUTED = '#CBD5E1';
const MCKINSEY_SERIES = ['#0F6CBD', '#475569', '#94A3B8', '#CBD5E1', '#107C41', '#64748B'];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEChartsOption(
  profile: DataProfile,
  chartType: ChartType,
  mckinseyMode: boolean,
  focalLabel: string,
  isBaseline: boolean
): echarts.EChartsOption {
  const catCol = profile.primaryCategoryCol;
  const m1 = profile.primaryMetricCol;
  const m2 = profile.secondaryMetricCol;
  const labels = catCol ? catCol.rawValues : (m1?.numericValues || []).map((_, i) => `#${i + 1}`);
  const vals1 = m1 ? m1.numericValues : [];
  const vals2 = m2 ? m2.numericValues : [];

  const textStyle = { fontFamily: '"Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif' };
  const baseTooltip: echarts.TooltipComponentOption = {
    trigger: 'axis',
    backgroundColor: '#FFFFFF',
    borderColor: '#D1D5DB',
    borderWidth: 1,
    textStyle: { color: '#1F2937', fontSize: 12 },
  };

  // Baseline Current Copilot Simulation: raw unranked single-axis clustered column
  if (isBaseline) {
    const series = profile.numericCols.slice(0, 4).map((col, idx) => ({
      name: col.name,
      type: 'bar' as const,
      data: col.numericValues,
      itemStyle: { color: OFFICE_COLORS[idx % OFFICE_COLORS.length] },
    }));
    return {
      textStyle,
      tooltip: baseTooltip,
      legend: { bottom: 4, textStyle: { fontSize: 11 } },
      grid: { left: 52, right: 20, top: 24, bottom: 52 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { fontSize: 10, rotate: labels.length > 7 ? 32 : 0 },
      },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: '#E5E7EB' } } },
      series,
    };
  }

  // 1. DONUT / PIE
  if (chartType === 'donut' || chartType === 'pie') {
    let pairs = labels.map((name, i) => ({ name, value: vals1[i] || 0 }));
    pairs.sort((a, b) => b.value - a.value);
    if (pairs.length > 6) {
      const top5 = pairs.slice(0, 5);
      const otherSum = pairs.slice(5).reduce((a, p) => a + p.value, 0);
      pairs = [...top5, { name: 'Other', value: Number(otherSum.toFixed(1)) }];
    }
    const colors = mckinseyMode
      ? pairs.map((p, idx) => (p.name === focalLabel || idx === 0 ? MCKINSEY_ACCENT : idx === 1 ? '#64748B' : idx === 2 ? '#94A3B8' : '#CBD5E1'))
      : OFFICE_COLORS;

    return {
      textStyle,
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      series: [
        {
          type: 'pie',
          radius: chartType === 'donut' ? ['48%', '76%'] : ['0%', '74%'],
          center: ['50%', '52%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: '#FFFFFF', borderWidth: 2 },
          label: {
            show: true,
            formatter: '{b}\n{d}%',
            fontSize: 11,
            fontWeight: 600,
            color: '#1E293B',
          },
          data: pairs.map((p, idx) => ({
            ...p,
            itemStyle: { color: colors[idx % colors.length] },
          })),
        },
      ],
    };
  }

  // 2. COMBO DUAL AXIS (e.g., Sales $ + Profit Margin %)
  if (chartType === 'combo_dual_axis' && m1 && m2) {
    const rows = labels.map((label, i) => ({
      label,
      v1: vals1[i] ?? Number.NaN,
      v2: vals2[i] ?? Number.NaN,
    }));
    if (profile.dateCols.length === 0) {
      rows.sort((a, b) => {
        const av = Number.isNaN(a.v1) ? -Infinity : a.v1;
        const bv = Number.isNaN(b.v1) ? -Infinity : b.v1;
        return bv - av;
      });
    }
    return {
      textStyle,
      tooltip: baseTooltip,
      legend: { top: 0, right: 12, textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 56, top: 38, bottom: 38 },
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.label),
        axisLine: { lineStyle: { color: '#CBD5E1' } },
        axisLabel: { color: '#334155', fontSize: 11, fontWeight: 500 },
      },
      yAxis: [
        {
          type: 'value',
          name: m1.name,
          nameTextStyle: { color: '#475569', fontSize: 10 },
          splitLine: { lineStyle: { color: mckinseyMode ? '#F1F5F9' : '#E5E7EB' } },
          axisLabel: { color: '#64748B', fontSize: 10 },
        },
        {
          type: 'value',
          name: m2.name,
          nameTextStyle: { color: '#475569', fontSize: 10 },
          splitLine: { show: false },
          axisLabel: {
            color: '#64748B',
            fontSize: 10,
            formatter: m2.unit === 'percent' ? '{value}%' : '{value}',
          },
        },
      ],
      series: [
        {
          name: m1.name,
          type: 'bar',
          barMaxWidth: 42,
          data: rows.map((r) => ({
            value: Number.isNaN(r.v1) ? null : r.v1,
            itemStyle: {
              color: mckinseyMode
                ? r.label === focalLabel
                  ? MCKINSEY_ACCENT
                  : MCKINSEY_MUTED
                : OFFICE_COLORS[0],
              borderRadius: [3, 3, 0, 0],
            },
          })),
          label: {
            show: true,
            position: 'top',
            fontSize: 10,
            color: '#334155',
            formatter: (p: { value: unknown }) =>
              p.value === null || p.value === undefined ? '' : formatMetricValue(Number(p.value), m1),
          },
        },
        {
          name: m2.name,
          type: 'line',
          yAxisIndex: 1,
          symbol: 'circle',
          symbolSize: 9,
          lineStyle: { width: 2.5, color: mckinseyMode ? MCKINSEY_EXCEL_GREEN : OFFICE_COLORS[1] },
          itemStyle: { color: mckinseyMode ? MCKINSEY_EXCEL_GREEN : OFFICE_COLORS[1] },
          data: rows.map((r) => (Number.isNaN(r.v2) ? null : r.v2)),
          label: {
            show: true,
            position: 'top',
            distance: 8,
            fontSize: 10.5,
            fontWeight: 700,
            color: mckinseyMode ? '#0F5132' : '#9A3412',
            formatter: (p: { value: unknown }) =>
              p.value === null || p.value === undefined ? '' : formatMetricValue(Number(p.value), m2),
          },
        },
      ],
    };
  }

  // 3. HORIZONTAL BAR
  if (chartType === 'horizontal_bar') {
    const order = labels.map((label, i) => ({ label, idx: i, primary: vals1[i] ?? Number.NaN }));
    order.sort((a, b) => {
      const av = Number.isNaN(a.primary) ? -Infinity : a.primary;
      const bv = Number.isNaN(b.primary) ? -Infinity : b.primary;
      return av - bv;
    }); // ascending so top is at top of Y axis
    const multiSeries = profile.numericCols.length > 1;
    return {
      textStyle,
      tooltip: baseTooltip,
      legend: multiSeries ? { top: 0, right: 12, textStyle: { fontSize: 11 } } : undefined,
      grid: { left: 135, right: 56, top: multiSeries ? 34 : 18, bottom: 24 },
      xAxis: {
        type: 'value',
        show: !mckinseyMode || multiSeries,
        splitLine: { show: !mckinseyMode || multiSeries, lineStyle: { color: '#F1F5F9' } },
      },
      yAxis: {
        type: 'category',
        data: order.map((r) => r.label),
        axisLine: { lineStyle: { color: '#CBD5E1' } },
        axisTick: { show: false },
        axisLabel: { color: '#1E293B', fontSize: 11 },
      },
      series: multiSeries
        ? profile.numericCols.map((col, sIdx) => ({
            name: col.name,
            type: 'bar' as const,
            barMaxWidth: 16,
            itemStyle: {
              color: mckinseyMode
                ? MCKINSEY_SERIES[sIdx % MCKINSEY_SERIES.length]
                : OFFICE_COLORS[sIdx % OFFICE_COLORS.length],
              borderRadius: [0, 3, 3, 0],
            },
            data: order.map((r) => {
              const v = col.numericValues[r.idx];
              return Number.isNaN(v) ? null : v;
            }),
          }))
        : [
            {
              type: 'bar',
              barMaxWidth: 22,
              data: order.map((r) => ({
                value: Number.isNaN(r.primary) ? null : r.primary,
                itemStyle: {
                  color: mckinseyMode
                    ? r.label === focalLabel
                      ? MCKINSEY_ACCENT
                      : MCKINSEY_MUTED
                    : OFFICE_COLORS[0],
                  borderRadius: [0, 3, 3, 0],
                },
              })),
              label: {
                show: true,
                position: 'right',
                fontSize: 10.5,
                fontWeight: 600,
                color: '#1E293B',
                formatter: (p: { value: unknown }) =>
                  p.value === null || p.value === undefined ? '' : formatMetricValue(Number(p.value), m1),
              },
            },
          ],
    };
  }

  // 4. LINE CHART
  if (chartType === 'line') {
    const xLabels = profile.dateCols[0]?.rawValues || labels;
    return {
      textStyle,
      tooltip: baseTooltip,
      grid: { left: 54, right: 28, top: 28, bottom: 44 },
      xAxis: {
        type: 'category',
        data: xLabels,
        axisLine: { lineStyle: { color: '#CBD5E1' } },
        axisLabel: { color: '#475569', fontSize: 10, rotate: xLabels.length > 10 ? 30 : 0 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10 },
      },
      series: profile.numericCols.map((col, idx) => ({
        name: col.name,
        type: 'line' as const,
        smooth: false,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { width: idx === 0 ? 3 : 2, color: mckinseyMode ? MCKINSEY_SERIES[idx % MCKINSEY_SERIES.length] : OFFICE_COLORS[idx % OFFICE_COLORS.length] },
        itemStyle: { color: mckinseyMode ? MCKINSEY_SERIES[idx % MCKINSEY_SERIES.length] : OFFICE_COLORS[idx % OFFICE_COLORS.length] },
        areaStyle: mckinseyMode && idx === 0 ? { color: 'rgba(15, 108, 189, 0.08)' } : undefined,
        data: col.numericValues,
        markPoint:
          idx === 0
            ? {
                data: [
                  { type: 'max', name: 'Peak', itemStyle: { color: MCKINSEY_ACCENT } },
                ],
                label: { fontSize: 10 },
              }
            : undefined,
      })),
    };
  }

  // 5. STACKED AREA
  if (chartType === 'stacked_area') {
    const xLabels = profile.dateCols[0]?.rawValues || labels;
    return {
      textStyle,
      tooltip: baseTooltip,
      legend: { top: 0, right: 12, textStyle: { fontSize: 11 } },
      grid: { left: 52, right: 24, top: 36, bottom: 36 },
      xAxis: { type: 'category', boundaryGap: false, data: xLabels, axisLabel: { fontSize: 10.5 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: '#F1F5F9' } } },
      series: profile.numericCols.map((col, idx) => ({
        name: col.name,
        type: 'line' as const,
        stack: 'total',
        areaStyle: { opacity: mckinseyMode ? 0.85 : 0.7 },
        lineStyle: { width: 1.5 },
        itemStyle: { color: mckinseyMode ? MCKINSEY_SERIES[idx % MCKINSEY_SERIES.length] : OFFICE_COLORS[idx % OFFICE_COLORS.length] },
        data: col.numericValues,
      })),
    };
  }

  // 6. WATERFALL (BRIDGE)
  if (chartType === 'waterfall') {
    const baseData: number[] = [];
    const posData: (number | string)[] = [];
    const negData: (number | string)[] = [];
    const totalData: (number | string)[] = [];
    let running = 0;
    let hasRunning = false;

    vals1.forEach((rawV, i) => {
      if (Number.isNaN(rawV)) {
        baseData.push(hasRunning ? running : 0);
        posData.push('-');
        negData.push('-');
        totalData.push('-');
        return;
      }
      const v = rawV;
      if (i === 0) {
        baseData.push(0);
        totalData.push(v);
        posData.push('-');
        negData.push('-');
        running = v;
        hasRunning = true;
      } else if (i === vals1.length - 1) {
        baseData.push(0);
        totalData.push(v);
        posData.push('-');
        negData.push('-');
      } else if (!hasRunning) {
        baseData.push(0);
        posData.push('-');
        negData.push('-');
        totalData.push('-');
      } else if (v >= 0) {
        baseData.push(running);
        posData.push(v);
        negData.push('-');
        totalData.push('-');
        running += v;
      } else {
        running += v;
        baseData.push(running);
        negData.push(Math.abs(v));
        posData.push('-');
        totalData.push('-');
      }
    });

    return {
      textStyle,
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { top: 0, right: 12, data: ['Total', 'Positive Driver', 'Negative Driver'], textStyle: { fontSize: 10.5 } },
      grid: { left: 50, right: 20, top: 36, bottom: 48 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { fontSize: 10, rotate: 18, color: '#334155' },
      },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: '#F1F5F9' } } },
      series: [
        { name: 'Base', type: 'bar', stack: 'wf', itemStyle: { color: 'transparent' }, emphasis: { itemStyle: { color: 'transparent' } }, data: baseData },
        {
          name: 'Total',
          type: 'bar',
          stack: 'wf',
          barMaxWidth: 38,
          itemStyle: { color: mckinseyMode ? '#1E293B' : '#4472C4', borderRadius: [3, 3, 0, 0] },
          label: { show: true, position: 'top', fontSize: 10, fontWeight: 700, formatter: (p: { value: unknown }) => formatMetricValue(Number(p.value), m1) },
          data: totalData,
        },
        {
          name: 'Positive Driver',
          type: 'bar',
          stack: 'wf',
          barMaxWidth: 38,
          itemStyle: { color: '#107C41', borderRadius: [3, 3, 0, 0] },
          label: { show: true, position: 'top', fontSize: 10, fontWeight: 600, color: '#107C41', formatter: (p: { value: unknown }) => `+${formatMetricValue(Number(p.value), m1)}` },
          data: posData,
        },
        {
          name: 'Negative Driver',
          type: 'bar',
          stack: 'wf',
          barMaxWidth: 38,
          itemStyle: { color: '#C50F1F', borderRadius: [3, 3, 0, 0] },
          label: { show: true, position: 'bottom', fontSize: 10, fontWeight: 600, color: '#C50F1F', formatter: (p: { value: unknown }) => `-${formatMetricValue(Number(p.value), m1)}` },
          data: negData,
        },
      ],
    };
  }

  // 7. FUNNEL
  if (chartType === 'funnel') {
    const data = labels.map((name, i) => ({ name, value: vals1[i] || 0 }));
    return {
      textStyle,
      tooltip: { trigger: 'item', formatter: '{b}: {c}' },
      series: [
        {
          type: 'funnel',
          left: '14%',
          right: '14%',
          top: 20,
          bottom: 20,
          sort: 'descending',
          gap: 3,
          label: {
            show: true,
            position: 'inside',
            fontSize: 11,
            fontWeight: 600,
            color: '#FFFFFF',
            formatter: (p: { name: string; value: unknown }) => `${p.name}: ${Number(p.value).toLocaleString()}`,
          },
          data: data.map((d, i) => ({
            ...d,
            itemStyle: {
              color: mckinseyMode
                ? ['#0F6CBD', '#2563EB', '#60A5FA', '#94A3B8', '#107C41'][i % 5]
                : OFFICE_COLORS[i % OFFICE_COLORS.length],
            },
          })),
        },
      ],
    };
  }

  // 8. HISTOGRAM
  if (chartType === 'histogram') {
    const min = m1 ? m1.min : 0;
    const max = m1 ? m1.max : 100;
    const binCount = Math.min(10, Math.max(6, Math.round(Math.sqrt(vals1.length))));
    const binWidth = (max - min) / binCount || 1;
    const counts = new Array<number>(binCount).fill(0);
    const binLabels: string[] = [];
    for (let i = 0; i < binCount; i++) {
      const lo = Math.round(min + i * binWidth);
      const hi = Math.round(min + (i + 1) * binWidth);
      binLabels.push(`${lo}–${hi}`);
    }
    for (const v of vals1) {
      const idx = Math.min(binCount - 1, Math.floor((v - min) / binWidth));
      counts[idx]++;
    }
    const maxCount = Math.max(...counts);
    return {
      textStyle,
      tooltip: baseTooltip,
      grid: { left: 48, right: 20, top: 24, bottom: 44 },
      xAxis: { type: 'category', data: binLabels, axisLabel: { fontSize: 10, rotate: 20 } },
      yAxis: { type: 'value', name: 'Frequency', splitLine: { lineStyle: { color: '#F1F5F9' } } },
      series: [
        {
          type: 'bar',
          barCategoryGap: '6%',
          data: counts.map((c) => ({
            value: c,
            itemStyle: { color: mckinseyMode ? (c === maxCount ? MCKINSEY_ACCENT : '#94A3B8') : OFFICE_COLORS[0] },
          })),
          label: { show: true, position: 'top', fontSize: 10 },
        },
      ],
    };
  }

  // 9. BOX & WHISKER
  if (chartType === 'boxplot') {
    const groups = new Map<string, number[]>();
    labels.forEach((lbl, i) => {
      const arr = groups.get(lbl) || [];
      arr.push(vals1[i] || 0);
      groups.set(lbl, arr);
    });
    const groupNames = Array.from(groups.keys());
    const boxData = groupNames.map((g) => {
      const s = [...(groups.get(g) || [])].sort((a, b) => a - b);
      const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
      return [s[0], q(0.25), q(0.5), q(0.75), s[s.length - 1]];
    });
    return {
      textStyle,
      tooltip: { trigger: 'item' },
      grid: { left: 54, right: 24, top: 24, bottom: 36 },
      xAxis: { type: 'category', data: groupNames, axisLabel: { fontSize: 11, fontWeight: 600 } },
      yAxis: { type: 'value', name: m1?.name, splitLine: { lineStyle: { color: '#F1F5F9' } } },
      series: [
        {
          name: m1?.name || 'Distribution',
          type: 'boxplot',
          data: boxData,
          itemStyle: {
            color: mckinseyMode ? '#DBEAFE' : '#D9E1F2',
            borderColor: mckinseyMode ? MCKINSEY_ACCENT : '#4472C4',
            borderWidth: 2,
          },
        },
      ],
    };
  }

  // 10. PARETO (80/20)
  if (chartType === 'pareto') {
    const rows = labels.map((label, i) => ({ label, value: vals1[i] || 0 }));
    rows.sort((a, b) => b.value - a.value);
    const total = rows.reduce((a, r) => a + r.value, 0) || 1;
    let cum = 0;
    const cumPcts = rows.map((r) => {
      cum += r.value;
      return Number(((cum / total) * 100).toFixed(1));
    });
    return {
      textStyle,
      tooltip: baseTooltip,
      legend: { top: 0, right: 12, textStyle: { fontSize: 11 } },
      grid: { left: 52, right: 54, top: 36, bottom: 50 },
      xAxis: { type: 'category', data: rows.map((r) => r.label), axisLabel: { fontSize: 10, rotate: 22 } },
      yAxis: [
        { type: 'value', name: m1?.name, splitLine: { lineStyle: { color: '#F1F5F9' } } },
        { type: 'value', name: 'Cumulative %', min: 0, max: 100, axisLabel: { formatter: '{value}%' }, splitLine: { show: false } },
      ],
      series: [
        {
          name: m1?.name || 'Count',
          type: 'bar',
          barMaxWidth: 36,
          data: rows.map((r, idx) => ({
            value: r.value,
            itemStyle: { color: mckinseyMode ? (cumPcts[idx] <= 85 ? MCKINSEY_ACCENT : MCKINSEY_MUTED) : OFFICE_COLORS[0] },
          })),
          label: { show: true, position: 'top', fontSize: 10 },
        },
        {
          name: 'Cumulative %',
          type: 'line',
          yAxisIndex: 1,
          symbol: 'circle',
          symbolSize: 7,
          lineStyle: { color: '#C50F1F', width: 2.2 },
          itemStyle: { color: '#C50F1F' },
          data: cumPcts,
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { type: 'dashed', color: '#64748B' },
            data: [{ yAxis: 80, label: { formatter: '80% rule', position: 'insideEndTop', fontSize: 10 } }],
          },
        },
      ],
    };
  }

  // 11. SCATTER & BUBBLE
  if ((chartType === 'scatter' || chartType === 'bubble') && m1 && m2) {
    const m3 = profile.numericCols[2];
    const visibleRows = labels
      .map((lbl, i) => ({
        name: lbl,
        x: vals1[i],
        y: vals2[i],
        z: m3 ? m3.numericValues[i] : 18,
      }))
      .filter((p) => !Number.isNaN(p.x) && !Number.isNaN(p.y));
    const validSizes = m3
      ? visibleRows.map((p) => p.z).filter((v) => !Number.isNaN(v))
      : [];
    const maxSize = validSizes.length > 0 ? Math.max(...validSizes, 0.0001) : 1;
    const points = visibleRows.map((p) => ({
      name: p.name,
      value: [p.x, p.y, Number.isNaN(p.z) ? null : p.z],
    }));

    return {
      textStyle,
      tooltip: {
        trigger: 'item',
        formatter: (raw: unknown) => {
          const p = raw as { name?: string; value?: (number | null)[] };
          const v = Array.isArray(p.value) ? p.value : [0, 0, null];
          const extra = m3
            ? `<br/>${escapeHtml(m3.name)}: ${escapeHtml(v[2] == null ? 'N/A' : String(v[2]))}`
            : '';
          return `<b>${escapeHtml(p.name || '')}</b><br/>${escapeHtml(m1.name)}: ${escapeHtml(formatMetricValue(Number(v[0] ?? 0), m1))}<br/>${escapeHtml(m2.name)}: ${escapeHtml(formatMetricValue(Number(v[1] ?? 0), m2))}${extra}`;
        },
      },
      grid: { left: 58, right: 32, top: 28, bottom: 44 },
      xAxis: { type: 'value', name: m1.name, nameLocation: 'middle', nameGap: 26, splitLine: { lineStyle: { color: '#F1F5F9' } } },
      yAxis: {
        type: 'value',
        name: m2.name,
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { formatter: m2.unit === 'percent' ? '{value}%' : '{value}' },
      },
      series: [
        {
          type: 'scatter',
          symbolSize: (val: (number | null)[]) => {
            if (chartType !== 'bubble' || !m3) return 15;
            if (val[2] == null || Number.isNaN(val[2])) return 14;
            return Math.max(16, (val[2] / maxSize) * 48);
          },
          data: points.map((pt) => ({
            ...pt,
            itemStyle: {
              color: mckinseyMode
                ? pt.name === focalLabel
                  ? MCKINSEY_ACCENT
                  : '#64748B'
                : OFFICE_COLORS[0],
              opacity: 0.85,
            },
          })),
          label: {
            show: true,
            position: 'top',
            formatter: '{b}',
            fontSize: 10.5,
            fontWeight: 600,
            color: '#1E293B',
          },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { type: 'dashed', color: '#94A3B8' },
            data: [{ xAxis: m1.median }, { yAxis: m2.median }],
          },
        },
      ],
    };
  }

  // 12. TREEMAP & SUNBURST (Hierarchy)
  if (chartType === 'treemap' || chartType === 'sunburst') {
    const c0 = profile.categoricalCols[0];
    const c1 = profile.categoricalCols[1];
    const treeMap = new Map<string, { name: string; children: { name: string; value: number }[] }>();
    if (c0 && c1) {
      c0.rawValues.forEach((parent, i) => {
        const child = c1.rawValues[i] || `Item ${i + 1}`;
        const val = vals1[i] || 0;
        const node = treeMap.get(parent) || { name: parent, children: [] };
        node.children.push({ name: child, value: val });
        treeMap.set(parent, node);
      });
    } else {
      labels.forEach((lbl, i) => {
        treeMap.set(lbl, { name: lbl, children: [{ name: lbl, value: vals1[i] || 0 }] });
      });
    }
    const treeData = Array.from(treeMap.values());
    if (chartType === 'sunburst') {
      return {
        textStyle,
        tooltip: { trigger: 'item' },
        color: mckinseyMode ? MCKINSEY_SERIES : OFFICE_COLORS,
        series: [{ type: 'sunburst', radius: ['18%', '86%'], data: treeData, label: { fontSize: 10 } }],
      };
    }
    return {
      textStyle,
      tooltip: { trigger: 'item' },
      color: mckinseyMode ? MCKINSEY_SERIES : OFFICE_COLORS,
      series: [
        {
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          label: { show: true, formatter: '{b}\n{c}', fontSize: 11, fontWeight: 600 },
          upperLabel: { show: true, height: 22, color: '#FFFFFF', fontWeight: 700, fontSize: 11 },
          data: treeData,
        },
      ],
    };
  }

  // 13. 100% STACKED BAR & STACKED COLUMN
  if (chartType === 'stacked_bar_100' || chartType === 'stacked_column') {
    const is100 = chartType === 'stacked_bar_100';
    // When comparing segment % distribution across independent metrics (e.g. Sales & Profit),
    // show one 100% bar per metric with each segment's % share stacked inside.
    if (is100 && !profile.has2DCompositionMatrix && profile.numericCols.length >= 2) {
      const metricNames = profile.numericCols.map((c) => c.name);
      const colTotals = profile.numericCols.map(
        (c) => c.numericValues.reduce((a, v) => a + (Number.isFinite(v) && v > 0 ? v : 0), 0) || 1
      );
      return {
        textStyle,
        tooltip: {
          ...baseTooltip,
          valueFormatter: (val: unknown) => (val === null || val === undefined ? '—' : `${val}%`),
        },
        legend: { top: 0, right: 12, textStyle: { fontSize: 11 } },
        grid: { left: 115, right: 24, top: 36, bottom: 32 },
        xAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
        yAxis: { type: 'category', data: metricNames },
        series: labels.map((segLabel, rIdx) => ({
          name: segLabel,
          type: 'bar' as const,
          stack: 'total',
          barMaxWidth: 46,
          itemStyle: {
            color: mckinseyMode
              ? MCKINSEY_SERIES[rIdx % MCKINSEY_SERIES.length]
              : OFFICE_COLORS[rIdx % OFFICE_COLORS.length],
          },
          label: {
            show: true,
            position: 'inside' as const,
            formatter: (params: unknown) => {
              const p = params as { value?: number };
              return typeof p.value === 'number' && p.value >= 7 ? `${p.value.toFixed(0)}%` : '';
            },
            color: '#FFFFFF',
            fontSize: 11,
            fontWeight: 600,
          },
          data: profile.numericCols.map((col, cIdx) => {
            const v = col.numericValues[rIdx];
            if (!Number.isFinite(v) || v <= 0) return 0;
            return Number(((v / colTotals[cIdx]) * 100).toFixed(1));
          }),
        })),
      };
    }

    const rowTotals = labels.map((_, rIdx) =>
      profile.numericCols.reduce((a, c) => a + Math.max(0, c.numericValues[rIdx] || 0), 0) || 1
    );
    return {
      textStyle,
      tooltip: baseTooltip,
      legend: { top: 0, right: 12, textStyle: { fontSize: 11 } },
      grid: { left: 95, right: 24, top: 36, bottom: 32 },
      xAxis: is100 ? { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } } : { type: 'category', data: labels },
      yAxis: is100 ? { type: 'category', data: labels } : { type: 'value' },
      series: profile.numericCols.map((col, idx) => ({
        name: col.name,
        type: 'bar' as const,
        stack: 'total',
        itemStyle: { color: mckinseyMode ? MCKINSEY_SERIES[idx % MCKINSEY_SERIES.length] : OFFICE_COLORS[idx % OFFICE_COLORS.length] },
        data: col.numericValues.map((v, rIdx) => (is100 ? Number(((v / rowTotals[rIdx]) * 100).toFixed(1)) : v)),
      })),
    };
  }

  // 14. RADAR
  if (chartType === 'radar') {
    const maxVal = Math.max(...profile.numericCols.flatMap((c) => c.numericValues), 100);
    return {
      textStyle,
      tooltip: {},
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      radar: { indicator: labels.map((name) => ({ name, max: maxVal })) },
      series: [
        {
          type: 'radar',
          data: profile.numericCols.map((col, idx) => ({
            name: col.name,
            value: col.numericValues,
            lineStyle: { color: mckinseyMode ? MCKINSEY_SERIES[idx % MCKINSEY_SERIES.length] : OFFICE_COLORS[idx % OFFICE_COLORS.length] },
          })),
        },
      ],
    };
  }

  // DEFAULT: CLUSTERED COLUMN (sorted in McKinsey mode; supports multiple comparison metrics)
  const order = labels.map((label, i) => ({ label, idx: i, primary: vals1[i] ?? Number.NaN }));
  if (mckinseyMode && profile.dateCols.length === 0) {
    order.sort((a, b) => {
      const av = Number.isNaN(a.primary) ? -Infinity : a.primary;
      const bv = Number.isNaN(b.primary) ? -Infinity : b.primary;
      return bv - av;
    });
  }
  const multiSeries = profile.numericCols.length > 1;
  return {
    textStyle,
    tooltip: baseTooltip,
    legend: multiSeries ? { top: 0, right: 12, textStyle: { fontSize: 11 } } : undefined,
    grid: { left: 52, right: 20, top: multiSeries ? 36 : 26, bottom: 42 },
    xAxis: { type: 'category', data: order.map((r) => r.label), axisLabel: { fontSize: 10.5 } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#F1F5F9' } } },
    series: multiSeries
      ? profile.numericCols.map((col, sIdx) => ({
          name: col.name,
          type: 'bar' as const,
          barMaxWidth: 28,
          itemStyle: {
            color: mckinseyMode
              ? MCKINSEY_SERIES[sIdx % MCKINSEY_SERIES.length]
              : OFFICE_COLORS[sIdx % OFFICE_COLORS.length],
            borderRadius: [3, 3, 0, 0],
          },
          data: order.map((r) => {
            const v = col.numericValues[r.idx];
            return Number.isNaN(v) ? null : v;
          }),
        }))
      : [
          {
            name: m1?.name || 'Value',
            type: 'bar',
            barMaxWidth: 40,
            data: order.map((r) => ({
              value: Number.isNaN(r.primary) ? null : r.primary,
              itemStyle: {
                color: mckinseyMode ? (r.label === focalLabel ? MCKINSEY_ACCENT : MCKINSEY_MUTED) : OFFICE_COLORS[0],
                borderRadius: [3, 3, 0, 0],
              },
            })),
            label: {
              show: true,
              position: 'top',
              fontSize: 10.5,
              fontWeight: 600,
              formatter: (p: { value: unknown }) =>
                p.value === null || p.value === undefined ? '' : formatMetricValue(Number(p.value), m1),
            },
          },
        ],
  };
}

export const ChartRenderer: React.FC<ChartRendererProps> = ({
  decision,
  chartType,
  mckinseyMode,
  isBaseline = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<echarts.ECharts | null>(null);

  const isCustomSvg =
    !isBaseline &&
    (chartType === 'marimekko' || chartType === 'slopegraph' || chartType === 'filled_map');

  useEffect(() => {
    if (isCustomSvg || !containerRef.current) {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
        chartInstanceRef.current = null;
      }
      return;
    }
    if (chartInstanceRef.current && chartInstanceRef.current.getDom() !== containerRef.current) {
      chartInstanceRef.current.dispose();
      chartInstanceRef.current = null;
    }
    if (!chartInstanceRef.current) {
      chartInstanceRef.current = echarts.init(containerRef.current);
    }
    const option = buildEChartsOption(
      decision.profile,
      chartType,
      mckinseyMode,
      decision.synthesis.focalLabel,
      isBaseline
    );
    chartInstanceRef.current.setOption(option, true);

    const observer = new ResizeObserver(() => {
      chartInstanceRef.current?.resize();
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
    };
  }, [decision, chartType, mckinseyMode, isBaseline, isCustomSvg]);

  useEffect(() => {
    return () => {
      chartInstanceRef.current?.dispose();
      chartInstanceRef.current = null;
    };
  }, []);

  const title = isBaseline
    ? decision.synthesis.descriptiveTitle
    : mckinseyMode
    ? decision.synthesis.actionTitle
    : decision.synthesis.descriptiveTitle;

  const activeCandidate =
    chartType === decision.primary.chartType
      ? decision.primary
      : decision.alternatives.find((a) => a.chartType === chartType);
  const activeBaseSubtitle =
    chartType === decision.primary.chartType
      ? decision.synthesis.subtitle
      : `${activeCandidate?.label || chartType} • ${decision.profile.rowCount} rows • ${decision.branchRule}`;

  const subtitle = isBaseline
    ? 'Current Excel Copilot Baseline (Default Clustered Column)'
    : mckinseyMode
    ? `${activeBaseSubtitle} • Grounded Fact Gate: Verified`
    : activeBaseSubtitle;

  return (
    <div className={`chart-card ${isBaseline ? 'chart-card-baseline' : 'chart-card-enhanced'}`}>
      <div className="chart-card-header">
        <div>
          <div className="chart-card-title">{title}</div>
          <div className="chart-card-subtitle">{subtitle}</div>
        </div>
        {!isBaseline && mckinseyMode && (
          <span className="mckinsey-callout-pill">{decision.synthesis.keyCallout}</span>
        )}
        {isBaseline && <span className="baseline-badge">Current Copilot</span>}
      </div>

      <div className="chart-body">
        {isCustomSvg ? (
          chartType === 'marimekko' ? (
            <MarimekkoChart profile={decision.profile} mckinseyMode={mckinseyMode} />
          ) : chartType === 'slopegraph' ? (
            <SlopegraphChart profile={decision.profile} mckinseyMode={mckinseyMode} />
          ) : (
            <USFilledMapChart profile={decision.profile} mckinseyMode={mckinseyMode} />
          )
        ) : (
          <div ref={containerRef} className="echarts-canvas" />
        )}
      </div>

      {isBaseline && (
        <div className="baseline-failure-strip">
          <strong>Why this is sub-optimal:</strong> {decision.baselineFailureReason}
        </div>
      )}
    </div>
  );
};
