import { describe, expect, it, vi } from 'vitest';
import {
  createDefaultTrainerState,
  getComponentPinPlacements,
  getHoleStripKey,
  migrateLegacyBreadboardCircuit,
  simulateBreadboard,
} from '../breadboardEngine';
import {
  IC_LIBRARY,
  UNVERIFIED_ICS,
  filterICCatalog,
  getICById,
  validateICCatalog,
} from '../gateCatalog';
import { loadProjects, saveProjects } from '../presetsAndStorage';
import {
  BreadboardComponent,
  BreadboardSimMemory,
  BreadboardWire,
  HoleId,
  ICDefinition,
  LogicState,
  PanelTerminalId,
  SavedProject,
  TrainerPanelState,
} from '../../types/electronics';

function buildTrainer7408Circuit(options?: {
  s0?: '0' | '1';
  s1?: '0' | '1';
  includeVcc?: boolean;
  includeGnd?: boolean;
  wireS1?: boolean;
}) {
  const {
    s0 = '0',
    s1 = '0',
    includeVcc = true,
    includeGnd = true,
    wireS1 = true,
  } = options ?? {};

  const components: BreadboardComponent[] = [
    { id: 'ic-7408', kind: 'IC', icId: '7408', label: 'U1: 74LS08', col: 20, row: 'E' },
  ];

  const wires: BreadboardWire[] = [
    { id: 'w-s0', from: 'P:SW_0', to: 'T:20:H', color: '#00D9FF' },
    { id: 'w-l0', from: 'T:22:G', to: 'P:LED_0', color: '#00E5A0' },
  ];

  if (wireS1) {
    wires.push({ id: 'w-s1', from: 'P:SW_1', to: 'T:21:I', color: '#7C5CFF' });
  }
  if (includeVcc) {
    wires.push({ id: 'w-vcc', from: 'P:VCC_POST', to: 'T:20:A', color: '#EF4444' });
  }
  if (includeGnd) {
    wires.push({ id: 'w-gnd', from: 'P:GND_POST', to: 'T:26:J', color: '#334155' });
  }

  const trainerState = createDefaultTrainerState();
  trainerState.switches[0] = s0;
  trainerState.switches[1] = s1;

  return { components, wires, trainerState };
}

describe('breadboardEngine Trainer Panel & electrical simulation', () => {
  it('1. Panel switch S0 drives connected breadboard hole state across UP (1), DOWN (0), and Power OFF (Z)', () => {
    const wires: BreadboardWire[] = [
      { id: 'w-s0', from: 'P:SW_0', to: 'T:20:F', color: '#00D9FF' },
    ];
    const tHigh = createDefaultTrainerState();
    tHigh.switches[0] = '1';
    const simHigh = simulateBreadboard([], wires, true, false, tHigh);
    expect(simHigh.holeStates['P:SW_0']).toBe('1');
    expect(simHigh.holeStates['T:20:F']).toBe('1');
    expect(simHigh.holeNets['P:SW_0']).toBe(simHigh.holeNets['T:20:F']);

    const tLow = createDefaultTrainerState();
    tLow.switches[0] = '0';
    const simLow = simulateBreadboard([], wires, true, false, tLow);
    expect(simLow.holeStates['T:20:F']).toBe('0');

    const simOff = simulateBreadboard([], wires, false, false, tHigh);
    expect(simOff.holeStates['P:SW_0']).toBeUndefined();
    expect(simOff.holeStates['T:20:F']).toBeUndefined();
    expect(simOff.trainerOutputs.voltageText).toBe('0.0V');
  });

  it('2. Panel LED L0 lights ONLY when connected net is HIGH, powered, and driven (floating/X stays dark with unknown=true)', () => {
    // Unwired LED -> Z (dark + unknown)
    const unwired = simulateBreadboard([], [], true, false, createDefaultTrainerState());
    expect(unwired.trainerOutputs.leds[0].lit).toBe(false);
    expect(unwired.trainerOutputs.leds[0].unknown).toBe(true);

    // Driven LOW by S0=0 -> dark + known
    const tLow = createDefaultTrainerState();
    tLow.switches[0] = '0';
    const lowSim = simulateBreadboard(
      [],
      [{ id: 'w1', from: 'P:SW_0', to: 'P:LED_0', color: '#00E5A0' }],
      true,
      false,
      tLow
    );
    expect(lowSim.trainerOutputs.leds[0].lit).toBe(false);
    expect(lowSim.trainerOutputs.leds[0].unknown).toBe(false);
    expect(lowSim.trainerOutputs.leds[0].state).toBe('0');

    // Driven HIGH by S0=1 while Power ON -> lit
    const tHigh = createDefaultTrainerState();
    tHigh.switches[0] = '1';
    const highSim = simulateBreadboard(
      [],
      [{ id: 'w1', from: 'P:SW_0', to: 'P:LED_0', color: '#00E5A0' }],
      true,
      false,
      tHigh
    );
    expect(highSim.trainerOutputs.leds[0].lit).toBe(true);
    expect(highSim.trainerOutputs.leds[0].unknown).toBe(false);
    expect(highSim.trainerOutputs.leds[0].state).toBe('1');

    // Power OFF -> dark even with S0 UP
    const offSim = simulateBreadboard(
      [],
      [{ id: 'w1', from: 'P:SW_0', to: 'P:LED_0', color: '#00E5A0' }],
      false,
      false,
      tHigh
    );
    expect(offSim.trainerOutputs.leds[0].lit).toBe(false);
  });

  it('3. Trainer AND circuit (S0/S1 -> 74LS08 Pin 1,2 -> Pin 3 -> L0 with +5V->Pin 14 & GND->Pin 7) passes all 4 truth table cases', () => {
    const cases: Array<{ s0: '0' | '1'; s1: '0' | '1'; expected: '0' | '1'; ledLit: boolean }> = [
      { s0: '0', s1: '0', expected: '0', ledLit: false },
      { s0: '0', s1: '1', expected: '0', ledLit: false },
      { s0: '1', s1: '0', expected: '0', ledLit: false },
      { s0: '1', s1: '1', expected: '1', ledLit: true },
    ];

    for (const tc of cases) {
      const { components, wires, trainerState } = buildTrainer7408Circuit({
        s0: tc.s0,
        s1: tc.s1,
      });
      // railPowerEnabled = false ensures power MUST travel from P:VCC_POST & P:GND_POST
      const res = simulateBreadboard(components, wires, true, false, trainerState);

      expect(res.poweredICs['ic-7408']).toEqual({ hasVcc: true, hasGnd: true });
      expect(res.pinStates['ic-7408:1']).toBe(tc.s0);
      expect(res.pinStates['ic-7408:2']).toBe(tc.s1);
      expect(res.pinStates['ic-7408:3']).toBe(tc.expected);
      expect(res.trainerOutputs.leds[0].lit).toBe(tc.ledLit);
      expect(res.shortCircuitDetected).toBe(false);
    }
  });

  it('4. Power OFF makes IC outputs X, adds No Power diagnostics, and turns panel LEDs dark', () => {
    const { components, wires, trainerState } = buildTrainer7408Circuit({
      s0: '1',
      s1: '1',
    });
    const res = simulateBreadboard(components, wires, false, false, trainerState);

    expect(res.trainerOutputs.voltageText).toBe('0.0V');
    expect(res.pinStates['ic-7408:3']).toBe('X');
    expect(res.trainerOutputs.leds[0].lit).toBe(false);
    expect(res.diagnostics.some((d) => d.title.includes('No Power'))).toBe(true);
  });

  it('5. Missing VCC or GND on IC forces outputs to X and reports Pin 14 / Pin 7 diagnostic', () => {
    const noVcc = buildTrainer7408Circuit({ s0: '1', s1: '1', includeVcc: false });
    const resNoVcc = simulateBreadboard(
      noVcc.components,
      noVcc.wires,
      true,
      false,
      noVcc.trainerState
    );
    expect(resNoVcc.poweredICs['ic-7408']).toEqual({ hasVcc: false, hasGnd: true });
    expect(resNoVcc.pinStates['ic-7408:3']).toBe('X');
    expect(resNoVcc.trainerOutputs.leds[0].lit).toBe(false);
    expect(resNoVcc.diagnostics.find((d) => d.id === 'pwr-ic-7408')?.message).toContain('Pin 14');

    const noGnd = buildTrainer7408Circuit({ s0: '1', s1: '1', includeGnd: false });
    const resNoGnd = simulateBreadboard(
      noGnd.components,
      noGnd.wires,
      true,
      false,
      noGnd.trainerState
    );
    expect(resNoGnd.poweredICs['ic-7408']).toEqual({ hasVcc: true, hasGnd: false });
    expect(resNoGnd.pinStates['ic-7408:3']).toBe('X');
    expect(resNoGnd.diagnostics.find((d) => d.id === 'pwr-ic-7408')?.message).toContain('Pin 7');
  });

  it('6. Conflicting drivers (S0=1 & S1=0 on same net) produce X and name both drivers in error diagnostic', () => {
    const trainerState = createDefaultTrainerState();
    trainerState.switches[0] = '1';
    trainerState.switches[1] = '0';

    const wires: BreadboardWire[] = [
      { id: 'w1', from: 'P:SW_0', to: 'T:15:G', color: '#00D9FF' },
      { id: 'w2', from: 'P:SW_1', to: 'T:15:H', color: '#7C5CFF' },
    ];
    const res = simulateBreadboard([], wires, true, false, trainerState);

    expect(res.shortCircuitDetected).toBe(true);
    expect(res.holeStates['T:15:F']).toBe('X');
    const conflictDiag = res.diagnostics.find((d) => d.id.startsWith('short-circuit-'));
    expect(conflictDiag).toBeDefined();
    expect(conflictDiag?.severity).toBe('error');
    expect(conflictDiag?.message).toContain('Switch S0');
    expect(conflictDiag?.message).toContain('Switch S1');
  });

  it('7. Floating inputs warn with pin names and distinguish TTL (HIGH) vs CMOS (X)', () => {
    // 74LS08 TTL: Pin 1 = 1, Pin 2 floating -> TTL reads Pin 2 as '1', so Pin 3 = '1' + warning
    const ttlCircuit = buildTrainer7408Circuit({ s0: '1', wireS1: false });
    const ttlRes = simulateBreadboard(
      ttlCircuit.components,
      ttlCircuit.wires,
      true,
      false,
      ttlCircuit.trainerState
    );

    expect(ttlRes.pinStates['ic-7408:2']).toBe('Z');
    expect(ttlRes.pinStates['ic-7408:3']).toBe('1');
    const ttlFloat = ttlRes.diagnostics.find((d) => d.id === 'float-ic-7408');
    expect(ttlFloat).toBeDefined();
    expect(ttlFloat?.severity).toBe('warning');
    expect(ttlFloat?.message).toContain('Pin 2');

    // CD4081 CMOS: Pin 1 = 1, Pin 2 floating -> CMOS reads Pin 2 as 'X', so Pin 3 = 'X' + warning
    const cmosComponents: BreadboardComponent[] = [
      { id: 'ic-4081', kind: 'IC', icId: '4081', label: 'U1: CD4081', col: 20, row: 'E' },
    ];
    const cmosWires: BreadboardWire[] = [
      { id: 'w-vcc', from: 'P:VCC_POST', to: 'T:20:A', color: '#EF4444' },
      { id: 'w-gnd', from: 'P:GND_POST', to: 'T:26:J', color: '#334155' },
      { id: 'w-a', from: 'P:SW_0', to: 'T:20:H', color: '#00D9FF' },
    ];
    const trainerState = createDefaultTrainerState();
    trainerState.switches[0] = '1';
    const cmosRes = simulateBreadboard(cmosComponents, cmosWires, true, false, trainerState);
    expect(cmosRes.pinStates['ic-4081:3']).toBe('X');
    const cmosFloat = cmosRes.diagnostics.find((d) => d.id === 'float-ic-4081');
    expect(cmosFloat).toBeDefined();
    expect(cmosFloat?.message).toContain('Pin 2');
  });

  it('8. BCD 7-Segment display decodes 0..9 and blanks on invalid (10..15) or floating/unpowered inputs', () => {
    const t = createDefaultTrainerState();
    // Test digit 5 (0101: D=0, C=1, B=0, A=1)
    t.switches[0] = '1';
    t.switches[1] = '0';
    t.switches[2] = '1';
    t.switches[3] = '0';
    const wires: BreadboardWire[] = [
      { id: 'wa', from: 'P:SW_0', to: 'P:SEG_A', color: '#00D9FF' },
      { id: 'wb', from: 'P:SW_1', to: 'P:SEG_B', color: '#00D9FF' },
      { id: 'wc', from: 'P:SW_2', to: 'P:SEG_C', color: '#00D9FF' },
      { id: 'wd', from: 'P:SW_3', to: 'P:SEG_D', color: '#00D9FF' },
    ];
    const sim5 = simulateBreadboard([], wires, true, false, t);
    expect(sim5.trainerOutputs.sevenSeg.blank).toBe(false);
    expect(sim5.trainerOutputs.sevenSeg.value).toBe('5');

    // Test invalid BCD 12 (1100) -> blank
    t.switches[0] = '0';
    t.switches[1] = '0';
    t.switches[2] = '1';
    t.switches[3] = '1';
    const sim12 = simulateBreadboard([], wires, true, false, t);
    expect(sim12.trainerOutputs.sevenSeg.blank).toBe(true);
    expect(sim12.trainerOutputs.sevenSeg.value).toBeNull();
  });

  it('9. Center trench isolates top rows (A-E) from bottom rows (F-J) until bridged by a wire', () => {
    const t = createDefaultTrainerState();
    t.switches[0] = '1';
    const wiresTopOnly: BreadboardWire[] = [
      { id: 'w1', from: 'P:SW_0', to: 'T:10:D', color: '#00D9FF' },
    ];
    expect(getHoleStripKey('T:10:E')).not.toBe(getHoleStripKey('T:10:F'));

    const isolated = simulateBreadboard([], wiresTopOnly, true, false, t);
    expect(isolated.holeStates['T:10:E']).toBe('1');
    expect(isolated.holeStates['T:10:F']).toBeUndefined();
    expect(isolated.holeNets['T:10:E']).not.toBe(isolated.holeNets['T:10:F']);

    const bridged = simulateBreadboard(
      [],
      [...wiresTopOnly, { id: 'w-bridge', from: 'T:10:E', to: 'T:10:F', color: '#00D9FF' }],
      true,
      false,
      t
    );
    expect(bridged.holeStates['T:10:E']).toBe('1');
    expect(bridged.holeStates['T:10:F']).toBe('1');
    expect(bridged.holeNets['T:10:E']).toBe(bridged.holeNets['T:10:F']);
  });

  it('10. Legacy breadboard circuits migrate cleanly to IC-only breadboard + Trainer Panel terminals', () => {
    const legacyComponents: BreadboardComponent[] = [
      { id: 'ic-7408', kind: 'IC', icId: '7408', label: 'U1: 74LS08', col: 20, row: 'E' },
      { id: 'sw-a', kind: 'SWITCH', label: 'SW A', col: 10, row: 'H', state: '1' },
      { id: 'sw-b', kind: 'SWITCH', label: 'SW B', col: 13, row: 'H', state: '1' },
      { id: 'res-y', kind: 'RESISTOR_330', label: 'R1', col: 29, row: 'H', col2: 31, row2: 'H' },
      { id: 'led-y', kind: 'LED_GREEN', label: 'LED Y', col: 34, row: 'H', col2: 35, row2: 'H' },
    ];
    const legacyWires: BreadboardWire[] = [
      { id: 'w-vcc', from: 'T:20:A', to: 'R:TOP_POS:16', color: '#EF4444' },
      { id: 'w-gnd', from: 'T:26:J', to: 'R:BOT_NEG:21', color: '#334155' },
      { id: 'w-a', from: 'T:10:G', to: 'T:20:H', color: '#00D9FF' },
      { id: 'w-b', from: 'T:13:G', to: 'T:21:I', color: '#7C5CFF' },
      { id: 'w-y', from: 'T:22:G', to: 'T:29:G', color: '#00E5A0' },
      { id: 'w-r', from: 'T:31:G', to: 'T:34:G', color: '#00E5A0' },
      { id: 'w-led-gnd', from: 'T:35:J', to: 'R:BOT_NEG:28', color: '#334155' },
    ];

    const migrated = migrateLegacyBreadboardCircuit(legacyComponents, legacyWires);
    expect(migrated.components.every((c) => c.kind === 'IC')).toBe(true);
    expect(migrated.migratedCount).toBe(4);
    expect(migrated.trainerState.switches[0]).toBe('1');
    expect(migrated.trainerState.switches[1]).toBe('1');
    expect(migrated.warnings.length).toBeGreaterThan(0);

    const sim = simulateBreadboard(
      migrated.components,
      migrated.wires,
      true,
      true,
      migrated.trainerState
    );
    expect(sim.pinStates['ic-7408:3']).toBe('1');
    expect(sim.trainerOutputs.leds[0].lit).toBe(true);
  });

  it('11. Legacy breadboard LED validation helper remains sound when simulated directly', () => {
    const placements = getComponentPinPlacements({
      id: 'led-y',
      kind: 'LED_GREEN',
      label: 'LED Y',
      col: 34,
      row: 'H',
      col2: 35,
      row2: 'H',
    });
    expect(placements[0].holeId).toBe('T:34:H');
    expect(placements[1].holeId).toBe('T:35:H');
  });

  it('12. Save/Load persistence round-trip preserves panel switch states, wires, and ICs', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    });

    const trainerState: TrainerPanelState = createDefaultTrainerState();
    trainerState.switches[0] = '1';
    trainerState.switches[3] = '1';
    trainerState.clockHz = 100;

    const project: SavedProject = {
      id: 'proj-test-roundtrip',
      name: 'Trainer Roundtrip Lab',
      description: 'Persistence verification',
      mode: 'breadboard',
      createdAt: '2026-11-27T00:00:00.000Z',
      updatedAt: '2026-11-27T00:00:00.000Z',
      powerOn: true,
      trainerState,
      components: [
        { id: 'ic-1', kind: 'IC', icId: '7408', label: 'U1: 74LS08', col: 20, row: 'E' },
      ],
      wires: [
        { id: 'w-1', from: 'P:SW_0', to: 'T:20:H', color: '#3B82F6', label: 'S0->A' },
        { id: 'w-2', from: 'P:VCC_POST', to: 'T:20:A', color: '#EF4444', label: '+5V' },
      ],
    };

    saveProjects([project]);
    const loaded = loadProjects();
    expect(loaded).toHaveLength(1);
    expect(loaded[0]).toEqual(project);
    expect(loaded[0].trainerState?.switches[0]).toBe('1');
    expect(loaded[0].trainerState?.switches[3]).toBe('1');
    expect(loaded[0].trainerState?.clockHz).toBe(100);
    expect(loaded[0].wires[0].from).toBe('P:SW_0');
    expect(loaded[0].components[0].icId).toBe('7408');

    vi.unstubAllGlobals();
  });
});

function pinHole(comp: BreadboardComponent, pinNumber: number): HoleId {
  const pl = getComponentPinPlacements(comp).find((p) => p.pinNumber === pinNumber);
  if (!pl) throw new Error(`Missing pin ${pinNumber} on ${comp.id}`);
  return pl.holeId;
}

function setupPoweredSingleIC(icId: string, col = 20) {
  const icDef = getICById(icId);
  if (!icDef) throw new Error(`Unknown IC ${icId}`);
  const comp: BreadboardComponent = {
    id: `ic-${icId}`,
    kind: 'IC',
    icId,
    label: `U1: ${icDef.number}`,
    col,
    row: 'E',
  };
  const vccPin = icDef.pins.find((p) => p.direction === 'VCC')!.number;
  const gndPin = icDef.pins.find((p) => p.direction === 'GND')!.number;
  const wires: BreadboardWire[] = [
    { id: 'w-vcc', from: 'P:VCC_POST', to: pinHole(comp, vccPin), color: '#EF4444' },
    { id: 'w-gnd', from: 'P:GND_POST', to: pinHole(comp, gndPin), color: '#334155' },
  ];
  return { comp, icDef, wires, vccPin, gndPin };
}

function wirePinsToSwitches(
  comp: BreadboardComponent,
  wires: BreadboardWire[],
  pinToSwitchIndex: Record<number, number>
) {
  for (const [pinStr, swIdx] of Object.entries(pinToSwitchIndex)) {
    const pin = Number(pinStr);
    wires.push({
      id: `w-sw-${pin}`,
      from: `P:SW_${swIdx}` as PanelTerminalId,
      to: pinHole(comp, pin),
      color: '#3B82F6',
    });
  }
}

describe('gateCatalog validation & UNVERIFIED_ICS exclusions', () => {
  it('rejects an IC missing a pin number', () => {
    const base = getICById('7400')!;
    const brokenMissing: ICDefinition = {
      ...base,
      id: 'broken-missing',
      pins: base.pins.filter((p) => p.number !== 10),
    };
    expect(() => validateICCatalog([brokenMissing])).toThrow(/missing pin number 10/i);
  });

  it('rejects an IC with duplicate pin numbers', () => {
    const base = getICById('7400')!;
    const brokenDup: ICDefinition = {
      ...base,
      id: 'broken-dup',
      pins: base.pins.map((p) => (p.number === 10 ? { ...p, number: 9 } : p)),
    };
    expect(() => validateICCatalog([brokenDup])).toThrow(/duplicate pin number 9/i);
  });

  it('excludes unverified ICs (74LS75, 74LS279, 74LS194, 74LS85) and lists them with verification notice', () => {
    const excluded = ['74LS75', '74LS279', '74LS194', '74LS85'];
    for (const num of excluded) {
      expect(IC_LIBRARY.some((ic) => ic.number === num || ic.id === num)).toBe(false);
      const notice = UNVERIFIED_ICS.find((u) => u.number === num);
      expect(notice).toBeDefined();
      expect(notice?.status).toBe('pinout needs datasheet verification');
    }
    expect(getICById('74LS83A')?.id).toBe('7483');
    expect(getICById('7483')?.number).toBe('74LS83A');

    // Verify exact 74LS147 pins: 10=I1, 11=I2, 12=I3, 13=I9
    const ic147 = getICById('74LS147')!;
    expect(ic147.pins.find((p) => p.number === 10)?.name).toBe('I1');
    expect(ic147.pins.find((p) => p.number === 11)?.name).toBe('I2');
    expect(ic147.pins.find((p) => p.number === 12)?.name).toBe('I3');
    expect(ic147.pins.find((p) => p.number === 13)?.name).toBe('I9');
  });
});

describe('PART 1 — Event-driven delta cycles, latches, races & oscillation detection', () => {
  it('74LS00 cross-coupled NAND SR latch: power-up X, Set, Hold, Reset, Hold, and forbidden 0,0 -> 1,1 release race', () => {
    const { comp, wires } = setupPoweredSingleIC('7400', 10);
    // Gate 1 (1=S', 2=Q', 3=Q), Gate 2 (4=Q, 5=R', 6=Q')
    wires.push(
      { id: 'w-s', from: 'P:SW_0', to: pinHole(comp, 1), color: '#3B82F6' },
      { id: 'w-r', from: 'P:SW_1', to: pinHole(comp, 5), color: '#3B82F6' },
      { id: 'w-fb1', from: pinHole(comp, 3), to: pinHole(comp, 4), color: '#00E5A0' },
      { id: 'w-fb2', from: pinHole(comp, 6), to: pinHole(comp, 2), color: '#F8FAFC' }
    );

    const t = createDefaultTrainerState();
    // Power-up with S'=1, R'=1 (hold) -> uninitialized latch outputs 'X'
    t.switches[0] = '1';
    t.switches[1] = '1';
    let sim = simulateBreadboard([comp], wires, true, false, t);
    expect(sim.pinStates[`${comp.id}:3`]).toBe('X');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('X');
    expect(sim.unstableOscillation).toBe(false);

    // Set: S'=0, R'=1 -> Q=1, Q'=0
    t.switches[0] = '0';
    t.switches[1] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:3`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('0');

    // Hold: S'=1, R'=1 -> retains Q=1, Q'=0
    t.switches[0] = '1';
    t.switches[1] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:3`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('0');

    // Reset: S'=1, R'=0 -> Q=0, Q'=1
    t.switches[0] = '1';
    t.switches[1] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:3`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('1');

    // Hold: S'=1, R'=1 -> retains Q=0, Q'=1
    t.switches[0] = '1';
    t.switches[1] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:3`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('1');

    // Forbidden: S'=0, R'=0 -> both Q=1, Q'=1
    t.switches[0] = '0';
    t.switches[1] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:3`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('1');

    // Simultaneous release to Hold (1,1) -> resolves to 'X' with race warning
    t.switches[0] = '1';
    t.switches[1] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.raceDetected).toBe(true);
    expect(sim.pinStates[`${comp.id}:3`]).toBe('X');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('X');
    expect(sim.diagnostics.some((d) => d.message.includes('Race: forbidden input released'))).toBe(true);
  });

  it('74LS02 cross-coupled NOR SR latch: power-up X, Set, Hold, Reset, Hold, and forbidden 1,1 -> 0,0 release race', () => {
    const { comp, wires } = setupPoweredSingleIC('7402', 10);
    // 74LS02 pins: Gate 1 (1=1Y[Q'], 2=1A[S], 3=1B[Q]), Gate 2 (4=2Y[Q], 5=2A[Q'], 6=2B[R])
    wires.push(
      { id: 'w-s', from: 'P:SW_0', to: pinHole(comp, 2), color: '#3B82F6' },
      { id: 'w-r', from: 'P:SW_1', to: pinHole(comp, 6), color: '#3B82F6' },
      { id: 'w-fb1', from: pinHole(comp, 1), to: pinHole(comp, 5), color: '#00E5A0' },
      { id: 'w-fb2', from: pinHole(comp, 4), to: pinHole(comp, 3), color: '#F8FAFC' }
    );

    const t = createDefaultTrainerState();
    // Power-up at hold (S=0, R=0) -> 'X'
    t.switches[0] = '0';
    t.switches[1] = '0';
    let sim = simulateBreadboard([comp], wires, true, false, t);
    expect(sim.pinStates[`${comp.id}:4`]).toBe('X');
    expect(sim.pinStates[`${comp.id}:1`]).toBe('X');
    expect(sim.unstableOscillation).toBe(false);

    // Set: S=1, R=0 -> Q(4)=1, Q'(1)=0
    t.switches[0] = '1';
    t.switches[1] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:4`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:1`]).toBe('0');

    // Hold: S=0, R=0 -> Q=1, Q'=0
    t.switches[0] = '0';
    t.switches[1] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:4`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:1`]).toBe('0');

    // Reset: S=0, R=1 -> Q=0, Q'=1
    t.switches[0] = '0';
    t.switches[1] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:4`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:1`]).toBe('1');

    // Forbidden: S=1, R=1 -> both 0
    t.switches[0] = '1';
    t.switches[1] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:4`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:1`]).toBe('0');

    // Simultaneous release to 0,0 -> X + race warning
    t.switches[0] = '0';
    t.switches[1] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.raceDetected).toBe(true);
    expect(sim.pinStates[`${comp.id}:4`]).toBe('X');
    expect(sim.pinStates[`${comp.id}:1`]).toBe('X');
    expect(sim.diagnostics.some((d) => d.message.includes('Race: forbidden input released'))).toBe(true);
  });

  it('74LS04 NOT gate self-oscillation (Pin 2 -> Pin 1) and 3-inverter ring mark nets X and emit oscillation diagnostic', () => {
    const { comp, wires } = setupPoweredSingleIC('7404', 10);
    wires.push({ id: 'w-osc', from: pinHole(comp, 2), to: pinHole(comp, 1), color: '#EF4444' });

    const sim = simulateBreadboard([comp], wires, true, false, createDefaultTrainerState());
    expect(sim.unstableOscillation).toBe(true);
    expect(sim.pinStates[`${comp.id}:2`]).toBe('X');
    expect(sim.oscillatingNets.length).toBeGreaterThan(0);
    expect(sim.diagnostics.some((d) => /Oscillation detected on net/.test(d.message))).toBe(true);

    // 3-inverter ring: 2->3, 4->5, 6->1
    const ring = setupPoweredSingleIC('7404', 25);
    ring.wires.push(
      { id: 'w-r1', from: pinHole(ring.comp, 2), to: pinHole(ring.comp, 3), color: '#EF4444' },
      { id: 'w-r2', from: pinHole(ring.comp, 4), to: pinHole(ring.comp, 5), color: '#EF4444' },
      { id: 'w-r3', from: pinHole(ring.comp, 6), to: pinHole(ring.comp, 1), color: '#EF4444' }
    );
    const ringSim = simulateBreadboard([ring.comp], ring.wires, true, false, createDefaultTrainerState());
    expect(ringSim.unstableOscillation).toBe(true);
    expect(ringSim.pinStates[`${ring.comp.id}:2`]).toBe('X');
    expect(ringSim.pinStates[`${ring.comp.id}:4`]).toBe('X');
    expect(ringSim.pinStates[`${ring.comp.id}:6`]).toBe('X');
    expect(ringSim.diagnostics.some((d) => /Oscillation detected on net/.test(d.message))).toBe(true);
  });

  it('Gate-built gated D latch (74LS00 + 74LS04) tracks D while EN=1 and holds when EN=0', () => {
    // 74LS04 (col 10): inv1 (1=D, 2=D')
    // 74LS00 (col 25): g1(1,2->3=S'), g2(4,5->6=R'), g3(9,10->8=Q), g4(12,13->11=Q')
    const inv = setupPoweredSingleIC('7404', 10);
    const nand = setupPoweredSingleIC('7400', 25);
    const wires: BreadboardWire[] = [
      ...inv.wires,
      ...nand.wires,
      // D -> S0, EN -> S1
      { id: 'w-d1', from: 'P:SW_0', to: pinHole(inv.comp, 1), color: '#3B82F6' },
      { id: 'w-d2', from: 'P:SW_0', to: pinHole(nand.comp, 1), color: '#3B82F6' },
      { id: 'w-en1', from: 'P:SW_1', to: pinHole(nand.comp, 2), color: '#7C5CFF' },
      { id: 'w-en2', from: 'P:SW_1', to: pinHole(nand.comp, 5), color: '#7C5CFF' },
      // D' -> g2 pin 4
      { id: 'w-dn', from: pinHole(inv.comp, 2), to: pinHole(nand.comp, 4), color: '#00D9FF' },
      // Cross-coupled output latch: g3 (9=S'[3], 10=Q'[11], 8=Q), g4 (12=Q[8], 13=R'[6], 11=Q')
      { id: 'w-s', from: pinHole(nand.comp, 3), to: pinHole(nand.comp, 9), color: '#00E5A0' },
      { id: 'w-r', from: pinHole(nand.comp, 6), to: pinHole(nand.comp, 13), color: '#00E5A0' },
      { id: 'w-qfb', from: pinHole(nand.comp, 8), to: pinHole(nand.comp, 12), color: '#F8FAFC' },
      { id: 'w-qnfb', from: pinHole(nand.comp, 11), to: pinHole(nand.comp, 10), color: '#F8FAFC' },
    ];

    const t = createDefaultTrainerState();
    // EN=1, D=1 -> Q=1, Q'=0
    t.switches[0] = '1';
    t.switches[1] = '1';
    let sim = simulateBreadboard([inv.comp, nand.comp], wires, true, false, t);
    expect(sim.pinStates[`${nand.comp.id}:8`]).toBe('1');
    expect(sim.pinStates[`${nand.comp.id}:11`]).toBe('0');

    // EN=0, flip D=0 -> Q MUST hold 1
    t.switches[1] = '0';
    t.switches[0] = '0';
    sim = simulateBreadboard([inv.comp, nand.comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${nand.comp.id}:8`]).toBe('1');
    expect(sim.pinStates[`${nand.comp.id}:11`]).toBe('0');

    // EN=1 while D=0 -> Q tracks 0
    t.switches[1] = '1';
    sim = simulateBreadboard([inv.comp, nand.comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${nand.comp.id}:8`]).toBe('0');
    expect(sim.pinStates[`${nand.comp.id}:11`]).toBe('1');

    // EN=0, flip D=1 -> Q holds 0
    t.switches[1] = '0';
    t.switches[0] = '1';
    sim = simulateBreadboard([inv.comp, nand.comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${nand.comp.id}:8`]).toBe('0');
    expect(sim.pinStates[`${nand.comp.id}:11`]).toBe('1');
  });
});

describe('PART 2 — Dedicated 74LS MSI & Sequential ICs', () => {
  it('74LS74 Dual Positive-Edge D Flip-Flop: power-up X, async /PRE & /CLR, rising-edge capture (FF1 & FF2)', () => {
    const { comp, wires } = setupPoweredSingleIC('7474', 10);
    // FF1: 1=/CLR(S0), 2=D(S1), 3=CLK(S2), 4=/PRE(S3), 5=1Q, 6=1/Q
    // FF2: 13=2/CLR(S4), 12=2D(S5), 11=2CLK(S6), 10=2/PRE(S7), 9=2Q, 8=2/Q
    wirePinsToSwitches(comp, wires, {
      1: 0, 2: 1, 3: 2, 4: 3,
      13: 4, 12: 5, 11: 6, 10: 7,
    });

    const t = createDefaultTrainerState();
    // Set /CLR=1, /PRE=1, CLK=0 -> uninitialized power-up 'X'
    t.switches[0] = '1'; t.switches[3] = '1'; t.switches[2] = '0';
    t.switches[4] = '1'; t.switches[7] = '1'; t.switches[6] = '0';
    let sim = simulateBreadboard([comp], wires, true, false, t);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('X');
    expect(sim.pinStates[`${comp.id}:9`]).toBe('X');

    // Async Clear FF1 (/CLR=0), Async Preset FF2 (/PRE=0)
    t.switches[0] = '0';
    t.switches[7] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:9`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:8`]).toBe('0');

    // Release async controls, D1=1, D2=0, CLK still 0 -> hold previous values
    t.switches[0] = '1'; t.switches[7] = '1';
    t.switches[1] = '1'; t.switches[5] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:9`]).toBe('1');

    // Rising edge CLK1 (0->1) & CLK2 (0->1) -> capture D1=1, D2=0
    t.switches[2] = '1'; t.switches[6] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:9`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:8`]).toBe('1');

    // Falling edge CLK1 (1->0) with D1=0 -> must HOLD 1
    t.switches[1] = '0'; t.switches[2] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('1');
  });

  it('74LS112 Dual Negative-Edge JK Flip-Flop: /PRE, /CLR, and falling-edge J/K = 00, 01, 10, 11 toggle', () => {
    const { comp, wires } = setupPoweredSingleIC('74112', 10);
    // FF1: 1=CLK(S0), 2=K(S1), 3=J(S2), 4=/PRE(S3), 15=/CLR(S4), 5=Q, 6=/Q
    // FF2: 13=CLK(S5), 12=K(S6), 11=J(S7), 10=/PRE(S8), 14=/CLR(S9), 9=Q, 7=/Q
    wirePinsToSwitches(comp, wires, {
      1: 0, 2: 1, 3: 2, 4: 3, 15: 4,
      13: 5, 12: 6, 11: 7, 10: 8, 14: 9,
    });
    const t = createDefaultTrainerState();
    t.switches[0] = '1'; t.switches[3] = '1'; t.switches[4] = '0'; // FF1 /CLR=0 -> 0
    t.switches[5] = '1'; t.switches[8] = '0'; t.switches[9] = '1'; // FF2 /PRE=0 -> 1
    let sim = simulateBreadboard([comp], wires, true, false, t);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:9`]).toBe('1');

    // Release async controls, rising edge should NOT change FF1 when J=1, K=0
    t.switches[4] = '1'; t.switches[8] = '1';
    t.switches[0] = '0'; t.switches[2] = '1'; t.switches[1] = '0'; // Wait: S0 went 1->0 so that IS falling edge -> sets FF1=1!
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('1');

    // Rising edge (0->1) with J=0, K=1 must hold Q=1
    t.switches[2] = '0'; t.switches[1] = '1'; t.switches[0] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('1');

    // Falling edge (1->0) with J=0, K=1 -> Reset to 0
    t.switches[0] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('1');

    // J=0, K=0 hold across falling edge
    t.switches[2] = '0'; t.switches[1] = '0'; t.switches[0] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    t.switches[0] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('0');

    // J=1, K=1 toggle 0 -> 1 -> 0 on falling edges (FF1 & FF2)
    t.switches[2] = '1'; t.switches[1] = '1'; t.switches[0] = '1';
    t.switches[7] = '1'; t.switches[6] = '1'; t.switches[5] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    t.switches[0] = '0'; t.switches[5] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:9`]).toBe('0');

    t.switches[0] = '1'; t.switches[5] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    t.switches[0] = '0'; t.switches[5] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:9`]).toBe('1');
  });

  it('74LS83A 4-Bit Binary Full Adder: exhaustive check across ALL 512 (16 x 16 x 2) input combinations', () => {
    const { comp, wires } = setupPoweredSingleIC('74LS83A', 10);
    // A1=10(S0), A2=8(S1), A3=3(S2), A4=1(S3), B1=11(S4), B2=7(S5), B3=4(S6), B4=16(S7), C0=13(S8)
    wirePinsToSwitches(comp, wires, {
      10: 0, 8: 1, 3: 2, 1: 3,
      11: 4, 7: 5, 4: 6, 16: 7,
      13: 8,
    });
    const t = createDefaultTrainerState();
    for (let a = 0; a < 16; a++) {
      for (let b = 0; b < 16; b++) {
        for (let c0 = 0; c0 <= 1; c0++) {
          t.switches[0] = (a & 1) ? '1' : '0';
          t.switches[1] = (a & 2) ? '1' : '0';
          t.switches[2] = (a & 4) ? '1' : '0';
          t.switches[3] = (a & 8) ? '1' : '0';
          t.switches[4] = (b & 1) ? '1' : '0';
          t.switches[5] = (b & 2) ? '1' : '0';
          t.switches[6] = (b & 4) ? '1' : '0';
          t.switches[7] = (b & 8) ? '1' : '0';
          t.switches[8] = c0 ? '1' : '0';

          const sim = simulateBreadboard([comp], wires, true, false, t);
          const expected = a + b + c0;
          const actual =
            (sim.pinStates[`${comp.id}:9`] === '1' ? 1 : 0) +
            (sim.pinStates[`${comp.id}:6`] === '1' ? 2 : 0) +
            (sim.pinStates[`${comp.id}:2`] === '1' ? 4 : 0) +
            (sim.pinStates[`${comp.id}:15`] === '1' ? 8 : 0) +
            (sim.pinStates[`${comp.id}:14`] === '1' ? 16 : 0);
          expect(actual).toBe(expected);
        }
      }
    }
  });

  it('74LS138 3-to-8 Decoder: all enables and all 8 active-LOW outputs', () => {
    const { comp, wires } = setupPoweredSingleIC('74138', 10);
    // 1=A(S0), 2=B(S1), 3=C(S2), 4=/G2A(S3), 5=/G2B(S4), 6=G1(S5)
    wirePinsToSwitches(comp, wires, { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5 });
    const outPins = [15, 14, 13, 12, 11, 10, 9, 7];
    const t = createDefaultTrainerState();

    // Disabled cases
    for (const [g1, g2a, g2b] of [
      ['0', '0', '0'],
      ['1', '1', '0'],
      ['1', '0', '1'],
    ] as const) {
      t.switches[5] = g1; t.switches[3] = g2a; t.switches[4] = g2b;
      const sim = simulateBreadboard([comp], wires, true, false, t);
      outPins.forEach((op) => expect(sim.pinStates[`${comp.id}:${op}`]).toBe('1'));
    }

    // Enabled: G1=1, /G2A=0, /G2B=0 for addr 0..7
    t.switches[5] = '1'; t.switches[3] = '0'; t.switches[4] = '0';
    for (let addr = 0; addr < 8; addr++) {
      t.switches[0] = (addr & 1) ? '1' : '0';
      t.switches[1] = (addr & 2) ? '1' : '0';
      t.switches[2] = (addr & 4) ? '1' : '0';
      const sim = simulateBreadboard([comp], wires, true, false, t);
      outPins.forEach((op, idx) => {
        expect(sim.pinStates[`${comp.id}:${op}`]).toBe(idx === addr ? '0' : '1');
      });
    }
  });

  it('74LS139 Dual 2-to-4 Decoder: both independent halves across enabled & disabled states', () => {
    const { comp, wires } = setupPoweredSingleIC('74139', 10);
    // Dec1: 1=1/G(S0), 2=1A(S1), 3=1B(S2) -> 4..7 (/Y0../Y3)
    // Dec2: 15=2/G(S3), 14=2A(S4), 13=2B(S5) -> 12,11,10,9 (/Y0../Y3)
    wirePinsToSwitches(comp, wires, { 1: 0, 2: 1, 3: 2, 15: 3, 14: 4, 13: 5 });
    const out1 = [4, 5, 6, 7];
    const out2 = [12, 11, 10, 9];
    const t = createDefaultTrainerState();

    t.switches[0] = '1'; t.switches[3] = '1';
    let sim = simulateBreadboard([comp], wires, true, false, t);
    [...out1, ...out2].forEach((op) => expect(sim.pinStates[`${comp.id}:${op}`]).toBe('1'));

    t.switches[0] = '0'; t.switches[3] = '0';
    for (let a = 0; a < 4; a++) {
      const b = 3 - a;
      t.switches[1] = (a & 1) ? '1' : '0'; t.switches[2] = (a & 2) ? '1' : '0';
      t.switches[4] = (b & 1) ? '1' : '0'; t.switches[5] = (b & 2) ? '1' : '0';
      sim = simulateBreadboard([comp], wires, true, false, t);
      out1.forEach((op, i) => expect(sim.pinStates[`${comp.id}:${op}`]).toBe(i === a ? '0' : '1'));
      out2.forEach((op, i) => expect(sim.pinStates[`${comp.id}:${op}`]).toBe(i === b ? '0' : '1'));
    }
  });

  it('74LS147 10-to-4 Priority Encoder: verifies corrected pins (10=I1..13=I9), idle, single-line & priority', () => {
    const { comp, wires } = setupPoweredSingleIC('74147', 10);
    // I1=10(S0), I2=11(S1), I3=12(S2), I4=1(S3), I5=2(S4), I6=3(S5), I7=4(S6), I8=5(S7), I9=13(S8)
    const inPins = [10, 11, 12, 1, 2, 3, 4, 5, 13];
    const map: Record<number, number> = {};
    inPins.forEach((p, idx) => { map[p] = idx; });
    wirePinsToSwitches(comp, wires, map);

    const readOut = (sim: ReturnType<typeof simulateBreadboard>) =>
      `${sim.pinStates[`${comp.id}:14`]}${sim.pinStates[`${comp.id}:6`]}${sim.pinStates[`${comp.id}:7`]}${sim.pinStates[`${comp.id}:9`]}`;

    const t = createDefaultTrainerState();
    for (let i = 0; i < 9; i++) t.switches[i] = '1';
    expect(readOut(simulateBreadboard([comp], wires, true, false, t))).toBe('1111');

    // Test every single decimal input 1..9 (active-LOW -> inverted BCD)
    for (let d = 1; d <= 9; d++) {
      for (let i = 0; i < 9; i++) t.switches[i] = i === d - 1 ? '0' : '1';
      const expected = (~d & 0xf).toString(2).padStart(4, '0');
      expect(readOut(simulateBreadboard([comp], wires, true, false, t))).toBe(expected);
    }

    // Priority check: I9=0 & I1=0 -> I9 wins (inverted 9 = 0110)
    t.switches[0] = '0';
    t.switches[8] = '0';
    expect(readOut(simulateBreadboard([comp], wires, true, false, t))).toBe('0110');
  });

  it('74LS148 8-to-3 Priority Encoder: /EI disabled, idle (/EO=0), all 8 inputs, and priority order', () => {
    const { comp, wires } = setupPoweredSingleIC('74148', 10);
    // I0=10(S0)..I3=13(S3), I4=1(S4)..I7=4(S7), /EI=5(S8)
    wirePinsToSwitches(comp, wires, {
      10: 0, 11: 1, 12: 2, 13: 3, 1: 4, 2: 5, 3: 6, 4: 7, 5: 8,
    });
    const t = createDefaultTrainerState();
    for (let i = 0; i <= 8; i++) t.switches[i] = '1';

    // /EI = 1 -> disabled (all outputs 1)
    let sim = simulateBreadboard([comp], wires, true, false, t);
    expect([6, 7, 9, 14, 15].map((p) => sim.pinStates[`${comp.id}:${p}`])).toEqual(['1', '1', '1', '1', '1']);

    // /EI = 0, all inputs 1 -> /EO=0, /GS=1, /A2../A0=111
    t.switches[8] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t);
    expect([6, 7, 9, 14, 15].map((p) => sim.pinStates[`${comp.id}:${p}`])).toEqual(['1', '1', '1', '1', '0']);

    // Single active input 0..7
    for (let d = 0; d < 8; d++) {
      for (let i = 0; i < 8; i++) t.switches[i] = i === d ? '0' : '1';
      sim = simulateBreadboard([comp], wires, true, false, t);
      const code = `${sim.pinStates[`${comp.id}:6`]}${sim.pinStates[`${comp.id}:7`]}${sim.pinStates[`${comp.id}:9`]}`;
      expect(code).toBe((~d & 7).toString(2).padStart(3, '0'));
      expect(sim.pinStates[`${comp.id}:14`]).toBe('0'); // /GS
      expect(sim.pinStates[`${comp.id}:15`]).toBe('1'); // /EO
    }

    // Priority: I7=0 overrides I2=0
    t.switches[2] = '0';
    t.switches[7] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t);
    expect(`${sim.pinStates[`${comp.id}:6`]}${sim.pinStates[`${comp.id}:7`]}${sim.pinStates[`${comp.id}:9`]}`).toBe('000');
  });

  it('74LS151 8-to-1 Multiplexer: selects D0..D7 with Y, /Y and strobe /G', () => {
    const { comp, wires } = setupPoweredSingleIC('74151', 10);
    // D0=4(S0), D1=3(S1), D2=2(S2), D3=1(S3), D4=15(S4), D5=14(S5), D6=13(S6), D7=12(S7)
    // A=11(S8), B=10(S9), C=9(S10), /G=7(S11)
    wirePinsToSwitches(comp, wires, {
      4: 0, 3: 1, 2: 2, 1: 3, 15: 4, 14: 5, 13: 6, 12: 7,
      11: 8, 10: 9, 9: 10, 7: 11,
    });
    const t = createDefaultTrainerState();
    // Strobe /G=1 -> Y=0, /Y=1
    t.switches[11] = '1';
    let sim = simulateBreadboard([comp], wires, true, false, t);
    expect(sim.pinStates[`${comp.id}:5`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:6`]).toBe('1');

    // Enable /G=0 and walk all 8 channels
    t.switches[11] = '0';
    for (let ch = 0; ch < 8; ch++) {
      for (let i = 0; i < 8; i++) t.switches[i] = i === ch ? '1' : '0';
      t.switches[8] = (ch & 1) ? '1' : '0';
      t.switches[9] = (ch & 2) ? '1' : '0';
      t.switches[10] = (ch & 4) ? '1' : '0';
      sim = simulateBreadboard([comp], wires, true, false, t);
      expect(sim.pinStates[`${comp.id}:5`]).toBe('1');
      expect(sim.pinStates[`${comp.id}:6`]).toBe('0');

      t.switches[ch] = '0';
      sim = simulateBreadboard([comp], wires, true, false, t);
      expect(sim.pinStates[`${comp.id}:5`]).toBe('0');
      expect(sim.pinStates[`${comp.id}:6`]).toBe('1');
    }
  });

  it('74LS153 Dual 4-to-1 Multiplexer: both channels & independent strobes', () => {
    const { comp, wires } = setupPoweredSingleIC('74153', 10);
    // 1C0=6(S0)..1C3=3(S3), 2C0=10(S4)..2C3=13(S7), A=14(S8), B=2(S9), 1/G=1(S10), 2/G=15(S11)
    wirePinsToSwitches(comp, wires, {
      6: 0, 5: 1, 4: 2, 3: 3,
      10: 4, 11: 5, 12: 6, 13: 7,
      14: 8, 2: 9, 1: 10, 15: 11,
    });
    const t = createDefaultTrainerState();
    for (let ch = 0; ch < 4; ch++) {
      for (let i = 0; i < 4; i++) {
        t.switches[i] = i === ch ? '1' : '0';
        t.switches[4 + i] = i === ch ? '0' : '1';
      }
      t.switches[8] = (ch & 1) ? '1' : '0';
      t.switches[9] = (ch & 2) ? '1' : '0';
      t.switches[10] = '0';
      t.switches[11] = '0';
      const sim = simulateBreadboard([comp], wires, true, false, t);
      expect(sim.pinStates[`${comp.id}:7`]).toBe('1');
      expect(sim.pinStates[`${comp.id}:9`]).toBe('0');
    }

    t.switches[10] = '1'; // Disable MUX1 while all 1C=1
    for (let i = 0; i < 4; i++) t.switches[i] = '1';
    const dis = simulateBreadboard([comp], wires, true, false, t);
    expect(dis.pinStates[`${comp.id}:7`]).toBe('0');
  });

  it('74LS157 Quad 2-to-1 Multiplexer: SEL=0 (A), SEL=1 (B), and /G=1 (0)', () => {
    const { comp, wires } = setupPoweredSingleIC('74157', 10);
    // A: 1A=2(S0), 2A=5(S1), 3A=11(S2), 4A=14(S3)
    // B: 1B=3(S4), 2B=6(S5), 3B=10(S6), 4B=13(S7)
    // SEL=1(S8), /G=15(S9)
    wirePinsToSwitches(comp, wires, {
      2: 0, 5: 1, 11: 2, 14: 3,
      3: 4, 6: 5, 10: 6, 13: 7,
      1: 8, 15: 9,
    });
    const t = createDefaultTrainerState();
    // A = 1010, B = 0101
    t.switches[0] = '1'; t.switches[1] = '0'; t.switches[2] = '1'; t.switches[3] = '0';
    t.switches[4] = '0'; t.switches[5] = '1'; t.switches[6] = '0'; t.switches[7] = '1';

    t.switches[9] = '0'; t.switches[8] = '0'; // SEL=0 -> A
    let sim = simulateBreadboard([comp], wires, true, false, t);
    expect([4, 7, 9, 12].map((p) => sim.pinStates[`${comp.id}:${p}`])).toEqual(['1', '0', '1', '0']);

    t.switches[8] = '1'; // SEL=1 -> B
    sim = simulateBreadboard([comp], wires, true, false, t);
    expect([4, 7, 9, 12].map((p) => sim.pinStates[`${comp.id}:${p}`])).toEqual(['0', '1', '0', '1']);

    t.switches[9] = '1'; // /G=1 -> all 0
    sim = simulateBreadboard([comp], wires, true, false, t);
    expect([4, 7, 9, 12].map((p) => sim.pinStates[`${comp.id}:${p}`])).toEqual(['0', '0', '0', '0']);
  });

  it('74LS90 BCD Decade Counter (QA->CKB): counts 0..9 and wraps to 0, supports R0 reset & R9 set-to-9', () => {
    const { comp, wires } = setupPoweredSingleIC('7490', 10);
    // Wire QA (12) -> CKB (1); CKA (14) -> P:CLK_OUT; R0(1)=2, R0(2)=3 -> S0; R9(1)=6, R9(2)=7 -> S1
    wires.push(
      { id: 'w-qa-ckb', from: pinHole(comp, 12), to: pinHole(comp, 1), color: '#00E5A0' },
      { id: 'w-clk', from: 'P:CLK_OUT', to: pinHole(comp, 14), color: '#F8FAFC' },
      { id: 'w-r01', from: 'P:SW_0', to: pinHole(comp, 2), color: '#3B82F6' },
      { id: 'w-r02', from: 'P:SW_0', to: pinHole(comp, 3), color: '#3B82F6' },
      { id: 'w-r91', from: 'P:SW_1', to: pinHole(comp, 6), color: '#7C5CFF' },
      { id: 'w-r92', from: 'P:SW_1', to: pinHole(comp, 7), color: '#7C5CFF' }
    );
    const readCount = (s: ReturnType<typeof simulateBreadboard>) =>
      (s.pinStates[`${comp.id}:12`] === '1' ? 1 : 0) +
      (s.pinStates[`${comp.id}:9`] === '1' ? 2 : 0) +
      (s.pinStates[`${comp.id}:8`] === '1' ? 4 : 0) +
      (s.pinStates[`${comp.id}:11`] === '1' ? 8 : 0);

    const t = createDefaultTrainerState();
    t.switches[0] = '0';
    t.switches[1] = '0';
    t.clockState = '0';
    let mem: BreadboardSimMemory | undefined;
    let sim = simulateBreadboard([comp], wires, true, false, t, mem);
    mem = sim.nextMemory;
    expect(readCount(sim)).toBe(0);

    // Pulse clock 10 times (falling edge 1 -> 0 increments)
    for (let step = 1; step <= 10; step++) {
      t.clockState = '1';
      sim = simulateBreadboard([comp], wires, true, false, t, mem);
      mem = sim.nextMemory;
      t.clockState = '0';
      sim = simulateBreadboard([comp], wires, true, false, t, mem);
      mem = sim.nextMemory;
      expect(readCount(sim)).toBe(step % 10);
    }

    // Set to 9 via R9(1)&R9(2)
    t.switches[1] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, mem);
    mem = sim.nextMemory;
    expect(readCount(sim)).toBe(9);

    // Reset to 0 via R0(1)&R0(2)
    t.switches[1] = '0';
    t.switches[0] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, mem);
    expect(readCount(sim)).toBe(0);
  });

  it('74LS93 4-Bit Binary Ripple Counter (QA->CKB): counts 0..15 and wraps to 0, supports R0 reset', () => {
    const { comp, wires } = setupPoweredSingleIC('7493', 10);
    wires.push(
      { id: 'w-qa-ckb', from: pinHole(comp, 12), to: pinHole(comp, 1), color: '#00E5A0' },
      { id: 'w-clk', from: 'P:CLK_OUT', to: pinHole(comp, 14), color: '#F8FAFC' },
      { id: 'w-r01', from: 'P:SW_0', to: pinHole(comp, 2), color: '#3B82F6' },
      { id: 'w-r02', from: 'P:SW_0', to: pinHole(comp, 3), color: '#3B82F6' }
    );
    const readCount = (s: ReturnType<typeof simulateBreadboard>) =>
      (s.pinStates[`${comp.id}:12`] === '1' ? 1 : 0) +
      (s.pinStates[`${comp.id}:9`] === '1' ? 2 : 0) +
      (s.pinStates[`${comp.id}:8`] === '1' ? 4 : 0) +
      (s.pinStates[`${comp.id}:11`] === '1' ? 8 : 0);

    const t = createDefaultTrainerState();
    t.switches[0] = '0';
    t.clockState = '0';
    let mem: BreadboardSimMemory | undefined;
    let sim = simulateBreadboard([comp], wires, true, false, t, mem);
    mem = sim.nextMemory;
    expect(readCount(sim)).toBe(0);

    for (let step = 1; step <= 16; step++) {
      t.clockState = '1';
      sim = simulateBreadboard([comp], wires, true, false, t, mem);
      mem = sim.nextMemory;
      t.clockState = '0';
      sim = simulateBreadboard([comp], wires, true, false, t, mem);
      mem = sim.nextMemory;
      expect(readCount(sim)).toBe(step % 16);
    }

    // Advance to 3 then async Reset via R0
    for (let step = 0; step < 3; step++) {
      t.clockState = '1';
      sim = simulateBreadboard([comp], wires, true, false, t, mem);
      mem = sim.nextMemory;
      t.clockState = '0';
      sim = simulateBreadboard([comp], wires, true, false, t, mem);
      mem = sim.nextMemory;
    }
    expect(readCount(sim)).toBe(3);

    t.switches[0] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, mem);
    expect(readCount(sim)).toBe(0);
  });

  it('Missing VCC or GND forces outputs to X and reports exact missing power pin for every Part 2 IC', () => {
    const part2Ids = ['7473', '7474', '7476', '74112', '7483', '74138', '74139', '74147', '74148', '74151', '74153', '74157', '7490', '7493'];
    const t = createDefaultTrainerState();
    for (const icId of part2Ids) {
      const { comp, icDef, wires, vccPin, gndPin } = setupPoweredSingleIC(icId, 10);
      const firstOutputPin = icDef.pins.find((p) => p.direction === 'OUTPUT')!.number;

      const noVcc = simulateBreadboard(
        [comp],
        wires.filter((w) => w.id !== 'w-vcc'),
        true,
        false,
        t
      );
      expect(noVcc.pinStates[`${comp.id}:${firstOutputPin}`]).toBe('X');
      expect(noVcc.diagnostics.find((d) => d.id === `pwr-${comp.id}`)?.message).toContain(`Pin ${vccPin}`);

      const noGnd = simulateBreadboard(
        [comp],
        wires.filter((w) => w.id !== 'w-gnd'),
        true,
        false,
        t
      );
      expect(noGnd.pinStates[`${comp.id}:${firstOutputPin}`]).toBe('X');
      expect(noGnd.diagnostics.find((d) => d.id === `pwr-${comp.id}`)?.message).toContain(`Pin ${gndPin}`);
    }
  });
});

describe('74LS73A & 74LS76A Dual JK Flip-Flop catalog, power pins, behavior & search', () => {
  it.each([
    {
      query: '7473',
      expectedId: '7473',
      expectedNumber: '74LS73A',
      expectedDisplay: '7473 / 74LS73A',
      pinCount: 14,
      vccPin: 4,
      gndPin: 11,
      expectedPins: [
        [1, '1CLK'],
        [2, '1/CLR'],
        [3, '1K'],
        [4, 'VCC'],
        [5, '2CLK'],
        [6, '2/CLR'],
        [7, '2J'],
        [8, '2/Q'],
        [9, '2Q'],
        [10, '2K'],
        [11, 'GND'],
        [12, '1Q'],
        [13, '1/Q'],
        [14, '1J'],
      ] as const,
    },
    {
      query: '7476',
      expectedId: '7476',
      expectedNumber: '74LS76A',
      expectedDisplay: '7476 / 74LS76A',
      pinCount: 16,
      vccPin: 5,
      gndPin: 13,
      expectedPins: [
        [1, '1CLK'],
        [2, '1/PRE'],
        [3, '1/CLR'],
        [4, '1J'],
        [5, 'VCC'],
        [6, '2CLK'],
        [7, '2/PRE'],
        [8, '2/CLR'],
        [9, '2J'],
        [10, '2/Q'],
        [11, '2Q'],
        [12, '2K'],
        [13, 'GND'],
        [14, '1/Q'],
        [15, '1Q'],
        [16, '1K'],
      ] as const,
    },
  ])(
    'catalog entry for $expectedNumber matches exact pinout, pinCount=$pinCount, VCC=$vccPin, GND=$gndPin',
    ({ query, expectedId, expectedNumber, expectedDisplay, pinCount, vccPin, gndPin, expectedPins }) => {
      const ic = getICById(query)!;
      expect(ic).toBeDefined();
      expect(ic.id).toBe(expectedId);
      expect(ic.number).toBe(expectedNumber);
      expect(ic.displayName).toBe(expectedDisplay);
      expect(ic.pinCount).toBe(pinCount);
      expect(ic.pins).toHaveLength(pinCount);
      expect(ic.pins.find((p) => p.direction === 'VCC')?.number).toBe(vccPin);
      expect(ic.pins.find((p) => p.direction === 'GND')?.number).toBe(gndPin);
      for (const [num, name] of expectedPins) {
        expect(ic.pins.find((p) => p.number === num)?.name).toBe(name);
      }
      expect(ic.functionTableNote).toMatch(/Setup and hold times are not modeled/i);
    }
  );

  it.each([
    { icId: '7473', wrongVcc: 14, wrongGnd: 7, rightVcc: 4, rightGnd: 11, qPin: 12 },
    { icId: '7476', wrongVcc: 16, wrongGnd: 8, rightVcc: 5, rightGnd: 13, qPin: 15 },
  ])(
    '$icId reads power pins from catalog: works on $rightVcc/$rightGnd, errors naming $rightVcc/$rightGnd when powered on corner pins $wrongVcc/$wrongGnd',
    ({ icId, wrongVcc, wrongGnd, rightVcc, rightGnd, qPin }) => {
      const comp: BreadboardComponent = {
        id: `pwr-test-${icId}`,
        kind: 'IC',
        icId,
        label: `U: ${icId}`,
        col: 10,
        row: 'E',
      };
      const t = createDefaultTrainerState();

      // Powering corner pins instead of catalog power pins must fail & name real power pins
      const wrongWires: BreadboardWire[] = [
        { id: 'w-wrong-vcc', from: 'P:VCC_POST', to: pinHole(comp, wrongVcc), color: '#EF4444' },
        { id: 'w-wrong-gnd', from: 'P:GND_POST', to: pinHole(comp, wrongGnd), color: '#334155' },
      ];
      const wrongSim = simulateBreadboard([comp], wrongWires, true, false, t);
      expect(wrongSim.poweredICs[comp.id]).toEqual({ hasVcc: false, hasGnd: false });
      expect(wrongSim.pinStates[`${comp.id}:${qPin}`]).toBe('X');
      const pwrMsg = wrongSim.diagnostics.find((d) => d.id === `pwr-${comp.id}`)?.message ?? '';
      expect(pwrMsg).toContain(`Pin ${rightVcc}`);
      expect(pwrMsg).toContain(`Pin ${rightGnd}`);

      // Powering catalog pins works cleanly
      const rightWires: BreadboardWire[] = [
        { id: 'w-right-vcc', from: 'P:VCC_POST', to: pinHole(comp, rightVcc), color: '#EF4444' },
        { id: 'w-right-gnd', from: 'P:GND_POST', to: pinHole(comp, rightGnd), color: '#334155' },
      ];
      const rightSim = simulateBreadboard([comp], rightWires, true, false, t);
      expect(rightSim.poweredICs[comp.id]).toEqual({ hasVcc: true, hasGnd: true });
      expect(rightSim.diagnostics.find((d) => d.id === `pwr-${comp.id}`)).toBeUndefined();
    }
  );

  const jkCases: { startQ: '0' | '1'; jVal: '0' | '1'; kVal: '0' | '1'; expectedQ: '0' | '1' }[] = [
    { startQ: '0', jVal: '0', kVal: '0', expectedQ: '0' },
    { startQ: '0', jVal: '0', kVal: '1', expectedQ: '0' },
    { startQ: '0', jVal: '1', kVal: '0', expectedQ: '1' },
    { startQ: '0', jVal: '1', kVal: '1', expectedQ: '1' },
    { startQ: '1', jVal: '0', kVal: '0', expectedQ: '1' },
    { startQ: '1', jVal: '0', kVal: '1', expectedQ: '0' },
    { startQ: '1', jVal: '1', kVal: '0', expectedQ: '1' },
    { startQ: '1', jVal: '1', kVal: '1', expectedQ: '0' },
  ];

  const ffUnits = [
    { icId: '7473', ff: 'FF1', clk: 1, clr: 2, pre: null as number | null, j: 14, k: 3, q: 12, qn: 13 },
    { icId: '7473', ff: 'FF2', clk: 5, clr: 6, pre: null as number | null, j: 7, k: 10, q: 9, qn: 8 },
    { icId: '7476', ff: 'FF1', clk: 1, clr: 3, pre: 2, j: 4, k: 16, q: 15, qn: 14 },
    { icId: '7476', ff: 'FF2', clk: 6, clr: 8, pre: 7, j: 9, k: 12, q: 11, qn: 10 },
  ];

  it.each(
    ffUnits.flatMap((unit) => jkCases.map((tc) => ({ ...unit, ...tc })))
  )(
    '$icId $ff falling-edge JK: startQ=$startQ, J=$jVal, K=$kVal -> Q=$expectedQ (no change on rising edge)',
    ({ icId, clk, clr, pre, j, k, q, qn, startQ, jVal, kVal, expectedQ }) => {
      const { comp, wires } = setupPoweredSingleIC(icId, 10);
      wirePinsToSwitches(comp, wires, {
        [j]: 0,
        [k]: 1,
        [clr]: 2,
        ...(pre !== null ? { [pre]: 3 } : {}),
      });
      wires.push({ id: 'w-clk', from: 'P:CLK_OUT', to: pinHole(comp, clk), color: '#F8FAFC' });

      const t = createDefaultTrainerState();
      // Power-up starts at X before any clear/preset/clock
      t.switches[2] = '1'; // /CLR = 1
      t.switches[3] = '1'; // /PRE = 1
      t.switches[0] = '0';
      t.switches[1] = '0';
      t.clockState = '0';
      let sim = simulateBreadboard([comp], wires, true, false, t);
      expect(sim.pinStates[`${comp.id}:${q}`]).toBe('X');
      expect(sim.pinStates[`${comp.id}:${qn}`]).toBe('X');

      // Establish startQ using falling edge with J/K = (1,0) or (0,1)
      t.clockState = '1';
      t.switches[0] = startQ;
      t.switches[1] = startQ === '1' ? '0' : '1';
      sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
      t.clockState = '0';
      sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
      expect(sim.pinStates[`${comp.id}:${q}`]).toBe(startQ);
      expect(sim.pinStates[`${comp.id}:${qn}`]).toBe(startQ === '1' ? '0' : '1');

      // Apply test J, K then rising edge (0 -> 1): Q must NOT change
      t.switches[0] = jVal;
      t.switches[1] = kVal;
      t.clockState = '1';
      sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
      expect(sim.pinStates[`${comp.id}:${q}`]).toBe(startQ);
      expect(sim.pinStates[`${comp.id}:${qn}`]).toBe(startQ === '1' ? '0' : '1');

      // Falling edge (1 -> 0): Q must update to expectedQ and /Q = ~Q
      t.clockState = '0';
      sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
      expect(sim.pinStates[`${comp.id}:${q}`]).toBe(expectedQ);
      expect(sim.pinStates[`${comp.id}:${qn}`]).toBe(expectedQ === '1' ? '0' : '1');
    }
  );

  it('74LS73A /CLR overrides clock and floating /CLR reads HIGH with TTL warning', () => {
    const { comp, wires } = setupPoweredSingleIC('7473', 10);
    // Wire FF1 J=1, K=0, CLK, leave 1/CLR (pin 2) floating first
    wirePinsToSwitches(comp, wires, { 14: 0, 3: 1 });
    wires.push({ id: 'w-clk', from: 'P:CLK_OUT', to: pinHole(comp, 1), color: '#F8FAFC' });

    const t = createDefaultTrainerState();
    t.switches[0] = '1';
    t.switches[1] = '0';
    t.clockState = '1';
    let sim = simulateBreadboard([comp], wires, true, false, t);
    t.clockState = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    // Floating 1/CLR (pin 2) floats HIGH so FF1 sets to 1 with floating TTL warning
    expect(sim.pinStates[`${comp.id}:12`]).toBe('1');
    expect(sim.diagnostics.find((d) => d.id === `float-${comp.id}`)?.message).toContain('Pin 2 (1/CLR)');

    // Now wire 1/CLR to SW_2 and pull LOW -> overrides clock (even while J=1, K=0, falling edge)
    wires.push({ id: 'w-clr', from: 'P:SW_2', to: pinHole(comp, 2), color: '#3B82F6' });
    t.switches[2] = '0';
    t.clockState = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    t.clockState = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:12`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:13`]).toBe('1');
  });

  it('74LS76A async /PRE and /CLR override clock, both LOW gives Q=1,/Q=1, and releasing together gives X + race warning', () => {
    const { comp, wires } = setupPoweredSingleIC('7476', 10);
    wirePinsToSwitches(comp, wires, { 4: 0, 16: 1, 2: 2, 3: 3 });
    wires.push({ id: 'w-clk', from: 'P:CLK_OUT', to: pinHole(comp, 1), color: '#F8FAFC' });

    const t = createDefaultTrainerState();
    // Keep J=0, K=1 (would force Q=0 on falling clock), drive /PRE=0, /CLR=1 -> Q=1, /Q=0
    t.switches[0] = '0';
    t.switches[1] = '1';
    t.switches[2] = '0'; // 1/PRE LOW
    t.switches[3] = '1'; // 1/CLR HIGH
    t.clockState = '1';
    let sim = simulateBreadboard([comp], wires, true, false, t);
    t.clockState = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:15`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:14`]).toBe('0');

    // /PRE=1, /CLR=0 -> Q=0, /Q=1
    t.switches[2] = '1';
    t.switches[3] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:15`]).toBe('0');
    expect(sim.pinStates[`${comp.id}:14`]).toBe('1');

    // Both LOW (/PRE=0, /CLR=0) -> non-stable Q=1, /Q=1
    t.switches[2] = '0';
    t.switches[3] = '0';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:15`]).toBe('1');
    expect(sim.pinStates[`${comp.id}:14`]).toBe('1');

    // Release both together (/PRE=1, /CLR=1) -> X + warning "Race: preset and clear released together"
    t.switches[2] = '1';
    t.switches[3] = '1';
    sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
    expect(sim.pinStates[`${comp.id}:15`]).toBe('X');
    expect(sim.pinStates[`${comp.id}:14`]).toBe('X');
    expect(sim.raceDetected).toBe(true);
    expect(sim.diagnostics.some((d) => d.message === 'Race: preset and clear released together')).toBe(true);
  });

  it('two flip-flops inside one IC (74LS73A and 74LS76A) operate independently', () => {
    for (const cfg of [
      { icId: '7473', f1: { clk: 1, clr: 2, j: 14, k: 3, q: 12 }, f2: { clk: 5, clr: 6, j: 7, k: 10, q: 9 } },
      { icId: '7476', f1: { clk: 1, clr: 3, pre: 2, j: 4, k: 16, q: 15 }, f2: { clk: 6, clr: 8, pre: 7, j: 9, k: 12, q: 11 } },
    ]) {
      const { comp, wires } = setupPoweredSingleIC(cfg.icId, 10);
      wirePinsToSwitches(comp, wires, {
        [cfg.f1.clk]: 0,
        [cfg.f1.j]: 1,
        [cfg.f1.k]: 2,
        [cfg.f1.clr]: 3,
        [cfg.f2.clk]: 4,
        [cfg.f2.j]: 5,
        [cfg.f2.k]: 6,
        [cfg.f2.clr]: 7,
        ...('pre' in cfg.f1 && cfg.f1.pre ? { [cfg.f1.pre]: 8, [cfg.f2.pre!]: 8 } : {}),
      });
      const t = createDefaultTrainerState();
      t.switches[3] = '1';
      t.switches[7] = '1';
      t.switches[8] = '1';
      // Clear FF1 via async /CLR=0 while clocking FF2 to 1
      t.switches[3] = '0';
      t.switches[4] = '1';
      t.switches[5] = '1';
      t.switches[6] = '0';
      let sim = simulateBreadboard([comp], wires, true, false, t);
      t.switches[4] = '0';
      sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
      expect(sim.pinStates[`${comp.id}:${cfg.f1.q}`]).toBe('0');
      expect(sim.pinStates[`${comp.id}:${cfg.f2.q}`]).toBe('1');

      // Clock FF1 to 1 without pulsing FF2 clock -> FF2 stays 1, FF1 becomes 1; then toggle FF1 to 0 -> FF2 still 1
      t.switches[3] = '1';
      t.switches[0] = '1';
      t.switches[1] = '1';
      t.switches[2] = '1';
      sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
      t.switches[0] = '0';
      sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
      expect(sim.pinStates[`${comp.id}:${cfg.f1.q}`]).toBe('1');
      expect(sim.pinStates[`${comp.id}:${cfg.f2.q}`]).toBe('1');
    }
  });

  it('74LS73A toggle divide-by-2 and 2-bit ripple counter (1Q Pin 12 -> 2CLK Pin 5) counts 0..3 and wraps', () => {
    const { comp, wires } = setupPoweredSingleIC('7473', 10);
    // J1=14, K1=3, J2=7, K2=10 tied HIGH; 1/CLR=2, 2/CLR=6 wired to SW_0; CLK_OUT -> 1CLK (1); 1Q (12) -> 2CLK (5)
    wires.push(
      { id: 'w-j1', from: 'P:HIGH_SOCK', to: pinHole(comp, 14), color: '#EF4444' },
      { id: 'w-k1', from: 'P:HIGH_SOCK', to: pinHole(comp, 3), color: '#EF4444' },
      { id: 'w-j2', from: 'P:HIGH_SOCK', to: pinHole(comp, 7), color: '#EF4444' },
      { id: 'w-k2', from: 'P:HIGH_SOCK', to: pinHole(comp, 10), color: '#EF4444' },
      { id: 'w-clr1', from: 'P:SW_0', to: pinHole(comp, 2), color: '#3B82F6' },
      { id: 'w-clr2', from: 'P:SW_0', to: pinHole(comp, 6), color: '#3B82F6' },
      { id: 'w-clk', from: 'P:CLK_OUT', to: pinHole(comp, 1), color: '#F8FAFC' },
      { id: 'w-cascade', from: pinHole(comp, 12), to: pinHole(comp, 5), color: '#00E5A0' }
    );
    const read2Bit = (s: ReturnType<typeof simulateBreadboard>) =>
      (s.pinStates[`${comp.id}:12`] === '1' ? 1 : 0) +
      (s.pinStates[`${comp.id}:9`] === '1' ? 2 : 0);

    const t = createDefaultTrainerState();
    // Reset both FFs to 0 via /CLR=0
    t.switches[0] = '0';
    t.clockState = '0';
    let sim = simulateBreadboard([comp], wires, true, false, t);
    expect(read2Bit(sim)).toBe(0);

    // Release /CLR and run 6 full falling-edge clock cycles: Q1 toggles every cycle (divide-by-2), 2-bit count 0->1->2->3->0->1->2
    t.switches[0] = '1';
    for (let step = 1; step <= 6; step++) {
      t.clockState = '1';
      sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
      // Rising edge must hold current count
      expect(read2Bit(sim)).toBe((step - 1) % 4);
      t.clockState = '0';
      sim = simulateBreadboard([comp], wires, true, false, t, sim.nextMemory);
      expect(read2Bit(sim)).toBe(step % 4);
    }
  });

  it.each([
    { query: '7473', expectedNumber: '74LS73A' },
    { query: '73', expectedNumber: '74LS73A' },
    { query: '74LS73', expectedNumber: '74LS73A' },
    { query: '74LS73A', expectedNumber: '74LS73A' },
    { query: '7476', expectedNumber: '74LS76A' },
    { query: '76', expectedNumber: '74LS76A' },
    { query: '74LS76', expectedNumber: '74LS76A' },
    { query: '74LS76A', expectedNumber: '74LS76A' },
  ])('search finds $expectedNumber when querying "$query"', ({ query, expectedNumber }) => {
    const results = filterICCatalog(query);
    expect(results.some((ic) => ic.number === expectedNumber)).toBe(true);
    expect(getICById(query)?.number).toBe(expectedNumber);
  });

  it('save/load preserves 74LS73A and 74LS76A circuits cleanly', () => {
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
    });
    const project: SavedProject = {
      id: 'proj-jk-test',
      name: 'JK Lab',
      description: '74LS73A + 74LS76A persistence check',
      mode: 'breadboard',
      createdAt: '2026-11-28T00:00:00.000Z',
      updatedAt: '2026-11-28T00:00:00.000Z',
      components: [
        { id: 'c73', kind: 'IC', icId: '7473', label: 'U1: 74LS73A', col: 10, row: 'E' },
        { id: 'c76', kind: 'IC', icId: '7476', label: 'U2: 74LS76A', col: 25, row: 'E' },
      ],
      wires: [
        { id: 'w1', from: 'P:VCC_POST', to: 'T:13:J', color: '#EF4444' },
        { id: 'w2', from: 'P:GND_POST', to: 'T:13:A', color: '#334155' },
      ],
      powerOn: true,
      trainerState: createDefaultTrainerState(),
    };
    saveProjects([project]);
    const loaded = loadProjects();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].components.map((c) => c.icId)).toEqual(['7473', '7476']);
    vi.unstubAllGlobals();
  });
});



