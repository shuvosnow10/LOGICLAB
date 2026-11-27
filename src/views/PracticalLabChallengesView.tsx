import React, { useState } from 'react';
import {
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
import { BREADBOARD_PRESETS, BreadboardPreset, LabSettings } from '../engine/presetsAndStorage';
import {
  ChallengeProgress,
  LabNotebookEntry,
  SavedProject,
} from '../types/electronics';

export function PracticalLabView({
  notebook,
  onSaveNotebookEntry,
  onLoadPreset,
}: {
  notebook: Record<string, LabNotebookEntry>;
  onSaveNotebookEntry: (entry: LabNotebookEntry) => void;
  onLoadPreset: (preset: BreadboardPreset) => void;
}) {
  const [selectedId, setSelectedId] = useState(UNIVERSITY_EXPERIMENTS[0].id);
  const exp =
    UNIVERSITY_EXPERIMENTS.find((e) => e.id === selectedId) ??
    UNIVERSITY_EXPERIMENTS[0];

  const existing = notebook[exp.id] ?? {
    experimentId: exp.id,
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

  const selectExp = (id: string) => {
    setSelectedId(id);
    const next = notebook[id];
    setObservations(next?.observations ?? '');
    setConclusion(next?.conclusion ?? '');
    setCompleted(next?.completed ?? false);
  };

  const handleSave = (markComplete?: boolean) => {
    const finalComplete = markComplete ?? completed;
    setCompleted(finalComplete);
    onSaveNotebookEntry({
      experimentId: exp.id,
      completed: finalComplete,
      observations,
      recordedTable: existing.recordedTable,
      conclusion,
      updatedAt: new Date().toISOString(),
    });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          University Digital System Design Laboratory
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Structured practical experiments with pin configurations, breadboard wiring guides, and a
          persistent virtual lab notebook.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-2">
          {UNIVERSITY_EXPERIMENTS.map((item) => {
            const done = notebook[item.id]?.completed;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectExp(item.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  exp.id === item.id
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
                {exp.code} · Required ICs: {exp.requiredICs.join(', ')}
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                {exp.title}
              </h2>
            </div>
            {exp.presetId && (
              <button
                type="button"
                onClick={() => {
                  const p = BREADBOARD_PRESETS.find((x) => x.id === exp.presetId);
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
              <p className="text-slate-600 dark:text-slate-300 mt-1">{exp.objective}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-500 mb-1.5">
                  Pin Configuration Notes
                </div>
                <p className="text-xs font-mono text-slate-700 dark:text-slate-300 leading-relaxed">
                  {exp.pinConfiguration}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-500 mb-1.5">
                  Required Apparatus
                </div>
                <ul className="text-xs text-slate-700 dark:text-slate-300 list-disc list-inside space-y-0.5">
                  {exp.requiredComponents.map((c) => (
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
                {[...exp.breadboardGuide, ...exp.procedure].map((step, idx) => (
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
                      {exp.truthTable.headers.map((h) => (
                        <th key={h} className="px-3 py-2">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {exp.truthTable.rows.map((r, i) => (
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
