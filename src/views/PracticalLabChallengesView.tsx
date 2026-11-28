import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Copy,
  HelpCircle,
  Moon,
  Plus,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import { CHALLENGES, UNIVERSITY_EXPERIMENTS } from '../engine/experimentsData';
import { analyzeBooleanExpression } from '../engine/booleanEngine';
import {
  EXPERIMENT_GROUPS,
  EXPERIMENT_LIBRARY,
  getExperimentById,
} from '../engine/experimentChecker';
import { ExperimentDomain } from '../engine/experimentTypes';
import { BREADBOARD_PRESETS, BreadboardPreset, LabSettings } from '../engine/presetsAndStorage';
import { GateDiagramCard, StateDiagramCard } from '../components/ExperimentVisuals';
import {
  ChallengeProgress,
  ExperimentTier,
  LabNotebookEntry,
  SavedProject,
} from '../types/electronics';

export function PracticalLabView({
  notebook,
  onSaveNotebookEntry,
  onLoadPreset,
  onOpenExperimentInBreadboard,
}: {
  notebook: Record<string, LabNotebookEntry>;
  onSaveNotebookEntry: (entry: LabNotebookEntry) => void;
  onLoadPreset: (preset: BreadboardPreset) => void;
  onOpenExperimentInBreadboard?: (experimentId: string) => void;
}) {
  const [catalogMode, setCatalogMode] = useState<'dual' | 'classic'>('dual');
  const [domainFilter, setDomainFilter] = useState<'ALL' | ExperimentDomain>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | ExperimentTier>('ALL');
  const [selectedExpId, setSelectedExpId] = useState<string>(
    EXPERIMENT_LIBRARY[0].id
  );
  const [selectedClassicId, setSelectedClassicId] = useState(
    UNIVERSITY_EXPERIMENTS[0].id
  );

  const activeDualExp = getExperimentById(selectedExpId) ?? EXPERIMENT_LIBRARY[0];
  const activeDualGroup =
    EXPERIMENT_GROUPS.find((g) => g.groupId === activeDualExp.groupId) ??
    EXPERIMENT_GROUPS[0];
  const classicExp =
    UNIVERSITY_EXPERIMENTS.find((e) => e.id === selectedClassicId) ??
    UNIVERSITY_EXPERIMENTS[0];

  const activeId = catalogMode === 'dual' ? activeDualExp.id : classicExp.id;
  const existing = notebook[activeId] ?? {
    experimentId: activeId,
    completed: false,
    observations: '',
    recordedTable: {},
    conclusion: '',
    updatedAt: new Date().toISOString(),
  };

  const [observations, setObservations] = useState(existing.observations);
  const [conclusion, setConclusion] = useState(existing.conclusion);
  const [completed, setCompleted] = useState(existing.completed);
  const [savedFlag, setSavedFlag] = useState(false);

  const syncNotebookDraft = (id: string) => {
    const next = notebook[id];
    setObservations(next?.observations ?? '');
    setConclusion(next?.conclusion ?? '');
    setCompleted(next?.completed ?? false);
  };

  const handleSelectDual = (id: string) => {
    setSelectedExpId(id);
    syncNotebookDraft(id);
  };

  const handleSelectClassic = (id: string) => {
    setSelectedClassicId(id);
    syncNotebookDraft(id);
  };

  const handleSave = (markComplete?: boolean) => {
    const finalComplete = markComplete ?? completed;
    setCompleted(finalComplete);
    onSaveNotebookEntry({
      experimentId: activeId,
      completed: finalComplete,
      observations,
      recordedTable: existing.recordedTable,
      conclusion,
      updatedAt: new Date().toISOString(),
      lastCheckResult: existing.lastCheckResult,
      waveformSnapshot: existing.waveformSnapshot,
    });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const filteredGroups = EXPERIMENT_GROUPS.filter(
    (g) =>
      (domainFilter === 'ALL' || g.domain === domainFilter) &&
      (tierFilter === 'ALL' || g.tier === tierFilter)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            University Digital System Design Laboratory
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Dual-mode Combinational &amp; Sequential experiments (Basic Gates vs. Dedicated IC), live
            automated verification, waveform snapshots, and persistent virtual lab notebook.
          </p>
        </div>
        <div className="inline-flex p-1 rounded-lg bg-slate-200/80 dark:bg-[#111827] border border-slate-300 dark:border-slate-800 self-start">
          <button
            type="button"
            onClick={() => {
              setCatalogMode('dual');
              syncNotebookDraft(activeDualExp.id);
            }}
            className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
              catalogMode === 'dual'
                ? 'bg-white dark:bg-[#172033] text-slate-900 dark:text-[#00D9FF]'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Dual-Mode Lab ({EXPERIMENT_GROUPS.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setCatalogMode('classic');
              syncNotebookDraft(classicExp.id);
            }}
            className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
              catalogMode === 'classic'
                ? 'bg-white dark:bg-[#172033] text-slate-900 dark:text-[#00D9FF]'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Classic Lab Guides ({UNIVERSITY_EXPERIMENTS.length})
          </button>
        </div>
      </div>

      {catalogMode === 'dual' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-3">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2">
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0D1220]">
                {(['ALL', 'combinational', 'sequential'] as const).map((dom) => (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => setDomainFilter(dom)}
                    className={`py-1 rounded text-[11px] font-mono cursor-pointer ${
                      domainFilter === dom
                        ? 'bg-white dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF] font-bold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {dom === 'ALL' ? 'All' : dom === 'combinational' ? 'Comb' : 'Seq'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['ALL', 'Beginner', 'Intermediate', 'Advanced'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setTierFilter(tier)}
                    className={`py-1 rounded text-[10px] font-mono border cursor-pointer ${
                      tierFilter === tier
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF] font-bold'
                        : 'border-slate-200 dark:border-slate-800 text-slate-500'
                    }`}
                  >
                    {tier === 'ALL' ? 'All' : tier.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-[720px] overflow-y-auto pr-1">
              {filteredGroups.map((g) => {
                const defaultVariant = g.variants.gates ?? g.variants.ic!;
                const isSelected = activeDualGroup.groupId === g.groupId;
                const doneA = g.variants.gates && notebook[g.variants.gates.id]?.completed;
                const doneB = g.variants.ic && notebook[g.variants.ic.id]?.completed;
                return (
                  <button
                    key={g.groupId}
                    type="button"
                    onClick={() => handleSelectDual(defaultVariant.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-cyan-600 dark:text-[#00D9FF] font-semibold">
                        {g.domain.toUpperCase()} · {g.tier}
                      </span>
                      {(doneA || doneB) && (
                        <span className="text-emerald-500 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                      {g.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-1">
                      {g.variants.gates ? 'A: Basic Gates' : ''}
                      {g.variants.gates && g.variants.ic ? '  |  ' : ''}
                      {g.variants.ic ? 'B: Dedicated IC' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
                  {activeDualExp.variantLabel} · {activeDualExp.tier} · Required ICs:{' '}
                  {activeDualExp.requiredICs.length > 0
                    ? activeDualExp.requiredICs.join(', ')
                    : 'Not buildable with current IC catalog'}
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {activeDualExp.groupTitle}
                </h2>
              </div>
              {onOpenExperimentInBreadboard && (
                <button
                  type="button"
                  data-testid="practical-open-bb-btn"
                  onClick={() => onOpenExperimentInBreadboard(activeDualExp.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Open in Breadboard Lab
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Mode A / Mode B Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
              {activeDualGroup.variants.gates ? (
                <button
                  type="button"
                  onClick={() => handleSelectDual(activeDualGroup.variants.gates!.id)}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                    activeDualExp.variant === 'gates'
                      ? 'bg-white dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF] shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  A: Basic Gates
                  {!activeDualGroup.variants.gates.buildable && ' (Reference)'}
                </button>
              ) : (
                <div className="py-2 px-3 text-xs text-slate-400 text-center">
                  No Mode A Variant
                </div>
              )}
              {activeDualGroup.variants.ic ? (
                <button
                  type="button"
                  onClick={() => handleSelectDual(activeDualGroup.variants.ic!.id)}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                    activeDualExp.variant === 'ic'
                      ? 'bg-white dark:bg-[#172033] text-emerald-700 dark:text-[#00E5A0] shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  B: Dedicated IC
                  {!activeDualGroup.variants.ic.buildable && ' (Unbuildable)'}
                </button>
              ) : (
                <div className="py-2 px-3 text-xs text-slate-400 text-center">
                  No Mode B Variant
                </div>
              )}
            </div>

            {!activeDualExp.buildable && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Breadboard Hardware Limit (Cannot Auto-Check)</div>
                  <p className="mt-1 opacity-90">{activeDualExp.unbuildableReason}</p>
                </div>
              </div>
            )}

            <div className="space-y-4 text-sm">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">Objective</h3>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{activeDualExp.objective}</p>
              </div>

              {activeDualExp.equations.length > 0 && (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-xs font-semibold text-slate-500">Boolean Equations</div>
                  {activeDualExp.equations.map((eq) => (
                    <div key={eq} className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
                      {eq}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-500 mb-2">
                    Trainer Switch &amp; LED Port Mapping
                  </div>
                  <div className="space-y-1 text-xs font-mono">
                    {activeDualExp.inputs.map((inp) => (
                      <div key={inp.symbol} className="text-cyan-600 dark:text-[#00D9FF]">
                        {inp.symbol} ← {inp.terminalId.replace('P:SW_', 'S')} ({inp.description})
                      </div>
                    ))}
                    {activeDualExp.clockTerminal && (
                      <div className="text-amber-500">
                        CLK ← CLK OUT ({activeDualExp.clockTerminal})
                      </div>
                    )}
                    {activeDualExp.outputs.map((out) => (
                      <div key={out.symbol} className="text-emerald-600 dark:text-[#00E5A0]">
                        {out.symbol} → {out.terminalId.replace('P:LED_', 'L')} ({out.description})
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-500 mb-1.5">
                    Required Ties &amp; Pin Notes
                  </div>
                  {activeDualExp.constantTies && activeDualExp.constantTies.length > 0 ? (
                    <ul className="text-xs font-mono text-slate-700 dark:text-slate-300 list-disc list-inside space-y-1 leading-relaxed">
                      {activeDualExp.constantTies.map((tie) => (
                        <li key={tie}>{tie}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs font-mono text-slate-700 dark:text-slate-300 leading-relaxed">
                      Standard +5V VCC &amp; GND IC power pins apply. {activeDualExp.gateDiagram.caption}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeDualExp.gateDiagram && (
                  <GateDiagramCard diagram={activeDualExp.gateDiagram} />
                )}
                {activeDualExp.stateDiagram && (
                  <StateDiagramCard diagram={activeDualExp.stateDiagram} />
                )}
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white mb-2">
                  Expected Truth Table / Function Table
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs font-mono tabular-nums text-left">
                    <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-500">
                      <tr>
                        {activeDualExp.truthTable.headers.map((h) => (
                          <th key={h} className="px-3 py-2">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {activeDualExp.truthTable.rows.map((r, i) => (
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

              {/* Saved Last Check Result & Waveform Snapshot */}
              {(existing.lastCheckResult || existing.waveformSnapshot) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {existing.lastCheckResult && (
                    <div
                      className={`p-3.5 rounded-lg border text-xs space-y-1 ${
                        existing.lastCheckResult.passed
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#00E5A0]'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-[#FF5277]'
                      }`}
                    >
                      <div className="font-bold">
                        Last CHECK: {existing.lastCheckResult.passed ? 'PASS' : 'FAIL'} (
                        {existing.lastCheckResult.passedCases}/
                        {existing.lastCheckResult.totalCases})
                      </div>
                      <div className="opacity-90">{existing.lastCheckResult.summary}</div>
                      <div className="text-[10px] font-mono opacity-75">
                        {new Date(existing.lastCheckResult.checkedAt).toLocaleString()}
                      </div>
                    </div>
                  )}

                  {existing.waveformSnapshot && (
                    <div className="p-3.5 rounded-lg border border-cyan-500/30 bg-cyan-500/5 text-xs space-y-1.5">
                      <div className="font-bold text-cyan-700 dark:text-[#00D9FF] flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5" />
                        Saved Waveform Snapshot ({existing.waveformSnapshot.channelLabels.length} ch,{' '}
                        {existing.waveformSnapshot.sampleCount} samples)
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        Channels: {existing.waveformSnapshot.channelLabels.join(', ')}
                      </div>
                      {existing.waveformSnapshot.previewLines.length > 0 && (
                        <div className="space-y-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {existing.waveformSnapshot.previewLines.slice(0, 4).map((line) => (
                            <div key={line.label} className="truncate">
                              {line.label}: {line.states.join('')}
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="text-[10px] font-mono text-slate-400">
                        Captured {new Date(existing.waveformSnapshot.capturedAt).toLocaleString()}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Virtual Lab Notebook */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  Virtual Lab Notebook
                </h3>
                <textarea
                  rows={3}
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  placeholder="Record actual simulation results, switch combinations, LED readings, and waveform timings..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                />
                <textarea
                  rows={2}
                  value={conclusion}
                  onChange={(e) => setConclusion(e.target.value)}
                  placeholder="Write your experimental conclusion..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleSave()}
                    className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    {savedFlag ? 'Saved to Notebook' : 'Save Draft'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave(true)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white dark:bg-[#00E5A0] dark:text-[#080B12] cursor-pointer"
                  >
                    {completed ? 'Completed ✓' : 'Mark Experiment Completed'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-2">
            {UNIVERSITY_EXPERIMENTS.map((item) => {
              const done = notebook[item.id]?.completed;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectClassic(item.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    classicExp.id === item.id
                      ? 'border-cyan-500 bg-cyan-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-cyan-600 dark:text-[#00D9FF] font-semibold">
                      {item.code}
                    </span>
                    {done && (
                      <span className="text-emerald-500 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Completed
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                    {item.title}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
                  {classicExp.code} · Required ICs: {classicExp.requiredICs.join(', ')}
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {classicExp.title}
                </h2>
              </div>
              {classicExp.presetId && (
                <button
                  type="button"
                  onClick={() => {
                    const p = BREADBOARD_PRESETS.find((x) => x.id === classicExp.presetId);
                    if (p) onLoadPreset(p);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Open in Breadboard
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">Objective</h3>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{classicExp.objective}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-500 mb-1.5">
                    Pin Configuration Notes
                  </div>
                  <p className="text-xs font-mono text-slate-700 dark:text-slate-300 leading-relaxed">
                    {classicExp.pinConfiguration}
                  </p>
                </div>
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-500 mb-1.5">
                    Required Apparatus
                  </div>
                  <ul className="text-xs text-slate-700 dark:text-slate-300 list-disc list-inside space-y-0.5">
                    {classicExp.requiredComponents.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white mb-1.5">
                  Breadboard Connection Guide &amp; Procedure
                </h3>
                <ol className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-decimal list-inside">
                  {[...classicExp.breadboardGuide, ...classicExp.procedure].map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white mb-2">
                  Expected Truth Table Reference
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs font-mono tabular-nums text-left">
                    <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-500">
                      <tr>
                        {classicExp.truthTable.headers.map((h) => (
                          <th key={h} className="px-3 py-2">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {classicExp.truthTable.rows.map((r, i) => (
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

              {/* Lab Notebook Entry */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  Virtual Lab Notebook
                </h3>
                <textarea
                  rows={3}
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  placeholder="Record actual simulation results, pin readings, and experimental observations..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                />
                <textarea
                  rows={2}
                  value={conclusion}
                  onChange={(e) => setConclusion(e.target.value)}
                  placeholder="Write your conclusion..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleSave()}
                    className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    {savedFlag ? 'Saved to Notebook' : 'Save Draft'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave(true)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white dark:bg-[#00E5A0] dark:text-[#080B12] cursor-pointer"
                  >
                    {completed ? 'Completed ✓' : 'Mark Experiment Completed'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ChallengesView({
  progress,
  onRecordSolve,
}: {
  progress: ChallengeProgress;
  onRecordSolve: (challengeId: string, points: number) => void;
}) {
  const [difficulty, setDifficulty] = useState<'ALL' | 'Beginner' | 'Intermediate' | 'Advanced'>('ALL');
  const [selectedId, setSelectedId] = useState(CHALLENGES[0].id);
  const [showHint, setShowHint] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [ttAnswers, setTtAnswers] = useState<Record<number, 0 | 1>>({});
  const [boolAnswer, setBoolAnswer] = useState('');
  const [feedback, setFeedback] = useState<{
    status: 'correct' | 'wrong';
    message: string;
  } | null>(null);

  const list = CHALLENGES.filter(
    (c) => difficulty === 'ALL' || c.difficulty === difficulty
  );
  const ch = CHALLENGES.find((c) => c.id === selectedId) ?? list[0] ?? CHALLENGES[0];

  const selectChallenge = (id: string) => {
    setSelectedId(id);
    setShowHint(false);
    setSelectedOption(null);
    setTtAnswers({});
    setBoolAnswer('');
    setFeedback(null);
  };

  const checkAnswer = () => {
    const pts = ch.difficulty === 'Beginner' ? 100 : ch.difficulty === 'Intermediate' ? 200 : 300;
    if (ch.type === 'gate-id') {
      if (selectedOption === null) return;
      if (selectedOption === ch.correctOption) {
        onRecordSolve(ch.id, pts);
        setFeedback({ status: 'correct', message: ch.explanation });
      } else {
        setFeedback({
          status: 'wrong',
          message:
            'Not quite — review the logic condition carefully or click Show Hint without revealing the answer yet.',
        });
      }
      return;
    }

    if (ch.type === 'truth-table' && ch.rows) {
      const mismatches = ch.rows.filter(
        (r, idx) => (ttAnswers[idx] ?? 0) !== r.expectedOutput
      );
      if (mismatches.length === 0) {
        onRecordSolve(ch.id, pts);
        setFeedback({ status: 'correct', message: ch.explanation });
      } else {
        setFeedback({
          status: 'wrong',
          message: `${mismatches.length} row(s) do not match the expected logic behavior. Re-check inputs where multiple bits are HIGH.`,
        });
      }
      return;
    }

    if (ch.type === 'boolean-min' && ch.variables && ch.targetMinterms) {
      const analysis = analyzeBooleanExpression(boolAnswer, ch.variables);
      if (!analysis.valid) {
        setFeedback({ status: 'wrong', message: analysis.error ?? 'Invalid Boolean syntax.' });
        return;
      }
      const same =
        analysis.minterms.length === ch.targetMinterms.length &&
        analysis.minterms.every((m, idx) => m === ch.targetMinterms![idx]);
      if (same) {
        onRecordSolve(ch.id, pts);
        setFeedback({
          status: 'correct',
          message: `Exact match! Simplified expression evaluates to Σm(${analysis.minterms.join(', ')}). ${ch.explanation}`,
        });
      } else {
        setFeedback({
          status: 'wrong',
          message: `Your expression produces minterms Σm(${analysis.minterms.join(', ') || '∅'}), which differs from Σm(${ch.targetMinterms.join(', ')}). Check your K-map grouping!`,
        });
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Practice &amp; Engineering Challenges
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Automated evaluation with diagnostic feedback and hints across three difficulty tiers.
          </p>
        </div>
        <div className="inline-flex p-1 rounded-lg bg-slate-200/80 dark:bg-[#111827] border border-slate-300 dark:border-slate-800 self-start">
          {(['ALL', 'Beginner', 'Intermediate', 'Advanced'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDifficulty(d)}
              className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                difficulty === d
                  ? 'bg-white dark:bg-[#172033] text-slate-900 dark:text-[#00D9FF]'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-2">
          {list.map((item) => {
            const solved = progress.completedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectChallenge(item.id)}
                className={`w-full text-left p-3.5 rounded-xl border cursor-pointer ${
                  ch.id === item.id
                    ? 'border-cyan-500 bg-cyan-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-cyan-600 dark:text-[#00D9FF]">{item.difficulty}</span>
                  {solved && (
                    <span className="text-emerald-500 flex items-center gap-1">
                      <Award className="w-3.5 h-3.5" />
                      Solved
                    </span>
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                  {item.title}
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
          <div>
            <div className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
              {ch.difficulty} Tier
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              {ch.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">{ch.prompt}</p>
          </div>

          {ch.type === 'gate-id' && ch.options && (
            <div className="space-y-2">
              {ch.options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSelectedOption(idx)}
                  className={`w-full text-left px-4 py-3 rounded-lg border text-sm cursor-pointer ${
                    selectedOption === idx
                      ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-[#00D9FF] font-semibold'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          {ch.type === 'truth-table' && ch.headers && ch.rows && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs font-mono tabular-nums text-left">
                <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-500">
                  <tr>
                    {ch.headers.map((h) => (
                      <th key={h} className="px-4 py-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {ch.rows.map((r, idx) => (
                    <tr key={idx}>
                      {r.inputs.map((v, i) => (
                        <td key={i} className="px-4 py-2">
                          {v}
                        </td>
                      ))}
                      <td className="px-4 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            setTtAnswers((prev) => ({
                              ...prev,
                              [idx]: (prev[idx] ?? 0) === 1 ? 0 : 1,
                            }))
                          }
                          className={`px-3 py-1 rounded border font-bold cursor-pointer ${
                            (ttAnswers[idx] ?? 0) === 1
                              ? 'border-cyan-500 bg-cyan-500/20 text-cyan-600 dark:text-[#00D9FF]'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {ttAnswers[idx] ?? 0}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {ch.type === 'boolean-min' && (
            <div>
              <input
                type="text"
                value={boolAnswer}
                onChange={(e) => setBoolAnswer(e.target.value)}
                placeholder="Enter Boolean expression (e.g., C' or !B)"
                className="w-full px-4 py-3 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={checkAnswer}
              className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer"
            >
              Verify Solution
            </button>
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {showHint ? 'Hide Hint' : 'Show Hint'}
            </button>
          </div>

          {showHint && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-600 dark:text-[#FFB84D]">
              <strong>Hint:</strong> {ch.hint}
            </div>
          )}

          {feedback && (
            <div
              className={`p-4 rounded-lg border text-xs flex items-start gap-2.5 ${
                feedback.status === 'correct'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-[#00E5A0]'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#FF5277]'
              }`}
            >
              {feedback.status === 'correct' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProjectsView({
  projects,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onCreateNew,
}: {
  projects: SavedProject[];
  onOpenProject: (p: SavedProject) => void;
  onRenameProject: (id: string, newName: string) => void;
  onDuplicateProject: (p: SavedProject) => void;
  onDeleteProject: (id: string) => void;
  onCreateNew: (mode: 'breadboard' | 'schematic') => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My Projects</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Manage saved breadboard circuits and gate-level schematics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onCreateNew('breadboard')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Breadboard
          </button>
          <button
            type="button"
            onClick={() => onCreateNew('schematic')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Schematic
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
                {p.mode === 'breadboard' ? 'Breadboard Circuit' : 'Logic Schematic'} ·{' '}
                {new Date(p.updatedAt).toLocaleDateString()}
              </div>
              {editingId === p.id ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="flex-1 px-2 py-1 rounded text-sm border border-cyan-500 bg-slate-50 dark:bg-[#080B12]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (draftName.trim()) onRenameProject(p.id, draftName.trim());
                      setEditingId(null);
                    }}
                    className="px-2.5 py-1 rounded text-xs bg-cyan-600 text-white cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <h3
                  onClick={() => {
                    setEditingId(p.id);
                    setDraftName(p.name);
                  }}
                  title="Click to rename"
                  className="font-semibold text-slate-900 dark:text-white cursor-pointer hover:text-cyan-500"
                >
                  {p.name}
                </h3>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {p.description ||
                  `${p.components.length} breadboard parts, ${p.wires.length} wires`}
              </p>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onOpenProject(p)}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF] cursor-pointer"
              >
                Open Workspace
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onDuplicateProject(p)}
                  title="Duplicate"
                  className="p-1.5 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteProject(p.id)}
                  title="Delete"
                  className="p-1.5 rounded border border-rose-500/30 text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SettingsView({
  settings,
  onUpdateSettings,
}: {
  settings: LabSettings;
  onUpdateSettings: (next: LabSettings) => void;
}) {
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Laboratory Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Configure appearance, simulation validation strictness, and bench defaults.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y divide-slate-200 dark:divide-slate-800">
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <div className="font-semibold text-sm text-slate-900 dark:text-white">
              Interface Theme
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Switch between dark laboratory mode and daylight mode.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                ...settings,
                theme: settings.theme === 'dark' ? 'light' : 'dark',
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
          >
            {settings.theme === 'dark' ? (
              <>
                <Moon className="w-4 h-4 text-[#00D9FF]" />
                Dark Theme
              </>
            ) : (
              <>
                <Sun className="w-4 h-4 text-amber-500" />
                Light Theme
              </>
            )}
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <div className="font-semibold text-sm text-slate-900 dark:text-white">
              Strict IC Power Pin Validation
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Require valid +5V VCC and 0V GND wiring before ICs produce logic outputs.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.strictPowerValidation}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                strictPowerValidation: e.target.checked,
              })
            }
            className="w-4 h-4 accent-cyan-500"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <div className="font-semibold text-sm text-slate-900 dark:text-white">
              Default Clock Frequency (Hz)
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Initial oscillator rate for virtual clock generators.
            </div>
          </div>
          <select
            value={settings.defaultClockHz}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                defaultClockHz: Number(e.target.value),
              })
            }
            className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
          >
            <option value={1}>1 Hz</option>
            <option value={2}>2 Hz</option>
            <option value={5}>5 Hz</option>
          </select>
        </div>
      </div>
    </div>
  );
}
