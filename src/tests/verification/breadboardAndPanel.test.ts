import { describe, expect, it } from 'vitest';
import {
  ALL_PANEL_TERMINALS,
  BOT_ROWS,
  BREADBOARD_COLS,
  RAIL_HOLES,
  TOP_ROWS,
  createDefaultTrainerState,
  getComponentPinPlacements,
  getHoleStripKey,
  simulateBreadboard,
  validateICPlacement,
} from '../../engine/breadboardEngine';
import { IC_LIBRARY, getICById } from '../../engine/gateCatalog';
import {
  BreadboardComponent,
  BreadboardSimMemory,
  BreadboardWire,
  HoleId,
  PanelTerminalId,
  RailId,
} from '../../types/electronics';

function icPinHole(comp: BreadboardComponent, pinNumber: number): HoleId {
  const pl = getComponentPinPlacements(comp).find((p) => p.pinNumber === pinNumber);
  if (!pl) throw new Error(`Pin ${pinNumber} missing on ${comp.icId}`);
  const [, colStr, row] = pl.holeId.split(':');
  return `T:${colStr}:${row === 'E' ? 'D' : 'G'}` as HoleId;
}

describe('Requirement 6 — Breadboard Connectivity, Trench Isolation, Wire Join/Split & IC Placement', () => {
  it('connects A–E per column and F–J per column across all 63 columns with strict trench & column isolation', () => {
    const sim = simulateBreadboard([], [], true, false, createDefaultTrainerState());

    const seenTopNets = new Set<string>();
    const seenBotNets = new Set<string>();

    for (let col = 1; col <= BREADBOARD_COLS; col++) {
      const topNets = TOP_ROWS.map((r) => sim.holeNets[`T:${col}:${r}`]);
      const botNets = BOT_ROWS.map((r) => sim.holeNets[`T:${col}:${r}`]);

      // All 5 holes in top half of column share one net; all 5 in bottom half share one net
      expect(new Set(topNets).size).toBe(1);
      expect(new Set(botNets).size).toBe(1);

      const topNet = topNets[0];
      const botNet = botNets[0];

      // Center trench strictly isolates E from F
      expect(topNet).not.toBe(botNet);

      // No two columns share a net
      expect(seenTopNets.has(topNet)).toBe(false);
      expect(seenBotNets.has(botNet)).toBe(false);
      seenTopNets.add(topNet);
      seenBotNets.add(botNet);
    }

    expect(seenTopNets.size).toBe(BREADBOARD_COLS);
    expect(seenBotNets.size).toBe(BREADBOARD_COLS);
    for (const net of seenTopNets) {
      expect(seenBotNets.has(net)).toBe(false);
    }
  });

  it('connects all 50 holes per power rail and isolates all 4 rails from each other and terminal strips', () => {
    const rails: RailId[] = ['TOP_POS', 'TOP_NEG', 'BOT_POS', 'BOT_NEG'];

    const isolatedSim = simulateBreadboard([], [], true, false, createDefaultTrainerState());
    const railNets = new Set<string>();

    for (const rail of rails) {
      const holeNetsForRail = Array.from(
        { length: RAIL_HOLES },
        (_, i) => isolatedSim.holeNets[`R:${rail}:${i + 1}`]
      );
      expect(new Set(holeNetsForRail).size).toBe(1);
      expect(railNets.has(holeNetsForRail[0])).toBe(false);
      railNets.add(holeNetsForRail[0]);

      // Unpowered when railPowerEnabled = false
      for (let i = 1; i <= RAIL_HOLES; i++) {
        expect(isolatedSim.holeStates[`R:${rail}:${i}`]).toBeUndefined();
      }
    }

    // Rail nets never collide with terminal strip nets
    for (let col = 1; col <= BREADBOARD_COLS; col++) {
      expect(railNets.has(isolatedSim.holeNets[`T:${col}:A`])).toBe(false);
      expect(railNets.has(isolatedSim.holeNets[`T:${col}:J`])).toBe(false);
    }

    // When railPowerEnabled = true and powerOn = true, + rails drive 1 and - rails drive 0
    const poweredSim = simulateBreadboard([], [], true, true, createDefaultTrainerState());
    for (let i = 1; i <= RAIL_HOLES; i++) {
      expect(poweredSim.holeStates[`R:TOP_POS:${i}`]).toBe('1');
      expect(poweredSim.holeStates[`R:BOT_POS:${i}`]).toBe('1');
      expect(poweredSim.holeStates[`R:TOP_NEG:${i}`]).toBe('0');
      expect(poweredSim.holeStates[`R:BOT_NEG:${i}`]).toBe('0');
    }
  });

  it('merges nets when a wire bridges holes/trench/rails and splits them cleanly on removal', () => {
    const wires: BreadboardWire[] = [
      { id: 'w-sw', from: 'P:SW_0', to: 'T:5:A', color: '#3B82F6' },
      { id: 'w-bridge', from: 'T:5:E', to: 'T:22:F', color: '#00D9FF' },
      { id: 'w-rail', from: 'T:22:J', to: 'R:BOT_POS:17', color: '#F59E0B' },
    ];

    const tHigh = createDefaultTrainerState();
    tHigh.switches[0] = '1';
    const joinedSim = simulateBreadboard([], wires, true, false, tHigh);

    // Every hole on strip T:5:A..E, T:22:F..J, and rail BOT_POS:1..50 shares one merged net and state '1'
    const mergedNet = joinedSim.holeNets['P:SW_0'];
    expect(joinedSim.holeNets['T:5:C']).toBe(mergedNet);
    expect(joinedSim.holeNets['T:22:H']).toBe(mergedNet);
    expect(joinedSim.holeNets['R:BOT_POS:1']).toBe(mergedNet);
    expect(joinedSim.holeNets['R:BOT_POS:50']).toBe(mergedNet);
    expect(joinedSim.holeStates['T:22:J']).toBe('1');
    expect(joinedSim.holeStates['R:BOT_POS:42']).toBe('1');

    // Also verifies dynamic signal drop to '0'
    const tLow = createDefaultTrainerState();
    tLow.switches[0] = '0';
    const joinedLow = simulateBreadboard([], wires, true, false, tLow);
    expect(joinedLow.holeStates['T:22:J']).toBe('0');
    expect(joinedLow.holeStates['R:BOT_POS:42']).toBe('0');

    // Remove the center bridge wire: net splits cleanly and downstream returns to floating ('Z' / undefined)
    const splitWires = wires.filter((w) => w.id !== 'w-bridge');
    const splitSim = simulateBreadboard([], splitWires, true, false, tHigh);

    expect(splitSim.holeNets['T:5:C']).toBe(splitSim.holeNets['P:SW_0']);
    expect(splitSim.holeNets['T:22:H']).not.toBe(splitSim.holeNets['P:SW_0']);
    expect(splitSim.holeNets['R:BOT_POS:1']).toBe(splitSim.holeNets['T:22:H']);
    expect(splitSim.holeStates['T:5:C']).toBe('1');
    expect(splitSim.holeStates['T:22:H']).toBeUndefined();
    expect(splitSim.holeStates['R:BOT_POS:42']).toBeUndefined();
  });

  it('allows every legal DIP-14 (cols 1..57) and DIP-16 (cols 1..56) placement across E–F and maps all pins identically', () => {
    // 14-pin DIP
    for (let col = 1; col <= BREADBOARD_COLS - 7 + 1; col++) {
      expect(validateICPlacement(col, '7400', [], undefined, `T:${col}:E`).valid).toBe(true);
      expect(validateICPlacement(col, '7400', [], undefined, `T:${col}:F`).valid).toBe(true);
    }
    const ic14: BreadboardComponent = { id: 'u14', kind: 'IC', icId: '7400', label: 'U1', col: 10, row: 'E' };
    const pl14 = getComponentPinPlacements(ic14);
    expect(pl14).toHaveLength(14);
    for (let p = 1; p <= 7; p++) {
      expect(pl14.find((x) => x.pinNumber === p)?.holeId).toBe(`T:${10 + p - 1}:F`);
    }
    for (let p = 8; p <= 14; p++) {
      expect(pl14.find((x) => x.pinNumber === p)?.holeId).toBe(`T:${10 + 14 - p}:E`);
    }

    // 16-pin DIP
    for (let col = 1; col <= BREADBOARD_COLS - 8 + 1; col++) {
      expect(validateICPlacement(col, '74138', [], undefined, `T:${col}:E`).valid).toBe(true);
      expect(validateICPlacement(col, '74138', [], undefined, `T:${col}:F`).valid).toBe(true);
    }
    const ic16: BreadboardComponent = { id: 'u16', kind: 'IC', icId: '74138', label: 'U2', col: 25, row: 'E' };
    const pl16 = getComponentPinPlacements(ic16);
    expect(pl16).toHaveLength(16);
    for (let p = 1; p <= 8; p++) {
      expect(pl16.find((x) => x.pinNumber === p)?.holeId).toBe(`T:${25 + p - 1}:F`);
    }
    for (let p = 9; p <= 16; p++) {
      expect(pl16.find((x) => x.pinNumber === p)?.holeId).toBe(`T:${25 + 16 - p}:E`);
    }
  });

  it('rejects non-straddling holes, off-board overhangs, and overlapping IC placements', () => {
    // Non-straddling holes
    for (const badHole of [
      'R:TOP_POS:5',
      'P:SW_0',
      'T:10:A',
      'T:10:B',
      'T:10:C',
      'T:10:D',
      'T:10:G',
      'T:10:H',
      'T:10:I',
      'T:10:J',
    ] as HoleId[]) {
      const check = validateICPlacement(10, '7400', [], undefined, badHole);
      expect(check.valid, `Should reject non-straddling ${badHole}`).toBe(false);
      expect(check.reason).toBeTruthy();
    }

    // Off-board bounds
    expect(validateICPlacement(0, '7400', [], undefined, 'T:1:E').valid).toBe(false);
    expect(validateICPlacement(-2, '74138', [], undefined, 'T:1:E').valid).toBe(false);
    expect(validateICPlacement(58, '7400', [], undefined, 'T:58:E').valid).toBe(false); // 58..64 overhangs
    expect(validateICPlacement(57, '74138', [], undefined, 'T:57:E').valid).toBe(false); // 57..64 overhangs

    // Overlap check against existing 14-pin IC at col 10 (occupies cols 10..16)
    const existing: BreadboardComponent[] = [
      { id: 'ic-1', kind: 'IC', icId: '7400', label: 'U1: 74LS00', col: 10, row: 'E' },
    ];
    for (let col = 4; col <= 16; col++) {
      const overlap = validateICPlacement(col, '7408', existing, undefined, `T:${col}:E`);
      expect(overlap.valid, `14-pin at col ${col} should overlap cols 10..16`).toBe(false);
      expect(overlap.reason).toContain('overlaps');
    }
    // 16-pin at col 3 occupies 3..10 -> overlaps col 10
    expect(validateICPlacement(3, '74138', existing, undefined, 'T:3:E').valid).toBe(false);

    // Adjacent non-overlapping columns succeed (left: col 3 for 14-pin = 3..9; right: col 17 = 17..23)
    expect(validateICPlacement(3, '7408', existing, undefined, 'T:3:E').valid).toBe(true);
    expect(validateICPlacement(17, '7408', existing, undefined, 'T:17:E').valid).toBe(true);

    // Moving same IC (ignoreCompId) onto its own columns succeeds
    expect(validateICPlacement(12, '7400', existing, 'ic-1', 'T:12:E').valid).toBe(true);
  });

  it('places multiple ICs side by side with zero pin/strip collisions and independent simulation', () => {
    const comps: BreadboardComponent[] = [
      { id: 'u1', kind: 'IC', icId: '7400', label: 'U1', col: 1, row: 'E' },
      { id: 'u2', kind: 'IC', icId: '7408', label: 'U2', col: 8, row: 'E' },
      { id: 'u3', kind: 'IC', icId: '7432', label: 'U3', col: 15, row: 'E' },
      { id: 'u4', kind: 'IC', icId: '7486', label: 'U4', col: 22, row: 'E' },
      { id: 'u5', kind: 'IC', icId: '74138', label: 'U5', col: 30, row: 'E' },
      { id: 'u6', kind: 'IC', icId: '74151', label: 'U6', col: 38, row: 'E' },
      { id: 'u7', kind: 'IC', icId: '4011', label: 'U7', col: 46, row: 'E' },
      { id: 'u8', kind: 'IC', icId: '4017', label: 'U8', col: 54, row: 'E' },
    ];

    const usedHoles = new Set<string>();
    const usedStrips = new Set<string>();
    for (const c of comps) {
      const check = validateICPlacement(c.col, c.icId, comps, c.id, `T:${c.col}:E`);
      expect(check.valid).toBe(true);
      for (const p of getComponentPinPlacements(c)) {
        expect(usedHoles.has(p.holeId)).toBe(false);
        const strip = getHoleStripKey(p.holeId);
        expect(usedStrips.has(strip)).toBe(false);
        usedHoles.add(p.holeId);
        usedStrips.add(strip);
      }
    }

    // Independently wire U1 (7400 NAND gate 1) and U2 (7408 AND gate 1) and verify no crosstalk
    const wires: BreadboardWire[] = [
      { id: 'v1', from: 'P:VCC_POST', to: icPinHole(comps[0], 14), color: '#EF4444' },
      { id: 'g1', from: 'P:GND_POST', to: icPinHole(comps[0], 7), color: '#334155' },
      { id: 'v2', from: 'P:VCC_POST', to: icPinHole(comps[1], 14), color: '#EF4444' },
      { id: 'g2', from: 'P:GND_POST', to: icPinHole(comps[1], 7), color: '#334155' },
      { id: 'a1', from: 'P:SW_0', to: icPinHole(comps[0], 1), color: '#3B82F6' },
      { id: 'b1', from: 'P:SW_1', to: icPinHole(comps[0], 2), color: '#3B82F6' },
      { id: 'y1', from: icPinHole(comps[0], 3), to: 'P:LED_0', color: '#00E5A0' },
      { id: 'a2', from: 'P:SW_2', to: icPinHole(comps[1], 1), color: '#3B82F6' },
      { id: 'b2', from: 'P:SW_3', to: icPinHole(comps[1], 2), color: '#3B82F6' },
      { id: 'y2', from: icPinHole(comps[1], 3), to: 'P:LED_1', color: '#00E5A0' },
    ];
    const t = createDefaultTrainerState();
    t.switches[0] = '1';
    t.switches[1] = '1';
    t.switches[2] = '1';
    t.switches[3] = '0';
    const sim = simulateBreadboard(comps.slice(0, 2), wires, true, false, t);
    expect(sim.holeStates['P:LED_0']).toBe('0'); // NAND(1,1)=0
    expect(sim.holeStates['P:LED_1']).toBe('0'); // AND(1,0)=0
    t.switches[3] = '1';
    const sim2 = simulateBreadboard(comps.slice(0, 2), wires, true, false, t);
    expect(sim2.holeStates['P:LED_0']).toBe('0');
    expect(sim2.holeStates['P:LED_1']).toBe('1'); // AND(1,1)=1
  });
});

describe('Requirement 7 — Trainer Panel Parts (Switches, LEDs, 7-Seg, Clock Modes, Pulsers, Power)', () => {
  it('drives all 16 switches S0–S15 independently when ON and leaves them floating (Z) when OFF', () => {
    const wires: BreadboardWire[] = Array.from({ length: 16 }, (_, i) => ({
      id: `sw-hole-${i}`,
      from: `P:SW_${i}` as PanelTerminalId,
      to: `T:${i + 1}:A` as HoleId,
      color: '#3B82F6',
    }));

    // Walking-1 across all 16 switches
    for (let active = 0; active < 16; active++) {
      const t = createDefaultTrainerState();
      t.switches[active] = '1';
      const sim = simulateBreadboard([], wires, true, false, t);
      for (let i = 0; i < 16; i++) {
        const exp = i === active ? '1' : '0';
        expect(sim.holeStates[`P:SW_${i}`]).toBe(exp);
        expect(sim.holeStates[`T:${i + 1}:E`]).toBe(exp);
      }
    }

    // Power OFF -> all switch outputs unpowered (Z / undefined in holeStates)
    const tAll = createDefaultTrainerState();
    tAll.switches = Array.from({ length: 16 }, () => '1' as const);
    const offSim = simulateBreadboard([], wires, false, false, tAll);
    for (let i = 0; i < 16; i++) {
      expect(offSim.holeStates[`P:SW_${i}`]).toBeUndefined();
      expect(offSim.holeStates[`T:${i + 1}:E`]).toBeUndefined();
    }
  });

  it('updates all 16 LEDs L0–L15 accurately across 1 (lit), 0 (off), Z (floating/unknown), X (contention), and Power OFF', () => {
    // 1) Directly wired L0..L15 to S0..S15: walking-1 lights exactly one LED
    const swToLedWires: BreadboardWire[] = Array.from({ length: 16 }, (_, i) => ({
      id: `l-${i}`,
      from: `P:SW_${i}` as PanelTerminalId,
      to: `P:LED_${i}` as PanelTerminalId,
      color: '#00E5A0',
    }));

    for (let idx = 0; idx < 16; idx++) {
      const t = createDefaultTrainerState();
      t.switches[idx] = '1';
      const sim = simulateBreadboard([], swToLedWires, true, false, t);
      for (let j = 0; j < 16; j++) {
        const led = sim.trainerOutputs.leds[j];
        expect(led.state).toBe(j === idx ? '1' : '0');
        expect(led.lit).toBe(j === idx);
        expect(led.unknown).toBe(false);
      }
    }

    // 2) Unwired LEDs read Z & unknown=true & lit=false
    const floatSim = simulateBreadboard([], [], true, false, createDefaultTrainerState());
    for (let j = 0; j < 16; j++) {
      const led = floatSim.trainerOutputs.leds[j];
      expect(led.state).toBe('Z');
      expect(led.lit).toBe(false);
      expect(led.unknown).toBe(true);
    }

    // 3) Contention (X) on L0..L15 -> state='X', lit=false, unknown=true
    const shortWires: BreadboardWire[] = [];
    const tShort = createDefaultTrainerState();
    for (let i = 0; i < 16; i++) {
      shortWires.push(
        { id: `hi-${i}`, from: 'P:HIGH_SOCK', to: `P:LED_${i}` as PanelTerminalId, color: '#EF4444' },
        { id: `lo-${i}`, from: 'P:LOW_SOCK', to: `P:LED_${i}` as PanelTerminalId, color: '#334155' }
      );
    }
    const shortSim = simulateBreadboard([], shortWires, true, false, tShort);
    expect(shortSim.shortCircuitDetected).toBe(true);
    for (let j = 0; j < 16; j++) {
      const led = shortSim.trainerOutputs.leds[j];
      expect(led.state).toBe('X');
      expect(led.lit).toBe(false);
      expect(led.unknown).toBe(true);
    }

    // 4) Power OFF -> lit=false even when wired
    const offSim = simulateBreadboard([], swToLedWires, false, false, tShort);
    for (let j = 0; j < 16; j++) {
      expect(offSim.trainerOutputs.leds[j].lit).toBe(false);
      expect(offSim.trainerOutputs.leds[j].unknown).toBe(true);
    }
  });

  it('decodes BCD 0..9 on the 7-segment display with exact segment patterns, blanks 10..15/Z/X, drives DP, and blanks when OFF', () => {
    const segWires: BreadboardWire[] = [
      { id: 'sa', from: 'P:SW_0', to: 'P:SEG_A', color: '#3B82F6' },
      { id: 'sb', from: 'P:SW_1', to: 'P:SEG_B', color: '#3B82F6' },
      { id: 'sc', from: 'P:SW_2', to: 'P:SEG_C', color: '#3B82F6' },
      { id: 'sd', from: 'P:SW_3', to: 'P:SEG_D', color: '#3B82F6' },
      { id: 'sdp', from: 'P:SW_4', to: 'P:SEG_DP', color: '#F59E0B' },
    ];

    const EXPECTED_PATTERNS: Record<number, Record<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g', boolean>> = {
      0: { a: true, b: true, c: true, d: true, e: true, f: true, g: false },
      1: { a: false, b: true, c: true, d: false, e: false, f: false, g: false },
      2: { a: true, b: true, c: false, d: true, e: true, f: false, g: true },
      3: { a: true, b: true, c: true, d: true, e: false, f: false, g: true },
      4: { a: false, b: true, c: true, d: false, e: false, f: true, g: true },
      5: { a: true, b: false, c: true, d: true, e: false, f: true, g: true },
      6: { a: true, b: false, c: true, d: true, e: true, f: true, g: true },
      7: { a: true, b: true, c: true, d: false, e: false, f: false, g: false },
      8: { a: true, b: true, c: true, d: true, e: true, f: true, g: true },
      9: { a: true, b: true, c: true, d: true, e: false, f: true, g: true },
    };

    for (let n = 0; n < 16; n++) {
      const t = createDefaultTrainerState();
      t.switches[0] = (n & 1) ? '1' : '0';
      t.switches[1] = (n & 2) ? '1' : '0';
      t.switches[2] = (n & 4) ? '1' : '0';
      t.switches[3] = (n & 8) ? '1' : '0';
      t.switches[4] = n % 2 === 1 ? '1' : '0';

      const sim = simulateBreadboard([], segWires, true, false, t);
      const seven = sim.trainerOutputs.sevenSeg;

      if (n <= 9) {
        expect(seven.blank).toBe(false);
        expect(seven.value).toBe(String(n));
        expect(seven.segments).toEqual(EXPECTED_PATTERNS[n]);
      } else {
        expect(seven.blank).toBe(true);
        expect(seven.value).toBeNull();
        expect(seven.segments).toEqual({
          a: false,
          b: false,
          c: false,
          d: false,
          e: false,
          f: false,
          g: false,
        });
      }
      expect(seven.dp).toBe(n % 2 === 1);
    }

    // Floating inputs -> blank
    const floatSim = simulateBreadboard([], [], true, false, createDefaultTrainerState());
    expect(floatSim.trainerOutputs.sevenSeg.blank).toBe(true);
    expect(floatSim.trainerOutputs.sevenSeg.value).toBeNull();
    expect(floatSim.trainerOutputs.sevenSeg.dp).toBe(false);

    // Contention (X) on SEG_A -> blank
    const xSim = simulateBreadboard(
      [],
      [
        ...segWires,
        { id: 'x-short', from: 'P:HIGH_SOCK', to: 'P:SEG_A', color: '#EF4444' },
        { id: 'x-short2', from: 'P:LOW_SOCK', to: 'P:SEG_A', color: '#334155' },
      ],
      true,
      false,
      createDefaultTrainerState()
    );
    expect(xSim.trainerOutputs.sevenSeg.blank).toBe(true);
    expect(xSim.trainerOutputs.sevenSeg.value).toBeNull();

    // Power OFF -> blank + dp false even when switches are 1
    const tOn = createDefaultTrainerState();
    tOn.switches[0] = '1';
    tOn.switches[4] = '1';
    const offSim = simulateBreadboard([], segWires, false, false, tOn);
    expect(offSim.trainerOutputs.sevenSeg.blank).toBe(true);
    expect(offSim.trainerOutputs.sevenSeg.value).toBeNull();
    expect(offSim.trainerOutputs.sevenSeg.dp).toBe(false);
  });

  it('drives Clock RUN / HIGH / LOW modes and clocks both rising-edge (7474, 4017) and falling-edge (74112, 7493) ICs', () => {
    const d74: BreadboardComponent = { id: 'u74', kind: 'IC', icId: '7474', label: 'U1', col: 5, row: 'E' };
    const jk112: BreadboardComponent = { id: 'u112', kind: 'IC', icId: '74112', label: 'U2', col: 15, row: 'E' };
    const c17: BreadboardComponent = { id: 'u17', kind: 'IC', icId: '4017', label: 'U3', col: 25, row: 'E' };

    const wires: BreadboardWire[] = [
      // Power
      { id: 'v74', from: 'P:VCC_POST', to: icPinHole(d74, 14), color: '#EF4444' },
      { id: 'g74', from: 'P:GND_POST', to: icPinHole(d74, 7), color: '#334155' },
      { id: 'v112', from: 'P:VCC_POST', to: icPinHole(jk112, 16), color: '#EF4444' },
      { id: 'g112', from: 'P:GND_POST', to: icPinHole(jk112, 8), color: '#334155' },
      { id: 'v17', from: 'P:VCC_POST', to: icPinHole(c17, 16), color: '#EF4444' },
      { id: 'g17', from: 'P:GND_POST', to: icPinHole(c17, 8), color: '#334155' },

      // 7474 FF1 wired as D-FF capturing S0
      { id: 'd-pre', from: 'P:VCC_POST', to: icPinHole(d74, 4), color: '#EF4444' },
      { id: 'd-clr', from: 'P:VCC_POST', to: icPinHole(d74, 1), color: '#EF4444' },
      { id: 'd-in', from: 'P:SW_0', to: icPinHole(d74, 2), color: '#3B82F6' },
      { id: 'd-clk', from: 'P:CLK_OUT', to: icPinHole(d74, 3), color: '#F59E0B' },
      { id: 'd-q', from: icPinHole(d74, 5), to: 'P:LED_0', color: '#00E5A0' },

      // 74112 FF1 wired as toggle (J=K=1, /PRE=1, S1=/CLR)
      { id: 'j-pre', from: 'P:VCC_POST', to: icPinHole(jk112, 4), color: '#EF4444' },
      { id: 'j-clr', from: 'P:SW_1', to: icPinHole(jk112, 15), color: '#3B82F6' },
      { id: 'j-j', from: 'P:VCC_POST', to: icPinHole(jk112, 3), color: '#EF4444' },
      { id: 'j-k', from: 'P:VCC_POST', to: icPinHole(jk112, 2), color: '#EF4444' },
      { id: 'j-clk', from: 'P:CLK_OUT', to: icPinHole(jk112, 1), color: '#F59E0B' },
      { id: 'j-q', from: icPinHole(jk112, 5), to: 'P:LED_1', color: '#00E5A0' },

      // 4017 CLKEN=0, MR=0, CLK <- CLK_OUT
      { id: 'c-en', from: 'P:GND_POST', to: icPinHole(c17, 13), color: '#334155' },
      { id: 'c-mr', from: 'P:GND_POST', to: icPinHole(c17, 15), color: '#334155' },
      { id: 'c-clk', from: 'P:CLK_OUT', to: icPinHole(c17, 14), color: '#F59E0B' },
      { id: 'c-q0', from: icPinHole(c17, 3), to: 'P:LED_2', color: '#00E5A0' },
      { id: 'c-q1', from: icPinHole(c17, 2), to: 'P:LED_3', color: '#00E5A0' },
    ];

    const comps = [d74, jk112, c17];
    let mem: BreadboardSimMemory | undefined;
    const step = (patch: Partial<ReturnType<typeof createDefaultTrainerState>>) => {
      const t = { ...createDefaultTrainerState(), ...patch };
      const r = simulateBreadboard(comps, wires, true, false, t, mem);
      mem = r.nextMemory;
      return r;
    };

    // Start in LOW mode (even if clockState='1'): P:CLK_OUT must be '0'; clear 74112 via S1=0
    const s1 = step({ clockMode: 'LOW', clockState: '1', switches: ['1', '0', ...Array(14).fill('0')] });
    expect(s1.holeStates['P:CLK_OUT']).toBe('0');
    expect(s1.holeStates['P:LED_1']).toBe('0'); // 74112 cleared
    expect(s1.holeStates['P:LED_2']).toBe('1'); // 4017 at Q0

    // Release /CLR (S1=1) while still LOW
    const s2 = step({ clockMode: 'LOW', clockState: '1', switches: ['1', '1', ...Array(14).fill('0')] });
    expect(s2.holeStates['P:CLK_OUT']).toBe('0');

    // Switch LOW -> HIGH mode (clockState stays '0'): triggers RISING edge -> 7474 captures 1, 4017 advances to Q1, 74112 holds 0
    const s3 = step({ clockMode: 'HIGH', clockState: '0', switches: ['1', '1', ...Array(14).fill('0')] });
    expect(s3.holeStates['P:CLK_OUT']).toBe('1');
    expect(s3.holeStates['P:LED_0']).toBe('1');
    expect(s3.holeStates['P:LED_1']).toBe('0');
    expect(s3.holeStates['P:LED_2']).toBe('0');
    expect(s3.holeStates['P:LED_3']).toBe('1');

    // Switch HIGH -> LOW mode: triggers FALLING edge -> 74112 toggles 0 -> 1, 7474 holds 1 even with S0=0
    const s4 = step({ clockMode: 'LOW', clockState: '1', switches: ['0', '1', ...Array(14).fill('0')] });
    expect(s4.holeStates['P:CLK_OUT']).toBe('0');
    expect(s4.holeStates['P:LED_0']).toBe('1');
    expect(s4.holeStates['P:LED_1']).toBe('1');

    // Switch to RUN mode (clockState='0' -> '1' -> '0' single-step): rising updates 7474 to 0, falling toggles 74112 back to 0
    const s5 = step({ clockMode: 'RUN', clockState: '0', switches: ['0', '1', ...Array(14).fill('0')] });
    expect(s5.holeStates['P:CLK_OUT']).toBe('0');
    const s6 = step({ clockMode: 'RUN', clockState: '1', switches: ['0', '1', ...Array(14).fill('0')] });
    expect(s6.holeStates['P:CLK_OUT']).toBe('1');
    expect(s6.holeStates['P:LED_0']).toBe('0');
    const s7 = step({ clockMode: 'RUN', clockState: '0', switches: ['0', '1', ...Array(14).fill('0')] });
    expect(s7.holeStates['P:CLK_OUT']).toBe('0');
    expect(s7.holeStates['P:LED_1']).toBe('0');
  });

  it('produces clean complementary single pulses on PULSE A and PULSE B (Q and Q\')', () => {
    const c17: BreadboardComponent = { id: 'u17', kind: 'IC', icId: '4017', label: 'U1', col: 5, row: 'E' };
    const c93: BreadboardComponent = { id: 'u93', kind: 'IC', icId: '7493', label: 'U2', col: 18, row: 'E' };

    const wires: BreadboardWire[] = [
      { id: 'v17', from: 'P:VCC_POST', to: icPinHole(c17, 16), color: '#EF4444' },
      { id: 'g17', from: 'P:GND_POST', to: icPinHole(c17, 8), color: '#334155' },
      { id: 'en17', from: 'P:GND_POST', to: icPinHole(c17, 13), color: '#334155' },
      { id: 'mr17', from: 'P:GND_POST', to: icPinHole(c17, 15), color: '#334155' },
      { id: 'clk17', from: 'P:PULSE_A_Q', to: icPinHole(c17, 14), color: '#F59E0B' },
      { id: 'q0', from: icPinHole(c17, 3), to: 'P:LED_0', color: '#00E5A0' },
      { id: 'q1', from: icPinHole(c17, 2), to: 'P:LED_1', color: '#00E5A0' },

      { id: 'v93', from: 'P:VCC_POST', to: icPinHole(c93, 5), color: '#EF4444' },
      { id: 'g93', from: 'P:GND_POST', to: icPinHole(c93, 10), color: '#334155' },
      { id: 'r1', from: 'P:GND_POST', to: icPinHole(c93, 2), color: '#334155' },
      { id: 'r2', from: 'P:GND_POST', to: icPinHole(c93, 3), color: '#334155' },
      { id: 'cas93', from: icPinHole(c93, 12), to: icPinHole(c93, 1), color: '#00D9FF' },
      { id: 'clk93', from: 'P:PULSE_B_QB', to: icPinHole(c93, 14), color: '#F59E0B' },
      { id: 'qa', from: icPinHole(c93, 12), to: 'P:LED_2', color: '#00E5A0' },
      { id: 'qb', from: icPinHole(c93, 9), to: 'P:LED_3', color: '#00E5A0' },
    ];

    const comps = [c17, c93];
    // At rest
    const r0 = simulateBreadboard(comps, wires, true, false, {
      ...createDefaultTrainerState(),
      pulseA: '0',
      pulseB: '0',
    });
    expect(r0.holeStates['P:PULSE_A_Q']).toBe('0');
    expect(r0.holeStates['P:PULSE_A_QB']).toBe('1');
    expect(r0.holeStates['P:PULSE_B_Q']).toBe('0');
    expect(r0.holeStates['P:PULSE_B_QB']).toBe('1');
    expect(r0.holeStates['P:LED_0']).toBe('1'); // 4017 Q0=1
    expect(r0.holeStates['P:LED_2']).toBe('0'); // 7493 QA=0

    // Press PULSE A only -> Q=1, Q'=0; PULSE B stays at rest
    const r1 = simulateBreadboard(
      comps,
      wires,
      true,
      false,
      { ...createDefaultTrainerState(), pulseA: '1', pulseB: '0' },
      r0.nextMemory
    );
    expect(r1.holeStates['P:PULSE_A_Q']).toBe('1');
    expect(r1.holeStates['P:PULSE_A_QB']).toBe('0');
    expect(r1.holeStates['P:PULSE_B_Q']).toBe('0');
    expect(r1.holeStates['P:PULSE_B_QB']).toBe('1');
    expect(r1.holeStates['P:LED_1']).toBe('1'); // 4017 advanced by 1 on rising edge of PULSE A Q
    expect(r1.holeStates['P:LED_2']).toBe('0'); // 7493 unaffected

    // Release PULSE A -> Q returns 0, Q' returns 1; 4017 stays at Q1 (only 1 edge!)
    const r2 = simulateBreadboard(
      comps,
      wires,
      true,
      false,
      { ...createDefaultTrainerState(), pulseA: '0', pulseB: '0' },
      r1.nextMemory
    );
    expect(r2.holeStates['P:PULSE_A_Q']).toBe('0');
    expect(r2.holeStates['P:PULSE_A_QB']).toBe('1');
    expect(r2.holeStates['P:LED_1']).toBe('1');

    // Press PULSE B -> PULSE_B_QB drops 1 -> 0 (falling edge clocks 7493 once to QA=1)
    const r3 = simulateBreadboard(
      comps,
      wires,
      true,
      false,
      { ...createDefaultTrainerState(), pulseA: '0', pulseB: '1' },
      r2.nextMemory
    );
    expect(r3.holeStates['P:PULSE_B_Q']).toBe('1');
    expect(r3.holeStates['P:PULSE_B_QB']).toBe('0');
    expect(r3.holeStates['P:LED_2']).toBe('1');
    expect(r3.holeStates['P:LED_3']).toBe('0');

    // Release PULSE B -> PULSE_B_QB rises 0 -> 1 (ignored by falling-edge 7493), count stays 1
    const r4 = simulateBreadboard(
      comps,
      wires,
      true,
      false,
      { ...createDefaultTrainerState(), pulseA: '0', pulseB: '0' },
      r3.nextMemory
    );
    expect(r4.holeStates['P:LED_2']).toBe('1');
    expect(r4.holeStates['P:LED_3']).toBe('0');
  });

  it('controls all panel outputs and clears simulation memory cleanly on Trainer Power ON/OFF', () => {
    const onSim = simulateBreadboard([], [], true, false, createDefaultTrainerState());
    expect(onSim.trainerOutputs.voltageText).toBe('5.0V');
    expect(onSim.holeStates['P:VCC_POST']).toBe('1');
    expect(onSim.holeStates['P:HIGH_SOCK']).toBe('1');
    expect(onSim.holeStates['P:GND_POST']).toBe('0');
    expect(onSim.holeStates['P:LOW_SOCK']).toBe('0');

    const offSim = simulateBreadboard([], [], false, true, createDefaultTrainerState());
    expect(offSim.trainerOutputs.voltageText).toBe('0.0V');
    for (const term of ALL_PANEL_TERMINALS) {
      expect(offSim.holeStates[term]).toBeUndefined();
    }
    expect(Object.keys(offSim.nextMemory.unitInternals)).toHaveLength(0);
    expect(Object.keys(offSim.nextMemory.poweredUnits)).toHaveLength(0);
  });

  it('exposes all catalog ICs cleanly in IC_LIBRARY without unknown package gaps', () => {
    for (const ic of IC_LIBRARY) {
      expect(getICById(ic.id)).toBeDefined();
    }
  });
});
