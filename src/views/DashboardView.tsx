import React from 'react';
import {
  ArrowRight,
  Award,
  Binary,
  BookOpen,
  Cpu,
  FlaskConical,
  FolderOpen,
  Grid3X3,
  Microchip,
  Sliders,
  Table2,
} from 'lucide-react';
import {
  ChallengeProgress,
  LabNotebookEntry,
  NavSection,
  SavedProject,
} from '../types/electronics';
import { UNIVERSITY_EXPERIMENTS, CHALLENGES } from '../engine/experimentsData';

interface DashboardViewProps {
  onNavigate: (section: NavSection) => void;
  projects: SavedProject[];
  onOpenProject: (project: SavedProject) => void;
  notebook: Record<string, LabNotebookEntry>;
  challengeProgress: ChallengeProgress;
}

export function DashboardView({
  onNavigate,
  projects,
  onOpenProject,
  notebook,
  challengeProgress,
}: DashboardViewProps) {
  const completedExperiments = Object.values(notebook).filter((e) => e.completed).length;
  const completedChallenges = challengeProgress.completedIds.length;
  const totalScore = Object.values(challengeProgress.scores).reduce((acc, v) => acc + v, 0);

  const quickLabs: {
    section: NavSection;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      section: 'breadboard',
      title: 'Virtual Breadboard',
      subtitle: '830-point board with 74LS/CD4000 ICs',
      icon: Grid3X3,
    },
    {
      section: 'simulator',
      title: 'Circuit Simulator',
      subtitle: 'Gate-level schematic & sequential editor',
      icon: Cpu,
    },
    {
      section: 'trainer',
      title: 'Digital Trainer Kit',
      subtitle: '+5V bench, switches, clock, 7-seg, scope',
      icon: Sliders,
    },
    {
      section: 'gates',
      title: 'Learn Logic Gates',
      subtitle: '9 gates, multi-input & universal synthesis',
      icon: Binary,
    },
    {
      section: 'truth-table',
      title: 'Truth Table Generator',
      subtitle: 'Parser, SOP/POS & Quine-McCluskey',
      icon: Table2,
    },
    {
      section: 'ic-library',
      title: 'IC Library',
      subtitle: '24 verified TTL & CMOS pinouts',
      icon: Microchip,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Laboratory Workbench
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Launch hardware simulations, verify Boolean networks, and track practical experiments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('breadboard')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap self-start md:self-auto"
        >
          New Breadboard Circuit
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Saved Circuits
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {projects.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Local workspace storage
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Lab Experiments
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {completedExperiments} / {UNIVERSITY_EXPERIMENTS.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Recorded in Lab Notebook
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Challenges Solved
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {completedChallenges} / {CHALLENGES.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Beginner · Intermediate · Advanced
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Challenge Score
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-cyan-600 dark:text-[#00D9FF]">
            {totalScore} pts
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Verified accuracy rating
          </div>
        </div>
      </div>

      {/* Quick Launch Instruments */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Core Laboratory Instruments
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickLabs.map((lab) => {
            const Icon = lab.icon;
            return (
              <button
                key={lab.section}
                type="button"
                onClick={() => onNavigate(lab.section)}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 hover:border-cyan-500/60 dark:hover:border-[#00D9FF]/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-[#172033] flex items-center justify-center text-cyan-600 dark:text-[#00D9FF]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-cyan-500 transition-colors" />
                </div>
                <div className="mt-3 font-semibold text-slate-900 dark:text-white">
                  {lab.title}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {lab.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Projects & Guided Curricula */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-cyan-600 dark:text-[#00D9FF]" />
              Recent Projects
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-cyan-600 dark:text-[#00D9FF] hover:underline cursor-pointer"
            >
              Manage All
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {projects.slice(0, 4).map((proj) => (
              <div
                key={proj.id}
                className="py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {proj.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {proj.mode === 'breadboard' ? 'Breadboard' : 'Schematic'} · Updated{' '}
                    {new Date(proj.updatedAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProject(proj)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Curriculum &amp; Theory Tracks
          </h2>
          <div className="space-y-2.5">
            {[
              {
                section: 'logic-design' as NavSection,
                icon: BookOpen,
                title: 'Digital Logic Design & K-Maps',
                meta: 'Radix · 2’s Complement · 2–4 Var K-Maps',
              },
              {
                section: 'combinational' as NavSection,
                icon: Cpu,
                title: 'Combinational Circuit Lab',
                meta: '12 Circuits · Adders · MUX · Comparators',
              },
              {
                section: 'sequential' as NavSection,
                icon: FlaskConical,
                title: 'Sequential Circuit Lab',
                meta: '12 Circuits · Latches · Flip-Flops · Counters',
              },
              {
                section: 'challenges' as NavSection,
                icon: Award,
                title: 'Practice & Challenge Mode',
                meta: 'Automated evaluation & step hints',
              },
            ].map((track) => {
              const Icon = track.icon;
              return (
                <button
                  key={track.section}
                  type="button"
                  onClick={() => onNavigate(track.section)}
                  className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-cyan-500/60 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-cyan-600 dark:text-[#00D9FF] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {track.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {track.meta}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
