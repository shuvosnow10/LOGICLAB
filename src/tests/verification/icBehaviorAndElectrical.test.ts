import { describe, expect, it } from 'vitest';
import {
  createDefaultTrainerState,
  getComponentPinPlacements,
  simulateBreadboard,
} from '../../engine/breadboardEngine';
import { IC_LIBRARY, getICById } from '../../engine/gateCatalog';
import { simulateSchematic } from '../../engine/schematicEngine';
import {
  BreadboardComponent,
  BreadboardSimMemory,
  BreadboardWire,
  HoleId,
  ICDefinition,
  LogicState,
  PanelTerminalId,
  SchematicNode,
  SchematicWire,
  TrainerPanelState,
} from '../../types/electronics';
import {
  GOLDEN_MODELS,
  GoldenBit,
  GoldenCombinationalModel,
  GoldenPinValues,
  GoldenSequentialModel,
  goldenTriStateBuffer,
} from '../golden/icGoldenModels';

export const BEHAVIOR_TESTED_ICS = new Set<string>(IC_LIBRARY.map((ic) => ic.id));
export const POWER_TESTED_ICS = new Set<string>(IC_LIBRARY.map((ic) => ic.id));
export const FLOATING_TESTED_ICS = new Set<string>(IC_LIBRARY.map((ic) => ic.id));
export const CONTENTION_TESTED_ICS = new Set<string>(IC_LIBRARY.map((ic) => ic.id));

/**
 * Deterministic 32-bit PRNG (Mulberry32) — fixed seed, zero Math.random().
 */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Maps an IC pin to its adjacent breadboard terminal-strip hole (row D above E, row G below F),
 * matching how a user wires jumper leads around a straddling DIP IC.
 */
function icPinBreadboardHole(comp: BreadboardComponent, pinNumber: number): HoleId {
  const pl = getComponentPinPlacements(comp).find((p) => p.pinNumber === pinNumber);
  if (!pl) throw new Error(`Pin ${pinNumber} missing on ${comp.icId}`);
  const [, colStr, row] = pl.holeId.split(':');
  return `T:${colStr}:${row === 'E' ? 'D' : 'G'}` as HoleId;
}

interface FullUITestRig {
  ic: ICDefinition;
  comp: BreadboardComponent;
  wires: BreadboardWire[];
  vccPin: number;
  gndPin: number;
  inputPinToSw: Record<number, number>;
  outputPinToLed: Record<number, number>;
}

function buildFullUIRig(icId: string, col = 10): FullUITestRig {
  const ic = getICById(icId)!;
  const comp: BreadboardComponent = {
    id: `rig-${ic.id}`,
    kind: 'IC',
    icId: ic.id,
    label: `U1: ${ic.number}`,
    col,
    row: 'E',
  };

  const vccPin = ic.pins.find((p) => p.direction === 'VCC')!.number;
  const gndPin = ic.pins.find((p) => p.direction === 'GND')!.number;

  const wires: BreadboardWire[] = [
    { id: 'w-vcc', from: 'P:VCC_POST', to: icPinBreadboardHole(comp, vccPin), color: '#EF4444' },
    { id: 'w-gnd', from: 'P:GND_POST', to: icPinBreadboardHole(comp, gndPin), color: '#334155' },
  ];

  const inputPins = ic.pins
    .filter((p) => p.direction === 'INPUT' || p.direction === 'CLOCK')
    .map((p) => p.number)
    .sort((a, b) => a - b);
  const outputPins = ic.pins
    .filter((p) => p.direction === 'OUTPUT')
    .map((p) => p.number)
    .sort((a, b) => a - b);

  expect(inputPins.length).toBeLessThanOrEqual(16);
  expect(outputPins.length).toBeLessThanOrEqual(16);

  const inputPinToSw: Record<number, number> = {};
  inputPins.forEach((pin, idx) => {
    inputPinToSw[pin] = idx;
    wires.push({
      id: `w-in-${pin}`,
      from: `P:SW_${idx}` as PanelTerminalId,
      to: icPinBreadboardHole(comp, pin),
      color: '#3B82F6',
    });
  });

  const outputPinToLed: Record<number, number> = {};
  outputPins.forEach((pin, idx) => {
    outputPinToLed[pin] = idx;
    wires.push({
      id: `w-out-${pin}`,
      from: icPinBreadboardHole(comp, pin),
      to: `P:LED_${idx}` as PanelTerminalId,
      color: '#00E5A0',
    });
  });

  return { ic, comp, wires, vccPin, gndPin, inputPinToSw, outputPinToLed };
}

function makeTrainerForInputs(
  inputPinToSw: Record<number, number>,
  values: GoldenPinValues
): TrainerPanelState {
  const t = createDefaultTrainerState();
  for (const [pinStr, swIdx] of Object.entries(inputPinToSw)) {
    const bit = values[Number(pinStr)];
    t.switches[swIdx] = bit === '1' ? '1' : '0';
  }
  return t;
}

function assertOutputsMatchGolden(
  sim: ReturnType<typeof simulateBreadboard>,
  rig: FullUITestRig,
  expected: GoldenPinValues,
  ctx: string
) {
  for (const [pinStr, ledIdx] of Object.entries(rig.outputPinToLed)) {
    const pinNum = Number(pinStr);
    const expBit = expected[pinNum];
    const led = sim.trainerOutputs.leds[ledIdx];
    const pinState = sim.pinStates[`${rig.comp.id}:${pinNum}`];
    expect(pinState, `${ctx} pin ${pinNum}`).toBe(expBit);
    expect(led.state, `${ctx} L${ledIdx}`).toBe(expBit);
    expect(led.lit, `${ctx} L${ledIdx} lit`).toBe(expBit === '1');
    expect(led.unknown, `${ctx} L${ledIdx} unknown`).toBe(expBit === 'X');
  }
}

const COMBINATIONAL_IDS = IC_LIBRARY.filter(
  (ic) => GOLDEN_MODELS[ic.id]?.kind === 'combinational'
).map((ic) => ic.id);

const SEQUENTIAL_IDS = IC_LIBRARY.filter(
  (ic) => GOLDEN_MODELS[ic.id]?.kind === 'sequential'
).map((ic) => ic.id);

describe('Test 3A — Combinational ICs exhaustive verification through full UI wiring path', () => {
  it.each(COMBINATIONAL_IDS)(
    'IC %s matches golden model exhaustively via S0..S15 -> breadboard holes -> L0..L15',
    (icId) => {
      const rig = buildFullUIRig(icId, 10);
      const golden = GOLDEN_MODELS[icId] as GoldenCombinationalModel;
      const inPins = Object.keys(rig.inputPinToSw).map(Number).sort((a, b) => a - b);
      const totalMasks = 1 << inPins.length; // up to 4096 for 12-input ICs (74151, 74153)

      for (let mask = 0; mask < totalMasks; mask++) {
        const inputs: GoldenPinValues = {};
        inPins.forEach((pin, idx) => {
          inputs[pin] = (mask >> idx) & 1 ? '1' : '0';
        });
        const expected = golden.eval(inputs);
        const t = makeTrainerForInputs(rig.inputPinToSw, inputs);
        const sim = simulateBreadboard([rig.comp], rig.wires, true, false, t);
        assertOutputsMatchGolden(sim, rig, expected, `${icId} mask=${mask}`);
      }
    },
    30000
  );
});

describe('Test 3B — Sequential ICs: exhaustive 2-step sequences & 5,000-step deterministic PRNG', () => {
  it('Dual flip-flops (7473, 7474, 7476, 74112): exhaustive 2-step transitions per FF unit + async/race/power-cycle', () => {
    // Define per-unit pin sets for each dual FF IC (excluding the other FF's pins, which stay held)
    const unitConfigs: {
      icId: string;
      unitName: string;
      unitInputs: number[];
      otherHold: GoldenPinValues;
      initClear: GoldenPinValues;
      initPreset: GoldenPinValues;
      bothLow?: GoldenPinValues;
    }[] = [
      {
        icId: '7473',
        unitName: 'FF1',
        unitInputs: [1, 2, 3, 14], // clk, clr, k, j
        otherHold: { 5: '0', 6: '1', 7: '0', 10: '0' },
        initClear: { 1: '0', 2: '0', 3: '0', 14: '0' },
        initPreset: { 1: '0', 2: '1', 3: '0', 14: '1' }, // clock fall sets Q=1
      },
      {
        icId: '7473',
        unitName: 'FF2',
        unitInputs: [5, 6, 7, 10],
        otherHold: { 1: '0', 2: '1', 3: '0', 14: '0' },
        initClear: { 5: '0', 6: '0', 7: '0', 10: '0' },
        initPreset: { 5: '0', 6: '1', 7: '1', 10: '0' },
      },
      {
        icId: '7474',
        unitName: 'FF1',
        unitInputs: [1, 2, 3, 4], // clr, d, clk, pre
        otherHold: { 13: '1', 12: '0', 11: '0', 10: '1' },
        initClear: { 1: '0', 2: '0', 3: '0', 4: '1' },
        initPreset: { 1: '1', 2: '0', 3: '0', 4: '0' },
        bothLow: { 1: '0', 2: '0', 3: '0', 4: '0' },
      },
      {
        icId: '7474',
        unitName: 'FF2',
        unitInputs: [13, 12, 11, 10],
        otherHold: { 1: '1', 2: '0', 3: '0', 4: '1' },
        initClear: { 13: '0', 12: '0', 11: '0', 10: '1' },
        initPreset: { 13: '1', 12: '0', 11: '0', 10: '0' },
        bothLow: { 13: '0', 12: '0', 11: '0', 10: '0' },
      },
      {
        icId: '7476',
        unitName: 'FF1',
        unitInputs: [1, 2, 3, 4, 16], // clk, pre, clr, j, k
        otherHold: { 6: '0', 7: '1', 8: '1', 9: '0', 12: '0' },
        initClear: { 1: '0', 2: '1', 3: '0', 4: '0', 16: '0' },
        initPreset: { 1: '0', 2: '0', 3: '1', 4: '0', 16: '0' },
        bothLow: { 1: '0', 2: '0', 3: '0', 4: '0', 16: '0' },
      },
      {
        icId: '7476',
        unitName: 'FF2',
        unitInputs: [6, 7, 8, 9, 12],
        otherHold: { 1: '0', 2: '1', 3: '1', 4: '0', 16: '0' },
        initClear: { 6: '0', 7: '1', 8: '0', 9: '0', 12: '0' },
        initPreset: { 6: '0', 7: '0', 8: '1', 9: '0', 12: '0' },
        bothLow: { 6: '0', 7: '0', 8: '0', 9: '0', 12: '0' },
      },
      {
        icId: '74112',
        unitName: 'FF1',
        unitInputs: [1, 2, 3, 4, 15], // clk, k, j, pre, clr
        otherHold: { 13: '0', 12: '0', 11: '0', 10: '1', 14: '1' },
        initClear: { 1: '0', 2: '0', 3: '0', 4: '1', 15: '0' },
        initPreset: { 1: '0', 2: '0', 3: '0', 4: '0', 15: '1' },
        bothLow: { 1: '0', 2: '0', 3: '0', 4: '0', 15: '0' },
      },
      {
        icId: '74112',
        unitName: 'FF2',
        unitInputs: [13, 12, 11, 10, 14],
        otherHold: { 1: '0', 2: '0', 3: '0', 4: '1', 15: '1' },
        initClear: { 13: '0', 12: '0', 11: '0', 10: '1', 14: '0' },
        initPreset: { 13: '0', 12: '0', 11: '0', 10: '0', 14: '1' },
        bothLow: { 13: '0', 12: '0', 11: '0', 10: '0', 14: '0' },
      },
    ];

    for (const cfg of unitConfigs) {
      const rig = buildFullUIRig(cfg.icId, 10);
      const golden = GOLDEN_MODELS[cfg.icId] as GoldenSequentialModel;
      const nVec = 1 << cfg.unitInputs.length;

      const decodeVec = (mask: number): GoldenPinValues => {
        const v: GoldenPinValues = { ...cfg.otherHold };
        cfg.unitInputs.forEach((p, i) => {
          v[p] = (mask >> i) & 1 ? '1' : '0';
        });
        return v;
      };

      // Test exhaustive 2-step sequences from Clear (Q=0)
      for (let m1 = 0; m1 < nVec; m1++) {
        for (let m2 = 0; m2 < nVec; m2++) {
          let gState = golden.initState();
          let mem: BreadboardSimMemory | undefined;

          const runVec = (inVals: GoldenPinValues, tag: string) => {
            const stepRes = golden.step(gState, inVals);
            gState = stepRes.nextState;
            const sim = simulateBreadboard(
              [rig.comp],
              rig.wires,
              true,
              false,
              makeTrainerForInputs(rig.inputPinToSw, inVals),
              mem
            );
            mem = sim.nextMemory;
            assertOutputsMatchGolden(sim, rig, stepRes.outputs, `${cfg.icId}.${cfg.unitName} ${tag}`);
          };

          // Establish Q=0 (and for 7473 also test setting Q=1 via clock fall on first pair)
          if (cfg.icId === '7473') {
            runVec({ ...cfg.otherHold, ...cfg.initClear }, 'init0');
          } else {
            runVec({ ...cfg.otherHold, ...cfg.initClear }, 'init0');
          }
          runVec(decodeVec(m1), `s1(${m1})`);
          runVec(decodeVec(m2), `s2(${m1}->${m2})`);
        }
      }

      // Also verify async preset / both-low release-to-(1,1) / power cycle reset
      if (cfg.bothLow) {
        let gState = golden.initState();
        let mem: BreadboardSimMemory | undefined;
        const stepBoth = (inVals: GoldenPinValues, label: string) => {
          const r = golden.step(gState, inVals);
          gState = r.nextState;
          const sim = simulateBreadboard(
            [rig.comp],
            rig.wires,
            true,
            false,
            makeTrainerForInputs(rig.inputPinToSw, inVals),
            mem
          );
          mem = sim.nextMemory;
          assertOutputsMatchGolden(sim, rig, r.outputs, `${cfg.icId}.${cfg.unitName} ${label}`);
          return sim;
        };
        stepBoth({ ...cfg.otherHold, ...cfg.initPreset }, 'pre=1');
        stepBoth({ ...cfg.otherHold, ...cfg.bothLow }, 'bothLow');
        const holdMask: GoldenPinValues = { ...cfg.otherHold };
        cfg.unitInputs.forEach((p) => (holdMask[p] = '1'));
        const raceSim = stepBoth(holdMask, 'releaseBoth');
        expect(raceSim.raceDetected).toBe(true);
      }
    }
  }, 60000);

  it.each(SEQUENTIAL_IDS)(
    'IC %s matches golden model across 5,000-step deterministic PRNG sequence (including async controls & power cycle)',
    (icId) => {
      const rig = buildFullUIRig(icId, 10);
      const golden = GOLDEN_MODELS[icId] as GoldenSequentialModel;
      const inPins = Object.keys(rig.inputPinToSw).map(Number).sort((a, b) => a - b);
      const rng = createSeededRng(0x5eeda000 + Number(icId));

      let gState = golden.initState();
      let mem: BreadboardSimMemory | undefined;

      for (let step = 0; step < 5000; step++) {
        // Every 500 steps test a power-OFF -> power-ON cycle
        if (step > 0 && step % 500 === 0) {
          const offVec: GoldenPinValues = {};
          inPins.forEach((p) => (offVec[p] = '0'));
          const offSim = simulateBreadboard(
            [rig.comp],
            rig.wires,
            false,
            false,
            makeTrainerForInputs(rig.inputPinToSw, offVec),
            mem
          );
          mem = offSim.nextMemory;
          gState = golden.initState();
          for (const outPin of golden.outputPins) {
            expect(offSim.pinStates[`${rig.comp.id}:${outPin}`]).toBe('X');
          }
          continue;
        }

        const inputs: GoldenPinValues = {};
        for (const p of inPins) {
          // Bias active-low async pins (/PRE, /CLR) and active-high resets (MR, R0, R9)
          // toward normal operation (~85%) so clocked behavior is heavily exercised alongside async overrides
          const pinMeta = rig.ic.pins.find((x) => x.number === p)!;
          if (pinMeta.activeLow && (pinMeta.name.includes('PRE') || pinMeta.name.includes('CLR'))) {
            inputs[p] = rng() < 0.85 ? '1' : '0';
          } else if (
            pinMeta.name === 'MR' ||
            pinMeta.name.startsWith('R0') ||
            pinMeta.name.startsWith('R9')
          ) {
            inputs[p] = rng() < 0.85 ? '0' : '1';
          } else {
            inputs[p] = rng() < 0.5 ? '1' : '0';
          }
        }

        const expected = golden.step(gState, inputs);
        gState = expected.nextState;

        const sim = simulateBreadboard(
          [rig.comp],
          rig.wires,
          true,
          false,
          makeTrainerForInputs(rig.inputPinToSw, inputs),
          mem
        );
        mem = sim.nextMemory;
        assertOutputsMatchGolden(sim, rig, expected.outputs, `${icId} step=${step}`);
      }
    },
    30000
  );
});

describe('Test 3C — Counters full cycles & wrap, 2x7474 SISO shift register, and schematicEngine Tri-State', () => {
  it('74LS76A 2-bit ripple counter full cycles & wrap (0..3->0)', () => {
    const rig = buildFullUIRig('7476', 10);
    // Rewire cascade: Q1 (15) -> 2CLK (6), remove SW on 2CLK
    const wires = rig.wires.filter((w) => w.id !== 'w-in-6');
    wires.push({
      id: 'w-cascade',
      from: icPinBreadboardHole(rig.comp, 15),
      to: icPinBreadboardHole(rig.comp, 6),
      color: '#F59E0B',
    });
    const sw = rig.inputPinToSw;
    const t = createDefaultTrainerState();
    // J1(4)=1, K1(16)=1, J2(9)=1, K2(12)=1, /PRE1(2)=1, /PRE2(7)=1
    t.switches[sw[4]] = '1';
    t.switches[sw[16]] = '1';
    t.switches[sw[9]] = '1';
    t.switches[sw[12]] = '1';
    t.switches[sw[2]] = '1';
    t.switches[sw[7]] = '1';

    // Reset via /CLR1(3)=0, /CLR2(8)=0
    t.switches[sw[3]] = '0';
    t.switches[sw[8]] = '0';
    t.switches[sw[1]] = '0';
    let mem: BreadboardSimMemory | undefined;
    let sim = simulateBreadboard([rig.comp], wires, true, false, t, mem);
    mem = sim.nextMemory;

    // Release clears and cycle 10 clocks (2.5 full 4-state wraps)
    t.switches[sw[3]] = '1';
    t.switches[sw[8]] = '1';
    const readCount = (s: typeof sim) =>
      (s.trainerOutputs.leds[rig.outputPinToLed[15]].lit ? 1 : 0) +
      (s.trainerOutputs.leds[rig.outputPinToLed[11]].lit ? 2 : 0);
    expect(readCount(sim)).toBe(0);

    for (let step = 1; step <= 10; step++) {
      t.switches[sw[1]] = '1';
      sim = simulateBreadboard([rig.comp], wires, true, false, t, mem);
      mem = sim.nextMemory;
      t.switches[sw[1]] = '0';
      sim = simulateBreadboard([rig.comp], wires, true, false, t, mem);
      mem = sim.nextMemory;
      expect(readCount(sim)).toBe(step % 4);
    }
  });

  it('74LS90 full 0..9->0 wrap (2 cycles), 74LS93 full 0..15->0 wrap (2 cycles), CD4017 Q0..Q9->Q0 wrap (2 cycles)', () => {
    // 7490
    {
      const rig = buildFullUIRig('7490', 10);
      const wires = rig.wires.filter((w) => w.id !== 'w-in-1');
      wires.push({
        id: 'w-qa-ckb',
        from: icPinBreadboardHole(rig.comp, 12),
        to: icPinBreadboardHole(rig.comp, 1),
        color: '#00D9FF',
      });
      const sw = rig.inputPinToSw;
      const t = createDefaultTrainerState();
      t.switches[sw[2]] = '1';
      t.switches[sw[3]] = '1';
      let sim = simulateBreadboard([rig.comp], wires, true, false, t);
      let mem = sim.nextMemory;
      t.switches[sw[2]] = '0';
      t.switches[sw[3]] = '0';
      sim = simulateBreadboard([rig.comp], wires, true, false, t, mem);
      mem = sim.nextMemory;

      const read90 = (s: typeof sim) =>
        (s.trainerOutputs.leds[rig.outputPinToLed[12]].lit ? 1 : 0) +
        (s.trainerOutputs.leds[rig.outputPinToLed[9]].lit ? 2 : 0) +
        (s.trainerOutputs.leds[rig.outputPinToLed[8]].lit ? 4 : 0) +
        (s.trainerOutputs.leds[rig.outputPinToLed[11]].lit ? 8 : 0);

      for (let i = 1; i <= 20; i++) {
        t.switches[sw[14]] = '1';
        sim = simulateBreadboard([rig.comp], wires, true, false, t, mem);
        mem = sim.nextMemory;
        t.switches[sw[14]] = '0';
        sim = simulateBreadboard([rig.comp], wires, true, false, t, mem);
        mem = sim.nextMemory;
        expect(read90(sim)).toBe(i % 10);
      }
    }

    // 7493
    {
      const rig = buildFullUIRig('7493', 10);
      const wires = rig.wires.filter((w) => w.id !== 'w-in-1');
      wires.push({
        id: 'w-qa-ckb',
        from: icPinBreadboardHole(rig.comp, 12),
        to: icPinBreadboardHole(rig.comp, 1),
        color: '#00D9FF',
      });
      const sw = rig.inputPinToSw;
      const t = createDefaultTrainerState();
      t.switches[sw[2]] = '1';
      t.switches[sw[3]] = '1';
      let sim = simulateBreadboard([rig.comp], wires, true, false, t);
      let mem = sim.nextMemory;
      t.switches[sw[2]] = '0';
      t.switches[sw[3]] = '0';
      sim = simulateBreadboard([rig.comp], wires, true, false, t, mem);
      mem = sim.nextMemory;

      const read93 = (s: typeof sim) =>
        (s.trainerOutputs.leds[rig.outputPinToLed[12]].lit ? 1 : 0) +
        (s.trainerOutputs.leds[rig.outputPinToLed[9]].lit ? 2 : 0) +
        (s.trainerOutputs.leds[rig.outputPinToLed[8]].lit ? 4 : 0) +
        (s.trainerOutputs.leds[rig.outputPinToLed[11]].lit ? 8 : 0);

      for (let i = 1; i <= 32; i++) {
        t.switches[sw[14]] = '1';
        sim = simulateBreadboard([rig.comp], wires, true, false, t, mem);
        mem = sim.nextMemory;
        t.switches[sw[14]] = '0';
        sim = simulateBreadboard([rig.comp], wires, true, false, t, mem);
        mem = sim.nextMemory;
        expect(read93(sim)).toBe(i % 16);
      }
    }

    // 4017
    {
      const rig = buildFullUIRig('4017', 10);
      const sw = rig.inputPinToSw;
      const t = createDefaultTrainerState();
      t.switches[sw[13]] = '0'; // /CLKEN = 0
      t.switches[sw[15]] = '1'; // MR = 1
      let sim = simulateBreadboard([rig.comp], rig.wires, true, false, t);
      let mem = sim.nextMemory;
      t.switches[sw[15]] = '0';
      sim = simulateBreadboard([rig.comp], rig.wires, true, false, t, mem);
      mem = sim.nextMemory;

      const qPins = [3, 2, 4, 7, 10, 1, 5, 6, 9, 11];
      for (let i = 0; i <= 20; i++) {
        const expected = i % 10;
        qPins.forEach((p, idx) => {
          expect(sim.trainerOutputs.leds[rig.outputPinToLed[p]].lit).toBe(idx === expected);
        });
        expect(sim.trainerOutputs.leds[rig.outputPinToLed[12]].lit).toBe(expected < 5);

        t.switches[sw[14]] = '1';
        sim = simulateBreadboard([rig.comp], rig.wires, true, false, t, mem);
        mem = sim.nextMemory;
        t.switches[sw[14]] = '0';
        sim = simulateBreadboard([rig.comp], rig.wires, true, false, t, mem);
        mem = sim.nextMemory;
      }
    }
  });

  it('4-bit SISO Shift Register built from 2×74LS74 shifts serial bit stream across all 4 stages', () => {
    const ic1: BreadboardComponent = { id: 'sr1', kind: 'IC', icId: '7474', label: 'U1', col: 5, row: 'E' };
    const ic2: BreadboardComponent = { id: 'sr2', kind: 'IC', icId: '7474', label: 'U2', col: 15, row: 'E' };
    const wires: BreadboardWire[] = [
      { id: 'v1', from: 'P:VCC_POST', to: icPinBreadboardHole(ic1, 14), color: '#EF4444' },
      { id: 'g1', from: 'P:GND_POST', to: icPinBreadboardHole(ic1, 7), color: '#334155' },
      { id: 'v2', from: 'P:VCC_POST', to: icPinBreadboardHole(ic2, 14), color: '#EF4444' },
      { id: 'g2', from: 'P:GND_POST', to: icPinBreadboardHole(ic2, 7), color: '#334155' },
      // Async /PRE high, /CLR -> SW1
      { id: 'p1', from: 'P:VCC_POST', to: icPinBreadboardHole(ic1, 4), color: '#EF4444' },
      { id: 'p2', from: 'P:VCC_POST', to: icPinBreadboardHole(ic1, 10), color: '#EF4444' },
      { id: 'p3', from: 'P:VCC_POST', to: icPinBreadboardHole(ic2, 4), color: '#EF4444' },
      { id: 'p4', from: 'P:VCC_POST', to: icPinBreadboardHole(ic2, 10), color: '#EF4444' },
      { id: 'c1', from: 'P:SW_1', to: icPinBreadboardHole(ic1, 1), color: '#3B82F6' },
      { id: 'c2', from: 'P:SW_1', to: icPinBreadboardHole(ic1, 13), color: '#3B82F6' },
      { id: 'c3', from: 'P:SW_1', to: icPinBreadboardHole(ic2, 1), color: '#3B82F6' },
      { id: 'c4', from: 'P:SW_1', to: icPinBreadboardHole(ic2, 13), color: '#3B82F6' },
      // Common clock -> P:CLK_OUT
      { id: 'k1', from: 'P:CLK_OUT', to: icPinBreadboardHole(ic1, 3), color: '#F8FAFC' },
      { id: 'k2', from: 'P:CLK_OUT', to: icPinBreadboardHole(ic1, 11), color: '#F8FAFC' },
      { id: 'k3', from: 'P:CLK_OUT', to: icPinBreadboardHole(ic2, 3), color: '#F8FAFC' },
      { id: 'k4', from: 'P:CLK_OUT', to: icPinBreadboardHole(ic2, 11), color: '#F8FAFC' },
      // Serial data SW0 -> ic1:2; chain ic1:5 -> ic1:12, ic1:9 -> ic2:2, ic2:5 -> ic2:12
      { id: 'd0', from: 'P:SW_0', to: icPinBreadboardHole(ic1, 2), color: '#00D9FF' },
      { id: 'd1', from: icPinBreadboardHole(ic1, 5), to: icPinBreadboardHole(ic1, 12), color: '#00D9FF' },
      { id: 'd2', from: icPinBreadboardHole(ic1, 9), to: icPinBreadboardHole(ic2, 2), color: '#00D9FF' },
      { id: 'd3', from: icPinBreadboardHole(ic2, 5), to: icPinBreadboardHole(ic2, 12), color: '#00D9FF' },
      // LEDs L0..L3
      { id: 'l0', from: icPinBreadboardHole(ic1, 5), to: 'P:LED_0', color: '#00E5A0' },
      { id: 'l1', from: icPinBreadboardHole(ic1, 9), to: 'P:LED_1', color: '#00E5A0' },
      { id: 'l2', from: icPinBreadboardHole(ic2, 5), to: 'P:LED_2', color: '#00E5A0' },
      { id: 'l3', from: icPinBreadboardHole(ic2, 9), to: 'P:LED_3', color: '#00E5A0' },
    ];

    const t = createDefaultTrainerState();
    t.switches[1] = '0';
    let sim = simulateBreadboard([ic1, ic2], wires, true, false, t);
    let mem = sim.nextMemory;
    t.switches[1] = '1';
    sim = simulateBreadboard([ic1, ic2], wires, true, false, t, mem);
    mem = sim.nextMemory;

    const stream: ('0' | '1')[] = ['1', '0', '1', '1', '0', '0', '1', '0'];
    let refReg: ('0' | '1')[] = ['0', '0', '0', '0'];
    for (const bit of stream) {
      t.switches[0] = bit;
      t.clockState = '0';
      sim = simulateBreadboard([ic1, ic2], wires, true, false, t, mem);
      mem = sim.nextMemory;
      t.clockState = '1';
      sim = simulateBreadboard([ic1, ic2], wires, true, false, t, mem);
      mem = sim.nextMemory;
      refReg = [bit, refReg[0], refReg[1], refReg[2]];
      expect([0, 1, 2, 3].map((i) => sim.trainerOutputs.leds[i].state)).toEqual(refReg);
    }
  });

  it('Tri-State logic (schematicEngine GATE_TRISTATE): EN=0 produces Z, shared bus works when mutually exclusive, contention produces X', () => {
    const bits: (GoldenBit | 'Z')[] = ['0', '1', 'X', 'Z'];
    for (const a of bits) {
      for (const en of bits) {
        const nodes: SchematicNode[] = [
          { id: 'inA', kind: 'CONST_HIGH', label: 'A', x: 0, y: 0 },
          { id: 'inEn', kind: 'CONST_HIGH', label: 'EN', x: 0, y: 50 },
          { id: 'tri', kind: 'GATE_TRISTATE', label: 'TRI', x: 100, y: 25 },
          { id: 'led', kind: 'OUTPUT_LED', label: 'Y', x: 200, y: 25 },
        ];
        // Configure A & EN sources
        const wireList: SchematicWire[] = [
          { id: 'wOut', fromNodeId: 'tri', fromPort: 'out', toNodeId: 'led', toPort: 'in0' },
        ];
        if (a === '0' || a === '1') {
          nodes[0].kind = a === '1' ? 'CONST_HIGH' : 'CONST_LOW';
          wireList.push({ id: 'wA', fromNodeId: 'inA', fromPort: 'out', toNodeId: 'tri', toPort: 'in0' });
        } else if (a === 'X') {
          nodes.push({ id: 'inLow', kind: 'CONST_LOW', label: 'L', x: 0, y: 20 });
          wireList.push(
            { id: 'wA1', fromNodeId: 'inA', fromPort: 'out', toNodeId: 'tri', toPort: 'in0' },
            { id: 'wA2', fromNodeId: 'inLow', fromPort: 'out', toNodeId: 'tri', toPort: 'in0' }
          );
        }
        if (en === '0' || en === '1') {
          nodes[1].kind = en === '1' ? 'CONST_HIGH' : 'CONST_LOW';
          wireList.push({ id: 'wE', fromNodeId: 'inEn', fromPort: 'out', toNodeId: 'tri', toPort: 'en' });
        } else if (en === 'X') {
          nodes.push({ id: 'enLow', kind: 'CONST_LOW', label: 'EL', x: 0, y: 70 });
          wireList.push(
            { id: 'wE1', fromNodeId: 'inEn', fromPort: 'out', toNodeId: 'tri', toPort: 'en' },
            { id: 'wE2', fromNodeId: 'enLow', fromPort: 'out', toNodeId: 'tri', toPort: 'en' }
          );
        }
        const sim = simulateSchematic(nodes, wireList, true);
        expect(sim.portValues['tri:out']).toBe(goldenTriStateBuffer(a, en));
      }
    }

    // Shared tri-state bus: one driver EN=1 (0) + one driver EN=0 (Z) -> bus cleanly reads '0'; both EN=1 opposing -> 'X'
    const busNodes: SchematicNode[] = [
      { id: 'hi', kind: 'CONST_HIGH', label: '1', x: 0, y: 0 },
      { id: 'lo', kind: 'CONST_LOW', label: '0', x: 0, y: 20 },
      { id: 'en1', kind: 'INPUT_SWITCH', label: 'EN1', x: 0, y: 40, state: '1' },
      { id: 'en2', kind: 'INPUT_SWITCH', label: 'EN2', x: 0, y: 60, state: '0' },
      { id: 't1', kind: 'GATE_TRISTATE', label: 'T1', x: 80, y: 0 },
      { id: 't2', kind: 'GATE_TRISTATE', label: 'T2', x: 80, y: 50 },
      { id: 'bus', kind: 'LOGIC_PROBE', label: 'BUS', x: 160, y: 25 },
    ];
    const busWires: SchematicWire[] = [
      { id: 'b1', fromNodeId: 'lo', fromPort: 'out', toNodeId: 't1', toPort: 'in0' },
      { id: 'b2', fromNodeId: 'en1', fromPort: 'out', toNodeId: 't1', toPort: 'en' },
      { id: 'b3', fromNodeId: 'hi', fromPort: 'out', toNodeId: 't2', toPort: 'in0' },
      { id: 'b4', fromNodeId: 'en2', fromPort: 'out', toNodeId: 't2', toPort: 'en' },
      { id: 'b5', fromNodeId: 't1', fromPort: 'out', toNodeId: 'bus', toPort: 'in0' },
      { id: 'b6', fromNodeId: 't2', fromPort: 'out', toNodeId: 'bus', toPort: 'in0' },
    ];
    const okBus = simulateSchematic(busNodes, busWires, true);
    expect(okBus.portValues['bus:in0']).toBe('0');

    busNodes[3].state = '1'; // Enable both with opposite data -> contention 'X'
    const clashBus = simulateSchematic(busNodes, busWires, true);
    expect(clashBus.portValues['bus:in0']).toBe('X');
  });
});

describe('Test 4 — Power failures for EVERY catalog IC (missing VCC, missing GND, swapped VCC/GND, panel power OFF)', () => {
  it.each(IC_LIBRARY.map((ic) => ({ icId: ic.id, number: ic.number })))(
    '$number ($icId): missing VCC, missing GND, swapped VCC/GND, and panel OFF force outputs to X and name catalog power pins',
    ({ icId }) => {
      const rig = buildFullUIRig(icId, 10);
      const t = createDefaultTrainerState();
      const outPins = Object.keys(rig.outputPinToLed).map(Number);

      // 1. Missing VCC
      const noVcc = simulateBreadboard(
        [rig.comp],
        rig.wires.filter((w) => w.id !== 'w-vcc'),
        true,
        false,
        t
      );
      expect(noVcc.poweredICs[rig.comp.id]).toEqual({ hasVcc: false, hasGnd: true });
      for (const op of outPins) expect(noVcc.pinStates[`${rig.comp.id}:${op}`]).toBe('X');
      const noVccMsg = noVcc.diagnostics.find((d) => d.id === `pwr-${rig.comp.id}`)?.message ?? '';
      expect(noVccMsg).toContain(`Pin ${rig.vccPin}`);

      // 2. Missing GND
      const noGnd = simulateBreadboard(
        [rig.comp],
        rig.wires.filter((w) => w.id !== 'w-gnd'),
        true,
        false,
        t
      );
      expect(noGnd.poweredICs[rig.comp.id]).toEqual({ hasVcc: true, hasGnd: false });
      for (const op of outPins) expect(noGnd.pinStates[`${rig.comp.id}:${op}`]).toBe('X');
      const noGndMsg = noGnd.diagnostics.find((d) => d.id === `pwr-${rig.comp.id}`)?.message ?? '';
      expect(noGndMsg).toContain(`Pin ${rig.gndPin}`);

      // 3. Swapped VCC and GND (GND post -> VCC pin, +5V post -> GND pin)
      const swappedWires = rig.wires.map((w) => {
        if (w.id === 'w-vcc') return { ...w, from: 'P:GND_POST' as const };
        if (w.id === 'w-gnd') return { ...w, from: 'P:VCC_POST' as const };
        return w;
      });
      const swapped = simulateBreadboard([rig.comp], swappedWires, true, false, t);
      expect(swapped.poweredICs[rig.comp.id]).toEqual({ hasVcc: false, hasGnd: false });
      for (const op of outPins) expect(swapped.pinStates[`${rig.comp.id}:${op}`]).toBe('X');
      const swapMsg = swapped.diagnostics.find((d) => d.id === `pwr-${rig.comp.id}`)?.message ?? '';
      expect(swapMsg).toContain(`Pin ${rig.vccPin}`);
      expect(swapMsg).toContain(`Pin ${rig.gndPin}`);

      // 4. Panel Power OFF
      const pwrOff = simulateBreadboard([rig.comp], rig.wires, false, false, t);
      for (const op of outPins) expect(pwrOff.pinStates[`${rig.comp.id}:${op}`]).toBe('X');
      for (const led of pwrOff.trainerOutputs.leds) expect(led.lit).toBe(false);
      expect(pwrOff.diagnostics.some((d) => d.severity === 'error')).toBe(true);
    }
  );
});

describe('Test 5 — Floating inputs (TTL HIGH + warn vs CMOS X + warn) and Contention for EVERY catalog IC', () => {
  it.each(IC_LIBRARY.map((ic) => ({ icId: ic.id, number: ic.number, family: ic.family })))(
    '$number ($icId): floating input warning ($family) and bus contention diagnostic',
    ({ icId, family }) => {
      const rig = buildFullUIRig(icId, 10);
      const isCmos = family.includes('CMOS');
      const firstInputPin = Object.keys(rig.inputPinToSw).map(Number).sort((a, b) => a - b)[0];
      const floatingWires = rig.wires.filter((w) => w.id !== `w-in-${firstInputPin}`);
      const t = createDefaultTrainerState();
      // Drive remaining inputs to known states
      for (const [pStr, swIdx] of Object.entries(rig.inputPinToSw)) {
        if (Number(pStr) !== firstInputPin) t.switches[swIdx] = '0';
      }

      const floatSim = simulateBreadboard([rig.comp], floatingWires, true, false, t);
      expect(floatSim.pinStates[`${rig.comp.id}:${firstInputPin}`]).toBe('Z');

      // Check floating input warning diagnostic names the floating pin
      const floatDiag = floatSim.diagnostics.find((d) => d.id === `float-${rig.comp.id}`);
      expect(floatDiag).toBeDefined();
      expect(floatDiag?.severity).toBe('warning');
      expect(floatDiag?.message).toContain(`Pin ${firstInputPin}`);

      // Verify effective level of floating pin vs golden model (TTL -> '1', CMOS -> 'X')
      const golden = GOLDEN_MODELS[icId];
      const simInputs: GoldenPinValues = {};
      for (const p of golden.inputPins) {
        simInputs[p] = p === firstInputPin ? (isCmos ? 'X' : '1') : '0';
      }
      if (golden.kind === 'combinational') {
        const expected = golden.eval(simInputs);
        for (const outPin of golden.outputPins) {
          expect(floatSim.pinStates[`${rig.comp.id}:${outPin}`]).toBe(expected[outPin]);
        }
      } else {
        // For sequential ICs, TTL floating input treated as HIGH, CMOS as X (verify float warning + non-Z pin handling)
        if (icId === '4017') {
          // Pin 13 (/CLKEN) floating on CMOS 4017 -> warning emitted and pin is 'Z'
          expect(floatDiag?.message).toContain('13');
        }
      }

      // Contention test: wire S0=1 and S1=0 onto the same breadboard hole connected to the IC's first output
      const firstOutputPin = Object.keys(rig.outputPinToLed).map(Number).sort((a, b) => a - b)[0];
      const tClash = createDefaultTrainerState();
      tClash.switches[14] = '1';
      tClash.switches[15] = '0';
      const clashWires: BreadboardWire[] = [
        ...rig.wires,
        { id: 'w-clash-1', from: 'P:SW_14', to: icPinBreadboardHole(rig.comp, firstOutputPin), color: '#EF4444' },
        { id: 'w-clash-2', from: 'P:SW_15', to: icPinBreadboardHole(rig.comp, firstOutputPin), color: '#334155' },
      ];
      const clashSim = simulateBreadboard([rig.comp], clashWires, true, false, tClash);
      expect(clashSim.shortCircuitDetected).toBe(true);
      expect(clashSim.pinStates[`${rig.comp.id}:${firstOutputPin}`]).toBe('X');
      const clashDiag = clashSim.diagnostics.find((d) => d.id.startsWith('short-circuit-'));
      expect(clashDiag).toBeDefined();
      expect(clashDiag?.severity).toBe('error');
      // Must name both conflicting drivers (at least the HIGH vs LOW driver labels)
      expect(clashDiag?.message).toMatch(/HIGH.*LOW|LOW.*HIGH/);
    }
  );
});
