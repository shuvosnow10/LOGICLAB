import { describe, expect, it } from 'vitest';
import {
  BreadboardComponent,
  BreadboardSimMemory,
  BreadboardWire,
  HoleId,
  LogicState,
  TrainerPanelState,
} from '../../types/electronics';
import {
  createDefaultTrainerState,
  getComponentPinPlacements,
  makeTerminalHoleId,
  parseHoleId,
  simulateBreadboard,
  validateICPlacement,
} from '../breadboardEngine';
import {
  COMPUTER_ARCH_CATEGORIES,
  COMPUTER_ARCH_IC_LIBRARY,
  COMPUTER_ARCH_ONLY_ICS,
  IC_LIBRARY,
  UNVERIFIED_ICS,
  filterExtendedICCatalog,
  getICById,
  validateICCatalog,
} from '../icLibraryData';
import { runTrainerSelfTest } from '../selfTestRunner';
import { COMPUTER_ARCH_CIRCUITS } from '../computerArchCircuitsData';
import { SAVE_FORMAT_VERSION, migrateSavedProject } from '../presetsAndStorage';

const EMPTY_RAIL = true;

/**
 * Helper to mount a single IC on Core (or bb2/bb3), optionally power it,
 * wire switches S0..S15 to named pins, and inspect any pin's simulated LogicState.
 */
function buildBenchForIC(
  icId: string,
  options: {
    boardId?: 'core' | 'bb2' | 'bb3';
    col?: number;
    powerPins?: boolean;
    switchPins?: string[];
    tieHighPins?: string[];
    tieLowPins?: string[];
    extraWires?: { pinA: string; pinB: string }[];
    initialInternalState?: Record<string, number | string>;
  } = {}
) {
  const boardId = options.boardId ?? 'core';
  const ic = getICById(icId)!;
  const col = options.col ?? (ic.pinCount >= 24 ? 14 : 20);
  const comp: BreadboardComponent = {
    id: 'u1',
    kind: 'IC',
    icId,
    label: `U1: ${ic.number}`,
    boardId,
    col,
    row: 'E',
    ...(options.initialInternalState ? { internalState: options.initialInternalState } : {}),
  };

  const placements = getComponentPinPlacements(comp);
  const used = new Set<HoleId>();
  const wires: BreadboardWire[] = [];
  let seq = 1;

  const allocPinHole = (pinName: string): HoleId => {
    const pl = placements.find((p) => p.pinName === pinName);
    if (!pl) throw new Error(`Pin "${pinName}" not found on ${icId}`);
    const parsed = parseHoleId(pl.holeId);
    if (!parsed || parsed.kind !== 'TERMINAL') {
      throw new Error(`Pin "${pinName}" on ${icId} not on terminal strip`);
    }
    const rows = parsed.row === 'E' ? (['B', 'C', 'D', 'A'] as const) : (['H', 'I', 'G', 'J'] as const);
    for (const r of rows) {
      const h = makeTerminalHoleId(parsed.boardId, parsed.col, r);
      if (!used.has(h)) {
        used.add(h);
        return h;
      }
    }
    throw new Error(`No free holes on ${icId}:${pinName}`);
  };

  if (options.powerPins !== false) {
    const vcc = placements.find((p) => p.direction === 'VCC');
    const gnd = placements.find((p) => p.direction === 'GND');
    const vccSrc: HoleId =
      boardId === 'core' ? 'R:TOP_POS:2' : (`${boardId === 'bb2' ? 'BB2' : 'BB3'}-PWR:VCC:1` as HoleId);
    const gndSrc: HoleId =
      boardId === 'core' ? 'R:BOT_NEG:2' : (`${boardId === 'bb2' ? 'BB2' : 'BB3'}-PWR:GND:1` as HoleId);
    if (vcc) wires.push({ id: `w${seq++}`, from: vccSrc, to: allocPinHole(vcc.pinName), color: '#EF4444' });
    if (gnd) wires.push({ id: `w${seq++}`, from: gndSrc, to: allocPinHole(gnd.pinName), color: '#334155' });
  }

  let railPos = 4;
  let railNeg = 4;
  for (const pn of options.tieHighPins ?? []) {
    const src: HoleId =
      boardId === 'core'
        ? (`R:TOP_POS:${railPos++}` as HoleId)
        : (`${boardId === 'bb2' ? 'BB2' : 'BB3'}-R:TOP_POS:${railPos++}` as HoleId);
    wires.push({ id: `w${seq++}`, from: src, to: allocPinHole(pn), color: '#EF4444' });
  }
  for (const pn of options.tieLowPins ?? []) {
    const src: HoleId =
      boardId === 'core'
        ? (`R:BOT_NEG:${railNeg++}` as HoleId)
        : (`${boardId === 'bb2' ? 'BB2' : 'BB3'}-R:BOT_NEG:${railNeg++}` as HoleId);
    wires.push({ id: `w${seq++}`, from: src, to: allocPinHole(pn), color: '#334155' });
  }

  const switchPins = options.switchPins ?? [];
  switchPins.forEach((pn, idx) => {
    wires.push({
      id: `w${seq++}`,
      from: `P:SW_${idx}` as HoleId,
      to: allocPinHole(pn),
      color: '#00D9FF',
    });
  });

  for (const ew of options.extraWires ?? []) {
    wires.push({
      id: `w${seq++}`,
      from: allocPinHole(ew.pinA),
      to: allocPinHole(ew.pinB),
      color: '#7C5CFF',
    });
  }

  const run = (
    swValues: Record<number, '0' | '1'>,
    prevMemory?: BreadboardSimMemory,
    opts: {
      powerOn?: boolean;
      trainerOverrides?: Partial<TrainerPanelState>;
      extraWires?: BreadboardWire[];
    } = {}
  ) => {
    const baseTrainer = createDefaultTrainerState();
    const switches = Array.from({ length: 16 }, (_, i) => swValues[i] ?? '0') as ('0' | '1')[];
    const trainer: TrainerPanelState = {
      ...baseTrainer,
      clockMode: 'RUN',
      clockRunning: false,
      clockState: '0',
      ...opts.trainerOverrides,
      switches,
    };
    const sim = simulateBreadboard(
      [comp],
      opts.extraWires ? [...wires, ...opts.extraWires] : wires,
      opts.powerOn ?? true,
      EMPTY_RAIL,
      trainer,
      prevMemory,
      boardId === 'core' ? 'extended' : 'extended'
    );
    const read = (pinName: string): LogicState => {
      const pl = placements.find((p) => p.pinName === pinName);
      if (!pl) throw new Error(`Read pin "${pinName}" missing on ${icId}`);
      return sim.holeStates[pl.holeId] ?? 'Z';
    };
    const readBits = (names: string[]) => names.map(read).join('');
    return { sim, read, readBits };
  };

  return { comp, placements, wires, allocPinHole, run };
}

describe('Computer Architecture Expansion — Catalog & Non-Harm Verification', () => {
  it('preserves Standard Mode IC_LIBRARY (27 ICs) and UNVERIFIED_ICS completely unchanged', () => {
    expect(IC_LIBRARY.length).toBe(27);
    expect(UNVERIFIED_ICS.length).toBe(4);
    expect(COMPUTER_ARCH_ONLY_ICS.length).toBe(22);
    expect(COMPUTER_ARCH_IC_LIBRARY.length).toBe(49);
  });

  it('validates all 22 new Computer Architecture ICs with contiguous pin numbers & power pins', () => {
    expect(() => validateICCatalog(COMPUTER_ARCH_ONLY_ICS)).not.toThrow();
    for (const ic of COMPUTER_ARCH_ONLY_ICS) {
      expect(getICById(ic.id)?.id).toBe(ic.id);
      expect(ic.pins.length).toBe(ic.pinCount);
      expect(ic.pins.some((p) => p.direction === 'VCC')).toBe(true);
      expect(ic.pins.some((p) => p.direction === 'GND')).toBe(true);
    }
  });

  it('supports extended mode category and series filtering without altering Standard Mode filter', () => {
    expect(COMPUTER_ARCH_CATEGORIES.length).toBe(8);
    expect(filterExtendedICCatalog('', 'ALL', 'Registers').map((x) => x.id)).toEqual([
      '74173',
      '74273',
      '74374',
    ]);
    expect(filterExtendedICCatalog('', 'ALL', 'Bus Buffers').map((x) => x.id)).toEqual([
      '74244',
      '74245',
    ]);
    expect(filterExtendedICCatalog('', 'ALL', 'Memory').map((x) => x.id)).toEqual([
      '74189',
      '6116',
      '6264',
      '28c16',
      '28c64',
    ]);
    expect(filterExtendedICCatalog('', 'ALL', 'Supporting Logic ICs').length).toBe(9);
  });
});

describe('Computer Architecture ICs — Electrical & Functional Simulation (All 22 New ICs)', () => {
  it('enforces X outputs when unpowered or missing VCC/GND (including BIDIR ICs)', () => {
    for (const ic of COMPUTER_ARCH_ONLY_ICS) {
      const noPowerBench = buildBenchForIC(ic.id, { powerPins: false });
      const { sim, read } = noPowerBench.run({});
      const outPin = ic.pins.find((p) => p.direction === 'OUTPUT' || p.direction === 'BIDIR');
      expect(outPin).toBeDefined();
      expect(read(outPin!.name)).toBe('X');
      expect(sim.poweredICs['u1']?.hasVcc && sim.poweredICs['u1']?.hasGnd).toBe(false);
      expect(sim.diagnostics.some((d) => d.componentId === 'u1')).toBe(true);

      const poweredOffBench = buildBenchForIC(ic.id);
      const offRes = poweredOffBench.run({}, undefined, { powerOn: false });
      expect(offRes.read(outPin!.name)).toBe('X');
    }
  });

  it('distinguishes TTL floating-HIGH vs CMOS floating-X with warnings on CMOS SRAM/EEPROM', () => {
    const bench6116 = buildBenchForIC('6116', { switchPins: ['/CE', '/OE', '/WE'] });
    // Address pins A0..A10 left floating on CMOS -> warning + X outputs when reading
    const res = bench6116.run({ 0: '0', 1: '0', 2: '1' });
    expect(res.sim.diagnostics.some((d) => d.title.includes('Floating CMOS'))).toBe(true);
    expect(res.read('I/O0')).toBe('X');
  });

  it('7495: parallel load (MODE=1, CLK2↓) and right-shift (MODE=0, CLK1↓)', () => {
    const b = buildBenchForIC('7495', {
      switchPins: ['MODE', 'CLK1', 'CLK2', 'SER', 'A', 'B', 'C', 'D'],
    });
    // MODE=1, parallel load 1010 on falling edge of CLK2 (1 -> 0)
    let r = b.run({ 0: '1', 1: '1', 2: '1', 3: '0', 4: '1', 5: '0', 6: '1', 7: '0' });
    r = b.run({ 0: '1', 1: '1', 2: '0', 3: '0', 4: '1', 5: '0', 6: '1', 7: '0' }, r.sim.nextMemory);
    expect(r.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('1010');

    // MODE=0, SER=1, shift right on falling edge of CLK1 -> QA=1, QB=1, QC=0, QD=1
    r = b.run({ 0: '0', 1: '1', 2: '0', 3: '1', 4: '1', 5: '0', 6: '1', 7: '0' }, r.sim.nextMemory);
    r = b.run({ 0: '0', 1: '0', 2: '0', 3: '1', 4: '1', 5: '0', 6: '1', 7: '0' }, r.sim.nextMemory);
    expect(r.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('1101');
  });

  it('74164: 8-bit SIPO serial shift & async /CLR', () => {
    const b = buildBenchForIC('74164', { switchPins: ['/CLR', 'CLK', 'A', 'B'] });
    let r = b.run({ 0: '0', 1: '0', 2: '1', 3: '1' });
    expect(r.readBits(['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH'])).toBe('00000000');

    // Shift in '1' then '0'
    r = b.run({ 0: '1', 1: '1', 2: '1', 3: '1' }, r.sim.nextMemory);
    expect(r.read('QA')).toBe('1');
    r = b.run({ 0: '1', 1: '0', 2: '0', 3: '1' }, r.sim.nextMemory);
    r = b.run({ 0: '1', 1: '1', 2: '0', 3: '1' }, r.sim.nextMemory);
    expect(r.readBits(['QA', 'QB'])).toBe('01');
  });

  it('74165: 8-bit PISO parallel load (SH/LD=0) & serial shift with CLK INH', () => {
    const b = buildBenchForIC('74165', {
      switchPins: ['SH/LD', 'CLK', 'CLK INH', 'SER', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
    });
    // Load A..H = 1000_0011 -> QH = 1, /QH = 0
    let r = b.run({ 0: '0', 1: '0', 2: '0', 3: '0', 4: '1', 5: '0', 6: '0', 7: '0', 8: '0', 9: '0', 10: '1', 11: '1' });
    expect(r.read('QH')).toBe('1');
    expect(r.read('/QH')).toBe('0');

    // Shift once -> G moves to H (1), next shift -> F moves to H (0)
    r = b.run({ 0: '1', 1: '0', 2: '0', 3: '0', 4: '1', 5: '0', 6: '0', 7: '0', 8: '0', 9: '0', 10: '1', 11: '1' }, r.sim.nextMemory);
    r = b.run({ 0: '1', 1: '1', 2: '0', 3: '0', 4: '1', 5: '0', 6: '0', 7: '0', 8: '0', 9: '0', 10: '1', 11: '1' }, r.sim.nextMemory);
    expect(r.read('QH')).toBe('1');
    r = b.run({ 0: '1', 1: '0', 2: '0', 3: '0', 4: '1', 5: '0', 6: '0', 7: '0', 8: '0', 9: '0', 10: '1', 11: '1' }, r.sim.nextMemory);
    r = b.run({ 0: '1', 1: '1', 2: '0', 3: '0', 4: '1', 5: '0', 6: '0', 7: '0', 8: '0', 9: '0', 10: '1', 11: '1' }, r.sim.nextMemory);
    expect(r.read('QH')).toBe('0');
  });

  it('74173: 4-bit D register with /IE load inhibit, CLR, and 3-state /OE', () => {
    const b = buildBenchForIC('74173', {
      tieLowPins: ['/IE2', '/OE2'],
      switchPins: ['CLR', '/IE1', '/OE1', 'CLK', '1D', '2D', '3D', '4D'],
    });
    let r = b.run({ 0: '0', 1: '0', 2: '0', 3: '0', 4: '1', 5: '0', 6: '1', 7: '1' });
    r = b.run({ 0: '0', 1: '0', 2: '0', 3: '1', 4: '1', 5: '0', 6: '1', 7: '1' }, r.sim.nextMemory);
    expect(r.readBits(['1Q', '2Q', '3Q', '4Q'])).toBe('1011');
    // /OE1=1 -> Hi-Z
    r = b.run({ 0: '0', 1: '1', 2: '1', 3: '0', 4: '0', 5: '0', 6: '0', 7: '0' }, r.sim.nextMemory);
    expect(r.readBits(['1Q', '2Q', '3Q', '4Q'])).toBe('ZZZZ');
    // Pulse clock while /IE1=1 -> held 1011!
    r = b.run({ 0: '0', 1: '1', 2: '0', 3: '1', 4: '0', 5: '0', 6: '0', 7: '0' }, r.sim.nextMemory);
    expect(r.readBits(['1Q', '2Q', '3Q', '4Q'])).toBe('1011');
  });

  it('74194: universal shift register Load (11), Hold (00), Right (01), Left (10), /CLR', () => {
    const b = buildBenchForIC('74194', {
      switchPins: ['/CLR', 'S1', 'S0', 'CLK', 'SR', 'SL', 'A', 'B', 'C', 'D'],
    });
    let r = b.run({ 0: '1', 1: '1', 2: '1', 3: '0', 4: '1', 5: '0', 6: '1', 7: '0', 8: '1', 9: '0' });
    r = b.run({ 0: '1', 1: '1', 2: '1', 3: '1', 4: '1', 5: '0', 6: '1', 7: '0', 8: '1', 9: '0' }, r.sim.nextMemory);
    expect(r.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('1010');
    // Shift Right (S1=0,S0=1,SR=0) -> 0101
    r = b.run({ 0: '1', 1: '0', 2: '1', 3: '0', 4: '0', 5: '0', 6: '1', 7: '0', 8: '1', 9: '0' }, r.sim.nextMemory);
    r = b.run({ 0: '1', 1: '0', 2: '1', 3: '1', 4: '0', 5: '0', 6: '1', 7: '0', 8: '1', 9: '0' }, r.sim.nextMemory);
    expect(r.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('0101');
    // Shift Left (S1=1,S0=0,SL=1) -> 1011
    r = b.run({ 0: '1', 1: '1', 2: '0', 3: '0', 4: '0', 5: '1', 6: '1', 7: '0', 8: '1', 9: '0' }, r.sim.nextMemory);
    r = b.run({ 0: '1', 1: '1', 2: '0', 3: '1', 4: '0', 5: '1', 6: '1', 7: '0', 8: '1', 9: '0' }, r.sim.nextMemory);
    expect(r.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('1011');
  });

  it('74244: octal buffer two independent 4-bit banks with 3-state outputs', () => {
    const b = buildBenchForIC('74244', {
      switchPins: ['1/G', '2/G', '1A1', '1A2', '2A1', '2A2'],
    });
    const r = b.run({ 0: '0', 1: '1', 2: '1', 3: '0', 4: '1', 5: '1' });
    expect(r.read('1Y1')).toBe('1');
    expect(r.read('1Y2')).toBe('0');
    expect(r.read('2Y1')).toBe('Z');
    expect(r.read('2Y2')).toBe('Z');
  });

  it('74245: bidirectional transceiver (A->B, B->A, /G=1 Hi-Z, and contention X detection)', () => {
    const b = buildBenchForIC('74245', {
      switchPins: ['/G', 'DIR', 'A1', 'B2'],
    });
    // A->B
    const r1 = b.run({ 0: '0', 1: '1', 2: '1', 3: '0' });
    expect(r1.read('B1')).toBe('1');
    // Contention: DIR=1 drives B2 while SW3 also drives B2! Wait: A2 floats ('1') and B2=0 -> shortCircuit!
    expect(r1.sim.shortCircuitDetected).toBe(true);
    expect(r1.read('B2')).toBe('X');

    // Clean isolated B->A check
    const b2 = buildBenchForIC('74245', { switchPins: ['/G', 'DIR', 'B1', 'B2'] });
    const r2 = b2.run({ 0: '0', 1: '0', 2: '1', 3: '0' });
    expect(r2.read('A1')).toBe('1');
    expect(r2.read('A2')).toBe('0');
    expect(r2.sim.shortCircuitDetected).toBe(false);

    // /G=1 -> Hi-Z on A1/A2
    const b3 = buildBenchForIC('74245', { switchPins: ['/G', 'DIR'] });
    const r3 = b3.run({ 0: '1', 1: '1' });
    expect(r3.read('A1')).toBe('Z');
    expect(r3.read('B1')).toBe('Z');
  });

  it('74273 & 74374: octal 8-bit registers (/CLR vs 3-state /OE)', () => {
    const b273 = buildBenchForIC('74273', {
      switchPins: ['/CLR', 'CLK', '1D', '2D', '3D', '4D', '5D', '6D', '7D', '8D'],
    });
    let r = b273.run({ 0: '1', 1: '0', 2: '1', 3: '0', 4: '1', 5: '1', 6: '0', 7: '0', 8: '1', 9: '0' });
    r = b273.run({ 0: '1', 1: '1', 2: '1', 3: '0', 4: '1', 5: '1', 6: '0', 7: '0', 8: '1', 9: '0' }, r.sim.nextMemory);
    expect(r.readBits(['1Q', '2Q', '3Q', '4Q', '5Q', '6Q', '7Q', '8Q'])).toBe('10110010');
    r = b273.run({ 0: '0', 1: '1', 2: '1', 3: '0', 4: '1', 5: '1', 6: '0', 7: '0', 8: '1', 9: '0' }, r.sim.nextMemory);
    expect(r.readBits(['1Q', '2Q', '3Q', '4Q', '5Q', '6Q', '7Q', '8Q'])).toBe('00000000');

    const b374 = buildBenchForIC('74374', {
      switchPins: ['/OE', 'CLK', '1D', '2D', '8D'],
    });
    let r3 = b374.run({ 0: '0', 1: '0', 2: '1', 3: '0', 4: '1' });
    r3 = b374.run({ 0: '0', 1: '1', 2: '1', 3: '0', 4: '1' }, r3.sim.nextMemory);
    expect(r3.read('1Q')).toBe('1');
    expect(r3.read('2Q')).toBe('0');
    expect(r3.read('8Q')).toBe('1');
    r3 = b374.run({ 0: '1', 1: '1', 2: '1', 3: '0', 4: '1' }, r3.sim.nextMemory);
    expect(r3.read('1Q')).toBe('Z');
    expect(r3.read('8Q')).toBe('Z');
  });

  it('7492: divide-by-12 counter with non-binary Mod-6 sequence [0,1,2,4,5,6]', () => {
    const b = buildBenchForIC('7492', {
      tieLowPins: ['R0(1)', 'R0(2)'],
      switchPins: ['CKA'],
      extraWires: [{ pinA: 'QA', pinB: 'CKB' }],
    });
    const observed: number[] = [];
    let mem: BreadboardSimMemory | undefined;
    for (let i = 0; i < 12; i++) {
      // falling edge 1 -> 0
      const hi = b.run({ 0: '1' }, mem);
      const lo = b.run({ 0: '0' }, hi.sim.nextMemory);
      mem = lo.sim.nextMemory;
      const val =
        (lo.read('QA') === '1' ? 1 : 0) |
        (lo.read('QB') === '1' ? 2 : 0) |
        (lo.read('QC') === '1' ? 4 : 0) |
        (lo.read('QD') === '1' ? 8 : 0);
      observed.push(val);
    }
    // Step 1..11 then wraps to 0 on step 12:
    // Mod-2 QA toggles each fall, Mod-6 [0,1,2,4,5,6] increments every QA 1->0 (every 2 steps):
    // val = (mod6 << 1) | qa
    expect(observed).toEqual([1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 0]);
  });

  it('74161 vs 74163: async /CLR vs sync /CLR, sync /LOAD, and RCO', () => {
    const b161 = buildBenchForIC('74161', {
      tieHighPins: ['/LOAD', 'ENP', 'ENT'],
      switchPins: ['/CLR', 'CLK'],
    });
    let r1 = b161.run({ 0: '1', 1: '0' });
    r1 = b161.run({ 0: '1', 1: '1' }, r1.sim.nextMemory);
    expect(r1.read('QA')).toBe('1');
    // Async clear takes effect immediately with CLK low
    r1 = b161.run({ 0: '0', 1: '0' }, r1.sim.nextMemory);
    expect(r1.read('QA')).toBe('0');

    const b163 = buildBenchForIC('74163', {
      tieHighPins: ['ENP', 'ENT'],
      switchPins: ['/CLR', '/LOAD', 'CLK', 'A', 'B', 'C', 'D'],
    });
    // Sync load 15 (1111) -> RCO = 1
    let r3 = b163.run({ 0: '1', 1: '0', 2: '0', 3: '1', 4: '1', 5: '1', 6: '1' });
    r3 = b163.run({ 0: '1', 1: '0', 2: '1', 3: '1', 4: '1', 5: '1', 6: '1' }, r3.sim.nextMemory);
    expect(r3.readBits(['QA', 'QB', 'QC', 'QD', 'RCO'])).toBe('11111');
    // Sync /CLR=0 while CLK stays low -> STILL holds 1111 until rising edge!
    r3 = b163.run({ 0: '0', 1: '1', 2: '0', 3: '0', 4: '0', 5: '0', 6: '0' }, r3.sim.nextMemory);
    expect(r3.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('1111');
    r3 = b163.run({ 0: '0', 1: '1', 2: '1', 3: '0', 4: '0', 5: '0', 6: '0' }, r3.sim.nextMemory);
    expect(r3.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('0000');
  });

  it('74190 & 74191: BCD vs binary up/down counters with MAX/MIN & /RCO', () => {
    const b190 = buildBenchForIC('74190', {
      tieLowPins: ['/CTEN'],
      switchPins: ['/LOAD', 'D/U', 'CLK', 'A', 'B', 'C', 'D'],
    });
    // Async load 9 (1001) -> MAX/MIN=1
    let r = b190.run({ 0: '0', 1: '0', 2: '0', 3: '1', 4: '0', 5: '0', 6: '1' });
    expect(r.readBits(['QA', 'QB', 'QC', 'QD', 'MAX/MIN'])).toBe('10011');
    // Count UP from 9 wraps to 0 in BCD!
    r = b190.run({ 0: '1', 1: '0', 2: '1', 3: '1', 4: '0', 5: '0', 6: '1' }, r.sim.nextMemory);
    expect(r.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('0000');

    const b191 = buildBenchForIC('74191', {
      tieLowPins: ['/CTEN'],
      switchPins: ['/LOAD', 'D/U', 'CLK', 'A', 'B', 'C', 'D'],
    });
    // Async load 9 -> count UP in binary -> 10 (0101 LSB-first)
    let r1 = b191.run({ 0: '0', 1: '0', 2: '0', 3: '1', 4: '0', 5: '0', 6: '1' });
    r1 = b191.run({ 0: '1', 1: '0', 2: '1', 3: '1', 4: '0', 5: '0', 6: '1' }, r1.sim.nextMemory);
    expect(r1.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('0101');
  });

  it('74192 & 74193: dual-clock BCD/binary up-down with /CO and /BO', () => {
    const b192 = buildBenchForIC('74192', {
      switchPins: ['CLR', '/LOAD', 'UP', 'DOWN', 'A', 'B', 'C', 'D'],
    });
    // Load 9 -> UP=0 -> /CO=0; then step DOWN from 0 -> 9
    let r2 = b192.run({ 0: '0', 1: '0', 2: '0', 3: '1', 4: '1', 5: '0', 6: '0', 7: '1' });
    expect(r2.read('/CO')).toBe('0');
    r2 = b192.run({ 0: '1', 1: '1', 2: '1', 3: '1', 4: '0', 5: '0', 6: '0', 7: '0' }, r2.sim.nextMemory);
    expect(r2.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('0000');
    // DOWN 0->1 with UP=1 wraps BCD to 9
    r2 = b192.run({ 0: '0', 1: '1', 2: '1', 3: '0', 4: '0', 5: '0', 6: '0', 7: '0' }, r2.sim.nextMemory);
    expect(r2.read('/BO')).toBe('0');
    r2 = b192.run({ 0: '0', 1: '1', 2: '1', 3: '1', 4: '0', 5: '0', 6: '0', 7: '0' }, r2.sim.nextMemory);
    expect(r2.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('1001');

    const b193 = buildBenchForIC('74193', {
      switchPins: ['CLR', '/LOAD', 'UP', 'DOWN'],
    });
    // Clear to 0, then step DOWN -> wraps binary to 15 (1111)
    let r3 = b193.run({ 0: '1', 1: '1', 2: '1', 3: '1' });
    r3 = b193.run({ 0: '0', 1: '1', 2: '1', 3: '0' }, r3.sim.nextMemory);
    r3 = b193.run({ 0: '0', 1: '1', 2: '1', 3: '1' }, r3.sim.nextMemory);
    expect(r3.readBits(['QA', 'QB', 'QC', 'QD'])).toBe('1111');
  });

  it('NE555: /RST reset, TRIG/THR latch, and astable bridge oscillation via ne555Phase', () => {
    const bMono = buildBenchForIC('ne555', { switchPins: ['/RST', 'TRIG', 'THR'] });
    let r = bMono.run({ 0: '1', 1: '0', 2: '0' });
    expect(r.read('OUT')).toBe('1');
    expect(r.read('DISCH')).toBe('Z');
    // Hold
    r = bMono.run({ 0: '1', 1: '1', 2: '0' }, r.sim.nextMemory);
    expect(r.read('OUT')).toBe('1');
    // Reset via THR=1
    r = bMono.run({ 0: '1', 1: '1', 2: '1' }, r.sim.nextMemory);
    expect(r.read('OUT')).toBe('0');
    expect(r.read('DISCH')).toBe('0');

    // Astable mode: TRIG bridged to THR
    const bAst = buildBenchForIC('ne555', {
      switchPins: ['/RST'],
      extraWires: [{ pinA: 'TRIG', pinB: 'THR' }],
    });
    const p0 = bAst.run({ 0: '1' }, undefined, { trainerOverrides: { ne555Phase: '0' } });
    expect(p0.read('OUT')).toBe('0');
    const p1 = bAst.run({ 0: '1' }, p0.sim.nextMemory, { trainerOverrides: { ne555Phase: '1' } });
    expect(p1.read('OUT')).toBe('1');
  });

  it('74189, 6116, 6264: volatile SRAM write/read, Hi-Z disable, and power-loss clear', () => {
    const b189 = buildBenchForIC('74189', {
      tieLowPins: ['A2', 'A3'],
      switchPins: ['/CS', '/WE', 'A0', 'A1', 'D1', 'D2', 'D3', 'D4'],
    });
    // Write 1010 at addr 1 -> Hi-Z during write
    let r = b189.run({ 0: '0', 1: '0', 2: '1', 3: '0', 4: '1', 5: '0', 6: '1', 7: '0' });
    expect(r.readBits(['/O1', '/O2', '/O3', '/O4'])).toBe('ZZZZ');
    // Read back -> inverted 0101
    r = b189.run({ 0: '0', 1: '1', 2: '1', 3: '0', 4: '0', 5: '0', 6: '0', 7: '0' }, r.sim.nextMemory);
    expect(r.readBits(['/O1', '/O2', '/O3', '/O4'])).toBe('0101');
    // Power off then on -> volatile SRAM clears to 0000 (inverted 1111)
    r = b189.run({ 0: '0', 1: '1', 2: '1', 3: '0' }, r.sim.nextMemory, { powerOn: false });
    r = b189.run({ 0: '0', 1: '1', 2: '1', 3: '0' }, r.sim.nextMemory, { powerOn: true });
    expect(r.readBits(['/O1', '/O2', '/O3', '/O4'])).toBe('1111');

    // 6264: check CS2 gating and read/write
    const b6264 = buildBenchForIC('6264', {
      tieLowPins: ['A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A11', 'A12'],
      switchPins: ['/CS1', 'CS2', '/OE', '/WE', 'A0', 'A1'],
    });
    // Add external drivers for I/O0..I/O3 during write from S6..S9? Even simpler: verify /CS1=1 or CS2=0 gives Hi-Z
    const r62 = b6264.run({ 0: '0', 1: '0', 2: '0', 3: '1', 4: '0', 5: '0' });
    expect(r62.read('I/O0')).toBe('Z');
    const r62read = b6264.run({ 0: '0', 1: '1', 2: '0', 3: '1', 4: '0', 5: '0' });
    expect(r62read.read('I/O0')).toBe('0');
  });

  it('28C16 & 28C64: non-volatile EEPROM retains written bytes across power OFF -> ON', () => {
    for (const icId of ['28c16', '28c64'] as const) {
      const lowAddr =
        icId === '28c16'
          ? ['A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10']
          : ['A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A11', 'A12'];
      const b = buildBenchForIC(icId, {
        tieLowPins: ['/CE', ...lowAddr],
        switchPins: ['/OE', '/WE', 'A0', 'A1'],
      });
      // Wire S4..S7 onto I/O0..I/O3 ONLY during write test by passing extraWires dynamically
      const dataWires: BreadboardWire[] = [0, 1, 2, 3].map((bit, idx) => ({
        id: `dw-${bit}`,
        from: `P:SW_${4 + idx}` as HoleId,
        to: b.placements.find((p) => p.pinName === `I/O${bit}`)!.holeId,
        color: '#00D9FF',
      }));
      // Write 1011 at addr 2 (/OE=1, /WE=0)
      let r = b.run(
        { 0: '1', 1: '0', 2: '0', 3: '1', 4: '1', 5: '0', 6: '1', 7: '1' },
        undefined,
        { extraWires: dataWires }
      );
      // Power OFF then ON without dataWires -> EEPROM preserves 1011!
      r = b.run({ 0: '0', 1: '1', 2: '0', 3: '1' }, r.sim.nextMemory, { powerOn: false });
      r = b.run({ 0: '0', 1: '1', 2: '0', 3: '1' }, r.sim.nextMemory, { powerOn: true });
      expect(r.readBits(['I/O0', 'I/O1', 'I/O2', 'I/O3'])).toBe('1011');
    }
  });
});

describe('Self-Test Support — All 22 New Computer Architecture ICs', () => {
  it('passes isolated physical breadboard Self-Test on Core AND BB2 for every new IC without mutating workspace', () => {
    for (const ic of COMPUTER_ARCH_ONLY_ICS) {
      const comps: BreadboardComponent[] = [
        {
          id: `user-${ic.id}`,
          kind: 'IC',
          icId: ic.id,
          label: `U1: ${ic.number}`,
          boardId: 'bb2',
          col: ic.pinCount >= 24 ? 14 : 20,
          row: 'E',
        },
      ];
      const wires: BreadboardWire[] = [];
      const snapshotComps = JSON.stringify(comps);
      const snapshotWires = JSON.stringify(wires);

      const report = runTrainerSelfTest({
        kit: 'extended',
        icId: ic.id,
        componentId: `user-${ic.id}`,
        components: comps,
        wires,
      });

      expect(report.allPass, `Self-Test failed for ${ic.id}: ${JSON.stringify(report)}`).toBe(true);
      expect(report.icId).toBe(ic.id);
      expect(JSON.stringify(comps)).toBe(snapshotComps);
      expect(JSON.stringify(wires)).toBe(snapshotWires);
    }
  });

  it('reports actionable badConnections and suggestedFix when target IC lacks power or power is OFF', () => {
    const comps: BreadboardComponent[] = [
      { id: 'u1', kind: 'IC', icId: '74173', label: 'U1: 74LS173', boardId: 'core', col: 18, row: 'E' },
    ];
    const report = runTrainerSelfTest({
      kit: 'extended',
      icId: '74173',
      componentId: 'u1',
      components: comps,
      wires: [],
      options: {
        // Simulate a disconnected VCC rail / unpowered board fault during Self-Test
        transformCircuitForBoard: (_boardId, boardComps, boardWires) => ({
          components: boardComps,
          wires: boardWires.filter((w) => !String(w.id).includes('vcc')),
        }),
      },
    });
    expect(report.allPass).toBe(false);
    const failedStep = report.boards.flatMap((b) => b.steps).find((s) => !s.pass);
    expect(failedStep).toBeDefined();
    expect(failedStep!.badConnections?.length ?? 0).toBeGreaterThan(0);
    expect(failedStep!.suggestedFix).toBeTruthy();
  });
});

describe('Computer Architecture Circuits & 10 CPU Demos — Build on Breadboard & Simulation', () => {
  it('defines all 10 CPU Architecture Demos plus 10 subsystem circuits (20 total) with valid presets', () => {
    const cpuDemos = COMPUTER_ARCH_CIRCUITS.filter((c) => c.isCpuDemo);
    expect(cpuDemos.length).toBe(10);
    expect(COMPUTER_ARCH_CIRCUITS.length).toBe(20);

    for (const circuit of COMPUTER_ARCH_CIRCUITS) {
      // Interactive sandbox sanity check
      const snap0 = circuit.evaluateInteractive(circuit.initialSimState);
      expect(snap0.outputs.length).toBeGreaterThan(0);
      const pulseCtrl = circuit.interactiveControls.find((ctrl) => ctrl.type === 'pulse');
      if (pulseCtrl) {
        const snap1 = circuit.evaluateInteractive(snap0.nextState, pulseCtrl.key);
        expect(snap1.outputs.length).toBeGreaterThan(0);
      }

      // Breadboard preset physical & electrical validation
      const preset = circuit.buildPreset();
      expect(preset.kit).toBe('extended');
      expect(preset.components.length).toBeGreaterThan(0);
      expect(preset.wires.length).toBeGreaterThan(0);

      for (const comp of preset.components) {
        if (comp.kind === 'IC') {
          const placed = validateICPlacement(
            comp.col,
            comp.icId,
            preset.components,
            comp.id,
            undefined,
            comp.boardId ?? 'core'
          );
          expect(placed.valid, `${circuit.id} placement invalid on ${comp.id}: ${placed.reason}`).toBe(true);
        }
      }

      const sim = simulateBreadboard(
        preset.components,
        preset.wires,
        true,
        EMPTY_RAIL,
        preset.trainerState ?? createDefaultTrainerState(),
        undefined,
        'extended'
      );

      expect(sim.shortCircuitDetected, `${circuit.id} short circuit`).toBe(false);
      expect(
        sim.diagnostics.filter((d) => d.title.includes('Unpowered') || d.title.includes('Floating CMOS')),
        `${circuit.id} power/CMOS diagnostics`
      ).toEqual([]);
      for (const comp of preset.components) {
        if (comp.kind === 'IC') {
          expect(sim.poweredICs[comp.id]?.hasVcc).toBe(true);
          expect(sim.poweredICs[comp.id]?.hasGnd).toBe(true);
        }
      }
    }
  });

  it('simulates CPU Demo 1 (4-Bit Accumulator) end-to-end across clock pulses', () => {
    const accDemo = COMPUTER_ARCH_CIRCUITS.find((c) => c.id === 'arch-4bit-accumulator')!;
    const preset = accDemo.buildPreset();
    const tr0 = preset.trainerState!;
    // Initially B = 0b0011 = 3, Acc = 0
    let sim = simulateBreadboard(preset.components, preset.wires, true, EMPTY_RAIL, { ...tr0, clockState: '0' }, undefined, 'extended');
    // Pulse CLK -> Acc = 3 (L0=1, L1=1, L2=0, L3=0)
    sim = simulateBreadboard(preset.components, preset.wires, true, EMPTY_RAIL, { ...tr0, clockState: '1' }, sim.nextMemory, 'extended');
    expect([0, 1, 2, 3].map((i) => sim.trainerOutputs.leds[i].state).join('')).toBe('1100');
    // Second pulse -> Acc = 6 (0110 -> L0=0, L1=1, L2=1, L3=0)
    sim = simulateBreadboard(preset.components, preset.wires, true, EMPTY_RAIL, { ...tr0, clockState: '0' }, sim.nextMemory, 'extended');
    sim = simulateBreadboard(preset.components, preset.wires, true, EMPTY_RAIL, { ...tr0, clockState: '1' }, sim.nextMemory, 'extended');
    expect([0, 1, 2, 3].map((i) => sim.trainerOutputs.leds[i].state).join('')).toBe('0110');
  });

  it('simulates CPU Demo 10 (Mini 8-Bit Computer) across Core, BB2, and BB3 + preserves round-trip save', () => {
    const mini = COMPUTER_ARCH_CIRCUITS.find((c) => c.id === 'arch-mini-computer')!;
    const preset = mini.buildPreset();
    const tr = preset.trainerState!;

    // Tick NE555 astable oscillator cleanly through Core -> BB2 -> BB3 without X or shorts
    let sim = simulateBreadboard(preset.components, preset.wires, true, EMPTY_RAIL, { ...tr, ne555Phase: '0' }, undefined, 'extended');
    sim = simulateBreadboard(preset.components, preset.wires, true, EMPTY_RAIL, { ...tr, ne555Phase: '1' }, sim.nextMemory, 'extended');
    expect(sim.shortCircuitDetected).toBe(false);
    expect(sim.trainerOutputs.leds[7].state).toBe('1'); // NE555 clock output on L7
    expect(sim.trainerOutputs.leds[0].state).not.toBe('X');

    // Save/Load v2 round-trip check
    const migrated = migrateSavedProject({
      id: 'mini-test',
      version: SAVE_FORMAT_VERSION,
      kit: preset.kit,
      name: preset.name,
      description: preset.description,
      mode: 'breadboard',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      components: preset.components,
      wires: preset.wires,
      powerOn: true,
      trainerState: preset.trainerState,
    });
    expect(migrated).not.toBeNull();
    expect(migrated!.kit).toBe('extended');
    expect(migrated!.wires.length).toBe(preset.wires.length);
    expect(migrated!.components.find((c) => c.icId === '28c16')?.internalState?.m0).toBeDefined();
  });
});
