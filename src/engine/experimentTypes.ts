import { ExperimentTier, LogicState, PanelTerminalId } from '../types/electronics';

export type ExperimentDomain = 'combinational' | 'sequential';
export type ExperimentVariantMode = 'gates' | 'ic';

export interface ExperimentPort {
  /** Trainer terminal ID driving or observing this port (e.g., P:SW_0, P:CLK_OUT, P:LED_0) */
  terminalId: PanelTerminalId;
  /** Short signal symbol (e.g. "A", "Cin", "Sum", "Q0", "CLK") */
  symbol: string;
  /** Human-readable role */
  description: string;
}

export interface TruthTableSpec {
  headers: string[];
  rows: string[][];
}

export interface StateTransitionNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface StateTransitionEdge {
  from: string;
  to: string;
  label: string;
}

export interface StateDiagramSpec {
  width: number;
  height: number;
  nodes: StateTransitionNode[];
  edges: StateTransitionEdge[];
  note?: string;
}

export interface SchematicGateSymbol {
  id: string;
  kind: 'AND' | 'OR' | 'NOT' | 'NAND' | 'NOR' | 'XOR' | 'XNOR' | 'FF' | 'IC_BOX';
  label: string;
  x: number;
  y: number;
  inputs: string[];
  outputs: string[];
}

export interface GateDiagramSpec {
  title: string;
  width: number;
  height: number;
  gates: SchematicGateSymbol[];
  connections: { from: string; to: string; label?: string }[];
  caption: string;
}

export interface SequentialTestStep {
  label: string;
  /** Switch values to apply before simulating (by switch index 0..15) */
  switches?: Record<number, '0' | '1'>;
  /** Clock edges/levels to drive during this step */
  clockEdge?: 'rising' | 'falling' | 'pulse_high_low' | 'pulse_low_high';
  /** Direct static clock level if no edge */
  clockLevel?: '0' | '1';
  /** Expected output states by terminalId (e.g. P:LED_0 -> '1') */
  expectedOutputs: Record<string, LogicState>;
}

export interface LabExperiment {
  id: string;
  groupId: string;
  groupTitle: string;
  variant: ExperimentVariantMode; // 'gates' = (A) Basic Gates, 'ic' = (B) Dedicated IC
  variantLabel: string;
  domain: ExperimentDomain;
  tier: ExperimentTier;
  buildable: boolean;
  unbuildableReason?: string;
  requiredICs: string[]; // IC IDs from gateCatalog (e.g. ['7486', '7408'])
  icRequirementMode?: 'all' | 'any_listed';
  objective: string;
  equations: string[];
  inputs: ExperimentPort[];
  outputs: ExperimentPort[];
  clockTerminal?: PanelTerminalId;
  constantTies?: string[]; // e.g. ["Tie /G (Pin 15) to GND (0V)"]
  truthTable: TruthTableSpec;
  gateDiagram: GateDiagramSpec;
  stateDiagram?: StateDiagramSpec;
  /** Combinational oracle: given input bit vector (matching `inputs` order, 0/1), return expected output vector (matching `outputs` order) */
  combinationalOracle?: (inputBits: ('0' | '1')[]) => LogicState[];
  /** Sequential multi-step oracle */
  sequentialSteps?: SequentialTestStep[];
  /** Default waveform channels for 1-click tracing on sequential experiments */
  waveformSeedTerminals?: { terminalId: PanelTerminalId; label: string }[];
  /** 3 progressive hints (generic -> pin roles -> specific debugging; NEVER full wire list) */
  hints: [string, string, string];
  maxScore: number;
}

export interface LabExperimentGroup {
  groupId: string;
  title: string;
  domain: ExperimentDomain;
  tier: ExperimentTier;
  summary: string;
  variants: {
    gates?: LabExperiment;
    ic?: LabExperiment;
  };
}

export interface ExperimentChecklistItem {
  id: string;
  label: string;
  done: boolean;
  detail: string;
}

export interface ExperimentCheckResult {
  passed: boolean;
  passedCases: number;
  totalCases: number;
  failures: string[];
  diagnostics: string[];
  scoreEarned: number;
  summary: string;
}
