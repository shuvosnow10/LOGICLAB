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
  createDefaultTrainerState,
  getComponentPinPlacements,
  makeTerminalHoleId,
  parseHoleId,
  simulateBreadboard,
} from './breadboardEngine';

export interface CompArchSelfTestStepResult {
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

export interface CompArchBuiltCircuit {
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
    steps: CompArchSelfTestStepResult[];
    trainerState: TrainerPanelState;
    finalMemory?: BreadboardSimMemory;
  };
}

export const COMPUTER_ARCH_SELF_TEST_IC_IDS = new Set([
  '7495',
  '74164',
  '74165',
  '74173',
  '74194',
  '74244',
  '74245',
  '74273',
  '74374',
  '7492',
  '74161',
  '74163',
  '74190',
  '74191',
  '74192',
  '74193',
  'ne555',
  '74189',
  '6116',
  '6264',
  '28c16',
  '28c64',
]);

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
  '#22C55E',
  '#E11D48',
];

function getPowerHole(boardId: BoardId, polarity: 'VCC' | 'GND'): HoleId {
  if (boardId === 'core') {
    return polarity === 'VCC' ? 'P:VCC_POST' : 'P:GND_POST';
  }
  return boardId === 'bb2'
    ? (`BB2-PWR:${polarity}:1` as HoleId)
    : (`BB3-PWR:${polarity}:1` as HoleId);
}

function getRailHole(boardId: BoardId, polarity: 'POS' | 'NEG', idx: number): HoleId {
  const clamped = Math.max(1, Math.min(50, idx));
  const rail = polarity === 'POS' ? 'TOP_POS' : 'BOT_NEG';
  if (boardId === 'bb2') return `BB2-R:${rail}:${clamped}` as HoleId;
  if (boardId === 'bb3') return `BB3-R:${rail}:${clamped}` as HoleId;
  return `R:${rail}:${clamped}` as HoleId;
}

function findPin(icDef: ICDefinition, name: string): number {
  const p = icDef.pins.find((pin) => pin.name === name);
  if (!p) throw new Error(`Missing pin "${name}" on ${icDef.number}`);
  return p.number;
}

function allocPinHole(
  comp: BreadboardComponent,
  pinNumber: number,
  usedHoles: Set<HoleId>,
  mode: 'power' | 'signal'
): HoleId {
  const pl = getComponentPinPlacements(comp).find((p) => p.pinNumber === pinNumber);
  if (!pl) throw new Error(`Missing placement for pin ${pinNumber}`);
  const parsed = parseHoleId(pl.holeId);
  if (!parsed || parsed.kind !== 'TERMINAL') {
    throw new Error(`Pin ${pinNumber} is not on a terminal strip`);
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

function mkWire(
  id: string,
  from: HoleId,
  to: HoleId,
  color: string,
  label: string
): BreadboardWire {
  return { id, from, to, color, label };
}

function mkPowerWires(
  icDef: ICDefinition,
  targetComp: BreadboardComponent,
  boardId: BoardId,
  usedHoles: Set<HoleId>
): BreadboardWire[] {
  const vccPin = icDef.pins.find((p) => p.direction === 'VCC')!.number;
  const gndPin = icDef.pins.find((p) => p.direction === 'GND')!.number;
  return [
    mkWire(
      `st-${boardId}-${icDef.id}-vcc`,
      getPowerHole(boardId, 'VCC'),
      allocPinHole(targetComp, vccPin, usedHoles, 'power'),
      '#EF4444',
      `${icDef.number} VCC`
    ),
    mkWire(
      `st-${boardId}-${icDef.id}-gnd`,
      getPowerHole(boardId, 'GND'),
      allocPinHole(targetComp, gndPin, usedHoles, 'power'),
      '#334155',
      `${icDef.number} GND`
    ),
  ];
}

function hasPower(res: ReturnType<typeof simulateBreadboard>, compId: string): boolean {
  const p = res.poweredICs[compId];
  return Boolean(p?.hasVcc && p?.hasGnd);
}

function diagnoseStepFailure(
  res: ReturnType<typeof simulateBreadboard>,
  compId: string,
  icDef: ICDefinition,
  pinNums: number[],
  expectedStates: LogicState[],
  actualStates: LogicState[],
  powered: boolean
): { badConnections: string[]; suggestedFix: string } {
  if (!powered) {
    const pwr = res.poweredICs[compId];
    const missing: string[] = [];
    if (!pwr?.hasVcc) missing.push(`${icDef.number} VCC pin`);
    if (!pwr?.hasGnd) missing.push(`${icDef.number} GND pin`);
    return {
      badConnections: missing,
      suggestedFix: `Connect ${missing.join(' and ')} solidly to +5V and GND power rails.`,
    };
  }
  if (res.shortCircuitDetected) {
    return {
      badConnections: ['Bus / Output Contention'],
      suggestedFix: 'Disable conflicting output enables (/OE, /G, /CS) before driving shared lines.',
    };
  }
  const bad: string[] = [];
  pinNums.forEach((pn, idx) => {
    if (actualStates[idx] !== expectedStates[idx]) {
      const pinName = icDef.pins.find((p) => p.number === pn)?.name ?? `Pin ${pn}`;
      bad.push(`Pin ${pn} (${pinName}): expected ${expectedStates[idx]}, got ${actualStates[idx]}`);
    }
  });
  return {
    badConnections: bad,
    suggestedFix: `Inspect wiring on ${bad.slice(0, 2).join('; ') || `${icDef.number} signal/control pins`}.`,
  };
}

function wireStandardTestHarness(
  icDef: ICDefinition,
  targetComp: BreadboardComponent,
  boardId: BoardId,
  usedHoles: Set<HoleId>,
  usedEndpoints: Set<HoleId>,
  inputNames: string[],
  outputNames: string[],
  options?: {
    clockPinName?: string;
    tieLowNames?: string[];
    tieHighNames?: string[];
  }
): {
  wires: BreadboardWire[];
  inPins: Record<string, number>;
  outPins: Record<string, number>;
  clockPin?: number;
} {
  const wires = mkPowerWires(icDef, targetComp, boardId, usedHoles);
  const inPins: Record<string, number> = {};
  const outPins: Record<string, number> = {};
  let railIdx = 2;

  inputNames.forEach((name, idx) => {
    const pn = findPin(icDef, name);
    inPins[name] = pn;
    const sw = `P:SW_${idx}` as HoleId;
    usedEndpoints.add(sw);
    wires.push(
      mkWire(
        `st-${boardId}-${icDef.id}-in-${idx}`,
        sw,
        allocPinHole(targetComp, pn, usedHoles, 'signal'),
        SIGNAL_COLORS[idx % SIGNAL_COLORS.length],
        `S${idx} -> ${name}`
      )
    );
  });

  (options?.tieLowNames ?? []).forEach((name, idx) => {
    const pn = findPin(icDef, name);
    const rh = getRailHole(boardId, 'NEG', railIdx++);
    wires.push(
      mkWire(
        `st-${boardId}-${icDef.id}-low-${idx}`,
        rh,
        allocPinHole(targetComp, pn, usedHoles, 'signal'),
        '#334155',
        `${name} -> GND`
      )
    );
  });

  (options?.tieHighNames ?? []).forEach((name, idx) => {
    const pn = findPin(icDef, name);
    const rh = getRailHole(boardId, 'POS', railIdx++);
    wires.push(
      mkWire(
        `st-${boardId}-${icDef.id}-high-${idx}`,
        rh,
        allocPinHole(targetComp, pn, usedHoles, 'signal'),
        '#EF4444',
        `${name} -> +5V`
      )
    );
  });

  let clockPin: number | undefined;
  if (options?.clockPinName) {
    clockPin = findPin(icDef, options.clockPinName);
    usedEndpoints.add('P:CLK_OUT');
    wires.push(
      mkWire(
        `st-${boardId}-${icDef.id}-clk`,
        'P:CLK_OUT',
        allocPinHole(targetComp, clockPin, usedHoles, 'signal'),
        '#3B82F6',
        `CLK -> ${options.clockPinName}`
      )
    );
  }

  outputNames.forEach((name, idx) => {
    const pn = findPin(icDef, name);
    outPins[name] = pn;
    const led = `P:LED_${idx}` as HoleId;
    usedEndpoints.add(led);
    wires.push(
      mkWire(
        `st-${boardId}-${icDef.id}-out-${idx}`,
        allocPinHole(targetComp, pn, usedHoles, 'signal'),
        led,
        idx % 2 === 0 ? '#00E5A0' : '#F59E0B',
        `${name} -> L${idx}`
      )
    );
  });

  return { wires, inPins, outPins, clockPin };
}

export function buildComputerArchSelfTestCircuit(
  icDef: ICDefinition,
  targetComp: BreadboardComponent,
  boardId: BoardId,
  boardName: string
): CompArchBuiltCircuit | null {
  if (!COMPUTER_ARCH_SELF_TEST_IC_IDS.has(icDef.id)) return null;

  const usedHoles = new Set<HoleId>();
  const usedEndpoints = new Set<HoleId>();

  // 1) 74LS95 4-Bit Parallel-Access Shift Register
  if (icDef.id === '7495') {
    const inputNames = ['MODE', 'SER', 'A', 'B', 'C', 'D', 'CLK1'];
    const outputNames = ['QA', 'QB', 'QC', 'QD'];
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      outputNames,
      { clockPinName: 'CLK2' }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();

        const runStep = (
          id: string,
          label: string,
          sw: Record<number, '0' | '1'>,
          clk2: '0' | '1',
          exp: LogicState[]
        ) => {
          const t: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: clk2,
          };
          Object.entries(sw).forEach(([k, v]) => {
            t.switches[Number(k)] = v;
          });
          lastTrainer = t;
          const res = simulate(allComps, allWires, true, true, t, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const outPinNums = outputNames.map((n) => h.outPins[n]);
          const actuals = outPinNums.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass =
            powered &&
            actuals.every((a, i) => a === exp[i] && Boolean(res.trainerOutputs.leds[i]?.lit) === (exp[i] === '1'));
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPinNums, exp, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-7495-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] 74LS95 ${label}`,
            expected: exp[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        // Prime CLK2=1, load ABCD=1010 on CLK2↓
        runStep('prime-load', 'MODE=1 Prepare Parallel Load 1010', { 0: '1', 1: '0', 2: '1', 3: '0', 4: '1', 5: '0', 6: '1' }, '1', ['0', '0', '0', '0']);
        runStep('load-1010', 'MODE=1 CLK2↓ Parallel Load ABCD=1010', { 0: '1', 1: '0', 2: '1', 3: '0', 4: '1', 5: '0', 6: '1' }, '0', ['1', '0', '1', '0']);
        // Shift right on CLK1↓ (SER=1) -> 1, 1, 0, 1
        runStep('shift-clk1', 'MODE=0 CLK1↓ Shift Right SER=1 → 1101', { 0: '0', 1: '1', 2: '1', 3: '0', 4: '1', 5: '0', 6: '0' }, '0', ['1', '1', '0', '1']);

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 2) 74LS164 8-Bit SIPO Shift Register
  if (icDef.id === '74164') {
    const inputNames = ['/CLR', 'A', 'B'];
    const outputNames = ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH'];
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      outputNames,
      { clockPinName: 'CLK' }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPinNums = outputNames.map((n) => h.outPins[n]);

        const stepPhase = (
          id: string,
          label: string,
          clr: '0' | '1',
          a: '0' | '1',
          b: '0' | '1',
          edge: boolean,
          exp: LogicState[]
        ) => {
          const base: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '0',
          };
          base.switches[0] = clr;
          base.switches[1] = a;
          base.switches[2] = b;
          if (edge) {
            simMem = simulate(allComps, allWires, true, true, base, simMem, kit).nextMemory;
          }
          const evalT: TrainerPanelState = { ...base, clockState: edge ? '1' : '0' };
          lastTrainer = evalT;
          const res = simulate(allComps, allWires, true, true, evalT, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const actuals = outPinNums.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass =
            powered &&
            actuals.every((v, i) => v === exp[i] && Boolean(res.trainerOutputs.leds[i]?.lit) === (exp[i] === '1'));
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPinNums, exp, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-74164-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] 74LS164 ${label}`,
            expected: exp[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        stepPhase('clr', 'Async /CLR=0 → 00000000', '0', '1', '1', false, Array(8).fill('0'));
        stepPhase('s1', 'CLK↑ (A=1,B=1) → QA=1', '1', '1', '1', true, ['1', '0', '0', '0', '0', '0', '0', '0']);
        stepPhase('s2', 'CLK↑ (A=0,B=1) → QA=0, QB=1', '1', '0', '1', true, ['0', '1', '0', '0', '0', '0', '0', '0']);
        stepPhase('s3', 'CLK↑ (A=1,B=1) → QA=1, QB=0, QC=1', '1', '1', '1', true, ['1', '0', '1', '0', '0', '0', '0', '0']);

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 3) 74LS165 8-Bit PISO Shift Register
  if (icDef.id === '74165') {
    const inputNames = ['SH/LD', 'CLK INH', 'SER', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const outputNames = ['QH', '/QH'];
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      outputNames,
      { clockPinName: 'CLK' }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPinNums = [h.outPins['QH'], h.outPins['/QH']];

        const runPiso = (
          id: string,
          label: string,
          shLd: '0' | '1',
          inh: '0' | '1',
          ser: '0' | '1',
          byteVal: number, // MSB=H..LSB=A
          edge: boolean,
          expQh: LogicState
        ) => {
          const base: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '0',
          };
          base.switches[0] = shLd;
          base.switches[1] = inh;
          base.switches[2] = ser;
          for (let i = 0; i < 8; i++) {
            base.switches[3 + i] = ((byteVal >> i) & 1) === 1 ? '1' : '0';
          }
          if (edge) {
            simMem = simulate(allComps, allWires, true, true, base, simMem, kit).nextMemory;
          }
          const evalT: TrainerPanelState = { ...base, clockState: edge ? '1' : '0' };
          lastTrainer = evalT;
          const res = simulate(allComps, allWires, true, true, evalT, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const expQb: LogicState = expQh === '1' ? '0' : '1';
          const actuals = outPinNums.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass =
            powered &&
            actuals[0] === expQh &&
            actuals[1] === expQb &&
            Boolean(res.trainerOutputs.leds[0]?.lit) === (expQh === '1');
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPinNums, [expQh, expQb], actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-74165-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] 74LS165 ${label}`,
            expected: expQh,
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        // Load 0b10100000 (H=1, G=0, F=1) -> QH=1
        runPiso('load', 'SH/LD=0 Async Load (H=1,G=0,F=1) → QH=1', '0', '0', '0', 0b10100000, false, '1');
        // Hold when CLK INH=1 even on CLK↑
        runPiso('inh', 'CLK INH=1 Hold on CLK↑ → QH=1', '1', '1', '0', 0b10100000, true, '1');
        // Shift out G (=0) on CLK↑
        runPiso('shift1', 'CLK↑ Shift #1 (G=0) → QH=0', '1', '0', '0', 0b10100000, true, '0');
        // Shift out F (=1) on CLK↑
        runPiso('shift2', 'CLK↑ Shift #2 (F=1) → QH=1', '1', '0', '0', 0b10100000, true, '1');

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 4) 74LS173 4-Bit 3-State D Register
  if (icDef.id === '74173') {
    const inputNames = ['CLR', '/IE1', '/IE2', '/OE1', '/OE2', '1D', '2D', '3D', '4D'];
    const outputNames = ['1Q', '2Q', '3Q', '4Q'];
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      outputNames,
      { clockPinName: 'CLK' }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPinNums = outputNames.map((n) => h.outPins[n]);

        const run173 = (
          id: string,
          label: string,
          cfg: { clr: '0' | '1'; ie: '0' | '1'; oe: '0' | '1'; d: ('0' | '1')[]; edge: boolean },
          exp: LogicState[]
        ) => {
          const base: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '0',
          };
          base.switches[0] = cfg.clr;
          base.switches[1] = cfg.ie;
          base.switches[2] = '0';
          base.switches[3] = cfg.oe;
          base.switches[4] = '0';
          cfg.d.forEach((v, i) => {
            base.switches[5 + i] = v;
          });
          if (cfg.edge) {
            simMem = simulate(allComps, allWires, true, true, base, simMem, kit).nextMemory;
          }
          const evalT: TrainerPanelState = { ...base, clockState: cfg.edge ? '1' : '0' };
          lastTrainer = evalT;
          const res = simulate(allComps, allWires, true, true, evalT, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const actuals = outPinNums.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && actuals.every((v, i) => v === exp[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPinNums, exp, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-74173-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] 74LS173 ${label}`,
            expected: exp[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        run173('clr', 'Async CLR=1 → 0000', { clr: '1', ie: '0', oe: '0', d: ['1', '1', '1', '1'], edge: false }, ['0', '0', '0', '0']);
        run173('load', '/IE=0 CLK↑ Load 1010 → 1010', { clr: '0', ie: '0', oe: '0', d: ['1', '0', '1', '0'], edge: true }, ['1', '0', '1', '0']);
        run173('hold', '/IE=1 CLK↑ Hold → Still 1010', { clr: '0', ie: '1', oe: '0', d: ['0', '1', '0', '1'], edge: true }, ['1', '0', '1', '0']);
        run173('hiz', '/OE=1 → Hi-Z (Z)', { clr: '0', ie: '1', oe: '1', d: ['0', '1', '0', '1'], edge: false }, ['Z', 'Z', 'Z', 'Z']);
        run173('re-en', '/OE=0 Re-Enable → Restores 1010', { clr: '0', ie: '1', oe: '0', d: ['0', '1', '0', '1'], edge: false }, ['1', '0', '1', '0']);

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 5) 74LS194 Bidirectional Universal Shift Register
  if (icDef.id === '74194') {
    const inputNames = ['/CLR', 'S0', 'S1', 'SR', 'SL', 'A', 'B', 'C', 'D'];
    const outputNames = ['QA', 'QB', 'QC', 'QD'];
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      outputNames,
      { clockPinName: 'CLK' }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPinNums = outputNames.map((n) => h.outPins[n]);

        const run194 = (
          id: string,
          label: string,
          clr: '0' | '1',
          s1: '0' | '1',
          s0: '0' | '1',
          sr: '0' | '1',
          sl: '0' | '1',
          edge: boolean,
          exp: LogicState[]
        ) => {
          const base: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '0',
          };
          base.switches[0] = clr;
          base.switches[1] = s0;
          base.switches[2] = s1;
          base.switches[3] = sr;
          base.switches[4] = sl;
          base.switches[5] = '1';
          base.switches[6] = '0';
          base.switches[7] = '1';
          base.switches[8] = '0';
          if (edge) {
            simMem = simulate(allComps, allWires, true, true, base, simMem, kit).nextMemory;
          }
          const evalT: TrainerPanelState = { ...base, clockState: edge ? '1' : '0' };
          lastTrainer = evalT;
          const res = simulate(allComps, allWires, true, true, evalT, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const actuals = outPinNums.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && actuals.every((v, i) => v === exp[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPinNums, exp, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-74194-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] 74LS194 ${label}`,
            expected: exp[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        run194('clr', '/CLR=0 Clear → 0000', '0', '0', '0', '0', '0', false, ['0', '0', '0', '0']);
        run194('load', 'S1S0=11 CLK↑ Load 1010 → 1010', '1', '1', '1', '0', '0', true, ['1', '0', '1', '0']);
        run194('shr', 'S1S0=01 CLK↑ Shift Right (SR=0) → 0101', '1', '0', '1', '0', '0', true, ['0', '1', '0', '1']);
        run194('shl', 'S1S0=10 CLK↑ Shift Left (SL=1) → 1011', '1', '1', '0', '0', '1', true, ['1', '0', '1', '1']);
        run194('hold', 'S1S0=00 CLK↑ Hold → 1011', '1', '0', '0', '0', '0', true, ['1', '0', '1', '1']);

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 6) 74LS244 Octal 3-State Buffer
  if (icDef.id === '74244') {
    const inputNames = ['1/G', '1A1', '1A2', '1A3', '1A4', '2/G', '2A1', '2A2', '2A3', '2A4'];
    const outputNames = ['1Y1', '1Y2', '1Y3', '1Y4', '2Y1', '2Y2', '2Y3', '2Y4'];
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      outputNames
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPinNums = outputNames.map((n) => h.outPins[n]);

        const run244 = (
          id: string,
          label: string,
          g1: '0' | '1',
          g2: '0' | '1',
          aBits: ('0' | '1')[],
          exp: LogicState[]
        ) => {
          const t = createDefaultTrainerState();
          t.switches[0] = g1;
          t.switches[5] = g2;
          for (let i = 0; i < 4; i++) {
            t.switches[1 + i] = aBits[i];
            t.switches[6 + i] = aBits[4 + i];
          }
          lastTrainer = t;
          const res = simulate(allComps, allWires, true, true, t, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const actuals = outPinNums.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && actuals.every((v, i) => v === exp[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPinNums, exp, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-74244-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] 74LS244 ${label}`,
            expected: exp[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        run244('hiz', '1/G=1, 2/G=1 → All Hi-Z (Z)', '1', '1', ['1', '0', '1', '0', '1', '1', '0', '0'], Array(8).fill('Z'));
        run244('bank1', '1/G=0, 2/G=1 → Bank1=1010, Bank2=Z', '0', '1', ['1', '0', '1', '0', '1', '1', '0', '0'], ['1', '0', '1', '0', 'Z', 'Z', 'Z', 'Z']);
        run244('both', '1/G=0, 2/G=0 → Both Banks Drive', '0', '0', ['0', '1', '0', '1', '1', '1', '0', '1'], ['0', '1', '0', '1', '1', '1', '0', '1']);

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 7) 74LS245 Octal Bidirectional Bus Transceiver
  if (icDef.id === '74245') {
    const inputNames = ['/G', 'DIR', 'A1', 'A2', 'A3', 'A4'];
    const outputNames = ['B1', 'B2', 'B3', 'B4'];
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      outputNames,
      { tieLowNames: ['A5', 'A6', 'A7', 'A8'] }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const bPins = outputNames.map((n) => h.outPins[n]);

        const runAtoB = (id: string, label: string, g: '0' | '1', dir: '0' | '1', a: ('0' | '1')[], exp: LogicState[]) => {
          const t = createDefaultTrainerState();
          t.switches[0] = g;
          t.switches[1] = dir;
          a.forEach((v, i) => {
            t.switches[2 + i] = v;
          });
          lastTrainer = t;
          const res = simulate(allComps, allWires, true, true, t, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const actuals = bPins.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && !res.shortCircuitDetected && actuals.every((v, i) => v === exp[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, bPins, exp, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-74245-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] 74LS245 ${label}`,
            expected: exp[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        // Check isolated reverse B->A first on a separate wire copy so A->B harness remains clean at end
        const revHoles = new Set<HoleId>();
        const revUnused = new Set<HoleId>();
        const revHarness = wireStandardTestHarness(
          icDef,
          comp,
          boardId,
          revHoles,
          revUnused,
          ['/G', 'DIR', 'B1', 'B2', 'B3', 'B4'],
          ['A1', 'A2', 'A3', 'A4'],
          { tieLowNames: ['B5', 'B6', 'B7', 'B8'] }
        );
        const revComps = allComps;
        const revWires = [
          ...allWires.filter((w) => !w.id.startsWith(`st-${boardId}-74245`)),
          ...revHarness.wires,
        ];
        const revT = createDefaultTrainerState();
        revT.switches[0] = '0';
        revT.switches[1] = '0'; // DIR=0 -> B->A
        revT.switches[2] = '1';
        revT.switches[3] = '0';
        revT.switches[4] = '1';
        revT.switches[5] = '0';
        const revRes = simulate(revComps, revWires, true, true, revT, undefined, kit);
        const aPins = ['A1', 'A2', 'A3', 'A4'].map((n) => revHarness.outPins[n]);
        const revActuals = aPins.map((pn) => revRes.pinStates[`${comp.id}:${pn}`] ?? 'Z');
        const revExp: LogicState[] = ['1', '0', '1', '0'];
        const revPowered = hasPower(revRes, comp.id);
        const revPass = revPowered && !revRes.shortCircuitDetected && revActuals.every((v, i) => v === revExp[i]);

        runAtoB('hiz', '/G=1 Isolation → B Hi-Z (Z)', '1', '1', ['1', '0', '1', '0'], ['Z', 'Z', 'Z', 'Z']);
        steps.push({
          id: `${boardId}-74245-b2a`,
          boardId,
          boardName,
          label: `[${boardName}] 74LS245 /G=0, DIR=0 (B→A) 1010 → A1..A4`,
          expected: '1',
          actual: revActuals[0],
          ledOn: Boolean(revRes.trainerOutputs.leds[0]?.lit),
          pass: revPass,
          ...(!revPass ? diagnoseStepFailure(revRes, comp.id, icDef, aPins, revExp, revActuals, revPowered) : {}),
        });
        runAtoB('a2b', '/G=0, DIR=1 (A→B) 1010 → B1..B4', '0', '1', ['1', '0', '1', '0'], ['1', '0', '1', '0']);

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 8) 74LS273 Octal D Register with /CLR
  // 9) 74LS374 Octal 3-State D Register
  if (icDef.id === '74273' || icDef.id === '74374') {
    const is273 = icDef.id === '74273';
    const ctrlName = is273 ? '/CLR' : '/OE';
    const inputNames = [ctrlName, '1D', '2D', '3D', '4D', '5D', '6D', '7D', '8D'];
    const outputNames = ['1Q', '2Q', '3Q', '4Q', '5Q', '6Q', '7Q', '8Q'];
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      inputNames,
      outputNames,
      { clockPinName: 'CLK' }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPinNums = outputNames.map((n) => h.outPins[n]);

        const run8Reg = (
          id: string,
          label: string,
          ctrl: '0' | '1',
          d: LogicState[],
          edge: boolean,
          exp: LogicState[]
        ) => {
          const base: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '0',
          };
          base.switches[0] = ctrl;
          d.forEach((v, i) => {
            base.switches[1 + i] = v === '1' ? '1' : '0';
          });
          if (edge) {
            simMem = simulate(allComps, allWires, true, true, base, simMem, kit).nextMemory;
          }
          const evalT: TrainerPanelState = { ...base, clockState: edge ? '1' : '0' };
          lastTrainer = evalT;
          const res = simulate(allComps, allWires, true, true, evalT, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const actuals = outPinNums.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && actuals.every((v, i) => v === exp[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPinNums, exp, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-${icDef.id}-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] ${icDef.number} ${label}`,
            expected: exp[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        if (is273) {
          run8Reg('clr', '/CLR=0 Clear → 00000000', '0', Array(8).fill('1'), false, Array(8).fill('0'));
          run8Reg('load1', 'CLK↑ Latch 10101010', '1', ['1', '0', '1', '0', '1', '0', '1', '0'], true, ['1', '0', '1', '0', '1', '0', '1', '0']);
          run8Reg('hold', 'Hold without edge → 10101010', '1', Array(8).fill('0'), false, ['1', '0', '1', '0', '1', '0', '1', '0']);
        } else {
          run8Reg('load', '/OE=0 CLK↑ Latch 11001010', '0', ['1', '1', '0', '0', '1', '0', '1', '0'], true, ['1', '1', '0', '0', '1', '0', '1', '0']);
          run8Reg('hiz', '/OE=1 → Hi-Z (Z)', '1', Array(8).fill('0'), false, Array(8).fill('Z'));
          run8Reg('re-en', '/OE=0 → Drives 11001010', '0', Array(8).fill('0'), false, ['1', '1', '0', '0', '1', '0', '1', '0']);
        }

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 10) 74LS92 Divide-by-12 Ripple Counter (Mod-2 & Mod-6)
  if (icDef.id === '7492') {
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      ['R0(1)', 'R0(2)'],
      ['QA', 'QB', 'QC', 'QD'],
      { clockPinName: 'CKA' }
    );
    const pinQA = findPin(icDef, 'QA');
    const pinCKB = findPin(icDef, 'CKB');
    const cascadeWire = mkWire(
      `st-${boardId}-7492-cascade`,
      allocPinHole(targetComp, pinQA, usedHoles, 'signal'),
      allocPinHole(targetComp, pinCKB, usedHoles, 'signal'),
      '#7C5CFF',
      '7492 QA -> CKB'
    );

    return {
      boardId,
      boardName,
      wires: [...h.wires, cascadeWire],
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const bitPins = ['QA', 'QB', 'QC', 'QD'].map((n) => h.outPins[n]);

        const step92 = (id: string, label: string, r0: '0' | '1', clocks: number, expVal: number) => {
          const base: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '1',
          };
          base.switches[0] = r0;
          base.switches[1] = r0;
          let res = simulate(allComps, allWires, true, true, base, simMem, kit);
          simMem = res.nextMemory;
          lastTrainer = base;
          for (let k = 0; k < clocks; k++) {
            simMem = simulate(allComps, allWires, true, true, { ...base, clockState: '1' }, simMem, kit).nextMemory;
            lastTrainer = { ...base, clockState: '0' };
            res = simulate(allComps, allWires, true, true, lastTrainer, simMem, kit);
            simMem = res.nextMemory;
          }
          const powered = hasPower(res, comp.id);
          const expBits: LogicState[] = [0, 1, 2, 3].map((b) => (((expVal >> b) & 1) === 1 ? '1' : '0'));
          const actuals = bitPins.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && actuals.every((v, i) => v === expBits[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, bitPins, expBits, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-7492-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] 74LS92 ${label}`,
            expected: expBits[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        step92('reset', 'Reset R0=1 → 0000', '1', 0, 0);
        step92('c1', 'CKA↓ #1 → 0001 (1)', '0', 1, 1);
        step92('c6', 'CKA↓ #6 → 1000 (Mod-6 jump)', '0', 5, 8); // QD=1,QC=0,QB=0,QA=0
        step92('c11', 'CKA↓ #11 → 1101', '0', 5, 13);
        step92('wrap', 'CKA↓ #12 Rollover → 0000', '0', 1, 0);

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 11 & 12) 74LS161 & 74LS163 4-Bit Synchronous Binary Counters
  if (icDef.id === '74161' || icDef.id === '74163') {
    const isSyncClr = icDef.id === '74163';
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      ['/CLR', '/LOAD', 'ENP', 'ENT', 'A', 'B', 'C', 'D'],
      ['QA', 'QB', 'QC', 'QD', 'RCO'],
      { clockPinName: 'CLK' }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPins = ['QA', 'QB', 'QC', 'QD', 'RCO'].map((n) => h.outPins[n]);

        const stepSyncCnt = (
          id: string,
          label: string,
          clr: '0' | '1',
          load: '0' | '1',
          enp: '0' | '1',
          ent: '0' | '1',
          val: number,
          risingClocks: number,
          expQ: number,
          expRco: '0' | '1'
        ) => {
          const base: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '0',
          };
          base.switches[0] = clr;
          base.switches[1] = load;
          base.switches[2] = enp;
          base.switches[3] = ent;
          for (let b = 0; b < 4; b++) base.switches[4 + b] = ((val >> b) & 1) === 1 ? '1' : '0';

          let res = simulate(allComps, allWires, true, true, base, simMem, kit);
          simMem = res.nextMemory;
          lastTrainer = base;
          for (let k = 0; k < risingClocks; k++) {
            simMem = simulate(allComps, allWires, true, true, { ...base, clockState: '0' }, simMem, kit).nextMemory;
            lastTrainer = { ...base, clockState: '1' };
            res = simulate(allComps, allWires, true, true, lastTrainer, simMem, kit);
            simMem = res.nextMemory;
          }
          const powered = hasPower(res, comp.id);
          const expStates: LogicState[] = [
            ...[0, 1, 2, 3].map((b) => (((expQ >> b) & 1) === 1 ? '1' : '0') as LogicState),
            expRco,
          ];
          const actuals = outPins.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && actuals.every((v, i) => v === expStates[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPins, expStates, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-${icDef.id}-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] ${icDef.number} ${label}`,
            expected: expStates[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        stepSyncCnt(
          'clear',
          isSyncClr ? '/CLR=0 CLK↑ Sync Reset → 0' : '/CLR=0 Async Reset → 0',
          '0',
          '1',
          '1',
          '1',
          0,
          isSyncClr ? 1 : 0,
          0,
          '0'
        );
        stepSyncCnt('load14', '/LOAD=0 CLK↑ Preset 14 (1110)', '1', '0', '1', '1', 14, 1, 14, '0');
        stepSyncCnt('cnt15', 'CLK↑ Increment → 15 & RCO=1', '1', '1', '1', '1', 14, 1, 15, '1');
        stepSyncCnt('hold', 'ENP=0 CLK↑ Hold 15 (RCO=1)', '1', '1', '0', '1', 14, 1, 15, '1');
        stepSyncCnt('wrap0', 'CLK↑ Rollover 15→0 & RCO=0', '1', '1', '1', '1', 14, 1, 0, '0');

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 13 & 14) 74LS190 & 74LS191 Up/Down Counters
  if (icDef.id === '74190' || icDef.id === '74191') {
    const isBcd = icDef.id === '74190';
    const maxVal = isBcd ? 9 : 15;
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      ['/LOAD', '/CTEN', 'D/U', 'A', 'B', 'C', 'D'],
      ['QA', 'QB', 'QC', 'QD', 'MAX/MIN', '/RCO'],
      { clockPinName: 'CLK' }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPins = ['QA', 'QB', 'QC', 'QD', 'MAX/MIN', '/RCO'].map((n) => h.outPins[n]);

        const stepUpDn = (
          id: string,
          label: string,
          load: '0' | '1',
          cten: '0' | '1',
          du: '0' | '1',
          preset: number,
          clocks: number,
          endClkLow: boolean,
          expQ: number,
          expMaxMin: '0' | '1',
          expRco: '0' | '1'
        ) => {
          const base: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '0',
          };
          base.switches[0] = load;
          base.switches[1] = cten;
          base.switches[2] = du;
          for (let b = 0; b < 4; b++) base.switches[3 + b] = ((preset >> b) & 1) === 1 ? '1' : '0';
          let res = simulate(allComps, allWires, true, true, base, simMem, kit);
          simMem = res.nextMemory;
          lastTrainer = base;
          for (let k = 0; k < clocks; k++) {
            simMem = simulate(allComps, allWires, true, true, { ...base, clockState: '0' }, simMem, kit).nextMemory;
            lastTrainer = { ...base, clockState: '1' };
            res = simulate(allComps, allWires, true, true, lastTrainer, simMem, kit);
            simMem = res.nextMemory;
          }
          if (endClkLow) {
            lastTrainer = { ...base, clockState: '0' };
            res = simulate(allComps, allWires, true, true, lastTrainer, simMem, kit);
            simMem = res.nextMemory;
          }
          const powered = hasPower(res, comp.id);
          const expStates: LogicState[] = [
            ...[0, 1, 2, 3].map((b) => (((expQ >> b) & 1) === 1 ? '1' : '0') as LogicState),
            expMaxMin,
            expRco,
          ];
          const actuals = outPins.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && actuals.every((v, i) => v === expStates[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPins, expStates, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-${icDef.id}-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] ${icDef.number} ${label}`,
            expected: expStates[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        stepUpDn('load-max', `/LOAD=0 Async Preset ${maxVal}`, '0', '0', '0', maxVal, 0, true, maxVal, '1', '0');
        stepUpDn('wrap-up', `CLK↑ Count Up ${maxVal}→0`, '1', '0', '0', maxVal, 1, false, 0, '0', '1');
        stepUpDn('up-1', 'CLK↑ Count Up 0→1', '1', '0', '0', 0, 1, false, 1, '0', '1');
        stepUpDn('dn-0', 'D/U=1 CLK↑ Count Down 1→0 (MAX/MIN=1)', '1', '0', '1', 0, 1, true, 0, '1', '0');
        stepUpDn('dn-wrap', `D/U=1 CLK↑ Borrow Wrap 0→${maxVal}`, '1', '0', '1', 0, 1, false, maxVal, '0', '1');

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 15 & 16) 74LS192 & 74LS193 Dual-Clock Up/Down Counters
  if (icDef.id === '74192' || icDef.id === '74193') {
    const isBcd = icDef.id === '74192';
    const maxVal = isBcd ? 9 : 15;
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      ['CLR', '/LOAD', 'DOWN', 'A', 'B', 'C', 'D'],
      ['QA', 'QB', 'QC', 'QD', '/CO', '/BO'],
      { clockPinName: 'UP' }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPins = ['QA', 'QB', 'QC', 'QD', '/CO', '/BO'].map((n) => h.outPins[n]);

        const runDual = (
          id: string,
          label: string,
          clr: '0' | '1',
          load: '0' | '1',
          preset: number,
          pulsePin: 'NONE' | 'UP' | 'DOWN',
          expQ: number,
          expCo: '0' | '1',
          expBo: '0' | '1'
        ) => {
          const base: TrainerPanelState = {
            ...createDefaultTrainerState(),
            clockMode: 'RUN',
            clockRunning: false,
            clockState: '1',
          };
          base.switches[0] = clr;
          base.switches[1] = load;
          base.switches[2] = '1'; // DOWN idle HIGH
          for (let b = 0; b < 4; b++) base.switches[3 + b] = ((preset >> b) & 1) === 1 ? '1' : '0';

          let res: ReturnType<typeof simulateBreadboard>;
          if (pulsePin === 'UP') {
            simMem = simulate(allComps, allWires, true, true, { ...base, clockState: '0' }, simMem, kit).nextMemory;
            lastTrainer = { ...base, clockState: '1' };
            res = simulate(allComps, allWires, true, true, lastTrainer, simMem, kit);
            simMem = res.nextMemory;
          } else if (pulsePin === 'DOWN') {
            const dnLow = { ...base, switches: [...base.switches] as ('0' | '1')[] };
            dnLow.switches[2] = '0';
            simMem = simulate(allComps, allWires, true, true, dnLow, simMem, kit).nextMemory;
            lastTrainer = base; // DOWN rises 0->1 while UP=1
            res = simulate(allComps, allWires, true, true, lastTrainer, simMem, kit);
            simMem = res.nextMemory;
          } else {
            lastTrainer = base;
            res = simulate(allComps, allWires, true, true, base, simMem, kit);
            simMem = res.nextMemory;
          }

          const powered = hasPower(res, comp.id);
          const expStates: LogicState[] = [
            ...[0, 1, 2, 3].map((b) => (((expQ >> b) & 1) === 1 ? '1' : '0') as LogicState),
            expCo,
            expBo,
          ];
          const actuals = outPins.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && actuals.every((v, i) => v === expStates[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPins, expStates, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-${icDef.id}-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] ${icDef.number} ${label}`,
            expected: expStates[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        runDual('clr', 'CLR=1 Clear → 0', '1', '1', 0, 'NONE', 0, '1', '1');
        runDual('up1', 'UP↑ Increment 0→1', '0', '1', 0, 'UP', 1, '1', '1');
        runDual('load-max', `/LOAD=0 Async Preset ${maxVal}`, '0', '0', maxVal, 'NONE', maxVal, '1', '1');
        runDual('up-wrap', `UP↑ Carry Rollover ${maxVal}→0`, '0', '1', 0, 'UP', 0, '1', '1');
        runDual('dn-wrap', `DOWN↑ Borrow Rollover 0→${maxVal}`, '0', '1', 0, 'DOWN', maxVal, '1', '1');

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 17) NE555 Precision Timer
  if (icDef.id === 'ne555') {
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      ['/RST', 'TRIG', 'THR'],
      ['OUT', 'DISCH']
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPins = [h.outPins['OUT'], h.outPins['DISCH']];

        const step555 = (
          id: string,
          label: string,
          rst: '0' | '1',
          trig: '0' | '1',
          thr: '0' | '1',
          expOut: LogicState,
          expDisch: LogicState
        ) => {
          const t = createDefaultTrainerState();
          t.switches[0] = rst;
          t.switches[1] = trig;
          t.switches[2] = thr;
          lastTrainer = t;
          const res = simulate(allComps, allWires, true, true, t, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const actuals = outPins.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass =
            powered &&
            actuals[0] === expOut &&
            actuals[1] === expDisch &&
            Boolean(res.trainerOutputs.leds[0]?.lit) === (expOut === '1');
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPins, [expOut, expDisch], actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-ne555-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] NE555 ${label}`,
            expected: expOut,
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        step555('rst', '/RST=0 → OUT=0, DISCH=0', '0', '0', '0', '0', '0');
        step555('trig', 'TRIG=0, THR=0 → Set OUT=1, DISCH=Z', '1', '0', '0', '1', 'Z');
        step555('hold-hi', 'TRIG=1, THR=0 → Hold OUT=1', '1', '1', '0', '1', 'Z');
        step555('thr', 'TRIG=1, THR=1 → Reset OUT=0, DISCH=0', '1', '1', '1', '0', '0');

        // Also test astable RC bridge mode (Pin 2 TRIG <-> Pin 6 THR bridged without static override)
        const astHoles = new Set<HoleId>();
        const astWires = [
          ...mkPowerWires(icDef, comp, boardId, astHoles),
          mkWire(
            `st-${boardId}-ne555-ast-rst`,
            getRailHole(boardId, 'POS', 2),
            allocPinHole(comp, 4, astHoles, 'signal'),
            '#EF4444',
            '/RST -> +5V'
          ),
          mkWire(
            `st-${boardId}-ne555-ast-bridge`,
            allocPinHole(comp, 2, astHoles, 'signal'),
            allocPinHole(comp, 6, astHoles, 'signal'),
            '#7C5CFF',
            'TRIG <-> THR'
          ),
          mkWire(
            `st-${boardId}-ne555-ast-out`,
            allocPinHole(comp, 3, astHoles, 'signal'),
            'P:LED_0',
            '#00E5A0',
            'OUT -> L0'
          ),
        ];
        const ast0 = simulate(allComps, astWires, true, true, { ...createDefaultTrainerState(), ne555Phase: '0' }, undefined, kit);
        const ast1 = simulate(allComps, astWires, true, true, { ...createDefaultTrainerState(), ne555Phase: '1' }, ast0.nextMemory, kit);
        const astPass =
          hasPower(ast1, comp.id) &&
          ast0.pinStates[`${comp.id}:3`] === '0' &&
          ast1.pinStates[`${comp.id}:3`] === '1';
        steps.push({
          id: `${boardId}-ne555-astable`,
          boardId,
          boardName,
          label: `[${boardName}] NE555 Astable Bridge (Pin2=Pin6) Toggles 0→1`,
          expected: '1',
          actual: ast1.pinStates[`${comp.id}:3`] ?? 'Z',
          ledOn: Boolean(ast1.trainerOutputs.leds[0]?.lit),
          pass: astPass,
          ...(!astPass
            ? {
                badConnections: ['TRIG (Pin 2) / THR (Pin 6) / OUT (Pin 3)'],
                suggestedFix: 'Verify Pin 4 (/RST) is HIGH and Pin 2 is bridged to Pin 6 for astable mode.',
              }
            : {}),
        });

        // Re-settle final step with OUT=1 so LED L0 shows clear ON result on board
        step555('final-set', 'TRIG=0 Final Pulse → OUT=1 (L0 ON)', '1', '0', '0', '1', 'Z');

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 18) 74LS189 16 x 4 Static RAM
  if (icDef.id === '74189') {
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      ['/CS', '/WE', 'A0', 'A1', 'A2', 'A3', 'D1', 'D2', 'D3', 'D4'],
      ['/O1', '/O2', '/O3', '/O4']
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPins = ['/O1', '/O2', '/O3', '/O4'].map((n) => h.outPins[n]);

        const step189 = (
          id: string,
          label: string,
          cs: '0' | '1',
          we: '0' | '1',
          addr: number,
          data: number,
          exp: LogicState[]
        ) => {
          const t = createDefaultTrainerState();
          t.switches[0] = cs;
          t.switches[1] = we;
          for (let b = 0; b < 4; b++) {
            t.switches[2 + b] = ((addr >> b) & 1) === 1 ? '1' : '0';
            t.switches[6 + b] = ((data >> b) & 1) === 1 ? '1' : '0';
          }
          lastTrainer = t;
          const res = simulate(allComps, allWires, true, true, t, simMem, kit);
          simMem = res.nextMemory;
          const powered = hasPower(res, comp.id);
          const actuals = outPins.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && actuals.every((v, i) => v === exp[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPins, exp, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-74189-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] 74LS189 ${label}`,
            expected: exp[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        step189('wr-a2', 'Write Mem[2]=0101 (/CS=0,/WE=0 → Hi-Z)', '0', '0', 2, 0b0101, ['Z', 'Z', 'Z', 'Z']);
        step189('wr-a5', 'Write Mem[5]=1010 (/CS=0,/WE=0 → Hi-Z)', '0', '0', 5, 0b1010, ['Z', 'Z', 'Z', 'Z']);
        step189('hiz', '/CS=1 Deselect → Hi-Z (Z)', '1', '1', 2, 0, ['Z', 'Z', 'Z', 'Z']);
        // Inverted outputs: ~0101 = 1010 (bit0=0,bit1=1,bit2=0,bit3=1 -> ['0','1','0','1']? Wait: 0b0101 -> D1=1,D2=0,D3=1,D4=0 => /O1=0,/O2=1,/O3=0,/O4=1)
        step189('rd-a2', 'Read Mem[2] → Inverted /O=0101', '0', '1', 2, 0, ['0', '1', '0', '1']);
        // 0b1010 -> D1=0,D2=1,D3=0,D4=1 => /O1=1,/O2=0,/O3=1,/O4=0
        step189('rd-a5', 'Read Mem[5] → Inverted /O=1010', '0', '1', 5, 0, ['1', '0', '1', '0']);

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  // 19..22) 6116, 6264, 28C16, 28C64 Bytewide SRAM & EEPROM
  if (icDef.id === '6116' || icDef.id === '6264' || icDef.id === '28c16' || icDef.id === '28c64') {
    const is28Pin = icDef.id === '6264' || icDef.id === '28c64';
    const isEeprom = icDef.id === '28c16' || icDef.id === '28c64';
    const hasCs2 = icDef.id === '6264';
    const ceName = icDef.id === '6264' ? '/CS1' : '/CE';
    const unusedAddrNames = is28Pin
      ? ['A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A11', 'A12']
      : ['A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10'];

    // Main read/display harness: A0..A3 + /CE + /OE + /WE on S0..S6, I/O0..I/O3 -> L0..L3
    const h = wireStandardTestHarness(
      icDef,
      targetComp,
      boardId,
      usedHoles,
      usedEndpoints,
      [ceName, '/OE', '/WE', 'A0', 'A1', 'A2', 'A3'],
      ['I/O0', 'I/O1', 'I/O2', 'I/O3'],
      {
        tieLowNames: unusedAddrNames,
        tieHighNames: hasCs2 ? ['CS2'] : [],
      }
    );

    return {
      boardId,
      boardName,
      wires: h.wires,
      usedSignalEndpoints: usedEndpoints,
      verify: (comp, allComps, allWires, kit, simulate) => {
        const steps: CompArchSelfTestStepResult[] = [];
        let simMem: BreadboardSimMemory | undefined;
        let lastTrainer = createDefaultTrainerState();
        const outPins = ['I/O0', 'I/O1', 'I/O2', 'I/O3'].map((n) => h.outPins[n]);

        // Separate isolated write harness (wires S7..S14 to I/O0..I/O7 when /WE=0 & /OE=1)
        const wrHoles = new Set<HoleId>();
        const wrUnused = new Set<HoleId>();
        const wrHarness = wireStandardTestHarness(
          icDef,
          comp,
          boardId,
          wrHoles,
          wrUnused,
          [
            ceName,
            '/OE',
            '/WE',
            'A0',
            'A1',
            'A2',
            'A3',
            'I/O0',
            'I/O1',
            'I/O2',
            'I/O3',
            'I/O4',
            'I/O5',
            'I/O6',
            'I/O7',
          ],
          [],
          {
            tieLowNames: unusedAddrNames,
            tieHighNames: hasCs2 ? ['CS2'] : [],
          }
        );
        const wrWires = [
          ...allWires.filter((w) => !w.id.startsWith(`st-${boardId}-${icDef.id}`)),
          ...wrHarness.wires,
        ];

        const writeAddr = (addr: number, byteVal: number) => {
          const t = createDefaultTrainerState();
          t.switches[0] = '0'; // /CE = 0
          t.switches[1] = '1'; // /OE = 1
          t.switches[2] = '0'; // /WE = 0 (Write)
          for (let b = 0; b < 4; b++) t.switches[3 + b] = ((addr >> b) & 1) === 1 ? '1' : '0';
          for (let b = 0; b < 8; b++) t.switches[7 + b] = ((byteVal >> b) & 1) === 1 ? '1' : '0';
          const res = simulate(allComps, wrWires, true, true, t, simMem, kit);
          simMem = res.nextMemory;
          return res;
        };

        const checkRead = (
          id: string,
          label: string,
          ce: '0' | '1',
          oe: '0' | '1',
          addr: number,
          exp: LogicState[],
          powerOn = true
        ) => {
          const t = createDefaultTrainerState();
          t.switches[0] = ce;
          t.switches[1] = oe;
          t.switches[2] = '1'; // /WE = 1 (Read)
          for (let b = 0; b < 4; b++) t.switches[3 + b] = ((addr >> b) & 1) === 1 ? '1' : '0';
          lastTrainer = t;
          const res = simulate(allComps, allWires, powerOn, true, t, simMem, kit);
          simMem = res.nextMemory;
          if (!powerOn) return;
          const powered = hasPower(res, comp.id);
          const actuals = outPins.map((pn) => res.pinStates[`${comp.id}:${pn}`] ?? 'Z');
          const pass = powered && !res.shortCircuitDetected && actuals.every((v, i) => v === exp[i]);
          const diag = !pass
            ? diagnoseStepFailure(res, comp.id, icDef, outPins, exp, actuals, powered)
            : undefined;
          steps.push({
            id: `${boardId}-${icDef.id}-${id}`,
            boardId,
            boardName,
            label: `[${boardName}] ${icDef.number} ${label}`,
            expected: exp[0],
            actual: actuals[0],
            ledOn: Boolean(res.trainerOutputs.leds[0]?.lit),
            pass,
            ...(diag ? diag : {}),
          });
        };

        const wRes = writeAddr(1, 0b00001010); // bit0=0,bit1=1,bit2=0,bit3=1
        writeAddr(2, 0b00000101); // bit0=1,bit1=0,bit2=1,bit3=0
        const wrPass = hasPower(wRes, comp.id) && !wRes.shortCircuitDetected;
        steps.push({
          id: `${boardId}-${icDef.id}-write`,
          boardId,
          boardName,
          label: `[${boardName}] ${icDef.number} Write Addr[1]=0x0A, Addr[2]=0x05`,
          expected: 'Z',
          actual: wRes.pinStates[`${comp.id}:${h.outPins['I/O0']}`] ?? 'Z',
          ledOn: false,
          pass: wrPass,
          ...(!wrPass ? diagnoseStepFailure(wRes, comp.id, icDef, outPins, ['Z', 'Z', 'Z', 'Z'], ['X', 'X', 'X', 'X'], hasPower(wRes, comp.id)) : {}),
        });

        checkRead('hiz-ce', `${ceName}=1 Standby → Hi-Z (Z)`, '1', '0', 1, ['Z', 'Z', 'Z', 'Z']);
        checkRead('hiz-oe', '/OE=1 Output Disable → Hi-Z (Z)', '0', '1', 1, ['Z', 'Z', 'Z', 'Z']);
        checkRead('rd-a1', 'Read Addr[1] → 1010 (I/O0..3 = 0101)', '0', '0', 1, ['0', '1', '0', '1']);
        if (isEeprom) {
          checkRead('pwr-off', 'Power Off', '0', '0', 2, ['0', '0', '0', '0'], false);
          checkRead('nv-retain', 'Power Back ON → Non-Volatile Retain Addr[2]=0x05', '0', '0', 2, ['1', '0', '1', '0'], true);
        } else {
          checkRead('rd-a2', 'Read Addr[2] → 0101 (I/O0..3 = 1010)', '0', '0', 2, ['1', '0', '1', '0']);
        }

        return { steps, trainerState: lastTrainer, finalMemory: simMem };
      },
    };
  }

  return null;
}
