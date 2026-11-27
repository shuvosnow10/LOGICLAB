import React, { useMemo, useState } from 'react';
import { GATE_DEFINITIONS, evaluateGateLogic } from '../engine/gateDefinitions';
import { GateSymbolSVG, LogicStateBadge } from '../components/LogicSymbols';
import { GateType, LogicState } from '../types/electronics';

export function LogicGatesLabView() {
  const [tab, setTab] = useState<'explorer' | 'playground' | 'universal'>('explorer');
  const [selectedType, setSelectedType] = useState<GateType>('AND');
  const [inputCount, setInputCount] = useState<number>(2);
  const [inputs, setInputs] = useState<LogicState[]>(['1', '1', '0', '0']);
  const [enablePin, setEnablePin] = useState<LogicState>('1');

  // Playground 2-stage cascade state
  const [pgGate1, setPgGate1] = useState<GateType>('AND');
  const [pgGate2, setPgGate2] = useState<GateType>('XOR');
  const [pgGate3, setPgGate3] = useState<GateType>('OR');
  const [pgIn, setPgIn] = useState<LogicState[]>(['1', '0', '1', '1']);

  // Universal gate demo state
  const [univBase, setUnivBase] = useState<'NAND' | 'NOR'>('NAND');
  const [univTarget, setUnivTarget] = useState<'NOT' | 'AND' | 'OR' | 'XOR'>('OR');
  const [uA, setUA] = useState<LogicState>('1');
  const [uB, setUB] = useState<LogicState>('0');

  const gateDef = GATE_DEFINITIONS.find((g) => g.type === selectedType)!;
  const activeInputCount = Math.max(
    gateDef.minInputs,
    Math.min(gateDef.maxInputs, inputCount)
  );
  const activeInputs = inputs.slice(0, activeInputCount);
  const outputState = evaluateGateLogic(selectedType, activeInputs, enablePin);

  const toggleInput = (idx: number) => {
    setInputs((prev) =>
      prev.map((val, i) => (i === idx ? (val === '1' ? '0' : '1') : val))
    );
  };

  // Generate dynamic truth table for selected gate and active input count
  const truthRows = useMemo(() => {
    const rows: { vals: LogicState[]; en?: LogicState; out: LogicState }[] = [];
    if (selectedType === 'TRISTATE') {
      const combos: [LogicState, LogicState][] = [
        ['0', '0'],
        ['0', '1'],
        ['1', '0'],
        ['1', '1'],
      ];
      for (const [en, a] of combos) {
        rows.push({ vals: [a], en, out: evaluateGateLogic('TRISTATE', [a], en) });
      }
      return rows;
    }
    const total = 1 << activeInputCount;
    for (let i = 0; i < total; i++) {
      const vals: LogicState[] = [];
      for (let b = activeInputCount - 1; b >= 0; b--) {
        vals.push(((i >> b) & 1) === 1 ? '1' : '0');
      }
      rows.push({ vals, out: evaluateGateLogic(selectedType, vals) });
    }
    return rows;
  }, [selectedType, activeInputCount]);

  // Playground calculations
  const pgOut1 = evaluateGateLogic(pgGate1, [pgIn[0], pgIn[1]]);
  const pgOut2 = evaluateGateLogic(pgGate2, [pgIn[2], pgIn[3]]);
  const pgFinal = evaluateGateLogic(pgGate3, [pgOut1, pgOut2]);

  // Universal gate real stage-by-stage computation
  const universalStages = useMemo(() => {
    const g = univBase;
    if (univTarget === 'NOT') {
      const y = evaluateGateLogic(g, [uA, uA]);
      return {
        stages: [`G1 = ${g}(A, A) = ${y}`],
        finalOut: y,
        gateCount: 1,
        formula: g === 'NAND' ? "(A · A)' = A'" : "(A + A)' = A'",
      };
    }
    if (univTarget === 'AND') {
      if (g === 'NAND') {
        const s1 = evaluateGateLogic('NAND', [uA, uB]);
        const y = evaluateGateLogic('NAND', [s1, s1]);
        return {
          stages: [`G1 = NAND(A, B) = ${s1}`, `G2 = NAND(G1, G1) = ${y}`],
          finalOut: y,
          gateCount: 2,
          formula: "((A · B)')' = A · B",
        };
      } else {
        const na = evaluateGateLogic('NOR', [uA, uA]);
        const nb = evaluateGateLogic('NOR', [uB, uB]);
        const y = evaluateGateLogic('NOR', [na, nb]);
        return {
          stages: [
            `G1 = NOR(A, A) = ${na}`,
            `G2 = NOR(B, B) = ${nb}`,
            `G3 = NOR(G1, G2) = ${y}`,
          ],
          finalOut: y,
          gateCount: 3,
          formula: "(A' + B')' = A · B",
        };
      }
    }
    if (univTarget === 'OR') {
      if (g === 'NAND') {
        const na = evaluateGateLogic('NAND', [uA, uA]);
        const nb = evaluateGateLogic('NAND', [uB, uB]);
        const y = evaluateGateLogic('NAND', [na, nb]);
        return {
          stages: [
            `G1 = NAND(A, A) = ${na}`,
            `G2 = NAND(B, B) = ${nb}`,
            `G3 = NAND(G1, G2) = ${y}`,
          ],
          finalOut: y,
          gateCount: 3,
          formula: "(A' · B')' = A + B",
        };
      } else {
        const s1 = evaluateGateLogic('NOR', [uA, uB]);
        const y = evaluateGateLogic('NOR', [s1, s1]);
        return {
          stages: [`G1 = NOR(A, B) = ${s1}`, `G2 = NOR(G1, G1) = ${y}`],
          finalOut: y,
          gateCount: 2,
          formula: "((A + B)')' = A + B",
        };
      }
    }
    // XOR
    if (g === 'NAND') {
      const g1 = evaluateGateLogic('NAND', [uA, uB]);
      const g2 = evaluateGateLogic('NAND', [uA, g1]);
      const g3 = evaluateGateLogic('NAND', [uB, g1]);
      const y = evaluateGateLogic('NAND', [g2, g3]);
      return {
        stages: [
          `G1 = NAND(A, B) = ${g1}`,
          `G2 = NAND(A, G1) = ${g2}`,
          `G3 = NAND(B, G1) = ${g3}`,
          `G4 = NAND(G2, G3) = ${y}`,
        ],
        finalOut: y,
        gateCount: 4,
        formula: "((A·(AB)')' · (B·(AB)')')' = A ⊕ B",
      };
    } else {
      // 5-gate NOR XOR
      const g1 = evaluateGateLogic('NOR', [uA, uB]);
      const g2 = evaluateGateLogic('NOR', [uA, g1]);
      const g3 = evaluateGateLogic('NOR', [uB, g1]);
      const g4 = evaluateGateLogic('NOR', [g2, g3]);
      const y = evaluateGateLogic('NOR', [g4, g4]);
      return {
        stages: [
          `G1 = NOR(A, B) = ${g1}`,
          `G2 = NOR(A, G1) = ${g2}`,
          `G3 = NOR(B, G1) = ${g3}`,
          `G4 = NOR(G2, G3) = ${g4}`,
          `G5 = NOR(G4, G4) = ${y}`,
        ],
        finalOut: y,
        gateCount: 5,
        formula: "NOR-only 5-gate XOR realization = A ⊕ B",
      };
    }
  }, [univBase, univTarget, uA, uB]);

  const inputNames = ['A', 'B', 'C', 'D'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Interactive Logic Gate Laboratory
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Explore fundamental, universal, and special gates with live signal propagation.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-slate-200/80 dark:bg-[#111827] border border-slate-300 dark:border-slate-800 self-start">
          {[
            { id: 'explorer' as const, label: 'Gate Explorer' },
            { id: 'playground' as const, label: 'Multi-Gate Playground' },
            { id: 'universal' as const, label: 'Universal Synthesis' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-[#172033] text-slate-900 dark:text-[#00D9FF] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'explorer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Gate Selector Rail */}
          <div className="lg:col-span-3 space-y-2">
            {(['Fundamental', 'Universal', 'Special'] as const).map((cat) => (
              <div key={cat} className="space-y-1.5 pb-2">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
                  {cat} Gates
                </div>
                {GATE_DEFINITIONS.filter((g) => g.category === cat).map((g) => (
                  <button
                    key={g.type}
                    type="button"
                    onClick={() => {
                      setSelectedType(g.type);
                      setInputCount(Math.max(g.minInputs, Math.min(g.maxInputs, inputCount)));
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      selectedType === g.type
                        ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-[#00D9FF]'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span>{g.name}</span>
                    <span className="font-mono text-xs opacity-75">{g.type}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>

          {/* Interactive Simulation Stage */}
          <div className="lg:col-span-9 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <div className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
                    {gateDef.category} Gate · {gateDef.icReferences.join(' · ')}
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {gateDef.name}
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <div className="font-mono text-sm px-3 py-1.5 rounded-md bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200">
                    {gateDef.booleanExpr}
                  </div>
                  {gateDef.maxInputs > gateDef.minInputs && (
                    <select
                      aria-label="Number of gate inputs"
                      value={activeInputCount}
                      onChange={(e) => setInputCount(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded-md text-xs font-mono bg-slate-100 dark:bg-[#0D1220] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                    >
                      <option value={2}>2 Inputs</option>
                      <option value={3}>3 Inputs</option>
                      <option value={4}>4 Inputs</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Interactive Bench */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center py-4">
                {/* Input Switches */}
                <div className="md:col-span-4 space-y-3">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Interactive Input Switches
                  </div>
                  {activeInputs.map((val, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleInput(idx)}
                      className={`w-full flex items-center justify-between px-4 py-2.5 rounded-lg border font-mono text-sm transition-colors cursor-pointer ${
                        val === '1'
                          ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-700 dark:text-[#00D9FF]'
                          : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1220] text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <span>Input {inputNames[idx]}</span>
                      <span className="font-bold">{val === '1' ? '1 (5V)' : '0 (0V)'}</span>
                    </button>
                  ))}

                  {gateDef.supportsEnable && (
                    <button
                      type="button"
                      onClick={() => setEnablePin((e) => (e === '1' ? '0' : '1'))}
                      className={`w-full flex items-center justify-between px-4 py-2.5 rounded-lg border font-mono text-sm transition-colors cursor-pointer ${
                        enablePin === '1'
                          ? 'border-amber-500/60 bg-amber-500/10 text-amber-600 dark:text-[#FFB84D]'
                          : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1220] text-slate-500'
                      }`}
                    >
                      <span>Enable (EN)</span>
                      <span className="font-bold">
                        {enablePin === '1' ? '1 (ACTIVE)' : '0 (HIGH-Z)'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Gate Symbol */}
                <div className="md:col-span-4 flex flex-col items-center justify-center py-4">
                  <GateSymbolSVG
                    type={selectedType}
                    activeOut={outputState === '1'}
                    className="w-40 h-24 text-slate-700 dark:text-slate-200"
                  />
                  <div className="mt-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {activeInputCount} Input{activeInputCount > 1 ? 's' : ''} → 1 Output
                  </div>
                </div>

                {/* LED & Output Visualization */}
                <div className="md:col-span-4 flex flex-col items-center justify-center p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-3">
                  <div
                    className={`w-14 h-14 rounded-full border-2 flex items-center justify-center font-mono text-lg font-bold transition-all ${
                      outputState === '1'
                        ? 'bg-[#00E5A0]/25 border-[#00E5A0] text-[#00E5A0] shadow-[0_0_24px_rgba(0,229,160,0.35)]'
                        : outputState === 'Z'
                          ? 'bg-amber-500/15 border-amber-500/60 text-amber-400'
                          : 'bg-slate-200 dark:bg-slate-800/70 border-slate-400 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {outputState}
                  </div>
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Output Y LED Indicator
                  </div>
                  <LogicStateBadge state={outputState} />
                </div>
              </div>

              {/* Explanation & Truth Table */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="lg:col-span-6 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Working Principle
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {gateDef.explanation}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Real-World Applications
                    </h3>
                    <ul className="mt-1.5 space-y-1 text-sm text-slate-600 dark:text-slate-300 list-disc list-inside">
                      {gateDef.applications.map((app) => (
                        <li key={app}>{app}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                    Live Truth Table ({activeInputCount}-Input)
                  </h3>
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-xs font-mono tabular-nums text-left">
                      <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-600 dark:text-slate-400">
                        <tr>
                          {selectedType === 'TRISTATE' && <th className="px-3 py-2">EN</th>}
                          {activeInputs.map((_, i) => (
                            <th key={i} className="px-3 py-2">
                              {inputNames[i]}
                            </th>
                          ))}
                          <th className="px-3 py-2">Y</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {truthRows.map((row, idx) => {
                          const isCurrent =
                            row.vals.every((v, i) => v === activeInputs[i]) &&
                            (selectedType !== 'TRISTATE' || row.en === enablePin);
                          return (
                            <tr
                              key={idx}
                              className={
                                isCurrent
                                  ? 'bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF] font-semibold'
                                  : 'text-slate-700 dark:text-slate-300'
                              }
                            >
                              {selectedType === 'TRISTATE' && (
                                <td className="px-3 py-1.5">{row.en}</td>
                              )}
                              {row.vals.map((v, i) => (
                                <td key={i} className="px-3 py-1.5">
                                  {v}
                                </td>
                              ))}
                              <td className="px-3 py-1.5 font-bold">{row.out}</td>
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
      )}

      {tab === 'playground' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Multi-Gate Cascaded Playground
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Combine three gates in a two-level logic tree: Y = Gate3( Gate1(A, B), Gate2(C, D) ).
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Inputs A,B,C,D */}
            <div className="lg:col-span-3 space-y-2.5">
              {pgIn.map((val, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    setPgIn((prev) =>
                      prev.map((v, i) => (i === idx ? (v === '1' ? '0' : '1') : v))
                    )
                  }
                  className={`w-full flex items-center justify-between px-4 py-2.5 rounded-lg border font-mono text-sm cursor-pointer ${
                    val === '1'
                      ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-700 dark:text-[#00D9FF]'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1220] text-slate-500'
                  }`}
                >
                  <span>Input {inputNames[idx]}</span>
                  <span className="font-bold">{val}</span>
                </button>
              ))}
            </div>

            {/* Stage 1 Gates */}
            <div className="lg:col-span-4 space-y-4">
              {[
                {
                  title: 'Stage 1A (Inputs A, B)',
                  value: pgGate1,
                  onChange: setPgGate1,
                  out: pgOut1,
                },
                {
                  title: 'Stage 1B (Inputs C, D)',
                  value: pgGate2,
                  onChange: setPgGate2,
                  out: pgOut2,
                },
              ].map((st) => (
                <div
                  key={st.title}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {st.title}
                    </span>
                    <LogicStateBadge state={st.out} compact />
                  </div>
                  <div className="flex items-center gap-3">
                    <select
                      value={st.value}
                      onChange={(e) => st.onChange(e.target.value as GateType)}
                      className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono"
                    >
                      {['AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR'].map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    <GateSymbolSVG type={st.value} activeOut={st.out === '1'} className="w-20 h-11" />
                  </div>
                </div>
              ))}
            </div>

            {/* Stage 2 Final Gate */}
            <div className="lg:col-span-3 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-3">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Stage 2 Output Gate
              </div>
              <select
                value={pgGate3}
                onChange={(e) => setPgGate3(e.target.value as GateType)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono"
              >
                {['AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR'].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <div className="flex justify-center py-2">
                <GateSymbolSVG type={pgGate3} activeOut={pgFinal === '1'} className="w-28 h-16" />
              </div>
            </div>

            {/* Final Output */}
            <div className="lg:col-span-2 flex flex-col items-center justify-center p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-2">
              <div
                className={`w-14 h-14 rounded-full border-2 flex items-center justify-center font-mono text-xl font-bold ${
                  pgFinal === '1'
                    ? 'bg-[#00E5A0]/25 border-[#00E5A0] text-[#00E5A0] shadow-[0_0_24px_rgba(0,229,160,0.35)]'
                    : 'bg-slate-200 dark:bg-slate-800 border-slate-400 dark:border-slate-700 text-slate-500'
                }`}
              >
                {pgFinal}
              </div>
              <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                Y = {pgFinal}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'universal' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Universal Gate Synthesis ({univBase}-Only Construction)
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Verify step-by-step how {univBase} gates alone construct any target logic function.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                {(['NAND', 'NOR'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setUnivBase(b)}
                    className={`px-3 py-1 rounded text-xs font-mono cursor-pointer ${
                      univBase === b
                        ? 'bg-cyan-600 text-white dark:bg-[#00D9FF] dark:text-[#080B12] font-semibold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Using {b}
                  </button>
                ))}
              </div>
              <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                {(['NOT', 'AND', 'OR', 'XOR'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setUnivTarget(t)}
                    className={`px-3 py-1 rounded text-xs font-mono cursor-pointer ${
                      univTarget === t
                        ? 'bg-slate-900 text-white dark:bg-[#7C5CFF] font-semibold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Build {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-4 space-y-3">
              <button
                type="button"
                onClick={() => setUA((v) => (v === '1' ? '0' : '1'))}
                className={`w-full flex items-center justify-between px-4 py-2.5 rounded-lg border font-mono text-sm cursor-pointer ${
                  uA === '1'
                    ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-600 dark:text-[#00D9FF]'
                    : 'border-slate-300 dark:border-slate-700 text-slate-500'
                }`}
              >
                <span>Input A</span>
                <span className="font-bold">{uA}</span>
              </button>
              {univTarget !== 'NOT' && (
                <button
                  type="button"
                  onClick={() => setUB((v) => (v === '1' ? '0' : '1'))}
                  className={`w-full flex items-center justify-between px-4 py-2.5 rounded-lg border font-mono text-sm cursor-pointer ${
                    uB === '1'
                      ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-600 dark:text-[#00D9FF]'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  <span>Input B</span>
                  <span className="font-bold">{uB}</span>
                </button>
              )}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  De Morgan Proof · {universalStages.gateCount} {univBase} Gate(s)
                </div>
                <div className="font-mono text-xs text-slate-800 dark:text-slate-200">
                  {universalStages.formula}
                </div>
              </div>
            </div>

            <div className="md:col-span-5 space-y-2">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Real-Time Stage Evaluation
              </div>
              {universalStages.stages.map((st, idx) => (
                <div
                  key={idx}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] font-mono text-xs text-slate-800 dark:text-slate-200"
                >
                  {st}
                </div>
              ))}
            </div>

            <div className="md:col-span-3 flex flex-col items-center justify-center p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-2">
              <div
                className={`w-14 h-14 rounded-full border-2 flex items-center justify-center font-mono text-xl font-bold ${
                  universalStages.finalOut === '1'
                    ? 'bg-[#00E5A0]/25 border-[#00E5A0] text-[#00E5A0]'
                    : 'bg-slate-200 dark:bg-slate-800 border-slate-400 dark:border-slate-700 text-slate-500'
                }`}
              >
                {universalStages.finalOut}
              </div>
              <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                {univTarget} Output = {universalStages.finalOut}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
