import React from 'react';
import { GateType, ICDefinition, LogicState } from '../types/electronics';

export function LogicStateBadge({
  state,
  compact = false,
}: {
  state: LogicState | undefined;
  compact?: boolean;
}) {
  const s = state ?? 'Z';
  const styles: Record<LogicState, string> = {
    '1': 'text-emerald-600 dark:text-[#00E5A0] border-emerald-500/30 bg-emerald-500/10',
    '0': 'text-slate-600 dark:text-slate-400 border-slate-400/30 bg-slate-500/10',
    Z: 'text-amber-600 dark:text-[#FFB84D] border-amber-500/30 bg-amber-500/10',
    X: 'text-rose-600 dark:text-[#FF5277] border-rose-500/30 bg-rose-500/10',
  };
  const label: Record<LogicState, string> = {
    '1': '1 · HIGH',
    '0': '0 · LOW',
    Z: 'Z · FLOAT',
    X: 'X · UNK',
  };

  return (
    <span
      className={`inline-flex items-center font-mono tabular-nums rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${styles[s]}`}
    >
      {compact ? s : label[s]}
    </span>
  );
}

export function GateSymbolSVG({
  type,
  activeOut = false,
  className = 'w-28 h-16',
}: {
  type: GateType;
  activeOut?: boolean;
  className?: string;
}) {
  const stroke = activeOut ? '#00D9FF' : 'currentColor';
  const fill = activeOut ? 'rgba(0, 217, 255, 0.10)' : 'transparent';

  return (
    <svg viewBox="0 0 120 64" className={className} fill="none">
      {/* Input leads */}
      {type === 'NOT' || type === 'BUFFER' || type === 'TRISTATE' ? (
        <line x1="6" y1="32" x2="32" y2="32" stroke={stroke} strokeWidth="2.2" />
      ) : (
        <>
          <line x1="6" y1="20" x2="30" y2="20" stroke={stroke} strokeWidth="2.2" />
          <line x1="6" y1="44" x2="30" y2="44" stroke={stroke} strokeWidth="2.2" />
        </>
      )}

      {/* Enable lead for tristate */}
      {type === 'TRISTATE' && (
        <line x1="56" y1="6" x2="56" y2="20" stroke="#FFB84D" strokeWidth="2" />
      )}

      {/* Gate Body */}
      {(type === 'AND' || type === 'NAND') && (
        <path
          d="M 30 12 L 58 12 A 20 20 0 0 1 58 52 L 30 52 Z"
          stroke={stroke}
          strokeWidth="2.4"
          fill={fill}
        />
      )}

      {(type === 'OR' || type === 'NOR') && (
        <path
          d="M 26 12 Q 38 32 26 52 L 54 52 Q 74 52 84 32 Q 74 12 54 12 Z"
          stroke={stroke}
          strokeWidth="2.4"
          fill={fill}
        />
      )}

      {(type === 'XOR' || type === 'XNOR') && (
        <>
          <path d="M 20 12 Q 32 32 20 52" stroke={stroke} strokeWidth="2.4" />
          <path
            d="M 28 12 Q 40 32 28 52 L 56 52 Q 76 52 86 32 Q 76 12 56 12 Z"
            stroke={stroke}
            strokeWidth="2.4"
            fill={fill}
          />
        </>
      )}

      {(type === 'NOT' || type === 'BUFFER' || type === 'TRISTATE') && (
        <polygon
          points="32,12 32,52 76,32"
          stroke={stroke}
          strokeWidth="2.4"
          fill={fill}
        />
      )}

      {/* Inversion Bubble */}
      {(type === 'NOT' || type === 'NAND' || type === 'NOR' || type === 'XNOR') && (
        <circle
          cx={type === 'NOT' ? 82 : type === 'XNOR' ? 91 : type === 'NAND' ? 84 : 89}
          cy="32"
          r="4.8"
          stroke={stroke}
          strokeWidth="2.2"
          fill="#0D1220"
        />
      )}

      {/* Output Lead */}
      <line
        x1={
          type === 'NOT'
            ? 87
            : type === 'BUFFER' || type === 'TRISTATE'
              ? 76
              : type === 'NAND'
                ? 89
                : type === 'NOR'
                  ? 94
                  : type === 'XNOR'
                    ? 96
                    : type === 'AND'
                      ? 78
                      : 85
        }
        y1="32"
        x2="114"
        y2="32"
        stroke={stroke}
        strokeWidth="2.2"
      />
    </svg>
  );
}

export function SevenSegmentSVG({
  segments,
  color = '#00D9FF',
  className = 'w-16 h-24',
}: {
  segments: Record<string, boolean>;
  color?: string;
  className?: string;
}) {
  const off = 'rgba(148, 163, 184, 0.16)';
  const on = color;

  return (
    <svg viewBox="0 0 60 96" className={className}>
      <rect x="2" y="2" width="56" height="92" rx="6" fill="#0B0F1A" stroke="#1E293B" strokeWidth="1.5" />
      {/* a */}
      <polygon points="14,10 46,10 42,16 18,16" fill={segments.a ? on : off} />
      {/* b */}
      <polygon points="48,12 52,16 50,44 46,47 43,43 45,16" fill={segments.b ? on : off} />
      {/* c */}
      <polygon points="46,49 50,53 48,80 44,84 41,79 43,53" fill={segments.c ? on : off} />
      {/* d */}
      <polygon points="14,80 42,80 45,86 11,86" fill={segments.d ? on : off} />
      {/* e */}
      <polygon points="10,49 14,53 12,79 8,84 6,80 8,53" fill={segments.e ? on : off} />
      {/* f */}
      <polygon points="12,12 16,16 14,43 10,47 8,44 10,16" fill={segments.f ? on : off} />
      {/* g */}
      <polygon points="15,45 43,45 46,48 43,51 15,51 12,48" fill={segments.g ? on : off} />
    </svg>
  );
}

export function DipICPinoutDiagram({
  ic,
  highlightPin,
  onSelectPin,
}: {
  ic: ICDefinition;
  highlightPin?: number | null;
  onSelectPin?: (pinNumber: number) => void;
}) {
  const half = ic.pinCount / 2;
  const topPins = ic.pins.slice(half).reverse(); // Pin N down to N/2 + 1 (left-to-right on top)
  const bottomPins = ic.pins.slice(0, half); // Pin 1 to N/2 (left-to-right on bottom)

  const pinColor = (dir: string) => {
    if (dir === 'VCC') return 'bg-rose-500/15 text-rose-500 border-rose-500/40';
    if (dir === 'GND') return 'bg-slate-500/20 text-slate-400 border-slate-500/40';
    if (dir === 'OUTPUT') return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40';
    if (dir === 'BIDIR') return 'bg-violet-500/15 text-violet-400 border-violet-500/40';
    if (dir === 'ANALOG') return 'bg-sky-500/15 text-sky-400 border-sky-500/40';
    if (dir === 'CLOCK') return 'bg-amber-500/15 text-amber-400 border-amber-500/40';
    if (dir === 'NC') return 'bg-slate-700/20 text-slate-500 border-slate-700/40';
    return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/40';
  };

  return (
    <div className="w-full overflow-x-auto py-3">
      <div
        className={`${
          ic.pinCount >= 24 ? 'min-w-[680px] max-w-[920px]' : 'min-w-[480px] max-w-[680px]'
        } mx-auto select-none`}
      >
        {/* Top pins row */}
        <div
          className="grid gap-1.5 mb-1.5"
          style={{ gridTemplateColumns: `repeat(${half}, minmax(0, 1fr))` }}
        >
          {topPins.map((pin) => (
            <button
              key={pin.number}
              type="button"
              onClick={() => onSelectPin?.(pin.number)}
              className={`flex flex-col items-center gap-1 group cursor-pointer focus:outline-none`}
              title={`Pin ${pin.number}: ${pin.name} — ${pin.description}`}
            >
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border truncate max-w-full ${pinColor(pin.direction)} ${
                  highlightPin === pin.number ? 'ring-2 ring-cyan-400' : ''
                }`}
              >
                {pin.name}
              </span>
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                {pin.number}
              </span>
              <div className="w-3 h-3 rounded-t-sm bg-slate-400 dark:bg-slate-500 group-hover:bg-cyan-400 transition-colors" />
            </button>
          ))}
        </div>

        {/* DIP Epoxy Package Body */}
        <div className="relative h-20 rounded-md bg-slate-900 dark:bg-[#0B0F19] border border-slate-700 shadow-inner flex items-center justify-between px-6">
          {/* Pin-1 Notch */}
          <div className="w-4 h-8 rounded-r-full bg-slate-800 border-r border-y border-slate-600 -ml-6" />
          <div className="text-center">
            <div className="font-mono text-base font-bold tracking-wider text-slate-100">
              {ic.number}
            </div>
            <div className="text-[11px] text-slate-400 font-mono">
              {ic.pinCount}-PIN DIP · {ic.family}
            </div>
          </div>
          <div className="w-2.5 h-2.5 rounded-full bg-slate-700/70" />
        </div>

        {/* Bottom pins row */}
        <div
          className="grid gap-1.5 mt-1.5"
          style={{ gridTemplateColumns: `repeat(${half}, minmax(0, 1fr))` }}
        >
          {bottomPins.map((pin) => (
            <button
              key={pin.number}
              type="button"
              onClick={() => onSelectPin?.(pin.number)}
              className="flex flex-col items-center gap-1 group cursor-pointer focus:outline-none"
              title={`Pin ${pin.number}: ${pin.name} — ${pin.description}`}
            >
              <div className="w-3 h-3 rounded-b-sm bg-slate-400 dark:bg-slate-500 group-hover:bg-cyan-400 transition-colors" />
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                {pin.number}
              </span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border truncate max-w-full ${pinColor(pin.direction)} ${
                  highlightPin === pin.number ? 'ring-2 ring-cyan-400' : ''
                }`}
              >
                {pin.name}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
