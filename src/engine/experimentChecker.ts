import {
  BoardId,
  BreadboardComponent,
  BreadboardSimMemory,
  BreadboardSimulationResult,
  BreadboardWire,
  HoleId,
  KitType,
  LogicState,
  PanelTerminalId,
  TrainerPanelState,
} from '../types/electronics';
import {
  BREADBOARD_COLS,
  createDefaultTrainerState,
  formatComponentDisplayName,
  getHoleStripKey,
  simulateBreadboard,
} from './breadboardEngine';
import { getSceneModules } from './sceneModules';
import { COMBINATIONAL_EXPERIMENTS } from './experimentCombinationalData';
import { SEQUENTIAL_EXPERIMENTS } from './experimentSequentialData';
import {
  ExperimentCheckResult,
  ExperimentChecklistItem,
  LabExperiment,
  LabExperimentGroup,
} from './experimentTypes';
import { getICById } from './icLibraryData';

export const EXPERIMENT_LIBRARY: LabExperiment[] = [
  ...COMBINATIONAL_EXPERIMENTS,
  ...SEQUENTIAL_EXPERIMENTS,
];

export const EXPERIMENT_GROUPS: LabExperimentGroup[] = (() => {
  const order: string[] = [];
  const map = new Map<string, LabExperimentGroup>();

  for (const exp of EXPERIMENT_LIBRARY) {
    let group = map.get(exp.groupId);
    if (!group) {
      order.push(exp.groupId);
      group = {
        groupId: exp.groupId,
        title: exp.groupTitle,
        domain: exp.domain,
        tier: exp.tier,
        summary: exp.objective,
        variants: {},
      };
      map.set(exp.groupId, group);
    }
    if (exp.variant === 'gates') group.variants.gates = exp;
    else group.variants.ic = exp;
  }

  return order.map((id) => map.get(id)!);
})();

export function getExperimentById(id: string): LabExperiment | undefined {
  return EXPERIMENT_LIBRARY.find((e) => e.id === id);
}

/**
 * Explicit IC multiplicity per experiment where 2 packages of an IC type are needed.
 */
const MULTI_IC_COUNTS: Record<string, Record<string, number>> = {
  'comb-mux4-gates': { '7408': 2 },
  'comb-demux4-gates': { '7408': 2 },
  'seq-d-ff-gates': { '7400': 2 },
  'seq-async-counter-gates': { '74112': 2 },
  'seq-sync-counter': { '74112': 2 },
  'seq-down-counter': { '74112': 2 },
  'seq-shift-siso': { '7474': 2 },
  'seq-johnson-gates': { '7474': 2 },
};

export function getRequiredICCounts(exp: LabExperiment): { icId: string; count: number }[] {
  const counts = MULTI_IC_COUNTS[exp.id] ?? {};
  return exp.requiredICs.map((icId) => ({
    icId,
    count: counts[icId] ?? 1,
  }));
}

/**
 * Places ONLY missing required ICs onto free breadboard columns without ever adding wires.
 */
export function placeExperimentRequiredICs(
  exp: LabExperiment,
  existingComponents: BreadboardComponent[],
  kit: KitType = 'standard'
): { nextComponents: BreadboardComponent[]; addedCount: number } {
  if (exp.requiredICs.length === 0) {
    return { nextComponents: existingComponents, addedCount: 0 };
  }

  const next = [...existingComponents];
  const reqs = getRequiredICCounts(exp);

  const candidateBoards: BoardId[] = getSceneModules(kit).map((m) => m.id);
  const occupiedByBoard = new Map<BoardId, Set<number>>();
  for (const bId of candidateBoards) occupiedByBoard.set(bId, new Set<number>());

  for (const c of next) {
    if (c.kind !== 'IC') continue;
    const bId: BoardId = c.boardId ?? 'core';
    if (!occupiedByBoard.has(bId)) occupiedByBoard.set(bId, new Set<number>());
    const set = occupiedByBoard.get(bId)!;
    const def = getICById(c.icId);
    const half = def ? def.pinCount / 2 : 7;
    for (let col = c.col; col < c.col + half; col++) {
      set.add(col);
    }
  }

  const findFreeStartCol = (
    half: number
  ): { boardId: BoardId; col: number } | null => {
    const preferredStarts: number[] = [];
    for (let c = 6; c <= BREADBOARD_COLS - half + 1; c++) preferredStarts.push(c);
    for (let c = 1; c < 6; c++) preferredStarts.push(c);

    for (const bId of candidateBoards) {
      const occupiedCols = occupiedByBoard.get(bId)!;
      for (const pad of [2, 1, 0]) {
        for (const startCol of preferredStarts) {
          let free = true;
          for (let cc = startCol - pad; cc < startCol + half + pad; cc++) {
            if (cc >= 1 && cc <= BREADBOARD_COLS && occupiedCols.has(cc)) {
              free = false;
              break;
            }
          }
          if (free) return { boardId: bId, col: startCol };
        }
      }
    }
    return null;
  };

  let addedCount = 0;
  let uIndex = next.filter((c) => c.kind === 'IC').length + 1;

  for (const { icId, count } of reqs) {
    const have = next.filter((c) => c.kind === 'IC' && c.icId === icId).length;
    const missing = Math.max(0, count - have);
    const icDef = getICById(icId);
    if (!icDef) continue;
    const half = icDef.pinCount / 2;

    for (let k = 0; k < missing; k++) {
      const slot = findFreeStartCol(half);
      if (!slot) break;
      const occupiedCols = occupiedByBoard.get(slot.boardId)!;
      for (let col = slot.col; col < slot.col + half; col++) {
        occupiedCols.add(col);
      }
      next.push({
        id: `exp-ic-${icId}-${Date.now().toString(36)}-${addedCount}`,
        kind: 'IC',
        icId,
        label: `U${uIndex++}: ${icDef.number}`,
        ...(slot.boardId !== 'core' ? { boardId: slot.boardId } : {}),
        col: slot.col,
        row: 'E',
      });
      addedCount++;
    }
  }

  return { nextComponents: next, addedCount };
}

function getPanelWireTargets(wires: BreadboardWire[]): Set<PanelTerminalId> {
  const connected = new Set<PanelTerminalId>();
  for (const w of wires) {
    if (w.from.startsWith('P:')) connected.add(w.from as PanelTerminalId);
    if (w.to.startsWith('P:')) connected.add(w.to as PanelTerminalId);
  }
  return connected;
}

/**
 * Live progress checklist shown in the Experiment Lab panel while wiring.
 */
export function evaluateExperimentChecklist(
  exp: LabExperiment,
  components: BreadboardComponent[],
  wires: BreadboardWire[],
  simResult: BreadboardSimulationResult,
  powerOn: boolean
): ExperimentChecklistItem[] {
  const reqs = getRequiredICCounts(exp);
  const missingICs: string[] = [];
  const placedMatchingICs: BreadboardComponent[] = [];

  for (const { icId, count } of reqs) {
    const matches = components.filter((c) => c.kind === 'IC' && c.icId === icId);
    placedMatchingICs.push(...matches);
    if (matches.length < count) {
      const def = getICById(icId);
      const need = count - matches.length;
      missingICs.push(`${need}× ${def?.number ?? icId}`);
    }
  }

  const allReqICsPlaced = reqs.length === 0 ? true : missingICs.length === 0;
  const unpoweredLabels = placedMatchingICs
    .filter((c) => {
      const pwr = simResult.poweredICs[c.id];
      return !pwr?.hasVcc || !pwr?.hasGnd;
    })
    .map((c) => formatComponentDisplayName(c));

  const connectedPanels = getPanelWireTargets(wires);
  const missingInputs = exp.inputs.filter((inp) => !connectedPanels.has(inp.terminalId));
  const missingOutputs = exp.outputs.filter((out) => !connectedPanels.has(out.terminalId));
  const clockWired = exp.clockTerminal ? connectedPanels.has(exp.clockTerminal) : true;

  const items: ExperimentChecklistItem[] = [
    {
      id: 'power',
      label: 'Trainer DC Power ON',
      done: powerOn,
      detail: powerOn ? '+5.0V Regulated Supply Active' : 'Turn ON the red POWER rocker switch',
    },
    {
      id: 'ics',
      label: 'Required ICs Placed',
      done: allReqICsPlaced,
      detail: allReqICsPlaced
        ? reqs.map((r) => `${r.count}× ${getICById(r.icId)?.number ?? r.icId}`).join(', ') || 'Theory-only'
        : `Missing: ${missingICs.join(', ')}`,
    },
    {
      id: 'vcc_gnd',
      label: 'IC VCC & GND Powered',
      done: placedMatchingICs.length > 0 && unpoweredLabels.length === 0 && powerOn,
      detail:
        placedMatchingICs.length === 0
          ? 'Place ICs first'
          : unpoweredLabels.length === 0
            ? 'All placed ICs have +5V VCC & 0V GND'
            : `Missing VCC/GND on: ${unpoweredLabels.join(', ')}`,
    },
    {
      id: 'inputs',
      label: `Inputs Wired (${exp.inputs.length - missingInputs.length}/${exp.inputs.length})`,
      done: missingInputs.length === 0,
      detail:
        exp.inputs.length === 0
          ? 'No switch inputs required'
          : missingInputs.length === 0
            ? 'All experiment switches wired'
            : `Wire ${missingInputs.map((i) => `${i.terminalId.replace('P:SW_', 'S')} (${i.symbol})`).join(', ')}`,
    },
    {
      id: 'outputs',
      label: `Outputs Wired (${exp.outputs.length - missingOutputs.length}/${exp.outputs.length})`,
      done: missingOutputs.length === 0,
      detail:
        missingOutputs.length === 0
          ? 'All output LEDs wired'
          : `Wire ${missingOutputs.map((o) => `${o.terminalId.replace('P:LED_', 'L')} (${o.symbol})`).join(', ')}`,
    },
  ];

  if (exp.clockTerminal) {
    items.splice(4, 0, {
      id: 'clock',
      label: 'Clock Input Connected',
      done: clockWired,
      detail: clockWired
        ? 'P:CLK_OUT connected to circuit'
        : 'Wire CLK OUT socket to your flip-flop/counter clock pin',
    });
  }

  return items;
}

function getSwitchIndex(terminalId: PanelTerminalId): number | null {
  if (!terminalId.startsWith('P:SW_')) return null;
  const idx = Number(terminalId.slice(5));
  return Number.isInteger(idx) && idx >= 0 && idx < 16 ? idx : null;
}

function holeConnectedViaWire(hole: HoleId, wires: BreadboardWire[]): boolean {
  const key = getHoleStripKey(hole);
  return wires.some((w) => getHoleStripKey(w.from) === key || getHoleStripKey(w.to) === key);
}

/**
 * Exhaustively (combinational) or sequence-step (sequential) verifies the user's wired breadboard circuit.
 */
export function runExperimentCheck(
  exp: LabExperiment,
  components: BreadboardComponent[],
  wires: BreadboardWire[],
  powerOn: boolean,
  railPowerEnabled: boolean,
  trainerState: TrainerPanelState
): ExperimentCheckResult {
  if (!exp.buildable) {
    return {
      passed: false,
      passedCases: 0,
      totalCases: 0,
      failures: [exp.unbuildableReason ?? 'This variant is not buildable on a single breadboard.'],
      diagnostics: [],
      scoreEarned: 0,
      summary: 'CHECK is disabled for this theory-only variant.',
    };
  }

  const diagnostics: string[] = [];

  if (!powerOn) {
    diagnostics.push('Trainer POWER rocker switch is OFF. Turn POWER ON (+5V) before checking.');
  }

  const reqs = getRequiredICCounts(exp);
  for (const { icId, count } of reqs) {
    const have = components.filter((c) => c.kind === 'IC' && c.icId === icId).length;
    if (have < count) {
      const def = getICById(icId);
      diagnostics.push(
        `Missing required IC: need ${count}× ${def?.number ?? icId} (currently placed: ${have}).`
      );
    }
  }

  // Run one baseline pass to detect missing IC power, contention, or unconnected trainer ports
  const baseSim = simulateBreadboard(components, wires, powerOn, railPowerEnabled, trainerState);
  for (const c of components) {
    if (c.kind !== 'IC') continue;
    const pwr = baseSim.poweredICs[c.id];
    if (powerOn && (!pwr?.hasVcc || !pwr?.hasGnd)) {
      const icDef = getICById(c.icId);
      const vccPin = icDef?.pins.find((p) => p.direction === 'VCC')?.number;
      const gndPin = icDef?.pins.find((p) => p.direction === 'GND')?.number;
      const miss: string[] = [];
      if (!pwr?.hasVcc) miss.push(`VCC Pin ${vccPin ?? '?'}`);
      if (!pwr?.hasGnd) miss.push(`GND Pin ${gndPin ?? '?'}`);
      diagnostics.push(`${formatComponentDisplayName(c)} is missing power (${miss.join(' and ')}).`);
    }
  }

  const missingInputs = exp.inputs.filter((inp) => !holeConnectedViaWire(inp.terminalId, wires));
  if (missingInputs.length > 0) {
    diagnostics.push(
      `Unconnected input switch(es): ${missingInputs.map((i) => `${i.terminalId.replace('P:SW_', 'S')} (${i.symbol})`).join(', ')}.`
    );
  }
  if (exp.clockTerminal && !holeConnectedViaWire(exp.clockTerminal, wires)) {
    diagnostics.push('Clock output (CLK OUT) has no wire connected to your circuit.');
  }
  const missingOutputs = exp.outputs.filter((out) => !holeConnectedViaWire(out.terminalId, wires));
  if (missingOutputs.length > 0) {
    diagnostics.push(
      `Unconnected output LED(s): ${missingOutputs.map((o) => `${o.terminalId.replace('P:LED_', 'L')} (${o.symbol})`).join(', ')}.`
    );
  }

  for (const d of baseSim.diagnostics) {
    if (d.severity === 'error' && !diagnostics.includes(d.message)) {
      diagnostics.push(d.message);
    }
  }

  // =========================================================================
  // COMBINATIONAL EXHAUSTIVE CHECK
  // =========================================================================
  if (exp.domain === 'combinational' && exp.combinationalOracle) {
    const n = exp.inputs.length;
    const totalCases = 1 << n;
    const failures: string[] = [];
    let passedCases = 0;
    const baseTrainer: TrainerPanelState = {
      ...createDefaultTrainerState(),
      ...trainerState,
      clockMode: 'RUN',
    };

    const outputObservedVals = exp.outputs.map(() => new Set<LogicState>());

    for (let mask = 0; mask < totalCases; mask++) {
      const sw = [...baseTrainer.switches];
      const bits: ('0' | '1')[] = [];
      for (let i = 0; i < n; i++) {
        const bit: '0' | '1' = ((mask >> i) & 1) === 1 ? '1' : '0';
        bits.push(bit);
        const swIdx = getSwitchIndex(exp.inputs[i].terminalId);
        if (swIdx !== null) sw[swIdx] = bit;
      }

      const expected = exp.combinationalOracle(bits);
      const res = simulateBreadboard(components, wires, powerOn, railPowerEnabled, {
        ...baseTrainer,
        switches: sw,
      });

      let rowPass = true;
      const mismatchDetails: string[] = [];
      exp.outputs.forEach((out, oi) => {
        const actual = res.holeStates[out.terminalId] ?? 'Z';
        outputObservedVals[oi].add(actual);
        if (actual !== expected[oi]) {
          rowPass = false;
          mismatchDetails.push(`${out.symbol}: got ${actual}, expected ${expected[oi]}`);
        }
      });

      if (rowPass) {
        passedCases++;
      } else if (failures.length < 8) {
        const inDesc = exp.inputs.map((inp, idx) => `${inp.symbol}=${bits[idx]}`).join(', ');
        failures.push(`${inDesc} -> ${mismatchDetails.join('; ')}`);
      }
    }

    // Extra root-cause hint for stuck/floating outputs
    exp.outputs.forEach((out, oi) => {
      const vals = outputObservedVals[oi];
      if (vals.size === 1) {
        const only = Array.from(vals)[0];
        if (only === 'Z') {
          diagnostics.push(`${out.symbol} (${out.terminalId.replace('P:LED_', 'L')}) is floating (Z).`);
        } else if (only === 'X') {
          diagnostics.push(`${out.symbol} stays Unknown (X) across all inputs — check IC power & floating CMOS inputs.`);
        }
      }
    });

    const passed = passedCases === totalCases && powerOn && diagnostics.length === 0
      ? true
      : passedCases === totalCases && powerOn;

    return {
      passed,
      passedCases,
      totalCases,
      failures,
      diagnostics,
      scoreEarned: passed ? exp.maxScore : 0,
      summary: passed
        ? `PASSED ${passedCases}/${totalCases} exhaustive combinational test vectors!`
        : `FAILED: ${passedCases}/${totalCases} vectors matched.`,
    };
  }

  // =========================================================================
  // SEQUENTIAL MULTI-STEP VERIFICATION
  // =========================================================================
  if (exp.domain === 'sequential' && exp.sequentialSteps && exp.sequentialSteps.length > 0) {
    const steps = exp.sequentialSteps;
    const totalCases = steps.length;
    let passedCases = 0;
    const failures: string[] = [];

    let mem: BreadboardSimMemory | undefined = undefined;
    let curTrainer: TrainerPanelState = {
      ...createDefaultTrainerState(),
      switches: Array.from({ length: 16 }, () => '0' as const),
      clockState: '0',
      clockMode: 'RUN',
      clockRunning: false,
    };

    const runStepSim = (nextT: TrainerPanelState): BreadboardSimulationResult => {
      const r = simulateBreadboard(components, wires, powerOn, railPowerEnabled, nextT, mem);
      mem = r.nextMemory;
      return r;
    };

    // Start powered memory cleanly at rest
    let lastSim = runStepSim(curTrainer);

    for (let sIdx = 0; sIdx < steps.length; sIdx++) {
      const step = steps[sIdx];
      const sw = [...curTrainer.switches];
      if (step.switches) {
        for (const [k, v] of Object.entries(step.switches)) {
          sw[Number(k)] = v;
        }
      }

      if (step.clockEdge === 'rising') {
        // Ensure clock is LOW with updated inputs first, then transition LOW -> HIGH
        if (curTrainer.clockState !== '0') {
          curTrainer = { ...curTrainer, switches: sw, clockState: '0' };
          lastSim = runStepSim(curTrainer);
        } else {
          curTrainer = { ...curTrainer, switches: sw, clockState: '0' };
          lastSim = runStepSim(curTrainer);
        }
        curTrainer = { ...curTrainer, switches: sw, clockState: '1' };
        lastSim = runStepSim(curTrainer);
      } else if (step.clockEdge === 'falling') {
        // Ensure clock is HIGH with updated inputs first, then transition HIGH -> LOW
        curTrainer = { ...curTrainer, switches: sw, clockState: '1' };
        lastSim = runStepSim(curTrainer);
        curTrainer = { ...curTrainer, switches: sw, clockState: '0' };
        lastSim = runStepSim(curTrainer);
      } else if (step.clockEdge === 'pulse_high_low') {
        curTrainer = { ...curTrainer, switches: sw, clockState: '1' };
        lastSim = runStepSim(curTrainer);
        curTrainer = { ...curTrainer, switches: sw, clockState: '0' };
        lastSim = runStepSim(curTrainer);
      } else if (step.clockEdge === 'pulse_low_high') {
        curTrainer = { ...curTrainer, switches: sw, clockState: '0' };
        lastSim = runStepSim(curTrainer);
        curTrainer = { ...curTrainer, switches: sw, clockState: '1' };
        lastSim = runStepSim(curTrainer);
      } else {
        const lvl = step.clockLevel ?? curTrainer.clockState;
        curTrainer = { ...curTrainer, switches: sw, clockState: lvl };
        lastSim = runStepSim(curTrainer);
      }

      const mismatches: string[] = [];
      for (const [termId, expState] of Object.entries(step.expectedOutputs)) {
        const actual = lastSim.holeStates[termId] ?? 'Z';
        if (actual !== expState) {
          const port = exp.outputs.find((o) => o.terminalId === termId);
          const name = port ? port.symbol : termId.replace('P:LED_', 'L');
          mismatches.push(`${name}: got ${actual}, expected ${expState}`);
        }
      }

      if (mismatches.length === 0) {
        passedCases++;
      } else if (failures.length < 8) {
        failures.push(`Step ${sIdx + 1} (${step.label}) -> ${mismatches.join('; ')}`);
      }
    }

    if (exp.clockTerminal && trainerState.clockMode && trainerState.clockMode !== 'RUN') {
      diagnostics.push(
        `Note: Trainer Clock Mode is currently ${trainerState.clockMode}. Switch Clock Mode to RUN to toggle/step the circuit manually.`
      );
    }

    const passed = passedCases === totalCases && powerOn;
    return {
      passed,
      passedCases,
      totalCases,
      failures,
      diagnostics,
      scoreEarned: passed ? exp.maxScore : 0,
      summary: passed
        ? `PASSED ${passedCases}/${totalCases} sequential test steps!`
        : `FAILED: ${passedCases}/${totalCases} sequential steps matched.`,
    };
  }

  return {
    passed: false,
    passedCases: 0,
    totalCases: 0,
    failures: ['No verification oracle defined for this experiment.'],
    diagnostics,
    scoreEarned: 0,
    summary: 'Verification unavailable.',
  };
}
