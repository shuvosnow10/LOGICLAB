import React, { useState } from 'react';
import { Palette, Check } from 'lucide-react';
import { GateDiagramSpec, StateDiagramSpec } from '../engine/experimentTypes';
import { WIRE_COLOR_PALETTE, validateCustomWireHex } from '../engine/wireColors';
import { WireColor } from '../types/electronics';

export function GateDiagramCard({ diagram }: { diagram: GateDiagramSpec }) {
  return (
    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 space-y-1.5">
      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
        {diagram.title}
      </div>
      <svg
        viewBox={`0 0 ${diagram.width} ${diagram.height}`}
        className="w-full h-auto rounded bg-[#080B12] border border-slate-800"
      >
        <defs>
          <marker
            id="exp-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 8 5 L 0 9 z" fill="#38BDF8" />
          </marker>
        </defs>

        {diagram.gates.map((g, idx) => {
          const boxW = Math.max(62, Math.min(130, g.label.length * 6.5 + 18));
          const boxH = 44;
          const fillMap: Record<string, string> = {
            AND: '#0F172A',
            OR: '#0F172A',
            NOT: '#1E1B4B',
            NAND: '#172554',
            NOR: '#172554',
            XOR: '#064E3B',
            XNOR: '#064E3B',
            FF: '#312E81',
            IC_BOX: '#111827',
          };
          const strokeMap: Record<string, string> = {
            AND: '#38BDF8',
            OR: '#00E5A0',
            NOT: '#A78BFA',
            NAND: '#60A5FA',
            NOR: '#60A5FA',
            XOR: '#34D399',
            XNOR: '#34D399',
            FF: '#818CF8',
            IC_BOX: '#00D9FF',
          };

          const prev = diagram.gates[idx - 1];
          return (
            <g key={g.id}>
              {prev && Math.abs(prev.x - g.x) > 35 && Math.abs(prev.y - g.y) < 35 && (
                <line
                  x1={prev.x + 26}
                  y1={prev.y}
                  x2={g.x - boxW / 2 - 4}
                  y2={g.y}
                  stroke="#38BDF8"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                  markerEnd="url(#exp-arrow)"
                />
              )}
              <rect
                x={g.x - boxW / 2}
                y={g.y - boxH / 2}
                width={boxW}
                height={boxH}
                rx="6"
                fill={fillMap[g.kind] ?? '#0F172A'}
                stroke={strokeMap[g.kind] ?? '#38BDF8'}
                strokeWidth="1.4"
              />
              <text
                x={g.x}
                y={g.y - 6}
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="8.5"
                fontWeight="800"
                fontFamily="monospace"
              >
                {g.label}
              </text>
              <text
                x={g.x}
                y={g.y + 6}
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="7"
                fontFamily="monospace"
              >
                {g.inputs.slice(0, 2).join(', ')}
              </text>
              <text
                x={g.x}
                y={g.y + 16}
                textAnchor="middle"
                fill="#00E5A0"
                fontSize="7"
                fontFamily="monospace"
              >
                → {g.outputs.join(', ')}
              </text>
            </g>
          );
        })}
      </svg>
      {diagram.connections.length > 0 && (
        <div className="space-y-0.5 text-[10px] font-mono text-cyan-600 dark:text-[#00D9FF]">
          {diagram.connections.map((c, i) => (
            <div key={i}>
              • {c.from} → {c.to}
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
        {diagram.caption}
      </p>
    </div>
  );
}

export function StateDiagramCard({ diagram }: { diagram: StateDiagramSpec }) {
  const nodeMap = new Map(diagram.nodes.map((n) => [n.id, n]));

  return (
    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 space-y-1.5">
      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
        State-Transition Diagram
      </div>
      <svg
        viewBox={`0 0 ${diagram.width} ${diagram.height}`}
        className="w-full h-auto rounded bg-[#080B12] border border-slate-800"
      >
        <defs>
          <marker
            id="state-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto"
          >
            <path d="M 0 1 L 8 5 L 0 9 z" fill="#00E5A0" />
          </marker>
        </defs>

        {diagram.edges.map((e, i) => {
          const from = nodeMap.get(e.from);
          const to = nodeMap.get(e.to);
          if (!from || !to) return null;

          if (from.id === to.id) {
            const topLoop = from.y < diagram.height / 2;
            const dy = topLoop ? -26 : 26;
            return (
              <g key={i}>
                <path
                  d={`M ${from.x - 10} ${from.y + (topLoop ? -14 : 14)} C ${from.x - 20} ${from.y + dy * 1.4}, ${from.x + 20} ${from.y + dy * 1.4}, ${from.x + 10} ${from.y + (topLoop ? -14 : 14)}`}
                  fill="none"
                  stroke="#64748B"
                  strokeWidth="1.2"
                  markerEnd="url(#state-arrow)"
                />
                <text
                  x={from.x}
                  y={from.y + (topLoop ? -32 : 38)}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="7.5"
                  fontFamily="monospace"
                >
                  {e.label}
                </text>
              </g>
            );
          }

          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const ux = dx / dist;
          const uy = dy / dist;
          const nx = -uy;
          const ny = ux;
          const r = 20;
          const sx = from.x + ux * r;
          const sy = from.y + uy * r;
          const ex = to.x - ux * r;
          const ey = to.y - uy * r;
          const curve = 16;
          const cx = (sx + ex) / 2 + nx * curve;
          const cy = (sy + ey) / 2 + ny * curve;

          return (
            <g key={i}>
              <path
                d={`M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`}
                fill="none"
                stroke="#00E5A0"
                strokeOpacity="0.7"
                strokeWidth="1.2"
                markerEnd="url(#state-arrow)"
              />
              <text
                x={(sx + ex) / 2 + nx * (curve + 8)}
                y={(sy + ey) / 2 + ny * (curve + 8)}
                textAnchor="middle"
                fill="#CBD5E1"
                fontSize="7.5"
                fontFamily="monospace"
              >
                {e.label}
              </text>
            </g>
          );
        })}

        {diagram.nodes.map((n) => (
          <g key={n.id}>
            <circle
              cx={n.x}
              cy={n.y}
              r="18"
              fill="#0F172A"
              stroke="#00D9FF"
              strokeWidth="1.6"
            />
            <text
              x={n.x}
              y={n.y + 3}
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="8.5"
              fontWeight="800"
              fontFamily="monospace"
            >
              {n.label}
            </text>
          </g>
        ))}
      </svg>
      {diagram.note && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
          {diagram.note}
        </p>
      )}
    </div>
  );
}

export function WireColorPopover({
  activeColor,
  recentCustomColors,
  onSelectColor,
  onApplyCustomHex,
  alignRight = true,
}: {
  activeColor: WireColor;
  recentCustomColors: WireColor[];
  onSelectColor: (color: WireColor) => void;
  onApplyCustomHex: (hex: string) => { valid: boolean; error?: string };
  alignRight?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [hexInput, setHexInput] = useState(activeColor);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCheck = validateCustomWireHex(hexInput);

  return (
    <div className="relative">
      <button
        type="button"
        data-testid="wire-color-more-btn"
        onClick={() => {
          setHexInput(activeColor);
          setErrorMsg(null);
          setOpen((o) => !o);
        }}
        title="More wire colors & custom hex"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#172033] text-[11px] font-mono text-slate-700 dark:text-slate-200 hover:border-cyan-500 cursor-pointer"
      >
        <Palette className="w-3 h-3 text-cyan-500" />
        More
      </button>

      {open && (
        <div
          data-testid="wire-color-popover"
          className={`absolute ${alignRight ? 'right-0' : 'left-0'} top-full mt-1.5 z-50 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1220] p-3 shadow-2xl space-y-2.5`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Wire Insulation Color (12)
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {WIRE_COLOR_PALETTE.map((wc) => {
              const selected = activeColor.toUpperCase() === wc.color.toUpperCase();
              return (
                <button
                  key={wc.color}
                  type="button"
                  title={wc.name}
                  onClick={() => {
                    onSelectColor(wc.color);
                    setHexInput(wc.color);
                    setErrorMsg(null);
                  }}
                  className={`w-7 h-7 rounded-full border flex items-center justify-center cursor-pointer transition-transform ${
                    selected
                      ? 'ring-2 ring-cyan-400 scale-110'
                      : 'border-slate-500/60 hover:scale-105'
                  }`}
                  style={{ backgroundColor: wc.color }}
                >
                  {selected && (
                    <Check
                      className={`w-3.5 h-3.5 ${
                        wc.color === '#F8FAFC' || wc.color === '#FACC15'
                          ? 'text-slate-900'
                          : 'text-white'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {recentCustomColors.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-mono text-slate-400">
                Recent Custom ({recentCustomColors.length}/5)
              </div>
              <div className="flex items-center gap-1.5">
                {recentCustomColors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    title={c}
                    onClick={() => {
                      onSelectColor(c);
                      setHexInput(c);
                      setErrorMsg(null);
                    }}
                    className={`w-6 h-6 rounded-full border cursor-pointer ${
                      activeColor.toUpperCase() === c.toUpperCase()
                        ? 'ring-2 ring-cyan-400 scale-110'
                        : 'border-slate-500/60'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1 pt-1 border-t border-slate-200 dark:border-slate-800">
            <label className="text-[10px] font-mono text-slate-400 block">
              Custom Hex (#RRGGBB)
            </label>
            <div className="flex items-center gap-1.5">
              <span
                className="w-6 h-6 rounded border border-slate-600 shrink-0"
                style={{
                  backgroundColor:
                    previewCheck.valid && previewCheck.normalized
                      ? previewCheck.normalized
                      : activeColor,
                }}
              />
              <input
                type="text"
                value={hexInput}
                onChange={(e) => {
                  setHexInput(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="#14B8A6"
                className="flex-1 min-w-0 px-2 py-1 rounded text-xs font-mono bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
              />
              <button
                type="button"
                onClick={() => {
                  const res = onApplyCustomHex(hexInput);
                  if (!res.valid) {
                    setErrorMsg(res.error ?? 'Invalid hex');
                  } else {
                    setErrorMsg(null);
                  }
                }}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-cyan-600 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer"
              >
                Use
              </button>
            </div>
            {errorMsg && (
              <div className="text-[10px] text-rose-500 leading-snug">{errorMsg}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
