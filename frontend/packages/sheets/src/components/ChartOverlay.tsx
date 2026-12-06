import { useMemo, useState } from "react";
import { cellKey, parseCellRef } from "../engine/address";
import { coerceNumeric, formatDisplayValue } from "../engine/format";
import type { ChartConfig, ChartType, SheetData } from "../types";

const CHART_PALETTE = ["#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#0891b2"];

interface ParsedChartSeries {
  categories: string[];
  series: Array<{ name: string; values: number[] }>;
}

function extractChartSeries(sheet: SheetData, rangeText: string): ParsedChartSeries {
  const parts = rangeText.split(":");
  if (parts.length !== 2) return { categories: [], series: [] };
  const start = parseCellRef(parts[0]);
  const end = parseCellRef(parts[1]);
  if (!start || !end) return { categories: [], series: [] };

  const minR = Math.min(start.row, end.row);
  const maxR = Math.max(start.row, end.row);
  const minC = Math.min(start.col, end.col);
  const maxC = Math.max(start.col, end.col);
  if (maxR <= minR) return { categories: [], series: [] };

  const headerCell = sheet.cells[cellKey(minR, minC + (maxC > minC ? 1 : 0))];
  const hasHeaderRow = headerCell ? coerceNumeric(headerCell.value) === null : true;
  const dataStartRow = hasHeaderRow ? minR + 1 : minR;

  const categories: string[] = [];
  for (let r = dataStartRow; r <= maxR; r += 1) {
    const c = sheet.cells[cellKey(r, minC)];
    categories.push(c ? formatDisplayValue(c.value, c.style?.numberFormat) : `Row ${r + 1}`);
  }

  const valStartCol = maxC > minC ? minC + 1 : minC;
  const series: Array<{ name: string; values: number[] }> = [];
  for (let c = valStartCol; c <= maxC; c += 1) {
    const nameCell = hasHeaderRow ? sheet.cells[cellKey(minR, c)] : undefined;
    const name = nameCell ? formatDisplayValue(nameCell.value, nameCell.style?.numberFormat) : `Series ${series.length + 1}`;
    const values: number[] = [];
    for (let r = dataStartRow; r <= maxR; r += 1) {
      const valCell = sheet.cells[cellKey(r, c)];
      const num = valCell ? coerceNumeric(valCell.value) : 0;
      values.push(num ?? 0);
    }
    series.push({ name: name || `Series ${series.length + 1}`, values });
  }

  return { categories, series };
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
}

function describeArcSlice(cx: number, cy: number, radius: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

interface ChartCardProps {
  chart: ChartConfig;
  sheet: SheetData;
  onUpdate: (next: ChartConfig) => void;
  onDelete: (id: string) => void;
}

function ChartCard({ chart, sheet, onUpdate, onDelete }: ChartCardProps) {
  const [editing, setEditing] = useState(false);
  const [titleInput, setTitleInput] = useState(chart.title);
  const [rangeInput, setRangeInput] = useState(chart.dataRange);

  const parsed = useMemo(() => extractChartSeries(sheet, chart.dataRange), [sheet, chart.dataRange]);

  const svgW = Math.max(260, chart.width - 20);
  const svgH = Math.max(150, chart.height - 62);
  const padL = 42;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = Math.max(80, svgW - padL - padR);
  const plotH = Math.max(60, svgH - padT - padB);

  const allValues = parsed.series.flatMap((s) => s.values);
  const maxVal = Math.max(1, ...allValues, 0);
  const minVal = Math.min(0, ...allValues);
  const span = Math.max(1e-6, maxVal - minVal);
  const zeroY = padT + ((maxVal - 0) / span) * plotH;

  function startDrag(startX: number, startY: number) {
    const origX = chart.x;
    const origY = chart.y;
    function onMove(ev: MouseEvent) {
      onUpdate({
        ...chart,
        x: Math.max(12, origX + ev.clientX - startX),
        y: Math.max(12, origY + ev.clientY - startY),
      });
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function startResize(startX: number, startY: number) {
    const origW = chart.width;
    const origH = chart.height;
    function onMove(ev: MouseEvent) {
      onUpdate({
        ...chart,
        width: Math.max(280, Math.min(840, origW + ev.clientX - startX)),
        height: Math.max(200, Math.min(620, origH + ev.clientY - startY)),
      });
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  return (
    <div
      className="df-chart-card"
      style={{ left: chart.x, top: chart.y, width: chart.width, height: chart.height }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div
        className="df-chart-header"
        onMouseDown={(e) => startDrag(e.clientX, e.clientY)}
      >
        <span className="df-chart-title">{chart.title}</span>
        <div className="df-chart-actions" onMouseDown={(e) => e.stopPropagation()}>
          {(["bar", "line", "pie"] as ChartType[]).map((t) => (
            <button
              key={t}
              type="button"
              className={`df-chart-mini-btn ${chart.type === t ? "is-active" : ""}`}
              onClick={() => onUpdate({ ...chart, type: t })}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
          <button
            type="button"
            className="df-chart-mini-btn"
            title="Edit title or range"
            onClick={() => {
              setTitleInput(chart.title);
              setRangeInput(chart.dataRange);
              setEditing((p) => !p);
            }}
          >
            Edit
          </button>
          <button
            type="button"
            className="df-chart-mini-btn df-sheet-mini-danger"
            title="Delete chart"
            onClick={() => onDelete(chart.id)}
          >
            ×
          </button>
        </div>
      </div>

      {editing && (
        <div className="df-chart-edit-row">
          <input
            type="text"
            className="df-chart-edit-input"
            placeholder="Title"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
          />
          <input
            type="text"
            className="df-chart-edit-input df-chart-edit-range"
            placeholder="A1:C5"
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value.toUpperCase())}
          />
          <button
            type="button"
            className="df-tool-btn df-tool-btn-primary"
            onClick={() => {
              onUpdate({
                ...chart,
                title: titleInput.trim() || "Chart",
                dataRange: rangeInput.trim() || chart.dataRange,
              });
              setEditing(false);
            }}
          >
            Apply
          </button>
        </div>
      )}

      <div className="df-chart-body">
        {parsed.categories.length === 0 || parsed.series.length === 0 ? (
          <div className="df-chart-empty">Select at least 2 rows of numeric data ({chart.dataRange})</div>
        ) : chart.type === "pie" ? (
          <svg width={svgW} height={svgH} className="df-chart-svg">
            {(() => {
              const vals = parsed.series[0].values.map((v) => Math.max(0, v));
              const total = vals.reduce((a, b) => a + b, 0);
              if (total <= 0) {
                return (
                  <text x={svgW / 2} y={svgH / 2} textAnchor="middle" fill="var(--df-text-muted)" fontSize="11">
                    No positive values for pie chart
                  </text>
                );
              }
              const radius = Math.min(plotH, plotW * 0.55) * 0.44;
              const cx = padL + radius + 16;
              const cy = svgH / 2;
              let currentAngle = 0;
              return (
                <>
                  {vals.map((val, idx) => {
                    const sliceAngle = (val / total) * 360;
                    const path =
                      sliceAngle >= 359.9
                        ? `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius} Z`
                        : describeArcSlice(cx, cy, radius, currentAngle, currentAngle + sliceAngle);
                    currentAngle += sliceAngle;
                    return (
                      <path
                        key={idx}
                        d={path}
                        fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                        stroke="var(--df-surface)"
                        strokeWidth="1.5"
                      >
                        <title>{`${parsed.categories[idx]}: ${val}`}</title>
                      </path>
                    );
                  })}
                  {parsed.categories.slice(0, 7).map((cat, idx) => (
                    <g key={idx} transform={`translate(${cx + radius + 22}, ${20 + idx * 17})`}>
                      <rect width="10" height="10" rx="2" fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                      <text x="15" y="9" fontSize="10.5" fill="var(--df-text)">
                        {`${cat.slice(0, 12)} (${Math.round(((vals[idx] ?? 0) / total) * 100)}%)`}
                      </text>
                    </g>
                  ))}
                </>
              );
            })()}
          </svg>
        ) : (
          <svg width={svgW} height={svgH} className="df-chart-svg">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + t * plotH;
              const labelVal = maxVal - t * span;
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="var(--df-border)" strokeWidth="1" />
                  <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--df-text-muted)">
                    {Math.abs(labelVal) >= 1000 ? `${(labelVal / 1000).toFixed(1)}k` : Math.round(labelVal * 10) / 10}
                  </text>
                </g>
              );
            })}

            {chart.type === "bar" &&
              parsed.categories.map((cat, cIdx) => {
                const groupW = plotW / parsed.categories.length;
                const barW = Math.max(4, Math.min(26, (groupW * 0.72) / parsed.series.length));
                const groupLeft = padL + cIdx * groupW + (groupW - barW * parsed.series.length) / 2;
                return (
                  <g key={cIdx}>
                    {parsed.series.map((ser, sIdx) => {
                      const val = ser.values[cIdx] ?? 0;
                      const valY = padT + ((maxVal - val) / span) * plotH;
                      const topY = Math.min(zeroY, valY);
                      const barH = Math.max(1, Math.abs(zeroY - valY));
                      return (
                        <rect
                          key={sIdx}
                          x={groupLeft + sIdx * barW}
                          y={topY}
                          width={Math.max(2, barW - 1)}
                          height={barH}
                          rx="1.5"
                          fill={CHART_PALETTE[sIdx % CHART_PALETTE.length]}
                        >
                          <title>{`${ser.name} (${cat}): ${val}`}</title>
                        </rect>
                      );
                    })}
                    <text
                      x={padL + cIdx * groupW + groupW / 2}
                      y={svgH - 8}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="var(--df-text-muted)"
                    >
                      {cat.slice(0, 8)}
                    </text>
                  </g>
                );
              })}

            {chart.type === "line" &&
              parsed.series.map((ser, sIdx) => {
                const stepX = parsed.categories.length > 1 ? plotW / (parsed.categories.length - 1) : 0;
                const pts = parsed.categories.map((_cat, cIdx) => {
                  const x = parsed.categories.length > 1 ? padL + cIdx * stepX : padL + plotW / 2;
                  const val = ser.values[cIdx] ?? 0;
                  const y = padT + ((maxVal - val) / span) * plotH;
                  return { x, y, val };
                });
                const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
                const color = CHART_PALETTE[sIdx % CHART_PALETTE.length];
                return (
                  <g key={sIdx}>
                    <polyline fill="none" stroke={color} strokeWidth="2" points={polyline} />
                    {pts.map((p, idx) => (
                      <circle key={idx} cx={p.x} cy={p.y} r="3" fill={color}>
                        <title>{`${ser.name} (${parsed.categories[idx]}): ${p.val}`}</title>
                      </circle>
                    ))}
                    {sIdx === 0 &&
                      pts.map((p, idx) => (
                        <text
                          key={`lbl-${idx}`}
                          x={p.x}
                          y={svgH - 8}
                          textAnchor="middle"
                          fontSize="9.5"
                          fill="var(--df-text-muted)"
                        >
                          {parsed.categories[idx].slice(0, 8)}
                        </text>
                      ))}
                  </g>
                );
              })}
          </svg>
        )}
      </div>

      {parsed.series.length > 0 && chart.type !== "pie" && (
        <div className="df-chart-legend">
          {parsed.series.map((ser, idx) => (
            <span key={idx} className="df-chart-legend-item">
              <span
                className="df-chart-legend-dot"
                style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
              />
              {ser.name}
            </span>
          ))}
        </div>
      )}

      <div
        className="df-chart-resize-handle"
        title="Resize chart"
        onMouseDown={(e) => {
          e.stopPropagation();
          startResize(e.clientX, e.clientY);
        }}
      />
    </div>
  );
}

interface ChartOverlayProps {
  sheet: SheetData;
  onUpdateChart: (chart: ChartConfig) => void;
  onDeleteChart: (id: string) => void;
}

export function ChartOverlay({ sheet, onUpdateChart, onDeleteChart }: ChartOverlayProps) {
  const charts = sheet.charts ?? [];
  if (charts.length === 0) return null;

  return (
    <div className="df-chart-layer">
      {charts.map((chart) => (
        <ChartCard
          key={chart.id}
          chart={chart}
          sheet={sheet}
          onUpdate={onUpdateChart}
          onDelete={onDeleteChart}
        />
      ))}
    </div>
  );
}
