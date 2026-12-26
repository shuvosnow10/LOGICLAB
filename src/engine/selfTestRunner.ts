import {
  BoardId,
  BreadboardComponent,
  BreadboardRow,
  BreadboardSimMemory,
  BreadboardWire,
  HoleId,
  ICDefinition,
  KitType,
  LogicState,
  TrainerPanelState,
} from '../types/electronics';
import {
  BREADBOARD_COLS,
  createDefaultTrainerState,
  getComponentPinPlacements,
  getHoleStripKey,
  makeTerminalHoleId,
  parseHoleId,
  simulateBreadboard,
  validateICPlacement,
} from './breadboardEngine';
import { IC_LIBRARY, getICById } from './gateCatalog';
import { getSceneModules } from './sceneModules';
import {
  COMPUTER_ARCH_SELF_TEST_IC_IDS,
  buildComputerArchSelfTestCircuit,
} from './computerArchSelfTest';

const CUSTOM_BEHAVIOR_IC_IDS = new Set([
  '7400',
  '7474',
  '7473',
  '7476',
  '74112',
  '7483',
  '74138',
  '74139',
  '74147',
  '74148',
  '74151',
  '74153',
  '74157',
  '7490',
  '7493',
  '4017',
  ...COMPUTER_ARCH_SELF_TEST_IC_IDS,
]);

function hasValidTruthTable2InputGate(icDef: ICDefinition): boolean {
  const has1A = icDef.pins.some((p) => p.name === '1A' && p.direction === 'INPUT');
  const has1B = icDef.pins.some((p) => p.name === '1B' && p.direction === 'INPUT');
  const has1Y = icDef.pins.some((p) => p.name === '1Y' && p.direction === 'OUTPUT');
  if (!has1A || !has1B || !has1Y) return false;
  const rows = icDef.functionTable?.rows ?? [];
  return (
    rows.length === 4 &&
    rows.every(
      (r) =>
        r.length >= 3 &&
        (r[0] === '0' || r[0] === '1') &&
        (r[1] === '0' || r[1] === '1') &&
        (r[2] === '0' || r[2] === '1')
    )
  );
}

function hasValidTruthTableInverter(icDef: ICDefinition): boolean {
  const has1A = icDef.pins.some((p) => p.name === '1A' && p.direction === 'INPUT');
  const has1B = icDef.pins.some((p) => p.name === '1B' && p.direction === 'INPUT');
  const has1Y = icDef.pins.some((p) => p.name === '1Y' && p.direction === 'OUTPUT');
  if (!has1A || has1B || !has1Y) return false;
  const rows = icDef.functionTable?.rows ?? [];
  return (
    rows.length === 2 &&
    rows.every(
      (r) =>
        r.length >= 2 &&
        (r[0] === '0' || r[0] === '1') &&
        (r[1] === '0' || r[1] === '1')
    )
  );
}

export type SelfTestCapability =
  | { supported: true; icDef: ICDefinition }
  | { supported: false; reason: string };

/**
 * Inspects an IC Library definition to confirm it has valid power/ground pins
 * and either a truth-table-driven gate definition or a registered sequential/MSI test model.
 */
export function getSelfTestCapability(
  icId: string,
  customIcDef?: ICDefinition
): SelfTestCapability {
  const icDef = customIcDef ?? getICById(icId);
  if (!icDef) {
    return {
      supported: false,
      reason: `Self-Test unavailable: IC "${icId}" has no definition or test metadata in the IC Library`,
    };
  }
  const hasVcc = icDef.pins.some((p) => p.direction === 'VCC');
  const hasGnd = icDef.pins.some((p) => p.direction === 'GND');
  if (!hasVcc || !hasGnd) {
    return {
      supported: false,
      reason: `Self-Test unavailable: ${icDef.number} lacks VCC/GND power pin definitions in the IC Library`,
    };
  }

  const hasMetadata =
    CUSTOM_BEHAVIOR_IC_IDS.has(icDef.id) ||
    hasValidTruthTable2InputGate(icDef) ||
    hasValidTruthTableInverter(icDef);

  if (!hasMetadata) {
    return {
      supported: false,
      reason: `Self-Test unavailable: ${icDef.number} has no test metadata or truth-table vectors`,
    };
  }

  return { supported: true, icDef };
}

export const SELF_TEST_SUPPORTED_ICS: readonly string[] = IC_LIBRARY.filter(
  (ic) => getSelfTestCapability(ic.id, ic).supported
).map((ic) => ic.id);

export function isSelfTestSupportedIC(icId: string): boolean {
  return getSelfTestCapability(icId).supported;
}

export interface SelfTestStepResult {
  id: string;
  boardId: BoardId;
  boardName: string;
  label: string;
  expected: LogicState;
  actual: LogicState;
  ledOn: boolean;
  pass: boolean;
  badConnections?: string[];
  suggestedFix?: string;
}

export interface SelfTestBoardSummary {
  boardId: BoardId;
  boardName: string;
  passedCount: number;
  totalCount: number;
  allPass: boolean;
  steps: SelfTestStepResult[];
}

export interface SelfTestReport {
  kit: KitType;
  icId: string;
  icNumber: string;
  testedComponentId: string;
  allPass: boolean;
  passedCount: number;
  totalCount: number;
  boards: SelfTestBoardSummary[];
  steps: SelfTestStepResult[];
  components: BreadboardComponent[];
  wires: BreadboardWire[];
  trainerState: TrainerPanelState;
  finalMemory?: BreadboardSimMemory;
}

export interface SelfTestOptions {
  simulate?: typeof simulateBreadboard;
  icDefinition?: ICDefinition;
  transformCircuitForBoard?: (
    boardId: BoardId,
    components: BreadboardComponent[],
    wires: BreadboardWire[]
  ) => { components: BreadboardComponent[]; wires: BreadboardWire[] };
}

export interface SelfTestTargetInput {
  kit?: KitType;
  icId: string;
  componentId?: string;
  components?: BreadboardComponent[];
  wires?: BreadboardWire[];
  options?: SelfTestOptions;
}

function getSelfTestBoardDisplayName(boardId: BoardId): string {
  if (boardId === 'core') return 'Core (Trainer)';
  if (boardId === 'bb2') return 'Breadboard 2';
  return 'Breadboard 3';
}

function getPowerHole(boardId: BoardId, polarity: 'VCC' | 'GND'): HoleId {
  if (boardId === 'core') {
    return polarity === 'VCC' ? 'P:VCC_POST' : 'P:GND_POST';
  }
  return boardId === 'bb2'
    ? (`BB2-PWR:${polarity}:1` as HoleId)
    : (`BB3-PWR:${polarity}:1` as HoleId);
}

function findPinNumber(
  icDef: ICDefinition,
  predicate: (pin: { number: number; name: string; direction: string }) => boolean
): number {
  const pin = icDef.pins.find(predicate);
  if (!pin) {
    throw new Error(`Required pin not found on IC ${icDef.number}`);
  }
  return pin.number;
}

function allocatePinHole(
  comp: BreadboardComponent,
  pinNumber: number,
  usedHoles: Set<HoleId>,
  mode: 'power' | 'signal'
): HoleId {
  const placements = getComponentPinPlacements(comp);
  const placement = placements.find((p) => p.pinNumber === pinNumber);
  if (!placement) {
    throw new Error(`Missing placement for pin ${pinNumber} on ${comp.id}`);
  }
  const parsed = parseHoleId(placement.holeId);
  if (!parsed || parsed.kind !== 'TERMINAL') {
    throw new Error(`Pin ${pinNumber} on ${comp.id} is not on a terminal strip`);
  }
  const rows: BreadboardRow[] =
    parsed.row === 'E'
      ? mode === 'power'
        ? ['A', 'B', 'C', 'D']
        : ['B', 'C', 'D', 'A']
      : mode === 'power'
        ? ['J', 'I', 'H', 'G']
        : ['H', 'I', 'G', 'J'];

  for (const r of rows) {
    const hole = makeTerminalHoleId(parsed.boardId, parsed.col, r);
    if (!usedHoles.has(hole)) {
      usedHoles.add(hole);
      return hole;
    }
  }
  return makeTerminalHoleId(parsed.boardId, parsed.col, rows[rows.length - 1]);
}

function createSelfTestWire(
  id: string,
  from: HoleId,
  to: HoleId,
  color: string,
  label: string
): BreadboardWire {
  return { id, from, to, color, label };
}

function findFreeSlotForIC(
  icDef: ICDefinition,
  existingComponents: BreadboardComponent[],
  kit: KitType
): { boardId: BoardId; col: number } {
  const half = icDef.pinCount / 2;
  const candidateBoards: BoardId[] = getSceneModules(kit).map((m) => m.id);
  const preferredCols: number[] = [20, 22, 8, 34];
  for (let c = 6; c <= BREADBOARD_COLS - half + 1; c++) {
    if (!preferredCols.includes(c)) preferredCols.push(c);
  }
  for (let c = 1; c < 6; c++) {
    preferredCols.push(c);
  }

  for (const pad of [2, 1, 0]) {
    for (const bId of candidateBoards) {
      const boardComps = existingComponents.filter((c) => (c.boardId ?? 'core') === bId);
      for (const col of preferredCols) {
        const check = validateICPlacement(
          col,
          icDef.id,
          existingComponents,
          undefined,
          makeTerminalHoleId(bId, col, 'E'),
          bId
        );
        if (!check.valid) continue;
        const clearOfNeighbors = boardComps.every((other) => {
          const otherIc = getICById(other.icId);
          const otherHalf = otherIc ? otherIc.pinCount / 2 : 7;
          return (
            check.snappedCol + half - 1 + pad < other.col ||
            check.snappedCol - pad > other.col + otherHalf - 1
          );
        });
        if (clearOfNeighbors) {
          return { boardId: bId, col: check.snappedCol };
        }
      }
    }
  }

  throw new Error(`No free breadboard columns available to place ${icDef.number}`);
}

function makeStripPairKey(a: HoleId, b: HoleId): string {
  const ka = getHoleStripKey(a);
  const kb = getHoleStripKey(b);
  return ka < kb ? `${ka}::${kb}` : `${kb}::${ka}`;
}

function hasValidPower(
  res: ReturnType<typeof simulateBreadboard>,
  compId: string
): boolean {
  const pwr = res.poweredICs[compId];
  return Boolean(pwr?.hasVcc && pwr?.hasGnd);
}

function formatStepLabel(label: string, powered: boolean): string {
  return powered ? label : `${label} [Missing VCC/GND]`;
}

interface BuiltTargetCircuit {
  boardId: BoardId;
  boardName: string;
  wires: BreadboardWire[];
  usedSignalEndpoints: Set<HoleId>;
  verify: (
    targetComp: BreadboardComponent,
    allComponents: BreadboardComponent[],
    allWires: BreadboardWire[],
    kit: KitType,
    simulate: typeof simulateBreadboard
  ) => {
    steps: SelfTestStepResult[];
    trainerState: TrainerPanelState;
    finalMemory?: BreadboardSimMemory;
  };
}

const SIGNAL_COLORS = [
  '#00D9FF',
  '#7C5CFF',
  '#F59E0B',
  '#3B82F6',
  '#EC4899',
  '#14B8A6',
  '#8B5CF6',
  '#F97316',
  '#06B6D4',
  '#6366F1',
  '#EAB308',
  '#A855F7',
];

function createPowerWires(
  icDef: ICDefinition,
  targetComp: BreadboardComponent,
  boardId: BoardId,
  usedHoles: Set<HoleId>
): BreadboardWire[] {
  const pinVcc = findPinNumber(icDef, (p) => p.direction === 'VCC');
  const pinGnd = findPinNumber(icDef, (p) => p.direction === 'GND');
  return [
    createSelfTestWire(
      `st-${boardId}-${icDef.id}-vcc`,
      getPowerHole(boardId, 'VCC'),
      allocatePinHole(targetComp, pinVcc, usedHoles, 'power'),
      '#EF4444',
      `${icDef.number} VCC`
    ),
    createSelfTestWire(
      `st-${boardId}-${icDef.id}-gnd`,
      getPowerHole(boardId, 'GND'),
      allocatePinHole(targetComp, pinGnd, usedHoles, 'power'),
      '#334155',
      `${icDef.number} GND`
    ),
  ];
}

function wirePanelPins(
  icDef: ICDefinition,
  targetComp: BreadboardComponent,
  boardId: BoardId,
  usedHoles: Set<HoleId>,
  usedEndpoints: Set<HoleId>,
  inputNames: string[],
  outputNames: string[],
  clockPinName?: string
): {
  wires: BreadboardWire[];
  inputPins: Record<string, number>;
  outputPins: Record<string, number>;
  clockPin?: number;
} {
  const wires: BreadboardWire[] = [];
  const inputPins: Record<string, number> = {};
  const outputPins: Record<string, number> = {};

  inputNames.forEach((name, idx) => {
    const pinNum = findPinNumber(icDef, (p) => p.name === name);
    inputPins[name] = pinNum;
    const swHole = `P:SW_${idx}` as HoleId;
    usedEndpoints.add(swHole);
    wires.push(
      createSelfTestWire(
        `st-${boardId}-${icDef.id}-in-${idx}`,
        swHole,
        allocatePinHole(targetComp, pinNum, usedHoles, 'signal'),
        SIGNAL_COLORS[idx % SIGNAL_COLORS.length],
        `S${idx} -> ${icDef.id} ${name}`
      )
    );
  });

  let clockPin: number | undefined;
  if (clockPinName) {
    clockPin = findPinNumber(icDef, (p) => p.name === clockPinName);
    usedEndpoints.add('P:CLK_OUT');
    wires.push(
      createSelfTestWire(
        `st-${boardId}-${icDef.id}-clk`,
        'P:CLK_OUT',
        allocatePinHole(targetComp, clockPin, usedHoles, 'signal'),
        '#3B82F6',
        `CLK -> ${icDef.id} ${clockPinName}`
      )
    );
  }

  outputNames.forEach((name, idx) => {
    const pinNum = findPinNumber(icDef, (p) => p.name === name);
    outputPins[name] = pinNum;
    const ledHole = `P:LED_${idx}` as HoleId;
    usedEndpoints.add(ledHole);
    wires.push(
      createSelfTestWire(
        `st-${boardId}-${icDef.id}-out-${idx}`,
        allocatePinHole(targetComp, pinNum, usedHoles, 'signal'),
        ledHole,
        idx % 2 === 0 ? '#00E5A0' : '#F59E0B',
        `${icDef.id} ${name} -> L${idx}`
      )
    );
  });

  return { wires, inputPins, outputPins, clockPin };
}

function buildMultiPinCheckCircuit(
  icDef: ICDefinition,
  targetComp: BreadboardComponent,
  boardId: BoardId,
  boardName: string,
  inputNames: string[],
  outputNames: string[],
  vectors: {
    id: string;
    label: string;
    inputs: Record<string, '0' | '1'>;
    expected: Record<string, '0' | '1'>;
  }[]
): BuiltTargetCircuit {
  const usedHoles = new Set<HoleId>();
  const usedSignalEndpoints = new Set<HoleId>();
  const powerWires = createPowerWires(icDef, targetComp, boardId, usedHoles);
  const wired = wirePanelPins(
    icDef,
    targetComp,
    boardId,
    usedHoles,
    usedSignalEndpoints,
    inputNames,
    outputNames
  );

  return {
    boardId,
    boardName,
    wires: [...powerWires, ...wired.wires],
    usedSignalEndpoints,
    verify: (comp, allComps, allWires, effectiveKit, simulate) => {
      const steps: SelfTestStepResult[] = [];
      let simMem: BreadboardSimMemory | undefined;
      let finalTrainer = createDefaultTrainerState();

      for (const vec of vectors) {
        const trainer = createDefaultTrainerState();
        inputNames.forEach((name, idx) => {
          trainer.switches[idx] = vec.inputs[name] ?? '0';
        });
        finalTrainer = trainer;

        const res = simulate(allComps, allWires, true, true, trainer, simMem, effectiveKit);
        simMem = res.nextMemory;
        const powered = hasValidPower(res, comp.id);

        const primaryOut = outputNames[0];
        const primaryPin = wired.outputPins[primaryOut];
        const actualPrimary = res.pinStates[`${comp.id}:${primaryPin}`] ?? 'Z';
        const ledPrimaryOn = Boolean(res.trainerOutputs.leds[0]?.lit);
        const expectedPrimary = vec.expected[primaryOut];

        let allOutputsMatch = powered;
        for (let idx = 0; idx < outputNames.length; idx++) {
          const outName = outputNames[idx];
          const pinNum = wired.outputPins[outName];
          const expVal = vec.expected[outName];
          const actVal = res.pinStates[`${comp.id}:${pinNum}`] ?? 'Z';
          const ledOn = Boolean(res.trainerOutputs.leds[idx]?.lit);
          if (actVal !== expVal || ledOn !== (expVal === '1')) {
            allOutputsMatch = false;
          }
        }

        steps.push({
          id: `${boardId}-${icDef.id}-${vec.id}`,
          boardId,
          boardName,
          label: formatStepLabel(`[${boardName}] ${icDef.number} ${vec.label}`, powered),
          expected: expectedPrimary,
          actual: actualPrimary,
          ledOn: ledPrimaryOn,
          pass: allOutputsMatch,
        });
      }

      return { steps, trainerState: finalTrainer, finalMemory: simMem };
    },
  };
}

function buildTargetICTestCircuit(
  icDef: ICDefinition,
  targetComp: BreadboardComponent
): BuiltTargetCircuit {
  const boardId: BoardId = targetComp.boardId ?? 'core';
  const boardName = getSelfTestBoardDisplayName(boardId);
  const usedHoles = new Set<HoleId>();

  // 1) Preserve existing 74LS08 test behavior identically
  if (icDef.id === '7408') {
    const pinVcc = findPinNumber(icDef, (p) => p.direction === 'VCC');
    const pinGnd = findPinNumber(icDef, (p) => p.direction === 'GND');
    const pin1A = findPinNumber(icDef, (p) => p.name === '1A');
    const pin1B = findPinNumber(icDef, (p) => p.name === '1B');
    const pin1Y = findPinNumber(icDef, (p) => p.name === '1Y');

    const wires: BreadboardWire[] = [
      createSelfTestWire(
        `st-${boardId}-7408-vcc`,
        getPowerHole(boardId, 'VCC'),
        allocatePinHole(targetComp, pinVcc, usedHoles, 'power'),
        '#EF4444',
        '74LS08 VCC'
      ),
      createSelfTestWire(
        `st-${boardId}-7408-gnd`,
        getPowerHole(boardId, 'GND'),
        allocatePinHole(targetComp, pinGnd, usedHoles, 'power'),
        '#334155',
        '74LS08 GND'
      ),
      createSelfTestWire(
        `st-${boardId}-7408-a`,
        'P:SW_0',
        allocatePinHole(targetComp, pin1A, usedHoles, 'signal'),
        '#00D9FF',
        'S0 -> 7408 1A'
      ),
      createSelfTestWire(
        `st-${boardId}-7408-b`,
        'P:SW_1',
        allocatePinHole(targetComp, pin1B, usedHoles, 'signal'),
        '#7C5CFF',
        'S1 -> 7408 1B'
      ),
      createSelfTestWire(
        `st-${boardId}-7408-y`,
        allocatePinHole(targetComp, pin1Y, usedHoles, 'signal'),
        'P:LED_0',
        '#00E5A0',
        '7408 1Y -> L0'
      ),
    ];

    return {
      boardId,
      boardName,
      wires,
      usedSignalEndpoints: new Set<HoleId>(['P:SW_0', 'P:SW_1', 'P:LED_0']),
      verify: (comp, allComps, allWires, effectiveKit, simulate) => {
        const combos = icDef.functionTable.rows.map((r) => [
          r[0] as '0' | '1',
          r[1] as '0' | '1',
          r[2] as LogicState,
          r[2] === '1',
        ]) as ['0' | '1', '0' | '1', LogicState, boolean][];
        const steps: SelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let finalTrainer = createDefaultTrainerState();

        for (const [a, b, expected, expectedLed] of combos) {
          const trainer = createDefaultTrainerState();
          trainer.switches[0] = a;
          trainer.switches[1] = b;
          finalTrainer = trainer;

          const res = simulate(allComps, allWires, true, true, trainer, simMem, effectiveKit);
          simMem = res.nextMemory;
          const powered = hasValidPower(res, comp.id);
          const actual = res.pinStates[`${comp.id}:${pin1Y}`] ?? 'Z';
          const ledOn = Boolean(res.trainerOutputs.leds[0]?.lit);
          steps.push({
            id: `${boardId}-7408-${a}${b}`,
            boardId,
            boardName,
            label: formatStepLabel(
              `[${boardName}] 74LS08 S0=${a}, S1=${b} → 1Y=${expected} (L0)`,
              powered
            ),
            expected,
            actual,
            ledOn,
            pass: powered && actual === expected && ledOn === expectedLed,
          });
        }

        return { steps, trainerState: finalTrainer, finalMemory: simMem };
      },
    };
  }

  // 2) Preserve existing 74LS00 SR-Latch test behavior identically
  if (icDef.id === '7400') {
    const pinVcc = findPinNumber(icDef, (p) => p.direction === 'VCC');
    const pinGnd = findPinNumber(icDef, (p) => p.direction === 'GND');
    const pin1A = findPinNumber(icDef, (p) => p.name === '1A');
    const pin1B = findPinNumber(icDef, (p) => p.name === '1B');
    const pin1Y = findPinNumber(icDef, (p) => p.name === '1Y');
    const pin2A = findPinNumber(icDef, (p) => p.name === '2A');
    const pin2B = findPinNumber(icDef, (p) => p.name === '2B');
    const pin2Y = findPinNumber(icDef, (p) => p.name === '2Y');

    const qFbHole = allocatePinHole(targetComp, pin1Y, usedHoles, 'signal');
    const qbFbHole = allocatePinHole(targetComp, pin2Y, usedHoles, 'signal');

    const wires: BreadboardWire[] = [
      createSelfTestWire(
        `st-${boardId}-7400-vcc`,
        getPowerHole(boardId, 'VCC'),
        allocatePinHole(targetComp, pinVcc, usedHoles, 'power'),
        '#EF4444',
        '74LS00 VCC'
      ),
      createSelfTestWire(
        `st-${boardId}-7400-gnd`,
        getPowerHole(boardId, 'GND'),
        allocatePinHole(targetComp, pinGnd, usedHoles, 'power'),
        '#334155',
        '74LS00 GND'
      ),
      createSelfTestWire(
        `st-${boardId}-7400-s`,
        'P:SW_0',
        allocatePinHole(targetComp, pin1A, usedHoles, 'signal'),
        '#00D9FF',
        'S0 -> 7400 /S'
      ),
      createSelfTestWire(
        `st-${boardId}-7400-r`,
        'P:SW_1',
        allocatePinHole(targetComp, pin2B, usedHoles, 'signal'),
        '#7C5CFF',
        'S1 -> 7400 /R'
      ),
      createSelfTestWire(
        `st-${boardId}-7400-fb1`,
        qFbHole,
        allocatePinHole(targetComp, pin2A, usedHoles, 'signal'),
        '#00E5A0',
        '7400 Q -> 2A'
      ),
      createSelfTestWire(
        `st-${boardId}-7400-fb2`,
        qbFbHole,
        allocatePinHole(targetComp, pin1B, usedHoles, 'signal'),
        '#00E5A0',
        '7400 /Q -> 1B'
      ),
      createSelfTestWire(
        `st-${boardId}-7400-led-q`,
        allocatePinHole(targetComp, pin1Y, usedHoles, 'signal'),
        'P:LED_0',
        '#00E5A0',
        '7400 Q -> L0'
      ),
      createSelfTestWire(
        `st-${boardId}-7400-led-qb`,
        allocatePinHole(targetComp, pin2Y, usedHoles, 'signal'),
        'P:LED_1',
        '#F59E0B',
        '7400 /Q -> L1'
      ),
    ];

    return {
      boardId,
      boardName,
      wires,
      usedSignalEndpoints: new Set<HoleId>(['P:SW_0', 'P:SW_1', 'P:LED_0', 'P:LED_1']),
      verify: (comp, allComps, allWires, effectiveKit, simulate) => {
        const sequence: {
          id: string;
          label: string;
          s0: '0' | '1';
          s1: '0' | '1';
          expQ: LogicState;
          expQb: LogicState;
        }[] = [
          {
            id: `${boardId}-7400-reset`,
            label: `[${boardName}] 74LS00 NAND Latch Reset (/S=1, /R=0) → Q=0, /Q=1`,
            s0: '1',
            s1: '0',
            expQ: '0',
            expQb: '1',
          },
          {
            id: `${boardId}-7400-hold-reset`,
            label: `[${boardName}] 74LS00 NAND Latch Hold (/S=1, /R=1) → Q=0, /Q=1`,
            s0: '1',
            s1: '1',
            expQ: '0',
            expQb: '1',
          },
          {
            id: `${boardId}-7400-set`,
            label: `[${boardName}] 74LS00 NAND Latch Set (/S=0, /R=1) → Q=1, /Q=0`,
            s0: '0',
            s1: '1',
            expQ: '1',
            expQb: '0',
          },
          {
            id: `${boardId}-7400-hold-set`,
            label: `[${boardName}] 74LS00 NAND Latch Hold (/S=1, /R=1) → Q=1, /Q=0`,
            s0: '1',
            s1: '1',
            expQ: '1',
            expQb: '0',
          },
        ];

        const steps: SelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let finalTrainer = createDefaultTrainerState();

        for (const phase of sequence) {
          const trainer = createDefaultTrainerState();
          trainer.switches[0] = phase.s0;
          trainer.switches[1] = phase.s1;
          finalTrainer = trainer;

          const res = simulate(allComps, allWires, true, true, trainer, simMem, effectiveKit);
          simMem = res.nextMemory;
          const powered = hasValidPower(res, comp.id);
          const actualQ = res.pinStates[`${comp.id}:${pin1Y}`] ?? 'Z';
          const actualQb = res.pinStates[`${comp.id}:${pin2Y}`] ?? 'Z';
          const ledQOn = Boolean(res.trainerOutputs.leds[0]?.lit);
          const ledQbOn = Boolean(res.trainerOutputs.leds[1]?.lit);
          const expLedQ = phase.expQ === '1';
          const expLedQb = phase.expQb === '1';

          steps.push({
            id: phase.id,
            boardId,
            boardName,
            label: formatStepLabel(phase.label, powered),
            expected: phase.expQ,
            actual: actualQ,
            ledOn: ledQOn,
            pass:
              powered &&
              actualQ === phase.expQ &&
              actualQb === phase.expQb &&
              ledQOn === expLedQ &&
              ledQbOn === expLedQb,
          });
        }

        return { steps, trainerState: finalTrainer, finalMemory: simMem };
      },
    };
  }

  // 3) Preserve existing 74LS74 D Flip-Flop test behavior identically
  if (icDef.id === '7474') {
    const pinVcc = findPinNumber(icDef, (p) => p.direction === 'VCC');
    const pinGnd = findPinNumber(icDef, (p) => p.direction === 'GND');
    const pin1Clr = findPinNumber(icDef, (p) => p.name === '1/CLR');
    const pin1D = findPinNumber(icDef, (p) => p.name === '1D');
    const pin1Clk = findPinNumber(icDef, (p) => p.name === '1CLK');
    const pin1Pre = findPinNumber(icDef, (p) => p.name === '1/PRE');
    const pin1Q = findPinNumber(icDef, (p) => p.name === '1Q');
    const pin1Qb = findPinNumber(icDef, (p) => p.name === '1/Q');

    const clrFromPanelHole = allocatePinHole(targetComp, pin1Clr, usedHoles, 'signal');
    const clrToPreHole = allocatePinHole(targetComp, pin1Clr, usedHoles, 'signal');

    const wires: BreadboardWire[] = [
      createSelfTestWire(
        `st-${boardId}-7474-vcc`,
        getPowerHole(boardId, 'VCC'),
        allocatePinHole(targetComp, pinVcc, usedHoles, 'power'),
        '#EF4444',
        '74LS74 VCC'
      ),
      createSelfTestWire(
        `st-${boardId}-7474-gnd`,
        getPowerHole(boardId, 'GND'),
        allocatePinHole(targetComp, pinGnd, usedHoles, 'power'),
        '#334155',
        '74LS74 GND'
      ),
      createSelfTestWire(
        `st-${boardId}-7474-clr`,
        'P:HIGH_SOCK',
        clrFromPanelHole,
        '#EF4444',
        'HIGH -> 7474 1/CLR'
      ),
      createSelfTestWire(
        `st-${boardId}-7474-pre`,
        clrToPreHole,
        allocatePinHole(targetComp, pin1Pre, usedHoles, 'signal'),
        '#EF4444',
        '7474 1/CLR -> 1/PRE'
      ),
      createSelfTestWire(
        `st-${boardId}-7474-d`,
        'P:SW_0',
        allocatePinHole(targetComp, pin1D, usedHoles, 'signal'),
        '#00D9FF',
        'S0 -> 7474 1D'
      ),
      createSelfTestWire(
        `st-${boardId}-7474-clk`,
        'P:CLK_OUT',
        allocatePinHole(targetComp, pin1Clk, usedHoles, 'signal'),
        '#3B82F6',
        'CLK -> 7474 1CLK'
      ),
      createSelfTestWire(
        `st-${boardId}-7474-led-q`,
        allocatePinHole(targetComp, pin1Q, usedHoles, 'signal'),
        'P:LED_0',
        '#00E5A0',
        '7474 1Q -> L0'
      ),
      createSelfTestWire(
        `st-${boardId}-7474-led-qb`,
        allocatePinHole(targetComp, pin1Qb, usedHoles, 'signal'),
        'P:LED_1',
        '#F59E0B',
        '7474 1/Q -> L1'
      ),
    ];

    return {
      boardId,
      boardName,
      wires,
      usedSignalEndpoints: new Set<HoleId>(['P:SW_0', 'P:CLK_OUT', 'P:LED_0', 'P:LED_1']),
      verify: (comp, allComps, allWires, effectiveKit, simulate) => {
        const edges: { id: string; d: '0' | '1'; expQ: LogicState; expQb: LogicState }[] = [
          { id: `${boardId}-7474-d0`, d: '0', expQ: '0', expQb: '1' },
          { id: `${boardId}-7474-d1`, d: '1', expQ: '1', expQb: '0' },
        ];

        const steps: SelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let finalTrainer = createDefaultTrainerState();

        for (const edge of edges) {
          const preTrainer: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '0',
          };
          preTrainer.switches[0] = edge.d;
          simMem = simulate(allComps, allWires, true, true, preTrainer, simMem, effectiveKit)
            .nextMemory;

          const riseTrainer: TrainerPanelState = {
            ...preTrainer,
            clockState: '1',
          };
          finalTrainer = riseTrainer;

          const res = simulate(allComps, allWires, true, true, riseTrainer, simMem, effectiveKit);
          simMem = res.nextMemory;

          const powered = hasValidPower(res, comp.id);
          const actualQ = res.pinStates[`${comp.id}:${pin1Q}`] ?? 'Z';
          const actualQb = res.pinStates[`${comp.id}:${pin1Qb}`] ?? 'Z';
          const ledQOn = Boolean(res.trainerOutputs.leds[0]?.lit);
          const ledQbOn = Boolean(res.trainerOutputs.leds[1]?.lit);
          const expLedQ = edge.expQ === '1';
          const expLedQb = edge.expQb === '1';

          steps.push({
            id: edge.id,
            boardId,
            boardName,
            label: formatStepLabel(
              `[${boardName}] 74LS74 D-FF ↑ Edge D=${edge.d} → 1Q=${edge.expQ}, 1/Q=${edge.expQb}`,
              powered
            ),
            expected: edge.expQ,
            actual: actualQ,
            ledOn: ledQOn,
            pass:
              powered &&
              actualQ === edge.expQ &&
              actualQb === edge.expQb &&
              ledQOn === expLedQ &&
              ledQbOn === expLedQb,
          });
        }

        return { steps, trainerState: finalTrainer, finalMemory: simMem };
      },
    };
  }

  // 4) Dynamic truth-table-driven 2-input Quad Gates (7402, 7432, 7486, 74266, 4011, 4070, 4071, 4081)
  if (hasValidTruthTable2InputGate(icDef)) {
    const usedEndpoints = new Set<HoleId>();
    const powerWires = createPowerWires(icDef, targetComp, boardId, usedHoles);
    const wired = wirePanelPins(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      ['1A', '1B'],
      ['1Y']
    );
    const pin1Y = wired.outputPins['1Y'];
    const combos = icDef.functionTable.rows.map((r) => [
      r[0] as '0' | '1',
      r[1] as '0' | '1',
      r[2] as LogicState,
      r[2] === '1',
    ]) as ['0' | '1', '0' | '1', LogicState, boolean][];

    return {
      boardId,
      boardName,
      wires: [...powerWires, ...wired.wires],
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, effectiveKit, simulate) => {
        const steps: SelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let finalTrainer = createDefaultTrainerState();

        for (const [a, b, expected, expectedLed] of combos) {
          const trainer = createDefaultTrainerState();
          trainer.switches[0] = a;
          trainer.switches[1] = b;
          finalTrainer = trainer;

          const res = simulate(allComps, allWires, true, true, trainer, simMem, effectiveKit);
          simMem = res.nextMemory;
          const powered = hasValidPower(res, comp.id);
          const actual = res.pinStates[`${comp.id}:${pin1Y}`] ?? 'Z';
          const ledOn = Boolean(res.trainerOutputs.leds[0]?.lit);
          steps.push({
            id: `${boardId}-${icDef.id}-${a}${b}`,
            boardId,
            boardName,
            label: formatStepLabel(
              `[${boardName}] ${icDef.number} S0=${a}, S1=${b} → 1Y=${expected} (L0)`,
              powered
            ),
            expected,
            actual,
            ledOn,
            pass: powered && actual === expected && ledOn === expectedLed,
          });
        }

        return { steps, trainerState: finalTrainer, finalMemory: simMem };
      },
    };
  }

  // 5) Dynamic truth-table-driven Hex Inverters (7404, 4069)
  if (hasValidTruthTableInverter(icDef)) {
    const usedEndpoints = new Set<HoleId>();
    const powerWires = createPowerWires(icDef, targetComp, boardId, usedHoles);
    const wired = wirePanelPins(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      ['1A'],
      ['1Y']
    );
    const pin1Y = wired.outputPins['1Y'];
    const combos = icDef.functionTable.rows.map((r) => [
      r[0] as '0' | '1',
      r[1] as LogicState,
      r[1] === '1',
    ]) as ['0' | '1', LogicState, boolean][];

    return {
      boardId,
      boardName,
      wires: [...powerWires, ...wired.wires],
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, effectiveKit, simulate) => {
        const steps: SelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let finalTrainer = createDefaultTrainerState();

        for (const [a, expected, expectedLed] of combos) {
          const trainer = createDefaultTrainerState();
          trainer.switches[0] = a;
          finalTrainer = trainer;

          const res = simulate(allComps, allWires, true, true, trainer, simMem, effectiveKit);
          simMem = res.nextMemory;
          const powered = hasValidPower(res, comp.id);
          const actual = res.pinStates[`${comp.id}:${pin1Y}`] ?? 'Z';
          const ledOn = Boolean(res.trainerOutputs.leds[0]?.lit);
          steps.push({
            id: `${boardId}-${icDef.id}-${a}`,
            boardId,
            boardName,
            label: formatStepLabel(`[${boardName}] ${icDef.number} S0=${a} → 1Y=${expected} (L0)`, powered),
            expected,
            actual,
            ledOn,
            pass: powered && actual === expected && ledOn === expectedLed,
          });
        }

        return { steps, trainerState: finalTrainer, finalMemory: simMem };
      },
    };
  }

  // 6) Dual Negative-Edge JK Flip-Flops (7473, 7476, 74112)
  if (icDef.id === '7473' || icDef.id === '7476' || icDef.id === '74112') {
    const hasPre = icDef.pins.some((p) => p.name === '1/PRE');
    const inputNames = hasPre ? ['1J', '1K', '1/CLR', '1/PRE'] : ['1J', '1K', '1/CLR'];
    const usedEndpoints = new Set<HoleId>();
    const powerWires = createPowerWires(icDef, targetComp, boardId, usedHoles);
    const wired = wirePanelPins(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      ['1Q', '1/Q'],
      '1CLK'
    );
    const pinQ = wired.outputPins['1Q'];
    const pinQb = wired.outputPins['1/Q'];

    const phases: {
      id: string;
      label: string;
      j: '0' | '1';
      k: '0' | '1';
      clr: '0' | '1';
      pre: '0' | '1';
      fallingEdge: boolean;
      expQ: LogicState;
      expQb: LogicState;
    }[] = [
      {
        id: 'clear',
        label: 'Async Clear (/CLR=0) → 1Q=0, 1/Q=1',
        j: '0',
        k: '0',
        clr: '0',
        pre: '1',
        fallingEdge: false,
        expQ: '0',
        expQb: '1',
      },
      ...(hasPre
        ? [
            {
              id: 'preset',
              label: 'Async Preset (/PRE=0) → 1Q=1, 1/Q=0',
              j: '0' as const,
              k: '0' as const,
              clr: '1' as const,
              pre: '0' as const,
              fallingEdge: false,
              expQ: '1' as LogicState,
              expQb: '0' as LogicState,
            },
            {
              id: 'jk-reset',
              label: '↓ Edge Reset (J=0, K=1) → 1Q=0, 1/Q=1',
              j: '0' as const,
              k: '1' as const,
              clr: '1' as const,
              pre: '1' as const,
              fallingEdge: true,
              expQ: '0' as LogicState,
              expQb: '1' as LogicState,
            },
          ]
        : []),
      {
        id: 'jk-set',
        label: '↓ Edge Set (J=1, K=0) → 1Q=1, 1/Q=0',
        j: '1',
        k: '0',
        clr: '1',
        pre: '1',
        fallingEdge: true,
        expQ: '1',
        expQb: '0',
      },
      {
        id: 'jk-hold',
        label: '↓ Edge Hold (J=0, K=0) → 1Q=1, 1/Q=0',
        j: '0',
        k: '0',
        clr: '1',
        pre: '1',
        fallingEdge: true,
        expQ: '1',
        expQb: '0',
      },
      {
        id: 'jk-toggle-0',
        label: '↓ Edge Toggle (J=1, K=1) → 1Q=0, 1/Q=1',
        j: '1',
        k: '1',
        clr: '1',
        pre: '1',
        fallingEdge: true,
        expQ: '0',
        expQb: '1',
      },
      {
        id: 'jk-toggle-1',
        label: '↓ Edge Toggle (J=1, K=1) → 1Q=1, 1/Q=0',
        j: '1',
        k: '1',
        clr: '1',
        pre: '1',
        fallingEdge: true,
        expQ: '1',
        expQb: '0',
      },
    ];

    return {
      boardId,
      boardName,
      wires: [...powerWires, ...wired.wires],
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, effectiveKit, simulate) => {
        const steps: SelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let finalTrainer = createDefaultTrainerState();

        for (const ph of phases) {
          const baseTrainer: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '1',
          };
          baseTrainer.switches[0] = ph.j;
          baseTrainer.switches[1] = ph.k;
          baseTrainer.switches[2] = ph.clr;
          if (hasPre) baseTrainer.switches[3] = ph.pre;

          if (ph.fallingEdge) {
            simMem = simulate(allComps, allWires, true, true, baseTrainer, simMem, effectiveKit)
              .nextMemory;
          }

          const evalTrainer: TrainerPanelState = {
            ...baseTrainer,
            clockState: ph.fallingEdge ? '0' : '1',
          };
          finalTrainer = evalTrainer;

          const res = simulate(allComps, allWires, true, true, evalTrainer, simMem, effectiveKit);
          simMem = res.nextMemory;

          const powered = hasValidPower(res, comp.id);
          const actualQ = res.pinStates[`${comp.id}:${pinQ}`] ?? 'Z';
          const actualQb = res.pinStates[`${comp.id}:${pinQb}`] ?? 'Z';
          const ledQOn = Boolean(res.trainerOutputs.leds[0]?.lit);
          const ledQbOn = Boolean(res.trainerOutputs.leds[1]?.lit);

          steps.push({
            id: `${boardId}-${icDef.id}-${ph.id}`,
            boardId,
            boardName,
            label: formatStepLabel(`[${boardName}] ${icDef.number} ${ph.label}`, powered),
            expected: ph.expQ,
            actual: actualQ,
            ledOn: ledQOn,
            pass:
              powered &&
              actualQ === ph.expQ &&
              actualQb === ph.expQb &&
              ledQOn === (ph.expQ === '1') &&
              ledQbOn === (ph.expQb === '1'),
          });
        }

        return { steps, trainerState: finalTrainer, finalMemory: simMem };
      },
    };
  }

  // 7) Ripple Counters (7490 BCD Decade, 7493 4-Bit Binary)
  if (icDef.id === '7490' || icDef.id === '7493') {
    const is7490 = icDef.id === '7490';
    const inputNames = is7490
      ? ['R0(1)', 'R0(2)', 'R9(1)', 'R9(2)']
      : ['R0(1)', 'R0(2)'];
    const outputNames = ['QA', 'QB', 'QC', 'QD'];
    const usedEndpoints = new Set<HoleId>();
    const powerWires = createPowerWires(icDef, targetComp, boardId, usedHoles);
    const wired = wirePanelPins(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      outputNames,
      'CKA'
    );
    const pinQA = findPinNumber(icDef, (p) => p.name === 'QA');
    const pinCKB = findPinNumber(icDef, (p) => p.name === 'CKB');
    const cascadeWire = createSelfTestWire(
      `st-${boardId}-${icDef.id}-cascade`,
      allocatePinHole(targetComp, pinQA, usedHoles, 'signal'),
      allocatePinHole(targetComp, pinCKB, usedHoles, 'signal'),
      '#7C5CFF',
      `${icDef.id} QA -> CKB`
    );

    const actions: {
      id: string;
      label: string;
      r0: '0' | '1';
      r9: '0' | '1';
      clocks: number;
      expCount: number;
    }[] = is7490
      ? [
          { id: 'reset', label: 'Reset (R0=1) → 0000 (0)', r0: '1', r9: '0', clocks: 0, expCount: 0 },
          { id: 'cnt-1', label: 'CKA↓ #1 → 0001 (1)', r0: '0', r9: '0', clocks: 1, expCount: 1 },
          { id: 'cnt-2', label: 'CKA↓ #2 (QA→CKB) → 0010 (2)', r0: '0', r9: '0', clocks: 1, expCount: 2 },
          { id: 'set-9', label: 'Set-to-9 (R9=1) → 1001 (9)', r0: '0', r9: '1', clocks: 0, expCount: 9 },
          { id: 'roll-0', label: 'CKA↓ Rollover 9→0 → 0000 (0)', r0: '0', r9: '0', clocks: 1, expCount: 0 },
        ]
      : [
          { id: 'reset', label: 'Reset (R0=1) → 0000 (0)', r0: '1', r9: '0', clocks: 0, expCount: 0 },
          { id: 'cnt-1', label: 'CKA↓ #1 → 0001 (1)', r0: '0', r9: '0', clocks: 1, expCount: 1 },
          { id: 'cnt-2', label: 'CKA↓ #2 (QA→CKB) → 0010 (2)', r0: '0', r9: '0', clocks: 1, expCount: 2 },
          { id: 'cnt-4', label: 'CKA↓ #3..4 → 0100 (4)', r0: '0', r9: '0', clocks: 2, expCount: 4 },
          { id: 'cnt-8', label: 'CKA↓ #5..8 → 1000 (8)', r0: '0', r9: '0', clocks: 4, expCount: 8 },
        ];

    return {
      boardId,
      boardName,
      wires: [...powerWires, ...wired.wires, cascadeWire],
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, effectiveKit, simulate) => {
        const steps: SelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let finalTrainer = createDefaultTrainerState();

        for (const act of actions) {
          const trainer: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '1',
          };
          trainer.switches[0] = act.r0;
          trainer.switches[1] = act.r0;
          if (is7490) {
            trainer.switches[2] = act.r9;
            trainer.switches[3] = act.r9;
          }

          let lastRes = simulate(allComps, allWires, true, true, trainer, simMem, effectiveKit);
          simMem = lastRes.nextMemory;
          finalTrainer = trainer;

          for (let k = 0; k < act.clocks; k++) {
            const highTrainer: TrainerPanelState = { ...trainer, clockState: '1' };
            simMem = simulate(allComps, allWires, true, true, highTrainer, simMem, effectiveKit)
              .nextMemory;
            const lowTrainer: TrainerPanelState = { ...trainer, clockState: '0' };
            finalTrainer = lowTrainer;
            lastRes = simulate(allComps, allWires, true, true, lowTrainer, simMem, effectiveKit);
            simMem = lastRes.nextMemory;
          }

          const powered = hasValidPower(lastRes, comp.id);
          const bitNames = ['QA', 'QB', 'QC', 'QD'];
          let allMatch = powered;
          for (let b = 0; b < 4; b++) {
            const expBit: LogicState = ((act.expCount >> b) & 1) === 1 ? '1' : '0';
            const actBit = lastRes.pinStates[`${comp.id}:${wired.outputPins[bitNames[b]]}`] ?? 'Z';
            const ledOn = Boolean(lastRes.trainerOutputs.leds[b]?.lit);
            if (actBit !== expBit || ledOn !== (expBit === '1')) {
              allMatch = false;
            }
          }
          const expL0: LogicState = (act.expCount & 1) === 1 ? '1' : '0';
          const actL0 = lastRes.pinStates[`${comp.id}:${wired.outputPins['QA']}`] ?? 'Z';
          const led0On = Boolean(lastRes.trainerOutputs.leds[0]?.lit);

          steps.push({
            id: `${boardId}-${icDef.id}-${act.id}`,
            boardId,
            boardName,
            label: formatStepLabel(`[${boardName}] ${icDef.number} ${act.label}`, powered),
            expected: expL0,
            actual: actL0,
            ledOn: led0On,
            pass: allMatch,
          });
        }

        return { steps, trainerState: finalTrainer, finalMemory: simMem };
      },
    };
  }

  // 8) CD4017 CMOS Johnson Decade Counter
  if (icDef.id === '4017') {
    const usedEndpoints = new Set<HoleId>();
    const powerWires = createPowerWires(icDef, targetComp, boardId, usedHoles);
    const wired = wirePanelPins(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      ['MR', '/CLKEN'],
      ['Q0', 'Q1', 'Q2', '/CO'],
      'CLK'
    );

    const phases: {
      id: string;
      label: string;
      mr: '0' | '1';
      clken: '0' | '1';
      risingEdges: number;
      exp: [LogicState, LogicState, LogicState, LogicState]; // Q0, Q1, Q2, /CO
    }[] = [
      { id: 'mr', label: 'Master Reset (MR=1) → Q0=1, /CO=1', mr: '1', clken: '0', risingEdges: 0, exp: ['1', '0', '0', '1'] },
      { id: 'q1', label: 'CLK↑ #1 → Q1=1, /CO=1', mr: '0', clken: '0', risingEdges: 1, exp: ['0', '1', '0', '1'] },
      { id: 'inh', label: 'Inhibit (/CLKEN=1, CLK↑) → Hold Q1=1', mr: '0', clken: '1', risingEdges: 1, exp: ['0', '1', '0', '1'] },
      { id: 'q2', label: 'CLK↑ #2 → Q2=1, /CO=1', mr: '0', clken: '0', risingEdges: 1, exp: ['0', '0', '1', '1'] },
      { id: 'q5', label: 'CLK↑ #3..5 → Q5 (/CO=0)', mr: '0', clken: '0', risingEdges: 3, exp: ['0', '0', '0', '0'] },
    ];

    return {
      boardId,
      boardName,
      wires: [...powerWires, ...wired.wires],
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, effectiveKit, simulate) => {
        const steps: SelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let finalTrainer = createDefaultTrainerState();
        const outKeys = ['Q0', 'Q1', 'Q2', '/CO'];

        for (const ph of phases) {
          const trainer: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '0',
          };
          trainer.switches[0] = ph.mr;
          trainer.switches[1] = ph.clken;

          let lastRes = simulate(allComps, allWires, true, true, trainer, simMem, effectiveKit);
          simMem = lastRes.nextMemory;
          finalTrainer = trainer;

          for (let k = 0; k < ph.risingEdges; k++) {
            const lowTrainer: TrainerPanelState = { ...trainer, clockState: '0' };
            simMem = simulate(allComps, allWires, true, true, lowTrainer, simMem, effectiveKit)
              .nextMemory;
            const highTrainer: TrainerPanelState = { ...trainer, clockState: '1' };
            finalTrainer = highTrainer;
            lastRes = simulate(allComps, allWires, true, true, highTrainer, simMem, effectiveKit);
            simMem = lastRes.nextMemory;
          }

          const powered = hasValidPower(lastRes, comp.id);
          let allMatch = powered;
          for (let i = 0; i < outKeys.length; i++) {
            const act = lastRes.pinStates[`${comp.id}:${wired.outputPins[outKeys[i]]}`] ?? 'Z';
            const ledOn = Boolean(lastRes.trainerOutputs.leds[i]?.lit);
            if (act !== ph.exp[i] || ledOn !== (ph.exp[i] === '1')) {
              allMatch = false;
            }
          }

          steps.push({
            id: `${boardId}-4017-${ph.id}`,
            boardId,
            boardName,
            label: formatStepLabel(`[${boardName}] ${icDef.number} ${ph.label}`, powered),
            expected: ph.exp[0],
            actual: lastRes.pinStates[`${comp.id}:${wired.outputPins['Q0']}`] ?? 'Z',
            ledOn: Boolean(lastRes.trainerOutputs.leds[0]?.lit),
            pass: allMatch,
          });
        }

        return { steps, trainerState: finalTrainer, finalMemory: simMem };
      },
    };
  }

  // 9) 74LS83A 4-Bit Binary Full Adder
  if (icDef.id === '7483') {
    const inputNames = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C0'];
    const outputNames = ['S1', 'S2', 'S3', 'S4', 'C4'];
    const makeAdderVec = (id: string, a: number, b: number, c0: 0 | 1) => {
      const sum = a + b + c0;
      const inputs: Record<string, '0' | '1'> = { C0: c0 === 1 ? '1' : '0' };
      for (let i = 0; i < 4; i++) {
        inputs[`A${i + 1}`] = ((a >> i) & 1) === 1 ? '1' : '0';
        inputs[`B${i + 1}`] = ((b >> i) & 1) === 1 ? '1' : '0';
      }
      const expected: Record<string, '0' | '1'> = {
        C4: (sum & 16) === 16 ? '1' : '0',
      };
      for (let i = 0; i < 4; i++) {
        expected[`S${i + 1}`] = ((sum >> i) & 1) === 1 ? '1' : '0';
      }
      return {
        id,
        label: `${a} + ${b} + C0=${c0} → Sum=${sum & 15}, C4=${(sum >> 4) & 1}`,
        inputs,
        expected,
      };
    };

    return buildMultiPinCheckCircuit(icDef, targetComp, boardId, boardName, inputNames, outputNames, [
      makeAdderVec('zero', 0, 0, 0),
      makeAdderVec('3plus5', 3, 5, 0),
      makeAdderVec('9plus7', 9, 7, 0),
      makeAdderVec('15plus0plus1', 15, 0, 1),
      makeAdderVec('15plus15plus1', 15, 15, 1),
    ]);
  }

  // 10) 74LS138 3-to-8 Line Decoder
  if (icDef.id === '74138') {
    const inputNames = ['A', 'B', 'C', 'G1', '/G2A', '/G2B'];
    const outputNames = ['/Y0', '/Y1', '/Y2', '/Y3', '/Y4', '/Y5', '/Y6', '/Y7'];
    const makeDecVec = (
      id: string,
      g1: '0' | '1',
      g2a: '0' | '1',
      g2b: '0' | '1',
      addr: number
    ) => {
      const enabled = g1 === '1' && g2a === '0' && g2b === '0';
      const expected: Record<string, '0' | '1'> = {};
      for (let i = 0; i < 8; i++) {
        expected[`/Y${i}`] = enabled && i === addr ? '0' : '1';
      }
      const inputs: Record<string, '0' | '1'> = {
        A: (addr & 1) === 1 ? '1' : '0',
        B: (addr & 2) === 2 ? '1' : '0',
        C: (addr & 4) === 4 ? '1' : '0',
        G1: g1,
        '/G2A': g2a,
        '/G2B': g2b,
      };
      return {
        id,
        label: enabled
          ? `Enabled Addr=${addr} → /Y${addr}=0`
          : `Disabled (G1=${g1},/G2A=${g2a},/G2B=${g2b}) → All /Y=1`,
        inputs,
        expected,
      };
    };

    return buildMultiPinCheckCircuit(icDef, targetComp, boardId, boardName, inputNames, outputNames, [
      makeDecVec('dis-g1', '0', '0', '0', 0),
      makeDecVec('dis-g2a', '1', '1', '0', 3),
      ...Array.from({ length: 8 }, (_, addr) => makeDecVec(`y${addr}`, '1', '0', '0', addr)),
    ]);
  }

  // 11) 74LS139 Dual 2-to-4 Line Decoder
  if (icDef.id === '74139') {
    const inputNames = ['1/G', '1A', '1B', '2/G', '2A', '2B'];
    const outputNames = ['1/Y0', '1/Y1', '1/Y2', '1/Y3', '2/Y0', '2/Y1', '2/Y2', '2/Y3'];
    const makeDualDecVec = (
      id: string,
      g1: '0' | '1',
      a1: number,
      g2: '0' | '1',
      a2: number
    ) => {
      const expected: Record<string, '0' | '1'> = {};
      for (let i = 0; i < 4; i++) {
        expected[`1/Y${i}`] = g1 === '0' && i === a1 ? '0' : '1';
        expected[`2/Y${i}`] = g2 === '0' && i === a2 ? '0' : '1';
      }
      const inputs: Record<string, '0' | '1'> = {
        '1/G': g1,
        '1A': (a1 & 1) === 1 ? '1' : '0',
        '1B': (a1 & 2) === 2 ? '1' : '0',
        '2/G': g2,
        '2A': (a2 & 1) === 1 ? '1' : '0',
        '2B': (a2 & 2) === 2 ? '1' : '0',
      };
      return {
        id,
        label:
          g1 === '1' && g2 === '1'
            ? 'Both Disabled → All /Y=1'
            : `1/Y${a1}=0, 2/Y${a2}=0`,
        inputs,
        expected,
      };
    };

    return buildMultiPinCheckCircuit(icDef, targetComp, boardId, boardName, inputNames, outputNames, [
      makeDualDecVec('dis', '1', 0, '1', 0),
      makeDualDecVec('addr0', '0', 0, '0', 3),
      makeDualDecVec('addr1', '0', 1, '0', 2),
      makeDualDecVec('addr2', '0', 2, '0', 1),
      makeDualDecVec('addr3', '0', 3, '0', 0),
    ]);
  }

  // 12) 74LS147 10-to-4 Decimal Priority Encoder
  if (icDef.id === '74147') {
    const inputNames = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8', 'I9'];
    const outputNames = ['/A', '/B', '/C', '/D'];
    const make147Vec = (id: string, activeLowNums: number[], expectedDigit: number) => {
      const inputs: Record<string, '0' | '1'> = {};
      for (let n = 1; n <= 9; n++) {
        inputs[`I${n}`] = activeLowNums.includes(n) ? '0' : '1';
      }
      const expected: Record<string, '0' | '1'> = {
        '/A': (expectedDigit & 1) === 1 ? '0' : '1',
        '/B': (expectedDigit & 2) === 2 ? '0' : '1',
        '/C': (expectedDigit & 4) === 4 ? '0' : '1',
        '/D': (expectedDigit & 8) === 8 ? '0' : '1',
      };
      return {
        id,
        label:
          activeLowNums.length === 0
            ? 'None active → /D/C/B/A = 1111'
            : `I${Math.max(...activeLowNums)}=0 → BCD /${expectedDigit}`,
        inputs,
        expected,
      };
    };

    return buildMultiPinCheckCircuit(icDef, targetComp, boardId, boardName, inputNames, outputNames, [
      make147Vec('none', [], 0),
      make147Vec('i1', [1], 1),
      make147Vec('i4-pri', [1, 4], 4),
      make147Vec('i8-pri', [4, 8], 8),
      make147Vec('i9-pri', [1, 8, 9], 9),
    ]);
  }

  // 13) 74LS148 8-to-3 Line Priority Encoder
  if (icDef.id === '74148') {
    const inputNames = ['I0', 'I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', '/EI'];
    const outputNames = ['/A0', '/A1', '/A2', '/GS', '/EO'];
    const make148Vec = (
      id: string,
      ei: '0' | '1',
      activeLowNums: number[],
      expectedDigit: number | null
    ) => {
      const inputs: Record<string, '0' | '1'> = { '/EI': ei };
      for (let n = 0; n <= 7; n++) {
        inputs[`I${n}`] = activeLowNums.includes(n) ? '0' : '1';
      }
      const d = expectedDigit ?? 0;
      const disabled = ei === '1';
      const noneActive = !disabled && expectedDigit === null;
      const expected: Record<string, '0' | '1'> = {
        '/A0': disabled || noneActive ? '1' : (d & 1) === 1 ? '0' : '1',
        '/A1': disabled || noneActive ? '1' : (d & 2) === 2 ? '0' : '1',
        '/A2': disabled || noneActive ? '1' : (d & 4) === 4 ? '0' : '1',
        '/GS': disabled || noneActive ? '1' : '0',
        '/EO': noneActive ? '0' : '1',
      };
      return {
        id,
        label: disabled
          ? 'Disabled (/EI=1) → All 1'
          : noneActive
            ? 'Enabled, None Active → /EO=0'
            : `Enabled I${expectedDigit}=0 → /A=${expectedDigit}, /GS=0`,
        inputs,
        expected,
      };
    };

    return buildMultiPinCheckCircuit(icDef, targetComp, boardId, boardName, inputNames, outputNames, [
      make148Vec('dis', '1', [7], null),
      make148Vec('none', '0', [], null),
      make148Vec('i0', '0', [0], 0),
      make148Vec('i4-pri', '0', [0, 4], 4),
      make148Vec('i7-pri', '0', [0, 4, 7], 7),
    ]);
  }

  // 14) 74LS151 8-to-1 Multiplexer
  if (icDef.id === '74151') {
    const inputNames = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'B', 'C', '/G'];
    const outputNames = ['Y', '/Y'];
    const make151Vec = (id: string, g: '0' | '1', sel: number, activeVal: '0' | '1') => {
      const inputs: Record<string, '0' | '1'> = {
        '/G': g,
        A: (sel & 1) === 1 ? '1' : '0',
        B: (sel & 2) === 2 ? '1' : '0',
        C: (sel & 4) === 4 ? '1' : '0',
      };
      for (let i = 0; i < 8; i++) {
        inputs[`D${i}`] = g === '1' ? '1' : i === sel ? activeVal : activeVal === '1' ? '0' : '1';
      }
      const y: '0' | '1' = g === '1' ? '0' : activeVal;
      const yn: '0' | '1' = y === '1' ? '0' : '1';
      return {
        id,
        label: g === '1' ? 'Strobe Disabled (/G=1) → Y=0' : `Select D${sel}=${activeVal} → Y=${y}`,
        inputs,
        expected: { Y: y, '/Y': yn },
      };
    };

    return buildMultiPinCheckCircuit(icDef, targetComp, boardId, boardName, inputNames, outputNames, [
      make151Vec('dis', '1', 0, '1'),
      make151Vec('d0-0', '0', 0, '0'),
      ...Array.from({ length: 8 }, (_, ch) => make151Vec(`d${ch}-1`, '0', ch, '1')),
    ]);
  }

  // 15) 74LS153 Dual 4-to-1 Multiplexer
  if (icDef.id === '74153') {
    const inputNames = [
      'A',
      'B',
      '1/G',
      '1C0',
      '1C1',
      '1C2',
      '1C3',
      '2/G',
      '2C0',
      '2C1',
      '2C2',
      '2C3',
    ];
    const outputNames = ['1Y', '2Y'];
    const make153Vec = (
      id: string,
      g1: '0' | '1',
      g2: '0' | '1',
      sel: number,
      p1: ('0' | '1')[],
      p2: ('0' | '1')[]
    ) => {
      const inputs: Record<string, '0' | '1'> = {
        A: (sel & 1) === 1 ? '1' : '0',
        B: (sel & 2) === 2 ? '1' : '0',
        '1/G': g1,
        '1C0': p1[0],
        '1C1': p1[1],
        '1C2': p1[2],
        '1C3': p1[3],
        '2/G': g2,
        '2C0': p2[0],
        '2C1': p2[1],
        '2C2': p2[2],
        '2C3': p2[3],
      };
      const expected: Record<string, '0' | '1'> = {
        '1Y': g1 === '1' ? '0' : p1[sel],
        '2Y': g2 === '1' ? '0' : p2[sel],
      };
      return {
        id,
        label:
          g1 === '1' && g2 === '1'
            ? 'Both Disabled → 1Y=0, 2Y=0'
            : `Sel=${sel} → 1Y=${p1[sel]}, 2Y=${p2[sel]}`,
        inputs,
        expected,
      };
    };

    const p1: ('0' | '1')[] = ['1', '0', '1', '0'];
    const p2: ('0' | '1')[] = ['0', '1', '0', '1'];
    return buildMultiPinCheckCircuit(icDef, targetComp, boardId, boardName, inputNames, outputNames, [
      make153Vec('dis', '1', '1', 0, ['1', '1', '1', '1'], ['1', '1', '1', '1']),
      make153Vec('s0', '0', '0', 0, p1, p2),
      make153Vec('s1', '0', '0', 1, p1, p2),
      make153Vec('s2', '0', '0', 2, p1, p2),
      make153Vec('s3', '0', '0', 3, p1, p2),
    ]);
  }

  // 16) 74LS157 Quad 2-to-1 Multiplexer
  if (icDef.id === '74157') {
    const inputNames = ['SEL', '/G', '1A', '2A', '3A', '4A', '1B', '2B', '3B', '4B'];
    const outputNames = ['1Y', '2Y', '3Y', '4Y'];
    return buildMultiPinCheckCircuit(icDef, targetComp, boardId, boardName, inputNames, outputNames, [
      {
        id: 'dis',
        label: 'Strobe Disabled (/G=1) → 0000',
        inputs: {
          SEL: '0',
          '/G': '1',
          '1A': '1',
          '2A': '1',
          '3A': '1',
          '4A': '1',
          '1B': '1',
          '2B': '1',
          '3B': '1',
          '4B': '1',
        },
        expected: { '1Y': '0', '2Y': '0', '3Y': '0', '4Y': '0' },
      },
      {
        id: 'sel-a',
        label: 'SEL=0 → Outputs A (1010)',
        inputs: {
          SEL: '0',
          '/G': '0',
          '1A': '1',
          '2A': '0',
          '3A': '1',
          '4A': '0',
          '1B': '0',
          '2B': '1',
          '3B': '0',
          '4B': '1',
        },
        expected: { '1Y': '1', '2Y': '0', '3Y': '1', '4Y': '0' },
      },
      {
        id: 'sel-b',
        label: 'SEL=1 → Outputs B (0101)',
        inputs: {
          SEL: '1',
          '/G': '0',
          '1A': '1',
          '2A': '0',
          '3A': '1',
          '4A': '0',
          '1B': '0',
          '2B': '1',
          '3B': '0',
          '4B': '1',
        },
        expected: { '1Y': '0', '2Y': '1', '3Y': '0', '4Y': '1' },
      },
    ]);
  }

  const compArchBuilt = buildComputerArchSelfTestCircuit(icDef, targetComp, boardId, boardName);
  if (compArchBuilt) {
    return compArchBuilt;
  }

  throw new Error(`IC "${icDef.number}" has no test metadata`);
}

/**
 * Physical Breadboard Self-Test runner for a single selected IC.
 * Dynamically reads the IC definition (pin roles, power pins, and truth-table/logic model)
 * from the IC Library, reuses or places one IC cleanly without duplicates, wires real
 * VCC/GND, inputs/clock, and output LEDs without overlapping connections, and runs
 * simulateBreadboard across all verification vectors.
 */
export function runTrainerSelfTest(target: SelfTestTargetInput): SelfTestReport {
  const capability = getSelfTestCapability(target.icId, target.options?.icDefinition);
  if (!capability.supported) {
    throw new Error(capability.reason);
  }
  const icDef = capability.icDef;

  const requestedKit: KitType = target.kit ?? 'standard';
  const baseComponents = target.components ?? [];
  const baseWires = target.wires ?? [];
  const simulate = target.options?.simulate ?? simulateBreadboard;

  // Reuse the selected IC if already placed; otherwise find an already-placed IC of that type
  // or place a single new non-overlapping IC using the shared placement rules.
  let targetComp: BreadboardComponent | undefined;
  if (target.componentId) {
    targetComp = baseComponents.find(
      (c) => c.id === target.componentId && c.kind === 'IC' && getICById(c.icId)?.id === icDef.id
    );
  }
  if (!targetComp) {
    targetComp = baseComponents.find((c) => c.kind === 'IC' && getICById(c.icId)?.id === icDef.id);
  }

  let nextComponents: BreadboardComponent[];
  if (targetComp) {
    nextComponents = [...baseComponents];
  } else {
    const slot = findFreeSlotForIC(icDef, baseComponents, requestedKit);
    const icNumberIndex = baseComponents.filter((c) => c.kind === 'IC').length + 1;
    targetComp = {
      id: `st-${slot.boardId}-ic-${icDef.id}`,
      kind: 'IC',
      icId: icDef.id,
      label: `U${icNumberIndex}: ${icDef.number}`,
      ...(slot.boardId !== 'core' ? { boardId: slot.boardId } : {}),
      col: slot.col,
      row: 'E',
    };
    nextComponents = [...baseComponents, targetComp];
  }

  const boardId: BoardId = targetComp.boardId ?? 'core';
  const effectiveKit: KitType =
    boardId !== 'core' || requestedKit === 'extended' ? 'extended' : 'standard';

  const built = buildTargetICTestCircuit(icDef, targetComp);
  const transformed = target.options?.transformCircuitForBoard
    ? target.options.transformCircuitForBoard(boardId, [targetComp], built.wires)
    : { components: [targetComp], wires: built.wires };

  const activeTargetComp = transformed.components[0] ?? targetComp;
  nextComponents = nextComponents.map((c) =>
    c.id === targetComp!.id ? activeTargetComp : c
  );

  // Strip old Self-Test wires and any existing wires connected to targetComp's pin strips
  // or the test's signal sockets/LEDs so repeated clicks or pre-wired presets never create
  // duplicate or conflicting connections.
  const targetPinStripKeys = new Set(
    getComponentPinPlacements(activeTargetComp).map((p) => getHoleStripKey(p.holeId))
  );
  const newStripPairs = new Set(
    transformed.wires.map((w) => makeStripPairKey(w.from, w.to))
  );

  const preservedWires = baseWires.filter((w) => {
    if (w.id.startsWith('st-')) return false;
    if (
      targetPinStripKeys.has(getHoleStripKey(w.from)) ||
      targetPinStripKeys.has(getHoleStripKey(w.to))
    ) {
      return false;
    }
    if (built.usedSignalEndpoints.has(w.from) || built.usedSignalEndpoints.has(w.to)) {
      return false;
    }
    if (newStripPairs.has(makeStripPairKey(w.from, w.to))) {
      return false;
    }
    return true;
  });

  const finalWires: BreadboardWire[] = [...preservedWires, ...transformed.wires];

  const { steps, trainerState, finalMemory } = built.verify(
    activeTargetComp,
    nextComponents,
    finalWires,
    effectiveKit,
    simulate
  );

  const passedCount = steps.filter((s) => s.pass).length;
  const boardSummary: SelfTestBoardSummary = {
    boardId,
    boardName: built.boardName,
    passedCount,
    totalCount: steps.length,
    allPass: steps.every((s) => s.pass),
    steps,
  };

  return {
    kit: effectiveKit,
    icId: icDef.id,
    icNumber: icDef.number,
    testedComponentId: activeTargetComp.id,
    allPass: boardSummary.allPass,
    passedCount,
    totalCount: steps.length,
    boards: [boardSummary],
    steps,
    components: nextComponents,
    wires: finalWires,
    trainerState,
    finalMemory,
  };
}
