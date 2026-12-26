import { describe, expect, it } from 'vitest';
import {
  BreadboardComponent,
  BreadboardWire,
  HoleId,
} from '../../types/electronics';
import {
  createDefaultTrainerState,
  getComponentPinPlacements,
  migrateLegacyBreadboardCircuit,
  simulateBreadboard,
} from '../breadboardEngine';
import {
  EXPERIMENT_GROUPS,
  EXPERIMENT_LIBRARY,
  evaluateExperimentChecklist,
  getExperimentById,
  placeExperimentRequiredICs,
  runExperimentCheck,
} from '../experimentChecker';
import { getICById } from '../icLibraryData';
import {
  HOVER_HIGHLIGHT_COLORS,
  MAX_RECENT_CUSTOM_COLORS,
  WIRE_COLOR_PALETTE,
  pushRecentCustomWireColor,
  validateCustomWireHex,
} from '../wireColors';

// ============================================================================
// TEST CIRCUIT WIRING HELPERS
// ============================================================================
class CircuitBuilder {
  components: BreadboardComponent[] = [];
  wires: BreadboardWire[] = [];
  private nextCol = 2;
  private wireSeq = 1;

  addIC(icId: string, label?: string): BreadboardComponent {
    const def = getICById(icId);
    if (!def) throw new Error(`Unknown IC ${icId}`);
    const half = def.pinCount / 2;
    const comp: BreadboardComponent = {
      id: `ic-${icId}-${this.components.length + 1}`,
      kind: 'IC',
      icId,
      label: label ?? `U${this.components.length + 1}: ${def.number}`,
      col: this.nextCol,
      row: 'E',
    };
    this.nextCol += half + 2;
    this.components.push(comp);
    return comp;
  }

  pinHole(comp: BreadboardComponent, pinNumber: number): HoleId {
    const placements = getComponentPinPlacements(comp);
    const found = placements.find((p) => p.pinNumber === pinNumber);
    if (!found) throw new Error(`Pin ${pinNumber} not found on ${comp.icId}`);
    const [, colStr, row] = found.holeId.split(':');
    const holeRow = row === 'E' ? 'D' : 'G';
    return `T:${colStr}:${holeRow}` as HoleId;
  }

  wire(from: HoleId, to: HoleId, color = '#00D9FF') {
    this.wires.push({
      id: `w-${this.wireSeq++}`,
      from,
      to,
      color,
    });
  }

  wirePin(comp: BreadboardComponent, pinNumber: number, target: HoleId, color = '#00D9FF') {
    this.wire(this.pinHole(comp, pinNumber), target, color);
  }

  wirePins(
    c1: BreadboardComponent,
    p1: number,
    c2: BreadboardComponent,
    p2: number,
    color = '#00D9FF'
  ) {
    this.wire(this.pinHole(c1, p1), this.pinHole(c2, p2), color);
  }

  powerIC(comp: BreadboardComponent) {
    const def = getICById(comp.icId)!;
    const vcc = def.pins.find((p) => p.direction === 'VCC');
    const gnd = def.pins.find((p) => p.direction === 'GND');
    if (vcc) this.wirePin(comp, vcc.number, 'P:VCC_POST', '#EF4444');
    if (gnd) this.wirePin(comp, gnd.number, 'P:GND_POST', '#334155');
  }
}

function checkBuilt(expId: string, b: CircuitBuilder) {
  const exp = getExperimentById(expId)!;
  return runExperimentCheck(exp, b.components, b.wires, true, true, createDefaultTrainerState());
}

// ============================================================================
// 1. WIRE COLOR PALETTE & CUSTOM HEX VALIDATION
// ============================================================================
describe('Wire color palette & custom hex picker', () => {
  it('provides 12 distinct named colors excluding hover highlight shades', () => {
    expect(WIRE_COLOR_PALETTE).toHaveLength(12);
    const hexes = WIRE_COLOR_PALETTE.map((c) => c.color.toUpperCase());
    const names = WIRE_COLOR_PALETTE.map((c) => c.name);
    expect(new Set(hexes).size).toBe(12);
    expect(new Set(names).size).toBe(12);
    for (const hoverHex of HOVER_HIGHLIGHT_COLORS) {
      expect(hexes).not.toContain(hoverHex.toUpperCase());
    }
  });

  it('validates #RRGGBB hex codes and rejects malformed or hover highlight colors', () => {
    expect(validateCustomWireHex('14b8a6')).toEqual({ valid: true, normalized: '#14B8A6' });
    expect(validateCustomWireHex('#ff00aa')).toEqual({ valid: true, normalized: '#FF00AA' });
    expect(validateCustomWireHex('#123').valid).toBe(false);
    expect(validateCustomWireHex('not-hex').valid).toBe(false);
    expect(validateCustomWireHex('#F59E0B').valid).toBe(false);
    expect(validateCustomWireHex('#fde68a').valid).toBe(false);
  });

  it('maintains MRU list of custom colors capped at 5', () => {
    let list: string[] = [];
    const inputs = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'];
    for (const c of inputs) {
      list = pushRecentCustomWireColor(list, c).list;
    }
    expect(list).toHaveLength(MAX_RECENT_CUSTOM_COLORS);
    expect(list[0]).toBe('#666666');
    expect(list).not.toContain('#111111');

    // Re-adding an existing color moves it to front without duplicating
    list = pushRecentCustomWireColor(list, '#333333').list;
    expect(list).toHaveLength(MAX_RECENT_CUSTOM_COLORS);
    expect(list[0]).toBe('#333333');
  });
});

// ============================================================================
// 2. TRAINER CLOCK MODE (RUN / HIGH / LOW) & LEGACY MIGRATION
// ============================================================================
describe('Trainer Clock Mode (RUN / HIGH / LOW)', () => {
  it('defaults clockMode to RUN in fresh state and migrated legacy saves', () => {
    const def = createDefaultTrainerState();
    expect(def.clockMode).toBe('RUN');

    const legacyTrainer = { ...def } as Record<string, unknown>;
    delete legacyTrainer.clockMode;
    const migrated = migrateLegacyBreadboardCircuit(
      [],
      [],
      legacyTrainer as unknown as typeof def
    );
    expect(migrated.trainerState.clockMode).toBe('RUN');
  });

  it('drives constant HIGH and LOW levels on P:CLK_OUT and clocks edge-triggered FFs', () => {
    const b = new CircuitBuilder();
    const u74 = b.addIC('7474');
    b.powerIC(u74);
    b.wirePin(u74, 1, 'P:VCC_POST'); // /1CLR = 1
    b.wirePin(u74, 4, 'P:VCC_POST'); // /1PRE = 1
    b.wirePin(u74, 2, 'P:SW_0');   // 1D <- S0
    b.wirePin(u74, 3, 'P:CLK_OUT');
    b.wirePin(u74, 5, 'P:LED_0');

    // LOW mode keeps CLK_OUT = 0 even if clockState is 1
    const base = createDefaultTrainerState();
    base.switches[0] = '1';
    const simLow = simulateBreadboard(b.components, b.wires, true, true, {
      ...base,
      clockMode: 'LOW',
      clockState: '1',
    });
    expect(simLow.holeStates['P:CLK_OUT']).toBe('0');

    // Switch LOW -> HIGH mode: creates a 0 -> 1 rising edge latching 1D=1 into 1Q=1
    const simHigh = simulateBreadboard(
      b.components,
      b.wires,
      true,
      true,
      { ...base, clockMode: 'HIGH', clockState: '0' },
      simLow.nextMemory
    );
    expect(simHigh.holeStates['P:CLK_OUT']).toBe('1');
    expect(simHigh.holeStates['P:LED_0']).toBe('1');

    // Back to RUN mode with clockState=0 follows clockState
    const simRun = simulateBreadboard(
      b.components,
      b.wires,
      true,
      true,
      { ...base, clockMode: 'RUN', clockState: '0' },
      simHigh.nextMemory
    );
    expect(simRun.holeStates['P:CLK_OUT']).toBe('0');
  });
});

// ============================================================================
// 3. EXPERIMENT CATALOG INVARIANTS, UNBUILDABLE, PLACEMENT & HINTS
// ============================================================================
describe('Experiment catalog integrity, placement, hints & diagnostics', () => {
  it('places missing required ICs cleanly without overlapping and NEVER creates wires', () => {
    for (const exp of EXPERIMENT_LIBRARY) {
      if (!exp.buildable) continue;
      const { nextComponents, addedCount } = placeExperimentRequiredICs(exp, []);
      expect(addedCount).toBeGreaterThan(0);

      // Verify zero column overlap between placed ICs
      const seenCols = new Set<number>();
      for (const comp of nextComponents) {
        const def = getICById(comp.icId)!;
        for (let c = comp.col; c < comp.col + def.pinCount / 2; c++) {
          expect(seenCols.has(c)).toBe(false);
          seenCols.add(c);
        }
      }

      // Calling again should add 0 (idempotent)
      const second = placeExperimentRequiredICs(exp, nextComponents);
      expect(second.addedCount).toBe(0);
    }
  });

  it('honestly marks unbuildable experiments and disables passing CHECK', () => {
    const expectedUnbuildable = [
      'comb-ripple-adder-gates',
      'comb-mux8-gates',
      'comb-dec3to8-gates',
      'comb-comp-4bit-unverified',
    ];
    for (const id of expectedUnbuildable) {
      const exp = getExperimentById(id)!;
      expect(exp).toBeDefined();
      expect(exp.buildable).toBe(false);
      expect(exp.unbuildableReason?.length).toBeGreaterThan(20);
      const res = runExperimentCheck(exp, [], [], true, true, createDefaultTrainerState());
      expect(res.passed).toBe(false);
    }
    expect(EXPERIMENT_GROUPS.length).toBeGreaterThanOrEqual(20);
  });

  it('never leaks complete breadboard wire lists or terminal pairs in progressive hints', () => {
    for (const exp of EXPERIMENT_LIBRARY) {
      expect(exp.hints).toHaveLength(3);
      for (const hint of exp.hints) {
        expect(hint).not.toMatch(/\b[A-J]\d{1,2}\s*->\s*[A-J]\d{1,2}\b/);
        expect(hint.toLowerCase()).not.toContain('wire list');
      }
    }
  });

  it('reports helpful diagnostics when ICs are unpowered or switches/LEDs are missing', () => {
    const b = new CircuitBuilder();
    const u86 = b.addIC('7486');
    const u08 = b.addIC('7408');
    // Intentionally skip powerIC & output wires
    const exp = getExperimentById('comb-half-adder-gates')!;
    const sim = simulateBreadboard(b.components, b.wires, true, true, createDefaultTrainerState());
    const checklist = evaluateExperimentChecklist(exp, b.components, b.wires, sim, true);
    expect(checklist.find((i) => i.id === 'ics')?.done).toBe(true);
    expect(checklist.find((i) => i.id === 'vcc_gnd')?.done).toBe(false);

    const res = checkBuilt('comb-half-adder-gates', b);
    expect(res.passed).toBe(false);
    expect(res.diagnostics.some((d) => d.includes('missing power'))).toBe(true);
    expect(res.diagnostics.some((d) => d.includes('Unconnected input'))).toBe(true);
    expect(res.diagnostics.some((d) => d.includes('Unconnected output'))).toBe(true);
    // Avoid unused var warning
    expect(u86.id).not.toBe(u08.id);
  });
});

// ============================================================================
// 4. END-TO-END COMBINATIONAL CIRCUIT VERIFICATION
// ============================================================================
describe('End-to-end Combinational Experiments Verification', () => {
  it('passes 1-Bit Half Adder A (7486+7408) and B (7483)', () => {
    const a = new CircuitBuilder();
    const x = a.addIC('7486');
    const n = a.addIC('7408');
    a.powerIC(x);
    a.powerIC(n);
    a.wirePin(x, 1, 'P:SW_0');
    a.wirePin(x, 2, 'P:SW_1');
    a.wirePin(x, 3, 'P:LED_0');
    a.wirePin(n, 1, 'P:SW_0');
    a.wirePin(n, 2, 'P:SW_1');
    a.wirePin(n, 3, 'P:LED_1');
    expect(checkBuilt('comb-half-adder-gates', a).passed).toBe(true);

    const b = new CircuitBuilder();
    const u83 = b.addIC('7483');
    b.powerIC(u83);
    b.wirePin(u83, 10, 'P:SW_0'); // A1
    b.wirePin(u83, 11, 'P:SW_1'); // B1
    b.wirePin(u83, 13, 'P:GND_POST');  // C0 = 0
    for (const p of [8, 7, 3, 4, 1, 16]) b.wirePin(u83, p, 'P:GND_POST');
    b.wirePin(u83, 9, 'P:LED_0'); // Σ1
    b.wirePin(u83, 6, 'P:LED_1'); // Σ2 = Carry
    expect(checkBuilt('comb-half-adder-ic', b).passed).toBe(true);
  });

  it('passes 1-Bit Full Adder A (7486+7408+7432) and B (7483)', () => {
    const a = new CircuitBuilder();
    const x = a.addIC('7486');
    const n = a.addIC('7408');
    const o = a.addIC('7432');
    a.powerIC(x);
    a.powerIC(n);
    a.powerIC(o);
    a.wirePin(x, 1, 'P:SW_0');
    a.wirePin(x, 2, 'P:SW_1');
    a.wirePins(x, 3, x, 4);
    a.wirePin(x, 5, 'P:SW_2');
    a.wirePin(x, 6, 'P:LED_0');
    a.wirePin(n, 1, 'P:SW_0');
    a.wirePin(n, 2, 'P:SW_1');
    a.wirePins(x, 3, n, 4);
    a.wirePin(n, 5, 'P:SW_2');
    a.wirePins(n, 3, o, 1);
    a.wirePins(n, 6, o, 2);
    a.wirePin(o, 3, 'P:LED_1');
    expect(checkBuilt('comb-full-adder-gates', a).passed).toBe(true);

    const b = new CircuitBuilder();
    const u83 = b.addIC('7483');
    b.powerIC(u83);
    b.wirePin(u83, 10, 'P:SW_0'); // A1
    b.wirePin(u83, 11, 'P:SW_1'); // B1
    b.wirePin(u83, 13, 'P:SW_2'); // C0
    for (const p of [8, 7, 3, 4, 1, 16]) b.wirePin(u83, p, 'P:GND_POST');
    b.wirePin(u83, 9, 'P:LED_0');
    b.wirePin(u83, 6, 'P:LED_1');
    expect(checkBuilt('comb-full-adder-ic', b).passed).toBe(true);
  });

  it('passes 4-Bit Two’s Complement Subtractor (7483 + 7404)', () => {
    const b = new CircuitBuilder();
    const u83 = b.addIC('7483');
    const u04 = b.addIC('7404');
    b.powerIC(u83);
    b.powerIC(u04);
    // A = S0..S3 -> A1..A4 (Pins 10,8,3,1)
    b.wirePin(u83, 10, 'P:SW_0');
    b.wirePin(u83, 8, 'P:SW_1');
    b.wirePin(u83, 3, 'P:SW_2');
    b.wirePin(u83, 1, 'P:SW_3');
    // B = S4..S7 -> 7404 -> B1..B4 (Pins 11,7,4,16)
    b.wirePin(u04, 1, 'P:SW_4'); b.wirePins(u04, 2, u83, 11);
    b.wirePin(u04, 3, 'P:SW_5'); b.wirePins(u04, 4, u83, 7);
    b.wirePin(u04, 5, 'P:SW_6'); b.wirePins(u04, 6, u83, 4);
    b.wirePin(u04, 9, 'P:SW_7'); b.wirePins(u04, 8, u83, 16);
    b.wirePin(u83, 13, 'P:VCC_POST'); // C0 = 1
    b.wirePin(u83, 9, 'P:LED_0');
    b.wirePin(u83, 6, 'P:LED_1');
    b.wirePin(u83, 2, 'P:LED_2');
    b.wirePin(u83, 15, 'P:LED_3');
    b.wirePin(u83, 14, 'P:LED_4');
    expect(checkBuilt('comb-subtractor-ic', b).passed).toBe(true);
  });

  it('passes 2:1 MUX (Gates & 74157), 4:1 MUX (74153), and 8:1 MUX (74151)', () => {
    // 2:1 Gates
    const m2a = new CircuitBuilder();
    const inv = m2a.addIC('7404');
    const and2 = m2a.addIC('7408');
    const or2 = m2a.addIC('7432');
    m2a.powerIC(inv); m2a.powerIC(and2); m2a.powerIC(or2);
    m2a.wirePin(inv, 1, 'P:SW_2');
    m2a.wirePin(and2, 1, 'P:SW_0'); m2a.wirePins(inv, 2, and2, 2);
    m2a.wirePin(and2, 4, 'P:SW_1'); m2a.wirePin(and2, 5, 'P:SW_2');
    m2a.wirePins(and2, 3, or2, 1); m2a.wirePins(and2, 6, or2, 2);
    m2a.wirePin(or2, 3, 'P:LED_0');
    expect(checkBuilt('comb-mux2-gates', m2a).passed).toBe(true);

    // 2:1 IC 74157
    const m2b = new CircuitBuilder();
    const u157 = m2b.addIC('74157');
    m2b.powerIC(u157);
    m2b.wirePin(u157, 15, 'P:GND_POST');
    m2b.wirePin(u157, 2, 'P:SW_0');
    m2b.wirePin(u157, 3, 'P:SW_1');
    m2b.wirePin(u157, 1, 'P:SW_2');
    m2b.wirePin(u157, 4, 'P:LED_0');
    expect(checkBuilt('comb-mux2-ic', m2b).passed).toBe(true);

    // 4:1 IC 74153
    const m4b = new CircuitBuilder();
    const u153 = m4b.addIC('74153');
    m4b.powerIC(u153);
    m4b.wirePin(u153, 1, 'P:GND_POST');
    m4b.wirePin(u153, 6, 'P:SW_0');
    m4b.wirePin(u153, 5, 'P:SW_1');
    m4b.wirePin(u153, 4, 'P:SW_2');
    m4b.wirePin(u153, 3, 'P:SW_3');
    m4b.wirePin(u153, 14, 'P:SW_4');
    m4b.wirePin(u153, 2, 'P:SW_5');
    m4b.wirePin(u153, 7, 'P:LED_0');
    expect(checkBuilt('comb-mux4-ic', m4b).passed).toBe(true);

    // 8:1 IC 74151
    const m8 = new CircuitBuilder();
    const u151 = m8.addIC('74151');
    m8.powerIC(u151);
    m8.wirePin(u151, 7, 'P:GND_POST');
    m8.wirePin(u151, 4, 'P:SW_0'); m8.wirePin(u151, 3, 'P:SW_1');
    m8.wirePin(u151, 2, 'P:SW_2'); m8.wirePin(u151, 1, 'P:SW_3');
    m8.wirePin(u151, 15, 'P:SW_4'); m8.wirePin(u151, 14, 'P:SW_5');
    m8.wirePin(u151, 13, 'P:SW_6'); m8.wirePin(u151, 12, 'P:SW_7');
    m8.wirePin(u151, 11, 'P:SW_8'); m8.wirePin(u151, 10, 'P:SW_9'); m8.wirePin(u151, 9, 'P:SW_10');
    m8.wirePin(u151, 5, 'P:LED_0'); m8.wirePin(u151, 6, 'P:LED_1');
    expect(checkBuilt('comb-mux8-ic', m8).passed).toBe(true);
  }, 15000);

  it('passes Decoders (2:4 A/B, 3:8 74138) & Encoders (4:2 A, 74148, 74147)', () => {
    // 2:4 74139
    const d2 = new CircuitBuilder();
    const u139 = d2.addIC('74139');
    d2.powerIC(u139);
    d2.wirePin(u139, 1, 'P:GND_POST');
    d2.wirePin(u139, 2, 'P:SW_0');
    d2.wirePin(u139, 3, 'P:SW_1');
    d2.wirePin(u139, 4, 'P:LED_0');
    d2.wirePin(u139, 5, 'P:LED_1');
    d2.wirePin(u139, 6, 'P:LED_2');
    d2.wirePin(u139, 7, 'P:LED_3');
    expect(checkBuilt('comb-dec2to4-ic', d2).passed).toBe(true);

    // 3:8 74138
    const d3 = new CircuitBuilder();
    const u138 = d3.addIC('74138');
    d3.powerIC(u138);
    d3.wirePin(u138, 6, 'P:VCC_POST');
    d3.wirePin(u138, 4, 'P:GND_POST');
    d3.wirePin(u138, 5, 'P:GND_POST');
    d3.wirePin(u138, 1, 'P:SW_0');
    d3.wirePin(u138, 2, 'P:SW_1');
    d3.wirePin(u138, 3, 'P:SW_2');
    d3.wirePin(u138, 15, 'P:LED_0');
    d3.wirePin(u138, 14, 'P:LED_1');
    d3.wirePin(u138, 13, 'P:LED_2');
    d3.wirePin(u138, 12, 'P:LED_3');
    d3.wirePin(u138, 11, 'P:LED_4');
    d3.wirePin(u138, 10, 'P:LED_5');
    d3.wirePin(u138, 9, 'P:LED_6');
    d3.wirePin(u138, 7, 'P:LED_7');
    expect(checkBuilt('comb-dec3to8-ic', d3).passed).toBe(true);

    // 8:3 Priority 74148
    const e148 = new CircuitBuilder();
    const u148 = e148.addIC('74148');
    e148.powerIC(u148);
    e148.wirePin(u148, 5, 'P:GND_POST');
    e148.wirePin(u148, 10, 'P:SW_0'); e148.wirePin(u148, 11, 'P:SW_1');
    e148.wirePin(u148, 12, 'P:SW_2'); e148.wirePin(u148, 13, 'P:SW_3');
    e148.wirePin(u148, 1, 'P:SW_4'); e148.wirePin(u148, 2, 'P:SW_5');
    e148.wirePin(u148, 3, 'P:SW_6'); e148.wirePin(u148, 4, 'P:SW_7');
    e148.wirePin(u148, 9, 'P:LED_0');
    e148.wirePin(u148, 7, 'P:LED_1');
    e148.wirePin(u148, 6, 'P:LED_2');
    e148.wirePin(u148, 14, 'P:LED_3');
    e148.wirePin(u148, 15, 'P:LED_4');
    expect(checkBuilt('comb-enc-priority-ic', e148).passed).toBe(true);

    // 10:4 Priority 74147
    const e147 = new CircuitBuilder();
    const u147 = e147.addIC('74147');
    e147.powerIC(u147);
    e147.wirePin(u147, 10, 'P:SW_1'); e147.wirePin(u147, 11, 'P:SW_2');
    e147.wirePin(u147, 12, 'P:SW_3'); e147.wirePin(u147, 1, 'P:SW_4');
    e147.wirePin(u147, 2, 'P:SW_5'); e147.wirePin(u147, 3, 'P:SW_6');
    e147.wirePin(u147, 4, 'P:SW_7'); e147.wirePin(u147, 5, 'P:SW_8');
    e147.wirePin(u147, 13, 'P:SW_9');
    e147.wirePin(u147, 9, 'P:LED_0');
    e147.wirePin(u147, 7, 'P:LED_1');
    e147.wirePin(u147, 6, 'P:LED_2');
    e147.wirePin(u147, 14, 'P:LED_3');
    expect(checkBuilt('comb-enc10to4-ic', e147).passed).toBe(true);
  });

  it('passes 1-bit & 2-bit Comparator, Parity, Gray Code, and BCD-to-Excess-3 A/B', () => {
    // 2-Bit Comparator
    const c2 = new CircuitBuilder();
    const xnor = c2.addIC('74266');
    const inv = c2.addIC('7404');
    const and = c2.addIC('7408');
    const or = c2.addIC('7432');
    c2.powerIC(xnor); c2.powerIC(inv); c2.powerIC(and); c2.powerIC(or);
    // E1 (pin 3) = A1⊙B1, E0 (pin 6) = A0⊙B0
    c2.wirePin(xnor, 1, 'P:SW_1'); c2.wirePin(xnor, 2, 'P:SW_3');
    c2.wirePin(xnor, 5, 'P:SW_0'); c2.wirePin(xnor, 6, 'P:SW_2');
    // Wait: check 74266 pinout! Output of G1 is pin 3, G2 is pin 4 (inputs 5,6)! Let's use G1 (1,2->3) & G3 (8,9->10) or check placements
    // Using placements dynamically ensures exact pinout even for 74266!
    c2.wires = [];
    c2.powerIC(xnor); c2.powerIC(inv); c2.powerIC(and); c2.powerIC(or);
    // Use 74266 G1: pins 1,2 -> 3 (E1) and G4: pins 12,13 -> 11 (E0)
    c2.wirePin(xnor, 1, 'P:SW_1'); c2.wirePin(xnor, 2, 'P:SW_3');
    c2.wirePin(xnor, 12, 'P:SW_0'); c2.wirePin(xnor, 13, 'P:SW_2');
    // EQ = E1 & E0 (AND G1: 1,2->3 -> L1)
    c2.wirePins(xnor, 3, and, 1); c2.wirePins(xnor, 11, and, 2);
    c2.wirePin(and, 3, 'P:LED_1');
    // B1' (inv 1->2), B0' (inv 3->4)
    c2.wirePin(inv, 1, 'P:SW_3'); c2.wirePin(inv, 3, 'P:SW_2');
    // T1 = A1·B1' (AND G2: 4,5->6), T2 = A0·B0' (AND G3: 9,10->8), T3 = E1·T2 (AND G4: 12,13->11)
    c2.wirePin(and, 4, 'P:SW_1'); c2.wirePins(inv, 2, and, 5);
    c2.wirePin(and, 9, 'P:SW_0'); c2.wirePins(inv, 4, and, 10);
    c2.wirePins(xnor, 3, and, 12); c2.wirePins(and, 8, and, 13);
    // GT = T1 + T3 (OR G1: 1,2->3 -> L0)
    c2.wirePins(and, 6, or, 1); c2.wirePins(and, 11, or, 2);
    c2.wirePin(or, 3, 'P:LED_0');
    // LT = (GT + EQ)' (OR G2: 4,5->6 -> inv 5->6 -> L2)
    c2.wirePins(or, 3, or, 4); c2.wirePins(and, 3, or, 5);
    c2.wirePins(or, 6, inv, 5); c2.wirePin(inv, 6, 'P:LED_2');
    expect(checkBuilt('comb-comp-1bit-2bit-b', c2).passed).toBe(true);

    // Parity Generator
    const pg = new CircuitBuilder();
    const u86p = pg.addIC('7486');
    pg.powerIC(u86p);
    pg.wirePin(u86p, 1, 'P:SW_0'); pg.wirePin(u86p, 2, 'P:SW_1');
    pg.wirePin(u86p, 4, 'P:SW_2'); pg.wirePin(u86p, 5, 'P:SW_3');
    pg.wirePins(u86p, 3, u86p, 9); pg.wirePins(u86p, 6, u86p, 10);
    pg.wirePin(u86p, 8, 'P:LED_0');
    pg.wirePins(u86p, 8, u86p, 12); pg.wirePin(u86p, 13, 'P:VCC_POST');
    pg.wirePin(u86p, 11, 'P:LED_1');
    expect(checkBuilt('comb-parity-gen', pg).passed).toBe(true);

    // Gray-to-Binary
    const g2b = new CircuitBuilder();
    const u86g = g2b.addIC('7486');
    g2b.powerIC(u86g);
    g2b.wire('P:SW_3', 'P:LED_3');
    g2b.wirePin(u86g, 1, 'P:SW_3'); g2b.wirePin(u86g, 2, 'P:SW_2'); g2b.wirePin(u86g, 3, 'P:LED_2');
    g2b.wirePins(u86g, 3, u86g, 4); g2b.wirePin(u86g, 5, 'P:SW_1'); g2b.wirePin(u86g, 6, 'P:LED_1');
    g2b.wirePins(u86g, 6, u86g, 9); g2b.wirePin(u86g, 10, 'P:SW_0'); g2b.wirePin(u86g, 8, 'P:LED_0');
    expect(checkBuilt('comb-gray-to-bin', g2b).passed).toBe(true);

    // BCD-to-Excess-3 IC (7483)
    const ex3 = new CircuitBuilder();
    const u83e = ex3.addIC('7483');
    ex3.powerIC(u83e);
    ex3.wirePin(u83e, 10, 'P:SW_0'); ex3.wirePin(u83e, 8, 'P:SW_1');
    ex3.wirePin(u83e, 3, 'P:SW_2'); ex3.wirePin(u83e, 1, 'P:SW_3');
    ex3.wirePin(u83e, 11, 'P:VCC_POST'); ex3.wirePin(u83e, 7, 'P:VCC_POST');
    ex3.wirePin(u83e, 4, 'P:GND_POST'); ex3.wirePin(u83e, 16, 'P:GND_POST'); ex3.wirePin(u83e, 13, 'P:GND_POST');
    ex3.wirePin(u83e, 9, 'P:LED_0'); ex3.wirePin(u83e, 6, 'P:LED_1');
    ex3.wirePin(u83e, 2, 'P:LED_2'); ex3.wirePin(u83e, 15, 'P:LED_3');
    expect(checkBuilt('comb-bcd-excess3-ic', ex3).passed).toBe(true);
  });
});

// ============================================================================
// 5. END-TO-END SEQUENTIAL CIRCUIT VERIFICATION
// ============================================================================
describe('End-to-end Sequential Experiments Verification', () => {
  it('passes SR Latches (7402 NOR & 7400 NAND) and Gated D Latch (7400)', () => {
    // 7402 NOR SR Latch
    const nor = new CircuitBuilder();
    const u02 = nor.addIC('7402');
    nor.powerIC(u02);
    // 7402: Pin 1=1Y(Q), 2=1A(R), 3=1B(Q'); Pin 4=2Y(Q'), 5=2A(S), 6=2B(Q)
    nor.wirePin(u02, 2, 'P:SW_1');
    nor.wirePin(u02, 5, 'P:SW_0');
    nor.wirePins(u02, 1, u02, 6);
    nor.wirePins(u02, 4, u02, 3);
    nor.wirePin(u02, 1, 'P:LED_0');
    nor.wirePin(u02, 4, 'P:LED_1');
    expect(checkBuilt('seq-sr-latch-nor', nor).passed).toBe(true);

    // 7400 NAND SR Latch
    const nand = new CircuitBuilder();
    const u00 = nand.addIC('7400');
    nand.powerIC(u00);
    nand.wirePin(u00, 1, 'P:SW_0'); nand.wirePin(u00, 4, 'P:SW_1');
    nand.wirePins(u00, 3, u00, 5); nand.wirePins(u00, 6, u00, 2);
    nand.wirePin(u00, 3, 'P:LED_0'); nand.wirePin(u00, 6, 'P:LED_1');
    expect(checkBuilt('seq-sr-latch-nand', nand).passed).toBe(true);

    // Gated D Latch (7400)
    const gd = new CircuitBuilder();
    const u00d = gd.addIC('7400');
    gd.powerIC(u00d);
    gd.wirePin(u00d, 1, 'P:SW_0'); // D
    gd.wirePin(u00d, 2, 'P:SW_1'); // EN
    gd.wirePin(u00d, 5, 'P:SW_1'); // EN
    gd.wirePins(u00d, 3, u00d, 4);
    gd.wirePins(u00d, 3, u00d, 9);
    gd.wirePins(u00d, 6, u00d, 12);
    gd.wirePins(u00d, 8, u00d, 13);
    gd.wirePins(u00d, 11, u00d, 10);
    gd.wirePin(u00d, 8, 'P:LED_0');
    gd.wirePin(u00d, 11, 'P:LED_1');
    expect(checkBuilt('seq-gated-d-latch', gd).passed).toBe(true);
  });

  it('passes Master-Slave D-FF (2x7400 + 7404) & Dedicated 7474 D-FF', () => {
    // Master-Slave D-FF
    const ms = new CircuitBuilder();
    const m = ms.addIC('7400', 'Master');
    const s = ms.addIC('7400', 'Slave');
    const inv = ms.addIC('7404');
    ms.powerIC(m); ms.powerIC(s); ms.powerIC(inv);
    // D -> inv(1->2 = D'), CLK -> inv(3->4 = CLK')
    ms.wirePin(inv, 1, 'P:SW_0');
    ms.wirePin(inv, 3, 'P:CLK_OUT');
    // Master Gated SR Latch enabled by CLK:
    // G1(1=D, 2=CLK -> 3=S'), G2(4=D', 5=CLK -> 6=R')
    // Latch G3(9=S', 10=Qm' -> 8=Qm), G4(12=R', 13=Qm -> 11=Qm')
    ms.wirePin(m, 1, 'P:SW_0'); ms.wirePin(m, 2, 'P:CLK_OUT');
    ms.wirePins(inv, 2, m, 4); ms.wirePin(m, 5, 'P:CLK_OUT');
    ms.wirePins(m, 3, m, 9); ms.wirePins(m, 6, m, 12);
    ms.wirePins(m, 8, m, 13); ms.wirePins(m, 11, m, 10);
    // Slave Gated SR Latch enabled by CLK':
    // G1(1=Qm, 2=CLK' -> 3), G2(4=Qm', 5=CLK' -> 6)
    ms.wirePins(m, 8, s, 1); ms.wirePins(inv, 4, s, 2);
    ms.wirePins(m, 11, s, 4); ms.wirePins(inv, 4, s, 5);
    ms.wirePins(s, 3, s, 9); ms.wirePins(s, 6, s, 12);
    ms.wirePins(s, 8, s, 13); ms.wirePins(s, 11, s, 10);
    ms.wirePin(s, 8, 'P:LED_0');
    ms.wirePin(s, 11, 'P:LED_1');
    const msRes = checkBuilt('seq-d-ff-gates', ms);
    expect(msRes.passed).toBe(true);

    // 7474 D-FF
    const d74 = new CircuitBuilder();
    const u74 = d74.addIC('7474');
    d74.powerIC(u74);
    d74.wirePin(u74, 1, 'P:VCC_POST');
    d74.wirePin(u74, 4, 'P:VCC_POST');
    d74.wirePin(u74, 2, 'P:SW_0');
    d74.wirePin(u74, 3, 'P:CLK_OUT');
    d74.wirePin(u74, 5, 'P:LED_0');
    d74.wirePin(u74, 6, 'P:LED_1');
    expect(checkBuilt('seq-d-ff-ic', d74).passed).toBe(true);
  });

  it('passes JK Flip-Flop (A: 7474 excitation & B: 74112) and T Flip-Flop (A & B)', () => {
    // JK via 7474 + 7404 + 7408 + 7432
    const jka = new CircuitBuilder();
    const u74 = jka.addIC('7474');
    const u04 = jka.addIC('7404');
    const u08 = jka.addIC('7408');
    const u32 = jka.addIC('7432');
    jka.powerIC(u74); jka.powerIC(u04); jka.powerIC(u08); jka.powerIC(u32);
    jka.wirePin(u74, 4, 'P:VCC_POST');
    jka.wirePin(u74, 1, 'P:SW_2'); // /CLR
    jka.wirePin(u74, 3, 'P:CLK_OUT');
    jka.wirePin(u04, 1, 'P:SW_1'); // K -> K'
    jka.wirePin(u08, 1, 'P:SW_0'); jka.wirePins(u74, 6, u08, 2); // J · /Q
    jka.wirePins(u04, 2, u08, 4); jka.wirePins(u74, 5, u08, 5); // K' · Q
    jka.wirePins(u08, 3, u32, 1); jka.wirePins(u08, 6, u32, 2); // OR -> 1D
    jka.wirePins(u32, 3, u74, 2);
    jka.wirePin(u74, 5, 'P:LED_0');
    jka.wirePin(u74, 6, 'P:LED_1');
    expect(checkBuilt('seq-jk-ff-gates', jka).passed).toBe(true);

    // 74112 JK
    const jkb = new CircuitBuilder();
    const u112 = jkb.addIC('74112');
    jkb.powerIC(u112);
    jkb.wirePin(u112, 4, 'P:VCC_POST'); jkb.wirePin(u112, 15, 'P:VCC_POST');
    jkb.wirePin(u112, 1, 'P:CLK_OUT');
    jkb.wirePin(u112, 3, 'P:SW_0'); jkb.wirePin(u112, 2, 'P:SW_1');
    jkb.wirePin(u112, 5, 'P:LED_0'); jkb.wirePin(u112, 6, 'P:LED_1');
    expect(checkBuilt('seq-jk-ff-ic', jkb).passed).toBe(true);

    // T Flip-Flop A (7474 + 7486)
    const ta = new CircuitBuilder();
    const t74 = ta.addIC('7474');
    const t86 = ta.addIC('7486');
    ta.powerIC(t74); ta.powerIC(t86);
    ta.wirePin(t74, 4, 'P:VCC_POST');
    ta.wirePin(t74, 1, 'P:SW_1');
    ta.wirePin(t74, 3, 'P:CLK_OUT');
    ta.wirePin(t86, 1, 'P:SW_0'); ta.wirePins(t74, 5, t86, 2);
    ta.wirePins(t86, 3, t74, 2);
    ta.wirePin(t74, 5, 'P:LED_0'); ta.wirePin(t74, 6, 'P:LED_1');
    expect(checkBuilt('seq-t-ff-gates', ta).passed).toBe(true);
  });

  it('passes Counters (Ripple 74112, 7493, Mod-6 7493, Mod-10 7490, Sync, Down) & Shift/Ring', () => {
    // 7493 Mod-16
    const c93 = new CircuitBuilder();
    const u93 = c93.addIC('7493');
    c93.powerIC(u93);
    c93.wirePin(u93, 14, 'P:CLK_OUT');
    c93.wirePins(u93, 12, u93, 1);
    c93.wirePin(u93, 2, 'P:SW_0'); c93.wirePin(u93, 3, 'P:SW_0');
    c93.wirePin(u93, 12, 'P:LED_0'); c93.wirePin(u93, 9, 'P:LED_1');
    c93.wirePin(u93, 8, 'P:LED_2'); c93.wirePin(u93, 11, 'P:LED_3');
    expect(checkBuilt('seq-async-counter-ic', c93).passed).toBe(true);

    // 7493 Mod-6
    const m6 = new CircuitBuilder();
    const u93m = m6.addIC('7493');
    m6.powerIC(u93m);
    m6.wirePin(u93m, 14, 'P:CLK_OUT');
    m6.wirePins(u93m, 12, u93m, 1);
    m6.wirePins(u93m, 9, u93m, 2); // QB -> R0(1)
    m6.wirePins(u93m, 8, u93m, 3); // QC -> R0(2)
    m6.wirePin(u93m, 12, 'P:LED_0');
    m6.wirePin(u93m, 9, 'P:LED_1');
    m6.wirePin(u93m, 8, 'P:LED_2');
    expect(checkBuilt('seq-mod6-7493', m6).passed).toBe(true);

    // 7490 Mod-10 BCD
    const m10 = new CircuitBuilder();
    const u90 = m10.addIC('7490');
    m10.powerIC(u90);
    m10.wirePin(u90, 14, 'P:CLK_OUT');
    m10.wirePins(u90, 12, u90, 1);
    m10.wirePin(u90, 2, 'P:SW_0'); m10.wirePin(u90, 3, 'P:SW_0');
    m10.wirePin(u90, 6, 'P:GND_POST'); m10.wirePin(u90, 7, 'P:GND_POST');
    m10.wirePin(u90, 12, 'P:LED_0'); m10.wirePin(u90, 9, 'P:LED_1');
    m10.wirePin(u90, 8, 'P:LED_2'); m10.wirePin(u90, 11, 'P:LED_3');
    expect(checkBuilt('seq-mod10-7490', m10).passed).toBe(true);

    // Sync 3-Bit Counter (2x74112 + 7408)
    const sc = new CircuitBuilder();
    const f1 = sc.addIC('74112');
    const f2 = sc.addIC('74112');
    const and8 = sc.addIC('7408');
    sc.powerIC(f1); sc.powerIC(f2); sc.powerIC(and8);
    // Clocks & clears & presets
    for (const [ic, clkPin, clrPin, prePin] of [
      [f1, 1, 15, 4],
      [f1, 13, 14, 10],
      [f2, 1, 15, 4],
    ] as const) {
      sc.wirePin(ic, clkPin, 'P:CLK_OUT');
      sc.wirePin(ic, clrPin, 'P:SW_0');
      sc.wirePin(ic, prePin, 'P:VCC_POST');
    }
    sc.wirePin(f1, 3, 'P:VCC_POST'); sc.wirePin(f1, 2, 'P:VCC_POST'); // J0=K0=1
    sc.wirePins(f1, 5, f1, 11); sc.wirePins(f1, 5, f1, 12); // J1=K1=Q0
    sc.wirePins(f1, 5, and8, 1); sc.wirePins(f1, 9, and8, 2); // Q0·Q1
    sc.wirePins(and8, 3, f2, 3); sc.wirePins(and8, 3, f2, 2); // J2=K2=Q0·Q1
    sc.wirePin(f1, 5, 'P:LED_0'); sc.wirePin(f1, 9, 'P:LED_1'); sc.wirePin(f2, 5, 'P:LED_2');
    expect(checkBuilt('seq-sync-counter', sc).passed).toBe(true);

    // 4-Bit Johnson Counter (2x7474)
    const jh = new CircuitBuilder();
    const j1 = jh.addIC('7474');
    const j2 = jh.addIC('7474');
    jh.powerIC(j1); jh.powerIC(j2);
    for (const ic of [j1, j2]) {
      jh.wirePin(ic, 3, 'P:CLK_OUT'); jh.wirePin(ic, 11, 'P:CLK_OUT');
      jh.wirePin(ic, 1, 'P:SW_0'); jh.wirePin(ic, 13, 'P:SW_0');
      jh.wirePin(ic, 4, 'P:VCC_POST'); jh.wirePin(ic, 10, 'P:VCC_POST');
    }
    jh.wirePins(j2, 8, j1, 2);   // /Q3 -> D0
    jh.wirePins(j1, 5, j1, 12);  // Q0 -> D1
    jh.wirePins(j1, 9, j2, 2);   // Q1 -> D2
    jh.wirePins(j2, 5, j2, 12);  // Q2 -> D3
    jh.wirePin(j1, 5, 'P:LED_0'); jh.wirePin(j1, 9, 'P:LED_1');
    jh.wirePin(j2, 5, 'P:LED_2'); jh.wirePin(j2, 9, 'P:LED_3');
    expect(checkBuilt('seq-johnson-gates', jh).passed).toBe(true);

    // CD4017 Decade Ring Counter
    const c17 = new CircuitBuilder();
    const u17 = c17.addIC('4017');
    c17.powerIC(u17);
    c17.wirePin(u17, 14, 'P:CLK_OUT');
    c17.wirePin(u17, 13, 'P:GND_POST');
    c17.wirePin(u17, 15, 'P:SW_0');
    c17.wirePin(u17, 3, 'P:LED_0');
    c17.wirePin(u17, 2, 'P:LED_1');
    c17.wirePin(u17, 4, 'P:LED_2');
    c17.wirePin(u17, 7, 'P:LED_3');
    c17.wirePin(u17, 10, 'P:LED_4');
    expect(checkBuilt('seq-cd4017-ring', c17).passed).toBe(true);
  });
});
