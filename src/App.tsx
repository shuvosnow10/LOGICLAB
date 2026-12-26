import React, { useEffect, useState } from 'react';
import {
  Award,
  Binary,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FlaskConical,
  FolderOpen,
  GitBranch,
  Grid3X3,
  LayoutDashboard,
  Menu,
  Microchip,
  Moon,
  Repeat,
  Settings,
  Sliders,
  Sun,
  Table2,
  X,
} from 'lucide-react';
import {
  BreadboardComponent,
  BreadboardWire,
  ChallengeProgress,
  ICDefinition,
  KitType,
  LabNotebookEntry,
  NavSection,
  SavedProject,
  SchematicNode,
  SchematicWire,
  TrainerPanelState,
} from './types/electronics';
import { createDefaultTrainerState } from './engine/breadboardEngine';
import {
  BREADBOARD_PRESETS,
  BreadboardPreset,
  LabSettings,
  SAVE_FORMAT_VERSION,
  SCHEMATIC_PRESETS,
  inferProjectKit,
  loadChallengeProgress,
  loadNotebook,
  loadProjects,
  loadSettings,
  saveChallengeProgress,
  saveNotebook,
  saveProjects,
  saveSettings,
} from './engine/presetsAndStorage';
import { LandingPage } from './views/LandingPage';
import { DashboardView } from './views/DashboardView';
import { LogicGatesLabView } from './views/LogicGatesLabView';
import { TruthTableView } from './views/TruthTableView';
import { BreadboardView } from './views/BreadboardView';
import { CircuitSimulatorView } from './views/CircuitSimulatorView';
import { TrainerKitView } from './views/TrainerKitView';
import { ICLibraryView } from './views/ICLibraryView';
import { COMPUTER_ARCH_ONLY_ICS } from './engine/icLibraryData';
import { ComputerArchLabView } from './views/ComputerArchView';
import { LogicDesignView } from './views/LogicDesignView';
import {
  CombinationalLabView,
  SequentialLabView,
} from './views/CombinationalSequentialView';
import {
  ChallengesView,
  PracticalLabView,
  ProjectsView,
  SettingsView,
} from './views/PracticalLabChallengesView';

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'gates', label: 'Learn Logic Gates', icon: Binary },
  { id: 'simulator', label: 'Circuit Simulator', icon: Cpu },
  { id: 'breadboard', label: 'Virtual Breadboard', icon: Grid3X3 },
  { id: 'trainer', label: 'Trainer Kit', icon: Sliders },
  { id: 'ic-library', label: 'IC Library', icon: Microchip },
  { id: 'logic-design', label: 'Digital Logic Design', icon: BookOpen },
  { id: 'combinational', label: 'Combinational Circuits', icon: GitBranch },
  { id: 'sequential', label: 'Sequential Circuits', icon: Repeat },
  { id: 'computer-arch', label: 'Computer Architecture Circuits', icon: Cpu },
  { id: 'practical-lab', label: 'Practical Laboratory', icon: FlaskConical },
  { id: 'challenges', label: 'Practice & Challenges', icon: Award },
  { id: 'truth-table', label: 'Truth Table Generator', icon: Table2 },
  { id: 'projects', label: 'My Projects', icon: FolderOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('landing');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Persistent state
  const [settings, setSettings] = useState<LabSettings>(() => loadSettings());
  const [projects, setProjects] = useState<SavedProject[]>(() => loadProjects());
  const [notebook, setNotebook] = useState<Record<string, LabNotebookEntry>>(() =>
    loadNotebook()
  );
  const [challengeProgress, setChallengeProgress] = useState<ChallengeProgress>(() =>
    loadChallengeProgress()
  );

  // Active editor workspaces
  const [activeBBProjectId, setActiveBBProjectId] = useState<string>(
    'proj-default-1'
  );
  const [bbProjectName, setBbProjectName] = useState(BREADBOARD_PRESETS[0].name);
  const [bbComponents, setBbComponents] = useState<BreadboardComponent[]>(
    BREADBOARD_PRESETS[0].components
  );
  const [bbWires, setBbWires] = useState<BreadboardWire[]>(
    BREADBOARD_PRESETS[0].wires
  );
  const [bbPowerOn, setBbPowerOn] = useState<boolean>(true);
  const [bbTrainerState, setBbTrainerState] = useState<TrainerPanelState>(
    BREADBOARD_PRESETS[0].trainerState ?? createDefaultTrainerState()
  );
  const [bbKit, setBbKit] = useState<KitType>(
    BREADBOARD_PRESETS[0].kit ?? 'standard'
  );
  const [activeBBExperimentId, setActiveBBExperimentId] = useState<
    string | undefined
  >(undefined);
  const [bbFullscreen, setBbFullscreen] = useState(false);

  const [activeSchProjectId, setActiveSchProjectId] = useState<string>(
    'proj-default-2'
  );
  const [schProjectName, setSchProjectName] = useState(SCHEMATIC_PRESETS[0].name);
  const [schNodes, setSchNodes] = useState<SchematicNode[]>(
    SCHEMATIC_PRESETS[0].nodes
  );
  const [schWires, setSchWires] = useState<SchematicWire[]>(
    SCHEMATIC_PRESETS[0].wires
  );

  // Apply Dark/Light theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveSettings(settings);
  }, [settings]);

  const navigate = (next: NavSection) => {
    setSection(next);
    if (next === 'breadboard') {
      setSidebarCollapsed(true);
    } else {
      setBbFullscreen(false);
    }
    setMobileMenuOpen(false);
  };

  const handleOpenProject = (proj: SavedProject) => {
    if (proj.mode === 'breadboard') {
      setActiveBBProjectId(proj.id);
      setBbProjectName(proj.name);
      setBbComponents(proj.components);
      setBbWires(proj.wires);
      setBbPowerOn(proj.powerOn ?? true);
      setBbTrainerState(proj.trainerState ?? createDefaultTrainerState());
      setBbKit(inferProjectKit(proj));
      setActiveBBExperimentId(undefined);
      navigate('breadboard');
    } else {
      setActiveSchProjectId(proj.id);
      setSchProjectName(proj.name);
      setSchNodes(proj.schematicData?.nodes ?? SCHEMATIC_PRESETS[0].nodes);
      setSchWires(proj.schematicData?.wires ?? SCHEMATIC_PRESETS[0].wires);
      navigate('simulator');
    }
  };

  const handleSaveBreadboard = (
    name: string,
    components: BreadboardComponent[],
    wires: BreadboardWire[],
    powerOn: boolean,
    trainerState?: TrainerPanelState,
    kit: KitType = bbKit
  ) => {
    setBbProjectName(name);
    setBbComponents(components);
    setBbWires(wires);
    setBbPowerOn(powerOn);
    setBbKit(kit);
    if (trainerState) setBbTrainerState(trainerState);
    const now = new Date().toISOString();
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === activeBBProjectId);
      const next = exists
        ? prev.map((p) =>
            p.id === activeBBProjectId
              ? {
                  ...p,
                  version: SAVE_FORMAT_VERSION,
                  kit,
                  name,
                  components,
                  wires,
                  powerOn,
                  trainerState,
                  updatedAt: now,
                }
              : p
          )
        : [
            {
              id: activeBBProjectId,
              version: SAVE_FORMAT_VERSION,
              kit,
              name,
              description: 'Trainer Panel + Breadboard workspace',
              mode: 'breadboard' as const,
              createdAt: now,
              updatedAt: now,
              components,
              wires,
              powerOn,
              trainerState,
            },
            ...prev,
          ];
      saveProjects(next);
      return next;
    });
  };

  const handleSaveSchematic = (
    name: string,
    nodes: SchematicNode[],
    wires: SchematicWire[]
  ) => {
    const now = new Date().toISOString();
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === activeSchProjectId);
      const next = exists
        ? prev.map((p) =>
            p.id === activeSchProjectId
              ? {
                  ...p,
                  name,
                  updatedAt: now,
                  schematicData: { nodes, wires },
                }
              : p
          )
        : [
            {
              id: activeSchProjectId,
              name,
              description: 'Gate-level schematic workspace',
              mode: 'schematic' as const,
              createdAt: now,
              updatedAt: now,
              components: [],
              wires: [],
              powerOn: true,
              schematicData: { nodes, wires },
            },
            ...prev,
          ];
      saveProjects(next);
      return next;
    });
  };

  const handleLoadPresetInBreadboard = (preset: BreadboardPreset) => {
    const id = `proj-${Date.now().toString(36)}`;
    setActiveBBProjectId(id);
    setBbProjectName(preset.name);
    setBbComponents(preset.components);
    setBbWires(preset.wires);
    setBbPowerOn(true);
    setBbTrainerState(preset.trainerState ?? createDefaultTrainerState());
    setBbKit(preset.kit ?? 'standard');
    setActiveBBExperimentId(undefined);
    navigate('breadboard');
  };

  const handleOpenExperimentInBreadboard = (experimentId: string) => {
    const id = `proj-exp-${Date.now().toString(36)}`;
    setActiveBBProjectId(id);
    setBbProjectName(`Lab: ${experimentId}`);
    setBbComponents([]);
    setBbWires([]);
    setBbPowerOn(true);
    setBbTrainerState(createDefaultTrainerState());
    setBbKit('standard');
    setActiveBBExperimentId(experimentId);
    navigate('breadboard');
  };

  const handlePlaceICInBreadboard = (ic: ICDefinition) => {
    const id = `proj-${Date.now().toString(36)}`;
    const isExtOnly = COMPUTER_ARCH_ONLY_ICS.some((x) => x.id === ic.id);
    const col = ic.pinCount >= 24 ? 16 : 22;
    setActiveBBProjectId(id);
    setBbProjectName(`${ic.number} Test Bench`);
    setBbComponents([
      { id: `ic-${ic.id}`, kind: 'IC', icId: ic.id, label: `U1: ${ic.number}`, col, row: 'E' },
    ]);
    setBbWires([]);
    setBbPowerOn(true);
    setBbTrainerState(createDefaultTrainerState());
    setBbKit(isExtOnly ? 'extended' : 'standard');
    setActiveBBExperimentId(undefined);
    navigate('breadboard');
  };

  if (section === 'landing') {
    return <LandingPage onNavigate={navigate} />;
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === section);
  const hideAppChrome = section === 'breadboard' && bbFullscreen;

  return (
    <div
      className={`${
        section === 'breadboard' ? 'h-screen overflow-hidden' : 'min-h-screen'
      } flex bg-slate-50 dark:bg-[#080B12] text-slate-900 dark:text-slate-100`}
    >
      {/* Collapsible Desktop Sidebar */}
      {!hideAppChrome && (
      <aside
        className={`hidden lg:flex flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1220] transition-all duration-200 shrink-0 ${
          sidebarCollapsed ? 'w-[70px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/90">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap cursor-pointer"
            >
              LOGICLAB
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-cyan-500 cursor-pointer mx-auto"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                title={item.label}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/12 text-cyan-700 dark:text-[#00D9FF] border border-cyan-500/30'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#172033] hover:text-slate-900 dark:hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </aside>
      )}

      {/* Mobile Drawer */}
      {!hideAppChrome && mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white dark:bg-[#0D1220] border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-extrabold text-base">LOGICLAB</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                      section === item.id
                        ? 'bg-cyan-500/15 text-cyan-600 dark:text-[#00D9FF]'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Workspace Top Bar */}
        {!hideAppChrome && (
        <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1220] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer"
              aria-label="Open Navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
              {activeNav?.label ?? 'Workspace'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  theme: s.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              title="Toggle Light / Dark Theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-cyan-500 cursor-pointer"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer whitespace-nowrap"
            >
              Overview
            </button>
          </div>
        </header>
        )}

        <main
          className={
            section === 'breadboard'
              ? hideAppChrome
                ? 'flex-1 min-h-0 overflow-hidden p-0 w-full flex flex-col'
                : 'flex-1 min-h-0 overflow-hidden p-2 sm:p-3 w-full flex flex-col'
              : 'flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto'
          }
        >
          {section === 'dashboard' && (
            <DashboardView
              onNavigate={navigate}
              projects={projects}
              onOpenProject={handleOpenProject}
              notebook={notebook}
              challengeProgress={challengeProgress}
            />
          )}
          {section === 'gates' && <LogicGatesLabView />}
          {section === 'simulator' && (
            <CircuitSimulatorView
              initialNodes={schNodes}
              initialWires={schWires}
              projectName={schProjectName}
              onSaveProject={handleSaveSchematic}
            />
          )}
          {section === 'breadboard' && (
            <BreadboardView
              initialComponents={bbComponents}
              initialWires={bbWires}
              initialPower={bbPowerOn}
              initialTrainerState={bbTrainerState}
              initialKit={bbKit}
              initialExperimentId={activeBBExperimentId}
              notebook={notebook}
              onSaveNotebookEntry={(entry) => {
                setNotebook((prev) => {
                  const next = { ...prev, [entry.experimentId]: entry };
                  saveNotebook(next);
                  return next;
                });
              }}
              projectName={bbProjectName}
              onSaveProject={handleSaveBreadboard}
              onFullscreenChange={setBbFullscreen}
            />
          )}
          {section === 'trainer' && <TrainerKitView />}
          {section === 'ic-library' && (
            <ICLibraryView onLoadICInBreadboard={handlePlaceICInBreadboard} />
          )}
          {section === 'logic-design' && <LogicDesignView />}
          {section === 'combinational' && (
            <CombinationalLabView
              onLoadPresetInBreadboard={handleLoadPresetInBreadboard}
            />
          )}
          {section === 'sequential' && (
            <SequentialLabView
              onLoadPresetInBreadboard={handleLoadPresetInBreadboard}
            />
          )}
          {section === 'computer-arch' && (
            <ComputerArchLabView
              onLoadPresetInBreadboard={handleLoadPresetInBreadboard}
            />
          )}
          {section === 'practical-lab' && (
            <PracticalLabView
              notebook={notebook}
              onSaveNotebookEntry={(entry) => {
                setNotebook((prev) => {
                  const next = { ...prev, [entry.experimentId]: entry };
                  saveNotebook(next);
                  return next;
                });
              }}
              onLoadPreset={handleLoadPresetInBreadboard}
              onOpenExperimentInBreadboard={handleOpenExperimentInBreadboard}
            />
          )}
          {section === 'challenges' && (
            <ChallengesView
              progress={challengeProgress}
              onRecordSolve={(id, pts) => {
                setChallengeProgress((prev) => {
                  const completedIds = prev.completedIds.includes(id)
                    ? prev.completedIds
                    : [...prev.completedIds, id];
                  const next = {
                    completedIds,
                    scores: { ...prev.scores, [id]: pts },
                    attempts: {
                      ...prev.attempts,
                      [id]: (prev.attempts[id] ?? 0) + 1,
                    },
                  };
                  saveChallengeProgress(next);
                  return next;
                });
              }}
            />
          )}
          {section === 'truth-table' && <TruthTableView />}
          {section === 'projects' && (
            <ProjectsView
              projects={projects}
              onOpenProject={handleOpenProject}
              onRenameProject={(id, newName) => {
                setProjects((prev) => {
                  const next = prev.map((p) =>
                    p.id === id ? { ...p, name: newName } : p
                  );
                  saveProjects(next);
                  return next;
                });
              }}
              onDuplicateProject={(p) => {
                const now = new Date().toISOString();
                const copy: SavedProject = {
                  ...p,
                  id: `proj-${Date.now().toString(36)}`,
                  name: `${p.name} (Copy)`,
                  createdAt: now,
                  updatedAt: now,
                };
                setProjects((prev) => {
                  const next = [copy, ...prev];
                  saveProjects(next);
                  return next;
                });
              }}
              onDeleteProject={(id) => {
                setProjects((prev) => {
                  const next = prev.filter((p) => p.id !== id);
                  saveProjects(next);
                  return next;
                });
              }}
              onCreateNew={(mode) => {
                const id = `proj-${Date.now().toString(36)}`;
                if (mode === 'breadboard') {
                  setActiveBBProjectId(id);
                  setBbProjectName('Untitled Breadboard Circuit');
                  setBbComponents([]);
                  setBbWires([]);
                  setBbPowerOn(true);
                  setBbKit('standard');
                  setActiveBBExperimentId(undefined);
                  navigate('breadboard');
                } else {
                  setActiveSchProjectId(id);
                  setSchProjectName('Untitled Logic Schematic');
                  setSchNodes([]);
                  setSchWires([]);
                  navigate('simulator');
                }
              }}
            />
          )}
          {section === 'settings' && (
            <SettingsView settings={settings} onUpdateSettings={setSettings} />
          )}
        </main>
      </div>
    </div>
  );
}
