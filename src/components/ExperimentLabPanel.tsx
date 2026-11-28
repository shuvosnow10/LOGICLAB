import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BookMarked,
  CheckCircle2,
  Cpu,
  HelpCircle,
  PlayCircle,
  XCircle,
} from 'lucide-react';
import {
  ExperimentCheckResult,
  ExperimentChecklistItem,
  LabExperiment,
  LabExperimentGroup,
} from '../engine/experimentTypes';
import {
  ExperimentAttemptStats,
  LabNotebookEntry,
  WaveformSnapshotSummary,
} from '../types/electronics';
import { GateDiagramCard, StateDiagramCard } from './ExperimentVisuals';

export function ExperimentLabPanel({
  group,
  activeExperiment,
  onSelectVariant,
  checklist,
  checkResult,
  stats,
  notebookEntry,
  onPlaceRequiredICs,
  onRunCheck,
  onTraceWaveform,
  onRevealHint,
  onSaveNotebook,
  onCaptureWaveformSnapshot,
}: {
  group: LabExperimentGroup;
  activeExperiment: LabExperiment;
  onSelectVariant: (expId: string) => void;
  checklist: ExperimentChecklistItem[];
  checkResult: ExperimentCheckResult | null;
  stats?: ExperimentAttemptStats;
  notebookEntry?: LabNotebookEntry;
  onPlaceRequiredICs: () => void;
  onRunCheck: () => void;
  onTraceWaveform: () => void;
  onRevealHint: (level: number) => void;
  onSaveNotebook: (observations: string, conclusion: string, markComplete?: boolean) => void;
  onCaptureWaveformSnapshot: () => WaveformSnapshotSummary | null;
}) {
  const [revealedHintCount, setRevealedHintCount] = useState(0);
  const [obsDraft, setObsDraft] = useState(notebookEntry?.observations ?? '');
  const [concDraft, setConcDraft] = useState(notebookEntry?.conclusion ?? '');
  const [savedToast, setSavedToast] = useState(false);

  // Keep draft synced when switching experiment
  const [syncedExpId, setSyncedExpId] = useState(activeExperiment.id);
  if (syncedExpId !== activeExperiment.id) {
    setSyncedExpId(activeExperiment.id);
    setRevealedHintCount(0);
    setObsDraft(notebookEntry?.observations ?? '');
    setConcDraft(notebookEntry?.conclusion ?? '');
  }

  const tierColors: Record<string, string> = {
    Beginner: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-[#00E5A0]',
    Intermediate: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-[#00D9FF]',
    Advanced: 'border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-300',
  };

  return (
    <div className="space-y-3 text-xs" data-testid="experiment-lab-panel">
      {/* Header & Tier / Score */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span
                className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold ${
                  tierColors[activeExperiment.tier] ?? ''
                }`}
              >
                {activeExperiment.tier}
              </span>
              <span className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[10px] font-mono text-slate-500 dark:text-slate-300 uppercase">
                {activeExperiment.domain}
              </span>
              {stats?.completed && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-mono font-bold">
                  <Award className="w-3 h-3" />
                  {stats.score} pts
                </span>
              )}
            </div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              {group.title}
            </h2>
          </div>
          <div className="text-right font-mono text-[10px] text-slate-400 shrink-0">
            <div>Attempts: {stats?.attempts ?? 0}</div>
            <div>Hints: {stats?.hintsUsed ?? 0}/3</div>
          </div>
        </div>

        {/* Dual-Mode Variant Selector: (A) Basic Gates vs (B) Dedicated IC */}
        {(group.variants.gates || group.variants.ic) && (
          <div className="grid grid-cols-1 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
            {group.variants.gates && (
              <button
                type="button"
                data-testid="variant-gates-btn"
                onClick={() => onSelectVariant(group.variants.gates!.id)}
                className={`px-2.5 py-1.5 rounded text-left text-[11px] font-mono cursor-pointer transition-colors ${
                  activeExperiment.id === group.variants.gates.id
                    ? 'bg-white dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF] font-bold shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {group.variants.gates.variantLabel}
              </button>
            )}
            {group.variants.ic && (
              <button
                type="button"
                data-testid="variant-ic-btn"
                onClick={() => onSelectVariant(group.variants.ic!.id)}
                className={`px-2.5 py-1.5 rounded text-left text-[11px] font-mono cursor-pointer transition-colors ${
                  activeExperiment.id === group.variants.ic.id
                    ? 'bg-white dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF] font-bold shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {group.variants.ic.variantLabel}
              </button>
            )}
          </div>
        )}

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {activeExperiment.objective}
        </p>

        {/* Boolean / Characteristic Equations */}
        <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-cyan-700 dark:text-[#00D9FF] space-y-0.5">
          {activeExperiment.equations.map((eq, i) => (
            <div key={i}>{eq}</div>
          ))}
        </div>
      </div>

      {/* Honest Unbuildable Notice */}
      {!activeExperiment.buildable && (
        <div
          data-testid="unbuildable-notice"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 space-y-1.5"
        >
          <div className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Not Buildable on Single Breadboard
          </div>
          <p className="leading-relaxed opacity-95">
            {activeExperiment.unbuildableReason}
          </p>
        </div>
      )}

      {/* Action Buttons + Live Checklist (only buildable actions shown as appropriate) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {activeExperiment.buildable && activeExperiment.requiredICs.length > 0 && (
            <button
              type="button"
              data-testid="place-required-ics-btn"
              onClick={onPlaceRequiredICs}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-[#00D9FF] font-semibold hover:bg-cyan-500/20 cursor-pointer whitespace-nowrap"
            >
              <Cpu className="w-3.5 h-3.5" />
              Place Required ICs
            </button>
          )}
          {activeExperiment.buildable && (
            <button
              type="button"
              data-testid="experiment-check-btn"
              onClick={onRunCheck}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white dark:bg-[#00E5A0] dark:text-[#080B12] font-bold cursor-pointer whitespace-nowrap"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              CHECK
            </button>
          )}
        </div>

        {activeExperiment.waveformSeedTerminals && activeExperiment.waveformSeedTerminals.length > 0 && (
          <button
            type="button"
            data-testid="trace-waveform-btn"
            onClick={onTraceWaveform}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-slate-700 dark:text-slate-200 font-mono text-[11px] cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-[#00D9FF]" />
            Trace Signals in Waveform Viewer
          </button>
        )}

        {/* Automated CHECK Result & Root-Cause Diagnostics */}
        {checkResult && (
          <div
            data-testid="experiment-check-result"
            className={`p-3 rounded-lg border space-y-2 ${
              checkResult.passed
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-[#00E5A0]'
                : 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-[#FF5277]'
            }`}
          >
            <div className="flex items-start gap-2 font-semibold">
              {checkResult.passed ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{checkResult.summary}</span>
            </div>
            {checkResult.diagnostics.length > 0 && (
              <div className="space-y-1 text-[11px] font-mono text-amber-700 dark:text-amber-300 border-t border-current/15 pt-1.5">
                {checkResult.diagnostics.map((d, idx) => (
                  <div key={idx}>• {d}</div>
                ))}
              </div>
            )}
            {checkResult.failures.length > 0 && (
              <div className="space-y-0.5 text-[10px] font-mono max-h-32 overflow-y-auto border-t border-current/15 pt-1.5">
                {checkResult.failures.map((f, idx) => (
                  <div key={idx}>{f}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live Wiring Progress Checklist */}
        {activeExperiment.buildable && (
          <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Live Wiring Checklist
            </div>
            <div className="space-y-1">
              {checklist.map((item) => (
                <div key={item.id} className="flex items-start gap-2 text-[11px]">
                  <span
                    className={`font-mono font-bold mt-0.5 ${
                      item.done ? 'text-emerald-500' : 'text-slate-400'
                    }`}
                  >
                    {item.done ? '[✓]' : '[ ]'}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={
                        item.done
                          ? 'text-slate-800 dark:text-slate-100 font-medium'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {item.label}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 leading-snug">
                      {item.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Port Bindings & Constant Ties */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 space-y-2">
        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
          Trainer Port Assignments
        </div>
        <div className="space-y-1 font-mono text-[10px]">
          {activeExperiment.inputs.map((inp) => (
            <div key={inp.terminalId} className="flex items-center justify-between gap-2 text-cyan-600 dark:text-[#00D9FF]">
              <span>{inp.terminalId.replace('P:SW_', 'S')}</span>
              <span className="text-slate-500 dark:text-slate-400 truncate">{inp.description}</span>
            </div>
          ))}
          {activeExperiment.clockTerminal && (
            <div className="flex items-center justify-between gap-2 text-blue-500">
              <span>CLK OUT</span>
              <span className="text-slate-500 dark:text-slate-400">Connect P:CLK_OUT to Clock pin</span>
            </div>
          )}
          {activeExperiment.outputs.map((out) => (
            <div key={out.terminalId} className="flex items-center justify-between gap-2 text-emerald-600 dark:text-[#00E5A0]">
              <span>{out.terminalId.replace('P:LED_', 'L')}</span>
              <span className="text-slate-500 dark:text-slate-400 truncate">{out.description}</span>
            </div>
          ))}
        </div>
        {activeExperiment.constantTies && activeExperiment.constantTies.length > 0 && (
          <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono text-amber-700 dark:text-amber-300 space-y-0.5">
            {activeExperiment.constantTies.map((t, i) => (
              <div key={i}>• {t}</div>
            ))}
          </div>
        )}
      </div>

      {/* Progressive Hints (3 levels — never complete wire list) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
            Progressive Hints ({revealedHintCount}/3)
          </span>
          {revealedHintCount < 3 && (
            <button
              type="button"
              data-testid="reveal-hint-btn"
              onClick={() => {
                const next = Math.min(3, revealedHintCount + 1);
                setRevealedHintCount(next);
                onRevealHint(next);
              }}
              className="px-2 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[10px] font-mono cursor-pointer hover:bg-amber-500/20"
            >
              Reveal Hint {revealedHintCount + 1}
            </button>
          )}
        </div>
        {revealedHintCount === 0 ? (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Try wiring using the equations and pinout first. Click Reveal Hint if you get stuck.
          </p>
        ) : (
          <div className="space-y-1.5">
            {activeExperiment.hints.slice(0, revealedHintCount).map((h, i) => (
              <div
                key={i}
                className="p-2 rounded bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-200 leading-snug"
              >
                <span className="font-mono font-bold mr-1">H{i + 1}:</span>
                {h}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Gate Diagram, State Diagram & Truth Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 space-y-2.5">
        <GateDiagramCard diagram={activeExperiment.gateDiagram} />

        {activeExperiment.stateDiagram && (
          <StateDiagramCard diagram={activeExperiment.stateDiagram} />
        )}

        <div className="space-y-1">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Reference Truth / Characteristic Table
          </div>
          <div className="overflow-x-auto rounded border border-slate-200 dark:border-slate-800">
            <table className="w-full text-[10px] font-mono tabular-nums text-left">
              <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-500">
                <tr>
                  {activeExperiment.truthTable.headers.map((h) => (
                    <th key={h} className="px-2 py-1 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeExperiment.truthTable.rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((cell, ci) => (
                      <td key={ci} className="px-2 py-1 whitespace-nowrap">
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

      {/* Inline Lab Notebook & Waveform Snapshot */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <BookMarked className="w-3.5 h-3.5 text-cyan-500" />
            Lab Notebook
          </span>
          {notebookEntry?.lastCheckResult && (
            <span
              className={`text-[10px] font-mono font-bold ${
                notebookEntry.lastCheckResult.passed ? 'text-emerald-500' : 'text-rose-500'
              }`}
            >
              Last: {notebookEntry.lastCheckResult.passedCases}/{notebookEntry.lastCheckResult.totalCases}
            </span>
          )}
        </div>
        <textarea
          rows={2}
          value={obsDraft}
          onChange={(e) => setObsDraft(e.target.value)}
          placeholder="Observations..."
          className="w-full px-2 py-1.5 rounded text-[11px] bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
        />
        <textarea
          rows={2}
          value={concDraft}
          onChange={(e) => setConcDraft(e.target.value)}
          placeholder="Conclusion..."
          className="w-full px-2 py-1.5 rounded text-[11px] bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSaveNotebook(obsDraft, concDraft);
              setSavedToast(true);
              setTimeout(() => setSavedToast(false), 1500);
            }}
            className="flex-1 py-1.5 px-2 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium cursor-pointer"
          >
            {savedToast ? 'Saved ✓' : 'Save Notes'}
          </button>
          <button
            type="button"
            onClick={() => {
              onCaptureWaveformSnapshot();
              setSavedToast(true);
              setTimeout(() => setSavedToast(false), 1500);
            }}
            className="py-1.5 px-2 rounded border border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-[#00D9FF] text-[11px] font-mono cursor-pointer"
          >
            Save Waveform
          </button>
        </div>
        {notebookEntry?.waveformSnapshot && (
          <div className="p-2 rounded bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-slate-500 dark:text-slate-400">
            Waveform snapshot saved ({notebookEntry.waveformSnapshot.channelLabels.length} ch,{' '}
            {notebookEntry.waveformSnapshot.sampleCount} samples)
          </div>
        )}
      </div>
    </div>
  );
}
