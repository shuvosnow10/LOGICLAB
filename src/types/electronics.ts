export type LogicState = '0' | '1' | 'Z' | 'X';

export type GateType =
  | 'AND'
  | 'OR'
  | 'NOT'
  | 'NAND'
  | 'NOR'
  | 'XOR'
  | 'XNOR'
  | 'BUFFER'
  | 'TRISTATE';

export type NavSection =
  | 'landing'
  | 'dashboard'
  | 'gates'
  | 'simulator'
  | 'breadboard'
  | 'trainer'
  | 'ic-library'
  | 'logic-design'
  | 'combinational'
  | 'sequential'
  | 'computer-arch'
  | 'practical-lab'
  | 'challenges'
  | 'truth-table'
  | 'projects'
  | 'settings';

export type PinDirection =
  | 'INPUT'
  | 'OUTPUT'
  | 'BIDIR'
  | 'ANALOG'
  | 'VCC'
  | 'GND'
  | 'CLOCK'
  | 'NC';

export interface ICPin {
  number: number;
  name: string;
  direction: PinDirection;
  description: string;
  activeLow?: boolean;
}

export type ICFamily =
  | 'TTL (74LS)'
  | 'CMOS (CD4000)'
  | 'CMOS (SRAM)'
  | 'CMOS (EEPROM)'
  | 'Timer / Analog';

export type BoardId = 'core' | 'bb2' | 'bb3';

export type KitType = 'standard' | 'extended';

export type BodyWidth = 'narrow' | 'wide';

export type DIPPinCount = 8 | 14 | 16 | 20 | 24 | 28 | 40;

export interface ICDefinition {
  id: string;
  number: string;
  displayName?: string;
  aliases?: string[];
  name: string;
  family: ICFamily;
  category:
    | 'Basic Gates'
    | 'Combinational MSI'
    | 'Flip-Flops'
    | 'Counters'
    | 'Arithmetic'
    | 'Registers'
    | 'Shift Registers'
    | 'Bus Buffers'
    | 'Memory'
    | 'Clock Generation';
  pinCount: DIPPinCount;
  bodyWidth?: BodyWidth;
  description: string;
  datasheetSummary: string;
  supplyVoltage: string;
  propagationDelay: string;
  pins: ICPin[];
  functionTable: {
    headers: string[];
    rows: string[][];
  };
  functionTableNote?: string;
  practicalExample: string;
}

export type BreadboardRow = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';

export type RailId = 'TOP_POS' | 'TOP_NEG' | 'BOT_POS' | 'BOT_NEG';

export type PanelTerminalId =
  | 'P:VCC_POST'
  | 'P:GND_POST'
  | 'P:HIGH_SOCK'
  | 'P:LOW_SOCK'
  | 'P:CLK_OUT'
  | 'P:PULSE_A_Q'
  | 'P:PULSE_A_QB'
  | 'P:PULSE_B_Q'
  | 'P:PULSE_B_QB'
  | `P:SW_${number}`
  | `P:LED_${number}`
  | 'P:SEG_A'
  | 'P:SEG_B'
  | 'P:SEG_C'
  | 'P:SEG_D'
  | 'P:SEG_DP';

export type PowerStripPolarity = 'VCC' | 'GND';

export type HoleId =
  | `T:${number}:${BreadboardRow}` // core breadboard e.g. T:14:E
  | `R:${RailId}:${number}` // core breadboard rail e.g. R:TOP_POS:1..50
  | PanelTerminalId
  | `BB2-T:${number}:${BreadboardRow}`
  | `BB2-R:${RailId}:${number}`
  | `BB2-PWR:${PowerStripPolarity}:${number}`
  | `BB3-T:${number}:${BreadboardRow}`
  | `BB3-R:${RailId}:${number}`
  | `BB3-PWR:${PowerStripPolarity}:${number}`;

export type ClockMode = 'RUN' | 'HIGH' | 'LOW';

export interface TrainerPanelState {
  switches: ('0' | '1')[]; // 16 toggle switches S0..S15 ('1' = UP/+5V, '0' = DOWN/GND)
  clockState: '0' | '1';
  clockMode?: ClockMode; // 'RUN' | 'HIGH' | 'LOW' (defaults to 'RUN' when omitted)
  clockHz: number; // 1..1000 Hz
  clockRunning: boolean;
  pulseA: '0' | '1';
  pulseB: '0' | '1';
  ne555Phase?: '0' | '1';
}

export type BreadboardComponentKind =
  | 'IC'
  | 'SWITCH'
  | 'SPST_SWITCH'
  | 'SPDT_SWITCH'
  | 'DIP_SWITCH'
  | 'PUSHBUTTON'
  | 'CLOCK'
  | 'LED_RED'
  | 'LED_GREEN'
  | 'LED_BLUE'
  | 'LED_YELLOW'
  | 'LED_CYAN'
  | 'SEVEN_SEG'
  | 'VCC_SUPPLY'
  | 'GND_SUPPLY'
  | 'RESISTOR_330'
  | 'CAPACITOR_100N'
  | 'LOGIC_PROBE';

export interface BreadboardComponent {
  id: string;
  kind: BreadboardComponentKind;
  label: string;
  icId?: string; // e.g., '7408'
  /** Target board module (defaults to 'core' when omitted) */
  boardId?: BoardId;
  /** Column (1..63) for leftmost pin or placement hole */
  col: number;
  /** Row for single/two-pin parts, or 'E' for straddling DIP ICs */
  row: BreadboardRow | RailId;
  /** Second hole for 2-pin parts (e.g., resistor, LED, capacitor) */
  col2?: number;
  row2?: BreadboardRow | RailId;
  /** Rotation in degrees (0, 90, 180, 270) */
  rotation?: number;
  /** Interactive state for switches, clocks */
  state?: '0' | '1';
  /** 4-channel or 8-channel DIP switch state */
  dipStates?: ('0' | '1')[];
  frequencyHz?: number;
  /** Internal sequential state (flip-flops, counters) */
  internalState?: Record<string, number | string>;
}

export type WireColor = string;

export interface BreadboardWire {
  id: string;
  from: HoleId;
  to: HoleId;
  color: WireColor;
  label?: string;
  routing?: 'orthogonal' | 'curved';
}

export interface SimulationDiagnostic {
  id: string;
  severity: 'error' | 'warning' | 'info';
  componentId?: string;
  title: string;
  message: string;
}

export interface WaveformChannel {
  id: string; // HoleId (including PanelTerminalId) or Net label
  label: string;
  holeId: HoleId;
  netName: string;
}

export interface WaveformSample {
  time: number;
  holeStates: Record<string, LogicState>;
  netStates: Record<string, LogicState>;
}

export interface BreadboardSimMemory {
  time: number;
  /** Last output logic state of every IC unit pin (`${compId}:${pinNumber}`) */
  unitOutputs: Record<string, LogicState>;
  /** Last evaluated input pin levels per unit (`${unitId}:${pinNumber}`) for edge detection */
  lastUnitInputs: Record<string, LogicState>;
  /** Sequential unit internal memory (`${unitId}`) */
  unitInternals: Record<string, Record<string, number | string>>;
  /** Last settled net states keyed by net label ("Net N") */
  netStates: Record<string, LogicState>;
  /** Tracks which IC units were powered on the previous call */
  poweredUnits: Record<string, boolean>;
  /** Non-volatile storage (28C16 / 28C64 EEPROM) preserved across power off/on */
  nonVolatileMemory?: Record<string, Record<string, number | string>>;
  /** Signature string to detect whether simulation memory changed */
  signature: string;
}

export interface BreadboardSimulationResult {
  /** Logic state of every electrical hole / panel terminal */
  holeStates: Record<string, LogicState>;
  /** Union-Find net label (e.g. "Net 7") for every hole / terminal */
  holeNets: Record<string, string>;
  /** All holes / terminals belonging to each net label */
  netHoles: Record<string, HoleId[]>;
  /** Resolved logic state keyed by net label ("Net 7") */
  netStates: Record<string, LogicState>;
  /** Component pin states keyed by `${componentId}:${pinNumber}` */
  pinStates: Record<string, LogicState>;
  /** Output values for LEDs, 7-seg, probes */
  componentOutputs: Record<
    string,
    {
      active: boolean;
      state: LogicState;
      hasSeriesResistor?: boolean;
      reason?: string;
      segments?: Record<string, boolean>;
      value?: string;
    }
  >;
  /** Trainer Panel outputs (L0..L15 + BCD 7-Segment) */
  trainerOutputs: {
    leds: {
      index: number;
      terminalId: PanelTerminalId;
      state: LogicState;
      lit: boolean;
      unknown: boolean;
    }[];
    sevenSeg: {
      blank: boolean;
      value: string | null;
      segments: Record<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g', boolean>;
      dp: boolean;
      inputs: {
        a: LogicState;
        b: LogicState;
        c: LogicState;
        d: LogicState;
        dp: LogicState;
      };
    };
    voltageText: string;
  };
  diagnostics: SimulationDiagnostic[];
  poweredICs: Record<string, { hasVcc: boolean; hasGnd: boolean }>;
  shortCircuitDetected: boolean;
  unstableOscillation: boolean;
  oscillatingNets: string[];
  raceDetected: boolean;
  deltaCyclesUsed: number;
  simTime: number;
  nextMemory: BreadboardSimMemory;
  updatedInternalStates: Record<string, Record<string, number | string>>;
}

export interface SavedProject {
  id: string;
  version?: number;
  kit?: KitType;
  name: string;
  description: string;
  mode: 'breadboard' | 'schematic';
  createdAt: string;
  updatedAt: string;
  components: BreadboardComponent[];
  wires: BreadboardWire[];
  powerOn: boolean;
  trainerState?: TrainerPanelState;
  schematicData?: {
    nodes: SchematicNode[];
    wires: SchematicWire[];
  };
}

export type SchematicNodeKind =
  | 'INPUT_SWITCH'
  | 'CLOCK_SOURCE'
  | 'CONST_HIGH'
  | 'CONST_LOW'
  | 'GATE_AND'
  | 'GATE_OR'
  | 'GATE_NOT'
  | 'GATE_NAND'
  | 'GATE_NOR'
  | 'GATE_XOR'
  | 'GATE_XNOR'
  | 'GATE_BUFFER'
  | 'GATE_TRISTATE'
  | 'FF_D'
  | 'FF_JK'
  | 'FF_SR'
  | 'FF_T'
  | 'OUTPUT_LED'
  | 'LOGIC_PROBE'
  | 'SEVEN_SEGMENT';

export interface SchematicNode {
  id: string;
  kind: SchematicNodeKind;
  label: string;
  x: number;
  y: number;
  state?: '0' | '1';
  qState?: '0' | '1';
  prevClk?: '0' | '1';
}

export interface SchematicWire {
  id: string;
  fromNodeId: string;
  fromPort: string;
  toNodeId: string;
  toPort: string;
}

export type ExperimentTier = 'Beginner' | 'Intermediate' | 'Advanced';

export interface ExperimentCheckResultSummary {
  passed: boolean;
  passedCases: number;
  totalCases: number;
  checkedAt: string;
  diagnostics: string[];
  summary: string;
}

export interface WaveformSnapshotSummary {
  capturedAt: string;
  channelLabels: string[];
  sampleCount: number;
  previewLines: { label: string; states: LogicState[] }[];
}

export interface ExperimentAttemptStats {
  experimentId: string;
  attempts: number;
  hintsUsed: number;
  completed: boolean;
  score: number;
  lastCheckResult?: ExperimentCheckResultSummary;
}

export interface LabNotebookEntry {
  experimentId: string;
  completed: boolean;
  observations: string;
  recordedTable: Record<string, string>;
  conclusion: string;
  updatedAt: string;
  lastCheckResult?: ExperimentCheckResultSummary;
  waveformSnapshot?: WaveformSnapshotSummary;
}

export interface ChallengeProgress {
  completedIds: string[];
  scores: Record<string, number>;
  attempts: Record<string, number>;
}
