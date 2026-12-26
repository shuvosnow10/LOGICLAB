import React, { useMemo, useState } from 'react';
import { ArrowRight, Cpu, RotateCcw } from 'lucide-react';
import {
  COMPUTER_ARCH_CIRCUITS,
  CompArchCircuitCategory,
  CompArchCircuitDefinition,
} from '../engine/computerArchCircuitsData';
import { BreadboardPreset } from '../engine/presetsAndStorage';

const CATEGORY_TABS: ('ALL' | CompArchCircuitCategory)[] = [
  'ALL',
  'CPU Architecture Demos',
  'Registers & Shift Registers',
  'Bus Buffers & Transceivers',
  'Counters & Prescalers',
  'Memory & Clock Generation',
];

export function ComputerArchLabView({
  onLoadPresetInBreadboard,
}: {
  onLoadPresetInBreadboard: (preset: BreadboardPreset) => void;
}) {
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | CompArchCircuitCategory>('ALL');
  const [selectedId, setSelectedId] = useState<string>(COMPUTER_ARCH_CIRCUITS[0].id);

  const filteredCircuits = useMemo(() => {
    if (categoryFilter === 'ALL') return COMPUTER_ARCH_CIRCUITS;
    return COMPUTER_ARCH_CIRCUITS.filter((c) => c.category === categoryFilter);
  }, [categoryFilter]);

  const circuit: CompArchCircuitDefinition =
    COMPUTER_ARCH_CIRCUITS.find((c) => c.id === selectedId) ??
    filteredCircuits[0] ??
    COMPUTER_ARCH_CIRCUITS[0];

  const [simStates, setSimStates] = useState<Record<string, Record<string, number>>>({});
  const currentState = simStates[circuit.id] ?? circuit.initialSimState;

  const snapshot = useMemo(
    () => circuit.evaluateInteractive(currentState),
    [circuit, currentState]
  );

  const handleSelectCircuit = (item: CompArchCircuitDefinition) => {
    setSelectedId(item.id);
  };

  const handleToggle = (key: string) => {
    const cur = currentState[key] ?? 0;
    const updatedInputs = { ...currentState, [key]: cur === 1 ? 0 : 1 };
    const evalNext = circuit.evaluateInteractive(updatedInputs);
    setSimStates((prev) => ({
      ...prev,
      [circuit.id]: evalNext.nextState,
    }));
  };

  const handlePulse = (key: string) => {
    const evalNext = circuit.evaluateInteractive(currentState, key);
    setSimStates((prev) => ({
      ...prev,
      [circuit.id]: evalNext.nextState,
    }));
  };

  const handleReset = () => {
    setSimStates((prev) => ({
      ...prev,
      [circuit.id]: { ...circuit.initialSimState },
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Cpu className="w-6 h-6 text-cyan-600 dark:text-[#00D9FF]" />
            Computer Architecture Circuits
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Interactive CPU building blocks—registers, 3-state buses, synchronous counters,
            RAM/EEPROM memory, NE555 clocks, and 10 complete CPU architecture demonstrations.
          </p>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_TABS.map((cat) => {
          const count =
            cat === 'ALL'
              ? COMPUTER_ARCH_CIRCUITS.length
              : COMPUTER_ARCH_CIRCUITS.filter((c) => c.category === cat).length;
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoryFilter(cat);
                const firstInCat =
                  cat === 'ALL'
                    ? COMPUTER_ARCH_CIRCUITS[0]
                    : COMPUTER_ARCH_CIRCUITS.find((c) => c.category === cat);
                if (firstInCat && cat !== 'ALL' && circuit.category !== cat) {
                  setSelectedId(firstInCat.id);
                }
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                active
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF]'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {cat === 'ALL' ? 'All Circuits' : cat} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 space-y-1.5 max-h-[760px] overflow-y-auto pr-1">
          {filteredCircuits.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectCircuit(item)}
              className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                circuit.id === item.id
                  ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-[#00D9FF]'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono opacity-75 truncate">
                  {item.category}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0D1220] text-slate-500 shrink-0">
                  {item.difficulty}
                </span>
              </div>
              <div className="font-semibold text-sm mt-0.5">{item.title}</div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                ICs: {item.ics.join(', ').toUpperCase()}
              </div>
            </button>
          ))}
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
                {circuit.category} · {circuit.difficulty} · ICs:{' '}
                {circuit.ics.map((x) => x.toUpperCase()).join(', ')}
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {circuit.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {circuit.objective}
              </p>
            </div>
            <button
              type="button"
              data-testid="comp-arch-build-btn"
              onClick={() => onLoadPresetInBreadboard(circuit.buildPreset())}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer whitespace-nowrap shrink-0 hover:opacity-90"
            >
              Build on Breadboard
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Explanation & Working Principle */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-1.5">
              <div className="text-xs font-semibold text-slate-500">Architecture Role</div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {circuit.explanation}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] space-y-1.5">
              <div className="text-xs font-semibold text-slate-500">Working Principle</div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {circuit.workingPrinciple}
              </p>
            </div>
          </div>

          {/* Interactive Simulation Sandbox */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Interactive Subsystem Simulator
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:border-cyan-500 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* Controls */}
              <div className="md:col-span-6 space-y-2">
                <div className="text-[11px] font-mono text-slate-500">Inputs &amp; Clock</div>
                <div className="flex flex-wrap gap-2">
                  {circuit.interactiveControls.map((ctrl) => {
                    if (ctrl.type === 'toggle') {
                      const val = currentState[ctrl.key] ?? 0;
                      return (
                        <button
                          key={ctrl.key}
                          type="button"
                          onClick={() => handleToggle(ctrl.key)}
                          className={`px-3 py-1.5 rounded-lg border font-mono text-xs flex items-center gap-2 cursor-pointer ${
                            val === 1
                              ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF]'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-500'
                          }`}
                        >
                          <span>{ctrl.label}</span>
                          <span className="font-bold">{val}</span>
                        </button>
                      );
                    }
                    return (
                      <button
                        key={ctrl.key}
                        type="button"
                        onClick={() => handlePulse(ctrl.key)}
                        className="px-3 py-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-[#FFB84D] font-mono text-xs font-semibold cursor-pointer hover:bg-amber-500/25"
                      >
                        {ctrl.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Outputs */}
              <div className="md:col-span-6 space-y-2">
                <div className="text-[11px] font-mono text-slate-500">Live State &amp; Bus</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {snapshot.outputs.map((out) => (
                    <div
                      key={out.label}
                      className={`p-2.5 rounded-lg border font-mono flex items-center justify-between gap-2 ${
                        out.active
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-[#00E5A0]'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-500'
                      }`}
                    >
                      <span className="text-[11px] truncate">{out.label}</span>
                      <span className="text-xs font-bold shrink-0">{out.value}</span>
                    </div>
                  ))}
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                  {snapshot.internalSummary}
                </div>
              </div>
            </div>
          </div>

          {/* Control Signals Table */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Control Signals &amp; Timing
            </h3>
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs font-mono text-left">
                <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Signal</th>
                    <th className="px-3 py-2">Polarity / Edge</th>
                    <th className="px-3 py-2">Function</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {circuit.controlSignals.map((sig) => (
                    <tr key={sig.name}>
                      <td className="px-3 py-1.5 font-semibold text-cyan-700 dark:text-[#00D9FF]">
                        {sig.name}
                      </td>
                      <td className="px-3 py-1.5 text-amber-600 dark:text-[#FFB84D]">
                        {sig.active}
                      </td>
                      <td className="px-3 py-1.5 font-sans text-slate-600 dark:text-slate-300">
                        {sig.role}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pin Roles & Breadboard Wiring Guidance */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Pin Roles Summary
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside leading-relaxed">
                {circuit.pinRolesSummary.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Breadboard Wiring Guide (Computer Architecture Kit)
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside leading-relaxed">
                {circuit.wiringGuidance.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
