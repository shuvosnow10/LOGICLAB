import {
  BreadboardComponent,
  BreadboardWire,
  ChallengeProgress,
  KitType,
  LabNotebookEntry,
  SavedProject,
  SchematicNode,
  SchematicWire,
  TrainerPanelState,
} from '../types/electronics';
import { createDefaultTrainerState } from './breadboardEngine';
import { getHoleBoardId } from './sceneModules';

export const SAVE_FORMAT_VERSION = 2;

const PROJECTS_KEY = 'logiclab_projects_v1';
const NOTEBOOK_KEY = 'logiclab_notebook_v1';
const CHALLENGES_KEY = 'logiclab_challenges_v1';
const SETTINGS_KEY = 'logiclab_settings_v1';

export interface BreadboardPreset {
  id: string;
  name: string;
  description: string;
  kit?: KitType;
  components: BreadboardComponent[];
  wires: BreadboardWire[];
  trainerState?: TrainerPanelState;
}

export function inferProjectKit(
  proj: Pick<SavedProject, 'kit' | 'components' | 'wires'>
): KitType {
  if (proj.kit === 'extended' || proj.kit === 'standard') {
    return proj.kit;
  }
  const hasExpansionComp = (proj.components ?? []).some(
    (c) => (c.boardId ?? 'core') !== 'core'
  );
  const hasExpansionWire = (proj.wires ?? []).some(
    (w) => getHoleBoardId(w.from) !== 'core' || getHoleBoardId(w.to) !== 'core'
  );
  return hasExpansionComp || hasExpansionWire ? 'extended' : 'standard';
}

export function migrateSavedProject(raw: SavedProject): SavedProject {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid project record.');
  }
  const components = Array.isArray(raw.components) ? raw.components : [];
  const wires = Array.isArray(raw.wires) ? raw.wires : [];
  const kit = inferProjectKit({ kit: raw.kit, components, wires });
  return {
    ...raw,
    version: SAVE_FORMAT_VERSION,
    kit,
    components,
    wires,
    powerOn: raw.powerOn ?? true,
  };
}

const switchesWith = (vals: Record<number, '0' | '1'>): ('0' | '1')[] =>
  Array.from({ length: 16 }, (_, i) => vals[i] ?? '0');

export const BREADBOARD_PRESETS: BreadboardPreset[] = [
  {
    id: 'preset-7408-and',
    name: '74LS08 AND Gate Verification',
    description:
      '74LS08 Quad AND IC powered from +5V/GND posts with panel switches S0, S1 wired to Gate 1 (Pins 1, 2) and output Pin 3 wired to indicator LED L0.',
    components: [
      { id: 'ic-7408', kind: 'IC', icId: '7408', label: 'U1: 74LS08', col: 20, row: 'E' },
    ],
    wires: [
      { id: 'w-vcc', from: 'P:VCC_POST', to: 'T:20:A', color: '#EF4444', label: '+5V VCC' },
      { id: 'w-gnd', from: 'P:GND_POST', to: 'T:26:J', color: '#334155', label: 'GND' },
      { id: 'w-a', from: 'P:SW_0', to: 'T:20:H', color: '#00D9FF', label: 'S0 -> 1A' },
      { id: 'w-b', from: 'P:SW_1', to: 'T:21:I', color: '#7C5CFF', label: 'S1 -> 1B' },
      { id: 'w-y', from: 'T:22:G', to: 'P:LED_0', color: '#00E5A0', label: '1Y -> L0' },
    ],
    trainerState: {
      ...createDefaultTrainerState(),
      switches: switchesWith({ 0: '1', 1: '1' }),
    },
  },
  {
    id: 'preset-half-adder',
    name: 'Half Adder (74LS86 + 74LS08)',
    description:
      'Complete Half Adder built from 74LS86 XOR (Sum = S0⊕S1 -> L0) and 74LS08 AND (Carry = S0·S1 -> L1).',
    components: [
      { id: 'ic-xor', kind: 'IC', icId: '7486', label: 'U1: 74LS86', col: 16, row: 'E' },
      { id: 'ic-and', kind: 'IC', icId: '7408', label: 'U2: 74LS08', col: 30, row: 'E' },
    ],
    wires: [
      { id: 'w1', from: 'P:VCC_POST', to: 'T:16:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'w2', from: 'P:GND_POST', to: 'T:22:J', color: '#334155', label: 'U1 GND' },
      { id: 'w3', from: 'P:HIGH_SOCK', to: 'T:30:A', color: '#EF4444', label: 'U2 VCC' },
      { id: 'w4', from: 'P:LOW_SOCK', to: 'T:36:J', color: '#334155', label: 'U2 GND' },
      { id: 'w5', from: 'P:SW_0', to: 'T:16:H', color: '#00D9FF', label: 'Bit A -> U1' },
      { id: 'w6', from: 'T:16:I', to: 'T:30:I', color: '#00D9FF', label: 'Bit A -> U2' },
      { id: 'w7', from: 'P:SW_1', to: 'T:17:H', color: '#7C5CFF', label: 'Bit B -> U1' },
      { id: 'w8', from: 'T:17:J', to: 'T:31:J', color: '#7C5CFF', label: 'Bit B -> U2' },
      { id: 'w9', from: 'T:18:G', to: 'P:LED_0', color: '#00E5A0', label: 'SUM -> L0' },
      { id: 'w10', from: 'T:32:G', to: 'P:LED_1', color: '#3B82F6', label: 'CARRY -> L1' },
    ],
    trainerState: {
      ...createDefaultTrainerState(),
      switches: switchesWith({ 0: '1', 1: '1' }),
    },
  },
  {
    id: 'preset-7490-counter',
    name: '74LS90 BCD Decade Counter',
    description:
      '74LS90 Decade Counter driven by the Trainer Clock output (Pin 14) with BCD outputs wired to L0–L3 and the 7-Segment BCD display.',
    components: [
      { id: 'ic-90', kind: 'IC', icId: '7490', label: 'U1: 74LS90', col: 20, row: 'E' },
    ],
    wires: [
      // 7490 VCC = Pin 5 (col 24, row F), GND = Pin 10 (col 24, row E)
      { id: 'w-vcc', from: 'P:VCC_POST', to: 'T:24:J', color: '#EF4444', label: 'Pin 5 +5V' },
      { id: 'w-gnd', from: 'P:GND_POST', to: 'T:24:A', color: '#334155', label: 'Pin 10 GND' },
      // Reset inputs R0(1)=21:F, R0(2)=22:F, R9(1)=25:F, R9(2)=26:F -> LOW rail / LOW socket
      { id: 'w-r01', from: 'T:21:J', to: 'R:BOT_NEG:17', color: '#334155' },
      { id: 'w-r02', from: 'T:22:J', to: 'R:BOT_NEG:18', color: '#334155' },
      { id: 'w-r91', from: 'T:25:J', to: 'R:BOT_NEG:20', color: '#334155' },
      { id: 'w-r92', from: 'T:26:J', to: 'R:BOT_NEG:21', color: '#334155' },
      // Trainer Clock -> CKA Pin 14 (20:E)
      { id: 'w-clk', from: 'P:CLK_OUT', to: 'T:20:C', color: '#3B82F6', label: 'CLK -> CKA' },
      // QA Pin 12 (22:E) -> CKB Pin 1 (20:F)
      { id: 'w-cas1', from: 'T:22:B', to: 'T:18:B', color: '#7C5CFF' },
      { id: 'w-cas2', from: 'T:18:G', to: 'T:20:G', color: '#7C5CFF' },
      // Outputs QA(22:E), QB(25:E), QC(26:E), QD(23:E) -> L0..L3 + 7-Seg BCD A..D
      { id: 'w-qa', from: 'T:22:D', to: 'P:LED_0', color: '#00E5A0', label: 'QA -> L0' },
      { id: 'w-qb', from: 'T:25:D', to: 'P:LED_1', color: '#00E5A0', label: 'QB -> L1' },
      { id: 'w-qc', from: 'T:26:D', to: 'P:LED_2', color: '#00E5A0', label: 'QC -> L2' },
      { id: 'w-qd', from: 'T:23:D', to: 'P:LED_3', color: '#00D9FF', label: 'QD -> L3' },
      { id: 'w-sa', from: 'P:LED_0', to: 'P:SEG_A', color: '#00E5A0' },
      { id: 'w-sb', from: 'P:LED_1', to: 'P:SEG_B', color: '#00E5A0' },
      { id: 'w-sc', from: 'P:LED_2', to: 'P:SEG_C', color: '#00E5A0' },
      { id: 'w-sd', from: 'P:LED_3', to: 'P:SEG_D', color: '#00D9FF' },
    ],
    trainerState: {
      ...createDefaultTrainerState(),
      clockRunning: true,
      clockHz: 2,
    },
  },
];

export interface SchematicPreset {
  id: string;
  name: string;
  description: string;
  nodes: SchematicNode[];
  wires: SchematicWire[];
}

export const SCHEMATIC_PRESETS: SchematicPreset[] = [
  {
    id: 'sch-full-adder',
    name: '1-Bit Full Adder',
    description: '2 XOR gates, 2 AND gates, and 1 OR gate computing Sum and Carry-Out.',
    nodes: [
      { id: 'inA', kind: 'INPUT_SWITCH', label: 'A', x: 60, y: 70, state: '1' },
      { id: 'inB', kind: 'INPUT_SWITCH', label: 'B', x: 60, y: 170, state: '1' },
      { id: 'inC', kind: 'INPUT_SWITCH', label: 'Cin', x: 60, y: 270, state: '0' },
      { id: 'xor1', kind: 'GATE_XOR', label: 'XOR1', x: 250, y: 90 },
      { id: 'xor2', kind: 'GATE_XOR', label: 'XOR2', x: 460, y: 120 },
      { id: 'and1', kind: 'GATE_AND', label: 'AND1', x: 250, y: 210 },
      { id: 'and2', kind: 'GATE_AND', label: 'AND2', x: 460, y: 240 },
      { id: 'or1', kind: 'GATE_OR', label: 'OR1', x: 660, y: 225 },
      { id: 'ledSum', kind: 'OUTPUT_LED', label: 'SUM', x: 830, y: 120 },
      { id: 'ledCout', kind: 'OUTPUT_LED', label: 'COUT', x: 830, y: 225 },
    ],
    wires: [
      { id: 'w1', fromNodeId: 'inA', fromPort: 'out', toNodeId: 'xor1', toPort: 'in0' },
      { id: 'w2', fromNodeId: 'inB', fromPort: 'out', toNodeId: 'xor1', toPort: 'in1' },
      { id: 'w3', fromNodeId: 'xor1', fromPort: 'out', toNodeId: 'xor2', toPort: 'in0' },
      { id: 'w4', fromNodeId: 'inC', fromPort: 'out', toNodeId: 'xor2', toPort: 'in1' },
      { id: 'w5', fromNodeId: 'xor2', fromPort: 'out', toNodeId: 'ledSum', toPort: 'in0' },
      { id: 'w6', fromNodeId: 'inA', fromPort: 'out', toNodeId: 'and1', toPort: 'in0' },
      { id: 'w7', fromNodeId: 'inB', fromPort: 'out', toNodeId: 'and1', toPort: 'in1' },
      { id: 'w8', fromNodeId: 'xor1', fromPort: 'out', toNodeId: 'and2', toPort: 'in0' },
      { id: 'w9', fromNodeId: 'inC', fromPort: 'out', toNodeId: 'and2', toPort: 'in1' },
      { id: 'w10', fromNodeId: 'and2', fromPort: 'out', toNodeId: 'or1', toPort: 'in0' },
      { id: 'w11', fromNodeId: 'and1', fromPort: 'out', toNodeId: 'or1', toPort: 'in1' },
      { id: 'w12', fromNodeId: 'or1', fromPort: 'out', toNodeId: 'ledCout', toPort: 'in0' },
    ],
  },
  {
    id: 'sch-2bit-counter',
    name: '2-Bit Synchronous T-Counter',
    description: 'Two Toggle (T) flip-flops driven by a 1Hz clock with a 7-segment display readout.',
    nodes: [
      { id: 'clk', kind: 'CLOCK_SOURCE', label: 'CLK 1Hz', x: 60, y: 160, state: '0' },
      { id: 'vcc', kind: 'CONST_HIGH', label: 'HIGH (1)', x: 60, y: 70 },
      { id: 'ff0', kind: 'FF_T', label: 'FF0 (LSB)', x: 260, y: 110, qState: '0', prevClk: '0' },
      { id: 'ff1', kind: 'FF_T', label: 'FF1 (MSB)', x: 500, y: 140, qState: '0', prevClk: '0' },
      { id: 'low', kind: 'CONST_LOW', label: 'LOW (0)', x: 500, y: 270 },
      { id: 'seg', kind: 'SEVEN_SEGMENT', label: 'COUNT', x: 760, y: 120 },
    ],
    wires: [
      { id: 'w1', fromNodeId: 'vcc', fromPort: 'out', toNodeId: 'ff0', toPort: 't' },
      { id: 'w2', fromNodeId: 'clk', fromPort: 'out', toNodeId: 'ff0', toPort: 'clk' },
      { id: 'w3', fromNodeId: 'ff0', fromPort: 'q', toNodeId: 'ff1', toPort: 't' },
      { id: 'w4', fromNodeId: 'clk', fromPort: 'out', toNodeId: 'ff1', toPort: 'clk' },
      { id: 'w5', fromNodeId: 'ff0', fromPort: 'q', toNodeId: 'seg', toPort: 'b0' },
      { id: 'w6', fromNodeId: 'ff1', fromPort: 'q', toNodeId: 'seg', toPort: 'b1' },
      { id: 'w7', fromNodeId: 'low', fromPort: 'out', toNodeId: 'seg', toPort: 'b2' },
      { id: 'w8', fromNodeId: 'low', fromPort: 'out', toNodeId: 'seg', toPort: 'b3' },
    ],
  },
];

export function loadProjects(): SavedProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((raw) => {
          const p = raw as SavedProject;
          if (
            p.version !== undefined ||
            p.kit !== undefined ||
            inferProjectKit(p) === 'extended'
          ) {
            return migrateSavedProject(p);
          }
          return p;
        });
      }
    }
  } catch {
    // ignore storage errors
  }
  const now = new Date().toISOString();
  const initial: SavedProject[] = [
    {
      id: 'proj-default-1',
      version: SAVE_FORMAT_VERSION,
      kit: 'standard',
      name: 'Lab 01: 74LS08 AND Gate Verification',
      description: 'Starter trainer circuit verifying TTL 74LS08 AND gate operation.',
      mode: 'breadboard',
      createdAt: now,
      updatedAt: now,
      components: BREADBOARD_PRESETS[0].components,
      wires: BREADBOARD_PRESETS[0].wires,
      powerOn: true,
      trainerState: BREADBOARD_PRESETS[0].trainerState,
    },
    {
      id: 'proj-default-2',
      version: SAVE_FORMAT_VERSION,
      kit: 'standard',
      name: 'Lab 02: 1-Bit Full Adder Schematic',
      description: 'Combinational full adder schematic using XOR, AND, and OR gates.',
      mode: 'schematic',
      createdAt: now,
      updatedAt: now,
      components: [],
      wires: [],
      powerOn: true,
      schematicData: {
        nodes: SCHEMATIC_PRESETS[0].nodes,
        wires: SCHEMATIC_PRESETS[0].wires,
      },
    },
  ];
  saveProjects(initial);
  return initial;
}

export function saveProjects(projects: SavedProject[]) {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // ignore quota errors
  }
}

export function loadNotebook(): Record<string, LabNotebookEntry> {
  try {
    const raw = localStorage.getItem(NOTEBOOK_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

export function saveNotebook(entries: Record<string, LabNotebookEntry>) {
  try {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(entries));
  } catch {
    // ignore
  }
}

export function loadChallengeProgress(): ChallengeProgress {
  try {
    const raw = localStorage.getItem(CHALLENGES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { completedIds: [], scores: {}, attempts: {} };
}

export function saveChallengeProgress(progress: ChallengeProgress) {
  try {
    localStorage.setItem(CHALLENGES_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

const EXP_PROGRESS_KEY = 'logiclab_experiment_progress_v1';
const CUSTOM_WIRE_COLORS_KEY = 'logiclab_custom_wire_colors_v1';

export function loadExperimentProgress(): Record<string, import('../types/electronics').ExperimentAttemptStats> {
  try {
    const raw = localStorage.getItem(EXP_PROGRESS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

export function saveExperimentProgress(
  progress: Record<string, import('../types/electronics').ExperimentAttemptStats>
) {
  try {
    localStorage.setItem(EXP_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

export function loadCustomWireColors(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_WIRE_COLORS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is string => typeof x === 'string').slice(0, 5);
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveCustomWireColors(colors: string[]) {
  try {
    localStorage.setItem(CUSTOM_WIRE_COLORS_KEY, JSON.stringify(colors.slice(0, 5)));
  } catch {
    // ignore
  }
}

export interface LabSettings {
  theme: 'dark' | 'light';
  strictPowerValidation: boolean;
  showNodeVoltages: boolean;
  defaultClockHz: number;
  defaultWireColor: '#00D9FF' | '#EF4444' | '#334155' | '#00E5A0' | '#3B82F6';
}

export function loadSettings(): LabSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {
    theme: 'dark',
    strictPowerValidation: true,
    showNodeVoltages: true,
    defaultClockHz: 1,
    defaultWireColor: '#00D9FF',
  };
}

export function saveSettings(settings: LabSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
