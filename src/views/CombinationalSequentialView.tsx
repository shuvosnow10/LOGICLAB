import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Play, RotateCcw, Square, StepForward } from 'lucide-react';
import {
  COMBINATIONAL_EXPERIMENTS,
  SEQUENTIAL_MODULES,
} from '../engine/experimentsData';
import { BREADBOARD_PRESETS, BreadboardPreset } from '../engine/presetsAndStorage';

export function CombinationalLabView({
  onLoadPresetInBreadboard,
}: {
  onLoadPresetInBreadboard: (preset: BreadboardPreset) => void;
}) {
  const [selectedId, setSelectedId] = useState(COMBINATIONAL_EXPERIMENTS[0].id);
  const exp =
    COMBINATIONAL_EXPERIMENTS.find((e) => e.id === selectedId) ??
    COMBINATIONAL_EXPERIMENTS[0];

  const [inputs, setInputs] = useState<Record<string, 0 | 1>>({});

  const normalizedInputs = useMemo(() => {
    const res: Record<string, 0 | 1> = {};
    for (const k of exp.inputs) res[k] = inputs[k] ?? 0;
    return res;
  }, [exp, inputs]);

  const outputs = useMemo(
    () => exp.evaluate(normalizedInputs),
    [exp, normalizedInputs]
  );

  // Full truth table for <= 4 inputs (or partial 16 rows preview for 6-input MUX)
  const truthTableRows = useMemo(() => {
    const vars = exp.inputs.slice(0, 4);
    const rows: { inp: Record<string, 0 | 1>; out: Record<string, 0 | 1> }[] = [];
    const total = 1 << vars.length;
    for (let i = 0; i < total; i++) {
      const inp: Record<string, 0 | 1> = { ...normalizedInputs };
      vars.forEach((v, idx) => {
        inp[v] = ((i >> (vars.length - 1 - idx)) & 1) as 0 | 1;
      });
      rows.push({ inp, out: exp.evaluate(inp) });
    }
    return { vars, rows };
  }, [exp, normalizedInputs]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Combinational Circuit Laboratory
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Interactive simulation, Boolean equations, IC wiring guides, and truth tables for 12
          core combinational circuits.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-3 space-y-1.5">
          {COMBINATIONAL_EXPERIMENTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSelectedId(item.id);
                setInputs({});
              }}
              className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                exp.id === item.id
                  ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-[#00D9FF]'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="font-semibold text-sm">{item.title}</div>
              <div className="text-[11px] opacity-75">{item.category}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
                {exp.category} · ICs: {exp.icNumbers.join(', ')}
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {exp.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {exp.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onLoadPresetInBreadboard(
                  exp.id === 'half-adder'
                    ? BREADBOARD_PRESETS[1]
                    : BREADBOARD_PRESETS[0]
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer whitespace-nowrap shrink-0"
            >
              Build on Breadboard
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Interactive Simulation Controls */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-5 space-y-2">
              <div className="text-xs font-semibold text-slate-500">Inputs</div>
              <div className="grid grid-cols-2 gap-2">
                {exp.inputs.map((inp) => {
                  const val = normalizedInputs[inp];
                  return (
                    <button
                      key={inp}
                      type="button"
                      onClick={() =>
                        setInputs((prev) => ({ ...prev, [inp]: val === 1 ? 0 : 1 }))
                      }
                      className={`px-3 py-2 rounded-lg border font-mono text-xs flex items-center justify-between cursor-pointer ${
                        val === 1
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF]'
                          : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1220] text-slate-500'
                      }`}
                    >
                      <span>{inp}</span>
                      <span className="font-bold">{val}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-1.5 font-mono text-xs">
              <div className="text-slate-500">Boolean Equations</div>
              {exp.expressions.map((e) => (
                <div key={e.label} className="text-slate-900 dark:text-white">
                  <span className="text-cyan-500">{e.label}</span> = {e.expr}
                </div>
              ))}
            </div>

            <div className="md:col-span-4 space-y-2">
              <div className="text-xs font-semibold text-slate-500">Calculated Outputs</div>
              <div className="grid grid-cols-2 gap-2">
                {exp.outputs.map((out) => {
                  const val = outputs[out] ?? 0;
                  return (
                    <div
                      key={out}
                      className={`p-3 rounded-lg border font-mono flex items-center justify-between ${
                        val === 1
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-600 dark:text-[#00E5A0]'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] text-slate-500'
                      }`}
                    >
                      <span className="text-xs">{out}</span>
                      <span className="text-base font-bold">{val}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Wiring Notes & Truth Table */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="md:col-span-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Breadboard Connection Guide
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside leading-relaxed">
                {exp.wiringNotes.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-7">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                Truth Table
              </h3>
              <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs font-mono tabular-nums text-left">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-[#0D1220] text-slate-500">
                    <tr>
                      {truthTableRows.vars.map((v) => (
                        <th key={v} className="px-2.5 py-1.5">
                          {v}
                        </th>
                      ))}
                      {exp.outputs.map((o) => (
                        <th key={o} className="px-2.5 py-1.5 text-cyan-600 dark:text-[#00D9FF]">
                          {o}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {truthTableRows.rows.map((r, idx) => {
                      const active = truthTableRows.vars.every(
                        (v) => r.inp[v] === normalizedInputs[v]
                      );
                      return (
                        <tr
                          key={idx}
                          className={
                            active
                              ? 'bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF] font-semibold'
                              : ''
                          }
                        >
                          {truthTableRows.vars.map((v) => (
                            <td key={v} className="px-2.5 py-1">
                              {r.inp[v]}
                            </td>
                          ))}
                          {exp.outputs.map((o) => (
                            <td key={o} className="px-2.5 py-1 font-bold">
                              {r.out[o]}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SequentialLabView({
  onLoadPresetInBreadboard,
}: {
  onLoadPresetInBreadboard: (preset: BreadboardPreset) => void;
}) {
  const [selectedId, setSelectedId] = useState(SEQUENTIAL_MODULES[0].id);
  const mod =
    SEQUENTIAL_MODULES.find((m) => m.id === selectedId) ?? SEQUENTIAL_MODULES[0];

  // Genuine sequential memory state across latches, flip-flops, registers, counters
  const [inA, setInA] = useState<0 | 1>(1); // S / D / J / T / Din
  const [inB, setInB] = useState<0 | 1>(0); // R / K / EN
  const [bits, setBits] = useState<(0 | 1)[]>([1, 0, 0, 0]); // Q3,Q2,Q1,Q0 or Q0 at index 0
  const [clk, setClk] = useState<0 | 1>(0);
  const [autoClock, setAutoClock] = useState(false);
  const [stepCount, setStepCount] = useState(0);
  const [waveLog, setWaveLog] = useState<{ clk: 0 | 1; q0: 0 | 1; q1: 0 | 1 }[]>([
    { clk: 0, q0: 0, q1: 0 },
  ]);

  const applyClockEdge = (nextClk: 0 | 1) => {
    // Rising edge 0 -> 1 triggers clocked devices
    if (clk === 0 && nextClk === 1) {
      setStepCount((s) => s + 1);
      setBits((prev) => {
        const next = [...prev];
        if (mod.id === 'sr-ff') {
          if (inA === 1 && inB === 0) next[0] = 1;
          else if (inA === 0 && inB === 1) next[0] = 0;
        } else if (mod.id === 'd-ff') {
          next[0] = inA;
        } else if (mod.id === 'jk-ff') {
          if (inA === 1 && inB === 0) next[0] = 1;
          else if (inA === 0 && inB === 1) next[0] = 0;
          else if (inA === 1 && inB === 1) next[0] = prev[0] === 1 ? 0 : 1;
        } else if (mod.id === 't-ff') {
          if (inA === 1) next[0] = prev[0] === 1 ? 0 : 1;
        } else if (mod.id === 'pipo-register') {
          return [inA, inB, prev[2], prev[3]];
        } else if (mod.id === 'shift-register') {
          return [inA, prev[0], prev[1], prev[2]];
        } else if (mod.id === 'async-counter' || mod.id === 'sync-counter') {
          const val = (prev[3] << 3) | (prev[2] << 2) | (prev[1] << 1) | prev[0];
          const nv = (val + 1) % 16;
          return [
            (nv & 1) as 0 | 1,
            ((nv >> 1) & 1) as 0 | 1,
            ((nv >> 2) & 1) as 0 | 1,
            ((nv >> 3) & 1) as 0 | 1,
          ];
        } else if (mod.id === 'ring-counter') {
          return [prev[3], prev[0], prev[1], prev[2]];
        } else if (mod.id === 'johnson-counter') {
          return [prev[3] === 1 ? 0 : 1, prev[0], prev[1], prev[2]];
        }
        return next;
      });
    }
    setClk(nextClk);
  };

  // Level-sensitive latches update immediately
  useEffect(() => {
    if (mod.id === 'sr-latch') {
      if (inA === 1 && inB === 0) setBits([1, 0, 0, 0]);
      else if (inA === 0 && inB === 1) setBits([0, 0, 0, 0]);
    } else if (mod.id === 'd-latch') {
      if (inB === 1) setBits([inA, 0, 0, 0]);
    }
  }, [mod.id, inA, inB]);

  useEffect(() => {
    setWaveLog((prev) => [...prev.slice(-23), { clk, q0: bits[0], q1: bits[1] }]);
  }, [clk, bits]);

  useEffect(() => {
    if (!autoClock) return;
    const t = setInterval(() => {
      applyClockEdge(clk === 0 ? 1 : 0);
    }, 550);
    return () => clearInterval(t);
  });

  const resetModule = () => {
    setAutoClock(false);
    setClk(0);
    setStepCount(0);
    setBits(mod.id === 'ring-counter' ? [1, 0, 0, 0] : [0, 0, 0, 0]);
    setWaveLog([{ clk: 0, q0: mod.id === 'ring-counter' ? 1 : 0, q1: 0 }]);
  };

  const isMultiBit =
    mod.category === 'Registers' || mod.category === 'Counters';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Sequential Circuit Laboratory
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Explore latches, edge-triggered flip-flops, shift registers, and synchronous/ripple
          counters with live state retention and timing waveforms.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-3 space-y-1.5">
          {SEQUENTIAL_MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setSelectedId(m.id);
                setAutoClock(false);
                setClk(0);
                setBits(m.id === 'ring-counter' ? [1, 0, 0, 0] : [0, 0, 0, 0]);
                setWaveLog([{ clk: 0, q0: 0, q1: 0 }]);
              }}
              className={`w-full text-left px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                mod.id === m.id
                  ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-[#00D9FF]'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="font-semibold text-sm">{m.title}</div>
              <div className="text-[11px] opacity-75">{m.category}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
                {mod.triggerType} · {mod.icRef}
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {mod.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {mod.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLoadPresetInBreadboard(BREADBOARD_PRESETS[2])}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer whitespace-nowrap shrink-0"
            >
              Test 74LS90 on Breadboard
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Interactive Controls & Memory State */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-5 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setInA((v) => (v ? 0 : 1))}
                  className={`px-3 py-2 rounded-lg border font-mono text-xs flex items-center justify-between cursor-pointer ${
                    inA
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-[#00D9FF]'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <span>{mod.inputs[0]}</span>
                  <span className="font-bold">{inA}</span>
                </button>
                {mod.inputs[1] && mod.inputs[1] !== 'CLK' && (
                  <button
                    type="button"
                    onClick={() => setInB((v) => (v ? 0 : 1))}
                    className={`px-3 py-2 rounded-lg border font-mono text-xs flex items-center justify-between cursor-pointer ${
                      inB
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-[#00D9FF]'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <span>{mod.inputs[1]}</span>
                    <span className="font-bold">{inB}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => applyClockEdge(clk === 0 ? 1 : 0)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-[#FFB84D] cursor-pointer"
                >
                  <StepForward className="w-3.5 h-3.5" />
                  Pulse CLK ({clk})
                </button>
                <button
                  type="button"
                  onClick={() => setAutoClock((a) => !a)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  {autoClock ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  {autoClock ? 'Stop' : 'Auto CLK'}
                </button>
                <button
                  type="button"
                  onClick={resetModule}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>

            {/* Stored State Readout */}
            <div className="md:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-slate-500">
                <span>Stored Memory State · Cycles: {stepCount}</span>
                <span>{mod.characteristicEq}</span>
              </div>

              {isMultiBit ? (
                <div className="grid grid-cols-4 gap-3">
                  {[3, 2, 1, 0].map((bitIdx) => (
                    <div
                      key={bitIdx}
                      className={`p-3 rounded-lg border text-center font-mono ${
                        bits[bitIdx] === 1
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-600 dark:text-[#00E5A0]'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      <div className="text-[11px]">Q{bitIdx}</div>
                      <div className="text-xl font-bold">{bits[bitIdx]}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div
                    className={`p-3 rounded-lg border text-center font-mono ${
                      bits[0] === 1
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-600 dark:text-[#00E5A0]'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <div className="text-xs">Q</div>
                    <div className="text-2xl font-bold">{bits[0]}</div>
                  </div>
                  <div
                    className={`p-3 rounded-lg border text-center font-mono ${
                      bits[0] === 0
                        ? 'border-cyan-500 bg-cyan-500/20 text-cyan-600 dark:text-[#00D9FF]'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <div className="text-xs">Q&apos;</div>
                    <div className="text-2xl font-bold">{bits[0] === 1 ? 0 : 1}</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Timing Diagram + State Table */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="md:col-span-6 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Live Timing Diagram
              </h3>
              {(['clk', 'q0', 'q1'] as const).map((sig, sIdx) => {
                const colors = ['#FFB84D', '#00E5A0', '#00D9FF'];
                const step = 480 / Math.max(1, waveLog.length);
                const d = waveLog
                  .map((pt, i) => {
                    const x1 = i * step;
                    const x2 = (i + 1) * step;
                    const y = pt[sig] === 1 ? 5 : 23;
                    if (i === 0) return `M ${x1} ${y} L ${x2} ${y}`;
                    const py = waveLog[i - 1][sig] === 1 ? 5 : 23;
                    return `${py !== y ? `L ${x1} ${y}` : ''} L ${x2} ${y}`;
                  })
                  .join(' ');
                return (
                  <div
                    key={sig}
                    className="flex items-center gap-2 px-3 py-1 rounded bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800"
                  >
                    <span className="w-10 text-xs font-mono uppercase" style={{ color: colors[sIdx] }}>
                      {sig}
                    </span>
                    <svg viewBox="0 0 480 28" className="flex-1 h-6">
                      <path d={d} fill="none" stroke={colors[sIdx]} strokeWidth="2" />
                    </svg>
                  </div>
                );
              })}
            </div>

            <div className="md:col-span-6 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                State Transition Table
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs font-mono tabular-nums text-left">
                  <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-500">
                    <tr>
                      {mod.stateTable.headers.map((h) => (
                        <th key={h} className="px-3 py-2">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {mod.stateTable.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((cell, ci) => (
                          <td key={ci} className="px-3 py-1.5">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
