import { useState } from 'react';
import { formatInr } from '../utils/formatters';

export interface MonthlyPoint {
  month: number;
  label: string;
  expenses: number;
  refunds: number;
  netSpend: number;
  income: number;
}

export function MonthlyTrendChart({
  data,
  monthlyBudgetLine,
}: {
  data: MonthlyPoint[];
  monthlyBudgetLine?: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 720;
  const height = 260;
  const padLeft = 64;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    monthlyBudgetLine ?? 0,
    ...data.map((d) => Math.max(d.netSpend, d.expenses)),
    1000
  );
  const yMax = Math.ceil(maxVal / 10000) * 10000;

  const getX = (idx: number) =>
    data.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (data.length - 1)) * plotW;
  const getY = (val: number) => padTop + plotH - (val / yMax) * plotH;

  const netLinePath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.netSpend).toFixed(1)}`)
    .join(' ');

  const areaPath =
    data.length > 0
      ? `${netLinePath} L ${getX(data.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(yMax * r));

  return (
    <div className="w-full">
      <div className="relative w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto min-w-[520px]">
          <defs>
            <linearGradient id="netSpendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F766E" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0F766E" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[11px] font-mono tabular-nums"
                >
                  {tick === 0 ? '₹0' : `₹${Math.round(tick / 1000)}k`}
                </text>
              </g>
            );
          })}

          {monthlyBudgetLine && monthlyBudgetLine > 0 && (
            <g>
              <line
                x1={padLeft}
                y1={getY(monthlyBudgetLine)}
                x2={width - padRight}
                y2={getY(monthlyBudgetLine)}
                stroke="#D97706"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
              <text
                x={width - padRight}
                y={getY(monthlyBudgetLine) - 6}
                textAnchor="end"
                className="fill-amber-700 text-[10px] font-medium"
              >
                Monthly Budget Baseline ({formatInr(monthlyBudgetLine)})
              </text>
            </g>
          )}

          {areaPath && <path d={areaPath} fill="url(#netSpendFill)" />}
          {netLinePath && (
            <path d={netLinePath} fill="none" stroke="#0F766E" strokeWidth="2.5" strokeLinejoin="round" />
          )}

          {data.map((d, i) => {
            const cx = getX(i);
            const cy = getY(d.netSpend);
            const isActive = hoveredIdx === i;
            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - 22}
                  y={padTop}
                  width={44}
                  height={plotH}
                  fill="transparent"
                />
                {isActive && (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={padTop + plotH}
                    stroke="#94A3B8"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 5.5 : 3.5}
                  fill={isActive ? '#0F172A' : '#0F766E'}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <text
                  x={cx}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${isActive ? 'fill-slate-900 font-semibold' : 'fill-slate-500'}`}
                >
                  {d.label.slice(0, 3)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
        {hoveredIdx !== null && data[hoveredIdx] ? (
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span className="font-semibold text-slate-900">{data[hoveredIdx].label}</span>
            <span>Net Spend: <strong className="font-mono text-teal-700">{formatInr(data[hoveredIdx].netSpend)}</strong></span>
            <span>Gross Expenses: <strong className="font-mono text-slate-800">{formatInr(data[hoveredIdx].expenses)}</strong></span>
            <span>Refunds: <strong className="font-mono text-emerald-700">-{formatInr(data[hoveredIdx].refunds)}</strong></span>
            <span>Income: <strong className="font-mono text-sky-700">{formatInr(data[hoveredIdx].income)}</strong></span>
          </div>
        ) : (
          <span className="text-slate-500">Hover any monthly point to inspect gross expenses, refunds deducted, net spend, and income.</span>
        )}
      </div>
    </div>
  );
}

const DONUT_PALETTE = [
  '#0F766E',
  '#0284C7',
  '#334155',
  '#D97706',
  '#4F46E5',
  '#059669',
  '#DC2626',
  '#7C3AED',
  '#0891B2',
  '#64748B',
  '#EA580C',
  '#94A3B8',
];

export function CategoryDonutChart({
  items,
}: {
  items: Array<{ category: string; amount: number }>;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = items.reduce((s, x) => s + x.amount, 0);

  if (total <= 0) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-slate-500">
        No net expense data for the selected filters.
      </div>
    );
  }

  const radius = 74;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  const slices = items.map((item, idx) => {
    const fraction = item.amount / total;
    const dashLen = fraction * circumference;
    const slice = {
      ...item,
      fraction,
      dashArray: `${dashLen} ${circumference - dashLen}`,
      dashOffset: -offsetAcc,
      color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
    };
    offsetAcc += dashLen;
    return slice;
  });

  const activeSlice = slices.find((s) => s.category === hovered) ?? slices[0];

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-6">
      <div className="md:col-span-5 flex justify-center">
        <div className="relative w-48 h-48">
          <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
            {slices.map((s) => (
              <circle
                key={s.category}
                cx="100"
                cy="100"
                r={radius}
                fill="transparent"
                stroke={s.color}
                strokeWidth={hovered === s.category ? 28 : 22}
                strokeDasharray={s.dashArray}
                strokeDashoffset={s.dashOffset}
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setHovered(s.category)}
                onMouseLeave={() => setHovered(null)}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <span className="text-[11px] font-medium text-slate-500 truncate max-w-[110px]">
              {activeSlice.category}
            </span>
            <span className="text-base font-bold text-slate-900 font-mono tabular-nums">
              {formatInr(activeSlice.amount)}
            </span>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              {(activeSlice.fraction * 100).toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      <div className="md:col-span-7 space-y-2 max-h-60 overflow-y-auto pr-1">
        {slices.map((s) => (
          <div
            key={s.category}
            onMouseEnter={() => setHovered(s.category)}
            onMouseLeave={() => setHovered(null)}
            className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
              hovered === s.category ? 'bg-slate-100' : 'hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-xs"
                style={{ backgroundColor: s.color }}
              />
              <span className="truncate font-medium text-slate-800">{s.category}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
              <span className="text-slate-500">{(s.fraction * 100).toFixed(1)}%</span>
              <span className="font-semibold text-slate-900 w-20 text-right">
                {formatInr(s.amount)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
