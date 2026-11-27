import React, { useEffect, useRef } from 'react';
import {
  Activity,
  ChevronDown,
  Pause,
  Play,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import { LogicState, WaveformChannel, WaveformSample } from '../types/electronics';

interface WaveformDrawerProps {
  open: boolean;
  onToggleOpen: () => void;
  channels: WaveformChannel[];
  samples: WaveformSample[];
  paused: boolean;
  onTogglePause: () => void;
  pickMode: boolean;
  onTogglePickMode: () => void;
  onClearSamples: () => void;
  onRemoveChannel: (id: string) => void;
  simTime: number;
}

const STEP_PX = 36;
const ROW_H = 30;
const PAD_TOP = 18;
const PAD_BOTTOM = 16;

function stateLevelY(state: LogicState, rowTop: number): { y: number; kind: LogicState } {
  if (state === '1') return { y: rowTop + 6, kind: '1' };
  if (state === '0') return { y: rowTop + ROW_H - 6, kind: '0' };
  if (state === 'Z') return { y: rowTop + ROW_H / 2, kind: 'Z' };
  return { y: rowTop + ROW_H / 2, kind: 'X' };
}

export function WaveformDrawer({
  open,
  onToggleOpen,
  channels,
  samples,
  paused,
  onTogglePause,
  pickMode,
  onTogglePickMode,
  onClearSamples,
  onRemoveChannel,
  simTime,
}: WaveformDrawerProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || paused || !scrollRef.current) return;
    scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
  }, [open, paused, samples.length]);

  if (!open) return null;

  const sampleCount = Math.max(1, samples.length);
  const svgW = Math.max(520, sampleCount * STEP_PX + 24);
  const svgH = Math.max(96, PAD_TOP + channels.length * ROW_H + PAD_BOTTOM);

  return (
    <div
      data-testid="waveform-drawer"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-2.5 flex flex-col gap-2 shrink-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <Activity className="w-3.5 h-3.5 text-cyan-500 dark:text-[#00D9FF]" />
            Logic Waveform Viewer
          </span>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {channels.length}/8 Channels · t={simTime} · {samples.length} Samples
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={channels.length >= 8 && !pickMode}
            onClick={onTogglePickMode}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-40 ${
              pickMode
                ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-cyan-500/60'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            {pickMode
              ? 'Click Net/Pin on Board...'
              : channels.length >= 8
                ? 'Max 8 Channels'
                : 'Add Trace (Click Pin)'}
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
              paused
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-500'
                : 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-[#00E5A0]'
            }`}
          >
            {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            {paused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            onClick={onClearSamples}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-500/60 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Clear
          </button>

          <button
            type="button"
            onClick={onToggleOpen}
            title="Collapse Waveform Drawer"
            className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-200 cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {channels.length === 0 ? (
        <div className="h-24 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1220] flex items-center justify-center text-xs font-mono text-slate-500 dark:text-slate-400 px-4 text-center">
          Click &ldquo;Add Trace (Click Pin)&rdquo; then click up to 8 panel terminals, IC pins, or breadboard holes to plot 0 / 1 / Z / X history.
        </div>
      ) : (
        <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 bg-[#080B12] overflow-hidden max-h-56">
          {/* Left Channel Labels */}
          <div className="w-48 shrink-0 border-r border-slate-800 bg-[#0D1220] select-none">
            <div className="h-[18px] px-2 flex items-center text-[10px] font-mono text-slate-500 border-b border-slate-800">
              SIGNAL / NET
            </div>
            {channels.map((ch) => {
              const latestSample = samples[samples.length - 1];
              const curState: LogicState = latestSample
                ? latestSample.holeStates[ch.holeId] ??
                  latestSample.netStates[ch.netName] ??
                  'Z'
                : 'Z';
              return (
                <div
                  key={ch.id}
                  style={{ height: ROW_H }}
                  className="px-2 flex items-center justify-between gap-1.5 border-b border-slate-800/70 text-[11px] font-mono"
                >
                  <span className="truncate text-slate-200" title={`${ch.label} (${ch.netName})`}>
                    {ch.label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`px-1 rounded text-[10px] font-bold ${
                        curState === '1'
                          ? 'bg-emerald-500/20 text-[#00E5A0]'
                          : curState === '0'
                            ? 'bg-slate-700/60 text-slate-300'
                            : curState === 'X'
                              ? 'bg-rose-500/20 text-[#FF5277]'
                              : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {curState}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveChannel(ch.id)}
                      aria-label={`Remove ${ch.label}`}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Scrollable Timing Plot */}
          <div ref={scrollRef} className="flex-1 overflow-x-auto overflow-y-hidden">
            <svg width={svgW} height={svgH} className="block font-mono">
              {/* Time Vertical Grid & Labels */}
              {samples.map((s, idx) => {
                const x = idx * STEP_PX;
                return (
                  <g key={`grid-${idx}`}>
                    <line
                      x1={x}
                      y1={PAD_TOP}
                      x2={x}
                      y2={svgH - PAD_BOTTOM}
                      stroke="#1E293B"
                      strokeDasharray="2 3"
                      strokeWidth="1"
                    />
                    <text
                      x={x + 4}
                      y={12}
                      fill="#64748B"
                      fontSize="9.5"
                    >
                      t{s.time}
                    </text>
                  </g>
                );
              })}

              {/* Channel Rows */}
              {channels.map((ch, rowIdx) => {
                const rowTop = PAD_TOP + rowIdx * ROW_H;
                const rowBot = rowTop + ROW_H;
                return (
                  <g key={`wave-${ch.id}`}>
                    <line
                      x1={0}
                      y1={rowBot}
                      x2={svgW}
                      y2={rowBot}
                      stroke="#1E293B"
                      strokeWidth="1"
                    />
                    {samples.map((s, idx) => {
                      const x0 = idx * STEP_PX;
                      const x1 = x0 + STEP_PX;
                      const st: LogicState =
                        s.holeStates[ch.holeId] ?? s.netStates[ch.netName] ?? 'Z';
                      const prevSt: LogicState | null =
                        idx > 0
                          ? samples[idx - 1].holeStates[ch.holeId] ??
                            samples[idx - 1].netStates[ch.netName] ??
                            'Z'
                          : null;

                      const currPt = stateLevelY(st, rowTop);
                      const prevPt = prevSt ? stateLevelY(prevSt, rowTop) : null;

                      return (
                        <g key={`${ch.id}-s-${idx}`}>
                          {st === 'X' ? (
                            <>
                              <rect
                                x={x0}
                                y={rowTop + 5}
                                width={STEP_PX}
                                height={ROW_H - 10}
                                fill="rgba(255, 82, 119, 0.22)"
                              />
                              <line
                                x1={x0}
                                y1={rowTop + 5}
                                x2={x1}
                                y2={rowTop + 5}
                                stroke="#FF5277"
                                strokeWidth="1.6"
                              />
                              <line
                                x1={x0}
                                y1={rowBot - 5}
                                x2={x1}
                                y2={rowBot - 5}
                                stroke="#FF5277"
                                strokeWidth="1.6"
                              />
                            </>
                          ) : st === 'Z' ? (
                            <line
                              x1={x0}
                              y1={currPt.y}
                              x2={x1}
                              y2={currPt.y}
                              stroke="#F59E0B"
                              strokeDasharray="4 3"
                              strokeWidth="1.6"
                            />
                          ) : (
                            <line
                              x1={x0}
                              y1={currPt.y}
                              x2={x1}
                              y2={currPt.y}
                              stroke={st === '1' ? '#00E5A0' : '#38BDF8'}
                              strokeWidth="2"
                            />
                          )}

                          {prevPt && prevSt !== st && (
                            <line
                              x1={x0}
                              y1={prevPt.y}
                              x2={x0}
                              y2={currPt.y}
                              stroke="#94A3B8"
                              strokeWidth="1.5"
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
