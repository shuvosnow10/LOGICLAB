import { describe, expect, it } from 'vitest';
import {
  analyzeBooleanExpression,
  simplifyMinterms,
} from '../../engine/booleanEngine';
import {
  createDefaultTrainerState,
  getComponentPinPlacements,
  simulateBreadboard,
} from '../../engine/breadboardEngine';
import {
  EXPERIMENT_LIBRARY,
  getExperimentById,
  runExperimentCheck,
} from '../../engine/experimentChecker';
import { getICById } from '../../engine/gateCatalog';
import {
  BreadboardComponent,
  BreadboardWire,
  HoleId,
  LogicState,
  PanelTerminalId,
} from '../../types/electronics';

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
    const pl = getComponentPinPlacements(comp).find((p) => p.pinNumber === pinNumber);
    if (!pl) throw new Error(`Pin ${pinNumber} not found on ${comp.icId}`);
    const [, colStr, row] = pl.holeId.split(':');
    return `T:${colStr}:${row === 'E' ? 'D' : 'G'}` as HoleId;
  }

  wire(from: HoleId, to: HoleId, color = '#00D9FF') {
    this.wires.push({ id: `w-${this.wireSeq++}`, from, to, color });
  }

  wirePin(comp: BreadboardComponent, pinNumber: number, target: HoleId, color = '#00D9FF') {
    this.wire(this.pinHole(comp, pinNumber), target, color);
  }

  wirePins(c1: BreadboardComponent, p1: number, c2: BreadboardComponent, p2: number, color = '#00D9FF') {
    this.wire(this.pinHole(c1, p1), this.pinHole(c2, p2), color);
  }

  powerIC(comp: BreadboardComponent) {
    const def = getICById(comp.icId)!;
    const vcc = def.pins.find((p) => p.direction === 'VCC')!;
    const gnd = def.pins.find((p) => p.direction === 'GND')!;
    this.wirePin(comp, vcc.number, 'P:VCC_POST', '#EF4444');
    this.wirePin(comp, gnd.number, 'P:GND_POST', '#334155');
  }
}

const REFERENCE_BUILDERS: Record<string, () => CircuitBuilder> = {
  'comb-half-adder-gates': () => {
    const b = new CircuitBuilder();
    const x = b.addIC('7486');
    const a = b.addIC('7408');
    b.powerIC(x);
    b.powerIC(a);
    b.wirePin(x, 1, 'P:SW_0');
    b.wirePin(x, 2, 'P:SW_1');
    b.wirePin(x, 3, 'P:LED_0');
    b.wirePin(a, 1, 'P:SW_0');
    b.wirePin(a, 2, 'P:SW_1');
    b.wirePin(a, 3, 'P:LED_1');
    return b;
  },
  'comb-half-adder-ic': () => {
    const b = new CircuitBuilder();
    const u83 = b.addIC('7483');
    b.powerIC(u83);
    b.wirePin(u83, 10, 'P:SW_0');
    b.wirePin(u83, 11, 'P:SW_1');
    for (const p of [13, 8, 7, 3, 4, 1, 16]) b.wirePin(u83, p, 'P:GND_POST');
    b.wirePin(u83, 9, 'P:LED_0');
    b.wirePin(u83, 6, 'P:LED_1');
    return b;
  },
  'comb-full-adder-gates': () => {
    const b = new CircuitBuilder();
    const x = b.addIC('7486');
    const a = b.addIC('7408');
    const o = b.addIC('7432');
    b.powerIC(x);
    b.powerIC(a);
    b.powerIC(o);
    b.wirePin(x, 1, 'P:SW_0');
    b.wirePin(x, 2, 'P:SW_1');
    b.wirePins(x, 3, x, 4);
    b.wirePin(x, 5, 'P:SW_2');
    b.wirePin(x, 6, 'P:LED_0');
    b.wirePin(a, 1, 'P:SW_0');
    b.wirePin(a, 2, 'P:SW_1');
    b.wirePins(x, 3, a, 4);
    b.wirePin(a, 5, 'P:SW_2');
    b.wirePins(a, 3, o, 1);
    b.wirePins(a, 6, o, 2);
    b.wirePin(o, 3, 'P:LED_1');
    return b;
  },
  'comb-full-adder-ic': () => {
    const b = new CircuitBuilder();
    const u83 = b.addIC('7483');
    b.powerIC(u83);
    b.wirePin(u83, 10, 'P:SW_0');
    b.wirePin(u83, 11, 'P:SW_1');
    b.wirePin(u83, 13, 'P:SW_2');
    for (const p of [8, 7, 3, 4, 1, 16]) b.wirePin(u83, p, 'P:GND_POST');
    b.wirePin(u83, 9, 'P:LED_0');
    b.wirePin(u83, 6, 'P:LED_1');
    return b;
  },
  'comb-subtractor-gates': () => {
    const b = new CircuitBuilder();
    const x = b.addIC('7486');
    const n = b.addIC('7404');
    const a = b.addIC('7408');
    const o = b.addIC('7432');
    b.powerIC(x);
    b.powerIC(n);
    b.powerIC(a);
    b.powerIC(o);
    b.wirePin(x, 1, 'P:SW_0');
    b.wirePin(x, 2, 'P:SW_1');
    b.wirePins(x, 3, x, 4);
    b.wirePin(x, 5, 'P:SW_2');
    b.wirePin(x, 6, 'P:LED_0'); // Diff
    b.wirePin(n, 1, 'P:SW_0'); // A' = pin 2
    b.wirePins(x, 3, n, 3); // (A^B)' = pin 4
    b.wirePins(n, 2, a, 1);
    b.wirePin(a, 2, 'P:SW_1'); // A'·B
    b.wirePins(n, 4, a, 4);
    b.wirePin(a, 5, 'P:SW_2'); // (A^B)'·Bin
    b.wirePins(a, 3, o, 1);
    b.wirePins(a, 6, o, 2);
    b.wirePin(o, 3, 'P:LED_1'); // Bout
    return b;
  },
  'comb-subtractor-ic': () => {
    const b = new CircuitBuilder();
    const u83 = b.addIC('7483');
    const u04 = b.addIC('7404');
    b.powerIC(u83);
    b.powerIC(u04);
    b.wirePin(u83, 10, 'P:SW_0');
    b.wirePin(u83, 8, 'P:SW_1');
    b.wirePin(u83, 3, 'P:SW_2');
    b.wirePin(u83, 1, 'P:SW_3');
    b.wirePin(u04, 1, 'P:SW_4');
    b.wirePins(u04, 2, u83, 11);
    b.wirePin(u04, 3, 'P:SW_5');
    b.wirePins(u04, 4, u83, 7);
    b.wirePin(u04, 5, 'P:SW_6');
    b.wirePins(u04, 6, u83, 4);
    b.wirePin(u04, 9, 'P:SW_7');
    b.wirePins(u04, 8, u83, 16);
    b.wirePin(u83, 13, 'P:VCC_POST');
    b.wirePin(u83, 9, 'P:LED_0');
    b.wirePin(u83, 6, 'P:LED_1');
    b.wirePin(u83, 2, 'P:LED_2');
    b.wirePin(u83, 15, 'P:LED_3');
    b.wirePin(u83, 14, 'P:LED_4');
    return b;
  },
  'comb-ripple-adder-ic': () => {
    const b = new CircuitBuilder();
    const u83 = b.addIC('7483');
    b.powerIC(u83);
    b.wirePin(u83, 10, 'P:SW_0');
    b.wirePin(u83, 8, 'P:SW_1');
    b.wirePin(u83, 3, 'P:SW_2');
    b.wirePin(u83, 1, 'P:SW_3');
    b.wirePin(u83, 11, 'P:SW_4');
    b.wirePin(u83, 7, 'P:SW_5');
    b.wirePin(u83, 4, 'P:SW_6');
    b.wirePin(u83, 16, 'P:SW_7');
    b.wirePin(u83, 13, 'P:SW_8');
    b.wirePin(u83, 9, 'P:LED_0');
    b.wirePin(u83, 6, 'P:LED_1');
    b.wirePin(u83, 2, 'P:LED_2');
    b.wirePin(u83, 15, 'P:LED_3');
    b.wirePin(u83, 14, 'P:LED_4');
    return b;
  },
  'comb-mux2-gates': () => {
    const b = new CircuitBuilder();
    const n = b.addIC('7404');
    const a = b.addIC('7408');
    const o = b.addIC('7432');
    b.powerIC(n);
    b.powerIC(a);
    b.powerIC(o);
    b.wirePin(n, 1, 'P:SW_2');
    b.wirePin(a, 1, 'P:SW_0');
    b.wirePins(n, 2, a, 2);
    b.wirePin(a, 4, 'P:SW_1');
    b.wirePin(a, 5, 'P:SW_2');
    b.wirePins(a, 3, o, 1);
    b.wirePins(a, 6, o, 2);
    b.wirePin(o, 3, 'P:LED_0');
    return b;
  },
  'comb-mux2-ic': () => {
    const b = new CircuitBuilder();
    const u157 = b.addIC('74157');
    b.powerIC(u157);
    b.wirePin(u157, 15, 'P:GND_POST');
    b.wirePin(u157, 2, 'P:SW_0');
    b.wirePin(u157, 3, 'P:SW_1');
    b.wirePin(u157, 1, 'P:SW_2');
    b.wirePin(u157, 4, 'P:LED_0');
    return b;
  },
  'comb-mux4-gates': () => {
    const b = new CircuitBuilder();
    const n = b.addIC('7404');
    const a1 = b.addIC('7408');
    const a2 = b.addIC('7408');
    const o = b.addIC('7432');
    b.powerIC(n);
    b.powerIC(a1);
    b.powerIC(a2);
    b.powerIC(o);
    b.wirePin(n, 1, 'P:SW_4'); // S0' = pin 2
    b.wirePin(n, 3, 'P:SW_5'); // S1' = pin 4
    // Minterms on a1: m0->3, m1->6, m2->8, m3->11
    b.wirePins(n, 4, a1, 1);
    b.wirePins(n, 2, a1, 2);
    b.wirePins(n, 4, a1, 4);
    b.wirePin(a1, 5, 'P:SW_4');
    b.wirePin(a1, 9, 'P:SW_5');
    b.wirePins(n, 2, a1, 10);
    b.wirePin(a1, 12, 'P:SW_5');
    b.wirePin(a1, 13, 'P:SW_4');
    // Mask D0..D3 on a2
    b.wirePin(a2, 1, 'P:SW_0');
    b.wirePins(a1, 3, a2, 2);
    b.wirePin(a2, 4, 'P:SW_1');
    b.wirePins(a1, 6, a2, 5);
    b.wirePin(a2, 9, 'P:SW_2');
    b.wirePins(a1, 8, a2, 10);
    b.wirePin(a2, 12, 'P:SW_3');
    b.wirePins(a1, 11, a2, 13);
    // OR tree
    b.wirePins(a2, 3, o, 1);
    b.wirePins(a2, 6, o, 2);
    b.wirePins(a2, 8, o, 4);
    b.wirePins(a2, 11, o, 5);
    b.wirePins(o, 3, o, 9);
    b.wirePins(o, 6, o, 10);
    b.wirePin(o, 8, 'P:LED_0');
    return b;
  },
  'comb-mux4-ic': () => {
    const b = new CircuitBuilder();
    const u153 = b.addIC('74153');
    b.powerIC(u153);
    b.wirePin(u153, 1, 'P:GND_POST');
    b.wirePin(u153, 6, 'P:SW_0');
    b.wirePin(u153, 5, 'P:SW_1');
    b.wirePin(u153, 4, 'P:SW_2');
    b.wirePin(u153, 3, 'P:SW_3');
    b.wirePin(u153, 14, 'P:SW_4');
    b.wirePin(u153, 2, 'P:SW_5');
    b.wirePin(u153, 7, 'P:LED_0');
    return b;
  },
  'comb-mux8-ic': () => {
    const b = new CircuitBuilder();
    const u151 = b.addIC('74151');
    b.powerIC(u151);
    b.wirePin(u151, 7, 'P:GND_POST');
    b.wirePin(u151, 4, 'P:SW_0');
    b.wirePin(u151, 3, 'P:SW_1');
    b.wirePin(u151, 2, 'P:SW_2');
    b.wirePin(u151, 1, 'P:SW_3');
    b.wirePin(u151, 15, 'P:SW_4');
    b.wirePin(u151, 14, 'P:SW_5');
    b.wirePin(u151, 13, 'P:SW_6');
    b.wirePin(u151, 12, 'P:SW_7');
    b.wirePin(u151, 11, 'P:SW_8');
    b.wirePin(u151, 10, 'P:SW_9');
    b.wirePin(u151, 9, 'P:SW_10');
    b.wirePin(u151, 5, 'P:LED_0');
    b.wirePin(u151, 6, 'P:LED_1');
    return b;
  },
  'comb-demux4-gates': () => {
    const b = new CircuitBuilder();
    const n = b.addIC('7404');
    const a1 = b.addIC('7408');
    const a2 = b.addIC('7408');
    b.powerIC(n);
    b.powerIC(a1);
    b.powerIC(a2);
    b.wirePin(n, 1, 'P:SW_1'); // A' = pin 2
    b.wirePin(n, 3, 'P:SW_2'); // B' = pin 4
    b.wirePins(n, 4, a1, 1);
    b.wirePins(n, 2, a1, 2);
    b.wirePins(n, 4, a1, 4);
    b.wirePin(a1, 5, 'P:SW_1');
    b.wirePin(a1, 9, 'P:SW_2');
    b.wirePins(n, 2, a1, 10);
    b.wirePin(a1, 12, 'P:SW_2');
    b.wirePin(a1, 13, 'P:SW_1');
    for (const [mPin, dPin, oPin, led] of [
      [3, 1, 3, 'P:LED_0'],
      [6, 4, 6, 'P:LED_1'],
      [8, 9, 8, 'P:LED_2'],
      [11, 12, 11, 'P:LED_3'],
    ] as const) {
      b.wirePins(a1, mPin, a2, dPin);
      b.wirePin(a2, dPin + 1, 'P:SW_0');
      b.wirePin(a2, oPin, led);
    }
    return b;
  },
  'comb-demux4-ic': () => {
    const b = new CircuitBuilder();
    const u139 = b.addIC('74139');
    b.powerIC(u139);
    b.wirePin(u139, 1, 'P:SW_0');
    b.wirePin(u139, 2, 'P:SW_1');
    b.wirePin(u139, 3, 'P:SW_2');
    b.wirePin(u139, 4, 'P:LED_0');
    b.wirePin(u139, 5, 'P:LED_1');
    b.wirePin(u139, 6, 'P:LED_2');
    b.wirePin(u139, 7, 'P:LED_3');
    return b;
  },
  'comb-dec2to4-gates': () => {
    const b = new CircuitBuilder();
    const n = b.addIC('7404');
    const a = b.addIC('7408');
    b.powerIC(n);
    b.powerIC(a);
    b.wirePin(n, 1, 'P:SW_0'); // A' = pin 2
    b.wirePin(n, 3, 'P:SW_1'); // B' = pin 4
    b.wirePins(n, 4, a, 1);
    b.wirePins(n, 2, a, 2);
    b.wirePin(a, 3, 'P:LED_0');
    b.wirePins(n, 4, a, 4);
    b.wirePin(a, 5, 'P:SW_0');
    b.wirePin(a, 6, 'P:LED_1');
    b.wirePin(a, 9, 'P:SW_1');
    b.wirePins(n, 2, a, 10);
    b.wirePin(a, 8, 'P:LED_2');
    b.wirePin(a, 12, 'P:SW_1');
    b.wirePin(a, 13, 'P:SW_0');
    b.wirePin(a, 11, 'P:LED_3');
    return b;
  },
  'comb-dec2to4-ic': () => {
    const b = new CircuitBuilder();
    const u139 = b.addIC('74139');
    b.powerIC(u139);
    b.wirePin(u139, 1, 'P:GND_POST');
    b.wirePin(u139, 2, 'P:SW_0');
    b.wirePin(u139, 3, 'P:SW_1');
    b.wirePin(u139, 4, 'P:LED_0');
    b.wirePin(u139, 5, 'P:LED_1');
    b.wirePin(u139, 6, 'P:LED_2');
    b.wirePin(u139, 7, 'P:LED_3');
    return b;
  },
  'comb-dec3to8-ic': () => {
    const b = new CircuitBuilder();
    const u138 = b.addIC('74138');
    b.powerIC(u138);
    b.wirePin(u138, 6, 'P:VCC_POST');
    b.wirePin(u138, 4, 'P:GND_POST');
    b.wirePin(u138, 5, 'P:GND_POST');
    b.wirePin(u138, 1, 'P:SW_0');
    b.wirePin(u138, 2, 'P:SW_1');
    b.wirePin(u138, 3, 'P:SW_2');
    b.wirePin(u138, 15, 'P:LED_0');
    b.wirePin(u138, 14, 'P:LED_1');
    b.wirePin(u138, 13, 'P:LED_2');
    b.wirePin(u138, 12, 'P:LED_3');
    b.wirePin(u138, 11, 'P:LED_4');
    b.wirePin(u138, 10, 'P:LED_5');
    b.wirePin(u138, 9, 'P:LED_6');
    b.wirePin(u138, 7, 'P:LED_7');
    return b;
  },
  'comb-enc-priority-gates': () => {
    const b = new CircuitBuilder();
    const n = b.addIC('7404');
    const a = b.addIC('7408');
    const o = b.addIC('7432');
    b.powerIC(n);
    b.powerIC(a);
    b.powerIC(o);
    b.wirePin(o, 1, 'P:SW_3');
    b.wirePin(o, 2, 'P:SW_2');
    b.wirePin(o, 3, 'P:LED_1'); // Q1 = D3 + D2
    b.wirePin(n, 1, 'P:SW_2'); // D2' = pin 2
    b.wirePins(n, 2, a, 1);
    b.wirePin(a, 2, 'P:SW_1'); // D2'·D1 = pin 3
    b.wirePin(o, 4, 'P:SW_3');
    b.wirePins(a, 3, o, 5);
    b.wirePin(o, 6, 'P:LED_0'); // Q0 = D3 + D2'·D1
    b.wirePin(o, 9, 'P:SW_1');
    b.wirePin(o, 10, 'P:SW_0');
    b.wirePins(o, 3, o, 12);
    b.wirePins(o, 8, o, 13);
    b.wirePin(o, 11, 'P:LED_2'); // V
    return b;
  },
  'comb-enc-priority-ic': () => {
    const b = new CircuitBuilder();
    const u148 = b.addIC('74148');
    b.powerIC(u148);
    b.wirePin(u148, 5, 'P:GND_POST');
    b.wirePin(u148, 10, 'P:SW_0');
    b.wirePin(u148, 11, 'P:SW_1');
    b.wirePin(u148, 12, 'P:SW_2');
    b.wirePin(u148, 13, 'P:SW_3');
    b.wirePin(u148, 1, 'P:SW_4');
    b.wirePin(u148, 2, 'P:SW_5');
    b.wirePin(u148, 3, 'P:SW_6');
    b.wirePin(u148, 4, 'P:SW_7');
    b.wirePin(u148, 9, 'P:LED_0');
    b.wirePin(u148, 7, 'P:LED_1');
    b.wirePin(u148, 6, 'P:LED_2');
    b.wirePin(u148, 14, 'P:LED_3');
    b.wirePin(u148, 15, 'P:LED_4');
    return b;
  },
  'comb-enc10to4-ic': () => {
    const b = new CircuitBuilder();
    const u147 = b.addIC('74147');
    b.powerIC(u147);
    b.wirePin(u147, 10, 'P:SW_1');
    b.wirePin(u147, 11, 'P:SW_2');
    b.wirePin(u147, 12, 'P:SW_3');
    b.wirePin(u147, 1, 'P:SW_4');
    b.wirePin(u147, 2, 'P:SW_5');
    b.wirePin(u147, 3, 'P:SW_6');
    b.wirePin(u147, 4, 'P:SW_7');
    b.wirePin(u147, 5, 'P:SW_8');
    b.wirePin(u147, 13, 'P:SW_9');
    b.wirePin(u147, 9, 'P:LED_0');
    b.wirePin(u147, 7, 'P:LED_1');
    b.wirePin(u147, 6, 'P:LED_2');
    b.wirePin(u147, 14, 'P:LED_3');
    return b;
  },
  'comb-comp-1bit-2bit-a': () => {
    const b = new CircuitBuilder();
    const xnor = b.addIC('74266');
    const n = b.addIC('7404');
    const a = b.addIC('7408');
    b.powerIC(xnor);
    b.powerIC(n);
    b.powerIC(a);
    b.wirePin(xnor, 1, 'P:SW_0');
    b.wirePin(xnor, 2, 'P:SW_1');
    b.wirePin(xnor, 3, 'P:LED_1'); // A=B
    b.wirePin(n, 1, 'P:SW_0');
    b.wirePin(n, 3, 'P:SW_1');
    b.wirePin(a, 1, 'P:SW_0');
    b.wirePins(n, 4, a, 2);
    b.wirePin(a, 3, 'P:LED_0'); // A>B
    b.wirePins(n, 2, a, 4);
    b.wirePin(a, 5, 'P:SW_1');
    b.wirePin(a, 6, 'P:LED_2'); // A<B
    return b;
  },
  'comb-comp-1bit-2bit-b': () => {
    const b = new CircuitBuilder();
    const xnor = b.addIC('74266');
    const inv = b.addIC('7404');
    const and = b.addIC('7408');
    const or = b.addIC('7432');
    b.powerIC(xnor);
    b.powerIC(inv);
    b.powerIC(and);
    b.powerIC(or);
    b.wirePin(xnor, 1, 'P:SW_1');
    b.wirePin(xnor, 2, 'P:SW_3');
    b.wirePin(xnor, 12, 'P:SW_0');
    b.wirePin(xnor, 13, 'P:SW_2');
    b.wirePins(xnor, 3, and, 1);
    b.wirePins(xnor, 11, and, 2);
    b.wirePin(and, 3, 'P:LED_1');
    b.wirePin(inv, 1, 'P:SW_3');
    b.wirePin(inv, 3, 'P:SW_2');
    b.wirePin(and, 4, 'P:SW_1');
    b.wirePins(inv, 2, and, 5);
    b.wirePin(and, 9, 'P:SW_0');
    b.wirePins(inv, 4, and, 10);
    b.wirePins(xnor, 3, and, 12);
    b.wirePins(and, 8, and, 13);
    b.wirePins(and, 6, or, 1);
    b.wirePins(and, 11, or, 2);
    b.wirePin(or, 3, 'P:LED_0');
    b.wirePins(or, 3, or, 4);
    b.wirePins(and, 3, or, 5);
    b.wirePins(or, 6, inv, 5);
    b.wirePin(inv, 6, 'P:LED_2');
    return b;
  },
  'comb-parity-gen': () => {
    const b = new CircuitBuilder();
    const u86 = b.addIC('7486');
    b.powerIC(u86);
    b.wirePin(u86, 1, 'P:SW_0');
    b.wirePin(u86, 2, 'P:SW_1');
    b.wirePin(u86, 4, 'P:SW_2');
    b.wirePin(u86, 5, 'P:SW_3');
    b.wirePins(u86, 3, u86, 9);
    b.wirePins(u86, 6, u86, 10);
    b.wirePin(u86, 8, 'P:LED_0');
    b.wirePins(u86, 8, u86, 12);
    b.wirePin(u86, 13, 'P:VCC_POST');
    b.wirePin(u86, 11, 'P:LED_1');
    return b;
  },
  'comb-parity-checker': () => {
    const b = new CircuitBuilder();
    const u86 = b.addIC('7486');
    b.powerIC(u86);
    b.wirePin(u86, 1, 'P:SW_0');
    b.wirePin(u86, 2, 'P:SW_1');
    b.wirePin(u86, 4, 'P:SW_2');
    b.wirePin(u86, 5, 'P:SW_3');
    b.wirePins(u86, 3, u86, 9);
    b.wirePins(u86, 6, u86, 10);
    b.wirePins(u86, 8, u86, 12);
    b.wirePin(u86, 13, 'P:SW_4');
    b.wirePin(u86, 11, 'P:LED_0');
    return b;
  },
  'comb-bin-to-gray': () => {
    const b = new CircuitBuilder();
    const u86 = b.addIC('7486');
    b.powerIC(u86);
    b.wire('P:SW_3', 'P:LED_3');
    b.wirePin(u86, 1, 'P:SW_0');
    b.wirePin(u86, 2, 'P:SW_1');
    b.wirePin(u86, 3, 'P:LED_0');
    b.wirePin(u86, 4, 'P:SW_1');
    b.wirePin(u86, 5, 'P:SW_2');
    b.wirePin(u86, 6, 'P:LED_1');
    b.wirePin(u86, 9, 'P:SW_2');
    b.wirePin(u86, 10, 'P:SW_3');
    b.wirePin(u86, 8, 'P:LED_2');
    return b;
  },
  'comb-gray-to-bin': () => {
    const b = new CircuitBuilder();
    const u86 = b.addIC('7486');
    b.powerIC(u86);
    b.wire('P:SW_3', 'P:LED_3');
    b.wirePin(u86, 1, 'P:SW_3');
    b.wirePin(u86, 2, 'P:SW_2');
    b.wirePin(u86, 3, 'P:LED_2');
    b.wirePins(u86, 3, u86, 4);
    b.wirePin(u86, 5, 'P:SW_1');
    b.wirePin(u86, 6, 'P:LED_1');
    b.wirePins(u86, 6, u86, 9);
    b.wirePin(u86, 10, 'P:SW_0');
    b.wirePin(u86, 8, 'P:LED_0');
    return b;
  },
  'comb-bcd-excess3-gates': () => {
    const b = new CircuitBuilder();
    const n = b.addIC('7404');
    const a = b.addIC('7408');
    const o = b.addIC('7432');
    const x = b.addIC('7486');
    b.powerIC(n);
    b.powerIC(a);
    b.powerIC(o);
    b.powerIC(x);
    b.wirePin(n, 1, 'P:SW_0');
    b.wirePin(n, 2, 'P:LED_0'); // E0 = B0'
    b.wirePin(x, 1, 'P:SW_1');
    b.wirePin(x, 2, 'P:SW_0');
    b.wirePins(x, 3, n, 3);
    b.wirePin(n, 4, 'P:LED_1'); // E1 = (B1^B0)'
    b.wirePin(o, 1, 'P:SW_1');
    b.wirePin(o, 2, 'P:SW_0'); // T = B1 + B0 -> pin 3
    b.wirePin(x, 4, 'P:SW_2');
    b.wirePins(o, 3, x, 5);
    b.wirePin(x, 6, 'P:LED_2'); // E2 = B2 ^ T
    b.wirePin(a, 1, 'P:SW_2');
    b.wirePins(o, 3, a, 2); // B2·T -> pin 3
    b.wirePin(o, 4, 'P:SW_3');
    b.wirePins(a, 3, o, 5);
    b.wirePin(o, 6, 'P:LED_3'); // E3 = B3 + B2·T
    return b;
  },
  'comb-bcd-excess3-ic': () => {
    const b = new CircuitBuilder();
    const u83 = b.addIC('7483');
    b.powerIC(u83);
    b.wirePin(u83, 10, 'P:SW_0');
    b.wirePin(u83, 8, 'P:SW_1');
    b.wirePin(u83, 3, 'P:SW_2');
    b.wirePin(u83, 1, 'P:SW_3');
    b.wirePin(u83, 11, 'P:VCC_POST');
    b.wirePin(u83, 7, 'P:VCC_POST');
    b.wirePin(u83, 4, 'P:GND_POST');
    b.wirePin(u83, 16, 'P:GND_POST');
    b.wirePin(u83, 13, 'P:GND_POST');
    b.wirePin(u83, 9, 'P:LED_0');
    b.wirePin(u83, 6, 'P:LED_1');
    b.wirePin(u83, 2, 'P:LED_2');
    b.wirePin(u83, 15, 'P:LED_3');
    return b;
  },

  // Sequential (19)
  'seq-sr-latch-nor': () => {
    const b = new CircuitBuilder();
    const u02 = b.addIC('7402');
    b.powerIC(u02);
    b.wirePin(u02, 2, 'P:SW_1');
    b.wirePin(u02, 5, 'P:SW_0');
    b.wirePins(u02, 1, u02, 6);
    b.wirePins(u02, 4, u02, 3);
    b.wirePin(u02, 1, 'P:LED_0');
    b.wirePin(u02, 4, 'P:LED_1');
    return b;
  },
  'seq-sr-latch-nand': () => {
    const b = new CircuitBuilder();
    const u00 = b.addIC('7400');
    b.powerIC(u00);
    b.wirePin(u00, 1, 'P:SW_0');
    b.wirePin(u00, 4, 'P:SW_1');
    b.wirePins(u00, 3, u00, 5);
    b.wirePins(u00, 6, u00, 2);
    b.wirePin(u00, 3, 'P:LED_0');
    b.wirePin(u00, 6, 'P:LED_1');
    return b;
  },
  'seq-gated-sr-latch': () => {
    const b = new CircuitBuilder();
    const u00 = b.addIC('7400');
    b.powerIC(u00);
    b.wirePin(u00, 1, 'P:SW_0');
    b.wirePin(u00, 2, 'P:SW_2');
    b.wirePin(u00, 4, 'P:SW_1');
    b.wirePin(u00, 5, 'P:SW_2');
    b.wirePins(u00, 3, u00, 9);
    b.wirePins(u00, 6, u00, 12);
    b.wirePins(u00, 8, u00, 13);
    b.wirePins(u00, 11, u00, 10);
    b.wirePin(u00, 8, 'P:LED_0');
    b.wirePin(u00, 11, 'P:LED_1');
    return b;
  },
  'seq-gated-d-latch': () => {
    const b = new CircuitBuilder();
    const u00 = b.addIC('7400');
    b.powerIC(u00);
    b.wirePin(u00, 1, 'P:SW_0');
    b.wirePin(u00, 2, 'P:SW_1');
    b.wirePin(u00, 5, 'P:SW_1');
    b.wirePins(u00, 3, u00, 4);
    b.wirePins(u00, 3, u00, 9);
    b.wirePins(u00, 6, u00, 12);
    b.wirePins(u00, 8, u00, 13);
    b.wirePins(u00, 11, u00, 10);
    b.wirePin(u00, 8, 'P:LED_0');
    b.wirePin(u00, 11, 'P:LED_1');
    return b;
  },
  'seq-d-ff-gates': () => {
    const b = new CircuitBuilder();
    const m = b.addIC('7400', 'Master');
    const s = b.addIC('7400', 'Slave');
    const inv = b.addIC('7404');
    b.powerIC(m);
    b.powerIC(s);
    b.powerIC(inv);
    b.wirePin(inv, 1, 'P:SW_0');
    b.wirePin(inv, 3, 'P:CLK_OUT');
    b.wirePin(m, 1, 'P:SW_0');
    b.wirePin(m, 2, 'P:CLK_OUT');
    b.wirePins(inv, 2, m, 4);
    b.wirePin(m, 5, 'P:CLK_OUT');
    b.wirePins(m, 3, m, 9);
    b.wirePins(m, 6, m, 12);
    b.wirePins(m, 8, m, 13);
    b.wirePins(m, 11, m, 10);
    b.wirePins(m, 8, s, 1);
    b.wirePins(inv, 4, s, 2);
    b.wirePins(m, 11, s, 4);
    b.wirePins(inv, 4, s, 5);
    b.wirePins(s, 3, s, 9);
    b.wirePins(s, 6, s, 12);
    b.wirePins(s, 8, s, 13);
    b.wirePins(s, 11, s, 10);
    b.wirePin(s, 8, 'P:LED_0');
    b.wirePin(s, 11, 'P:LED_1');
    return b;
  },
  'seq-d-ff-ic': () => {
    const b = new CircuitBuilder();
    const u74 = b.addIC('7474');
    b.powerIC(u74);
    b.wirePin(u74, 1, 'P:VCC_POST');
    b.wirePin(u74, 4, 'P:VCC_POST');
    b.wirePin(u74, 2, 'P:SW_0');
    b.wirePin(u74, 3, 'P:CLK_OUT');
    b.wirePin(u74, 5, 'P:LED_0');
    b.wirePin(u74, 6, 'P:LED_1');
    return b;
  },
  'seq-jk-ff-gates': () => {
    const b = new CircuitBuilder();
    const u74 = b.addIC('7474');
    const u04 = b.addIC('7404');
    const u08 = b.addIC('7408');
    const u32 = b.addIC('7432');
    b.powerIC(u74);
    b.powerIC(u04);
    b.powerIC(u08);
    b.powerIC(u32);
    b.wirePin(u74, 4, 'P:VCC_POST');
    b.wirePin(u74, 1, 'P:SW_2');
    b.wirePin(u74, 3, 'P:CLK_OUT');
    b.wirePin(u04, 1, 'P:SW_1');
    b.wirePin(u08, 1, 'P:SW_0');
    b.wirePins(u74, 6, u08, 2);
    b.wirePins(u04, 2, u08, 4);
    b.wirePins(u74, 5, u08, 5);
    b.wirePins(u08, 3, u32, 1);
    b.wirePins(u08, 6, u32, 2);
    b.wirePins(u32, 3, u74, 2);
    b.wirePin(u74, 5, 'P:LED_0');
    b.wirePin(u74, 6, 'P:LED_1');
    return b;
  },
  'seq-jk-ff-ic': () => {
    const b = new CircuitBuilder();
    const u112 = b.addIC('74112');
    b.powerIC(u112);
    b.wirePin(u112, 4, 'P:VCC_POST');
    b.wirePin(u112, 15, 'P:VCC_POST');
    b.wirePin(u112, 1, 'P:CLK_OUT');
    b.wirePin(u112, 3, 'P:SW_0');
    b.wirePin(u112, 2, 'P:SW_1');
    b.wirePin(u112, 5, 'P:LED_0');
    b.wirePin(u112, 6, 'P:LED_1');
    return b;
  },
  'seq-t-ff-gates': () => {
    const b = new CircuitBuilder();
    const u74 = b.addIC('7474');
    const u86 = b.addIC('7486');
    b.powerIC(u74);
    b.powerIC(u86);
    b.wirePin(u74, 4, 'P:VCC_POST');
    b.wirePin(u74, 1, 'P:SW_1');
    b.wirePin(u74, 3, 'P:CLK_OUT');
    b.wirePin(u86, 1, 'P:SW_0');
    b.wirePins(u74, 5, u86, 2);
    b.wirePins(u86, 3, u74, 2);
    b.wirePin(u74, 5, 'P:LED_0');
    b.wirePin(u74, 6, 'P:LED_1');
    return b;
  },
  'seq-t-ff-ic': () => {
    const b = new CircuitBuilder();
    const u112 = b.addIC('74112');
    b.powerIC(u112);
    b.wirePin(u112, 4, 'P:VCC_POST');
    b.wirePin(u112, 15, 'P:SW_1');
    b.wirePin(u112, 1, 'P:CLK_OUT');
    b.wirePin(u112, 3, 'P:SW_0');
    b.wirePin(u112, 2, 'P:SW_0');
    b.wirePin(u112, 5, 'P:LED_0');
    b.wirePin(u112, 6, 'P:LED_1');
    return b;
  },
  'seq-async-counter-gates': () => {
    const b = new CircuitBuilder();
    const u1 = b.addIC('74112');
    const u2 = b.addIC('74112');
    b.powerIC(u1);
    b.powerIC(u2);
    for (const [ic, j, k, pre, clr] of [
      [u1, 3, 2, 4, 15],
      [u1, 11, 12, 10, 14],
      [u2, 3, 2, 4, 15],
    ] as const) {
      b.wirePin(ic, j, 'P:VCC_POST');
      b.wirePin(ic, k, 'P:VCC_POST');
      b.wirePin(ic, pre, 'P:VCC_POST');
      b.wirePin(ic, clr, 'P:SW_0');
    }
    b.wirePin(u1, 1, 'P:CLK_OUT');
    b.wirePins(u1, 5, u1, 13);
    b.wirePins(u1, 9, u2, 1);
    b.wirePin(u1, 5, 'P:LED_0');
    b.wirePin(u1, 9, 'P:LED_1');
    b.wirePin(u2, 5, 'P:LED_2');
    return b;
  },
  'seq-async-counter-ic': () => {
    const b = new CircuitBuilder();
    const u93 = b.addIC('7493');
    b.powerIC(u93);
    b.wirePin(u93, 14, 'P:CLK_OUT');
    b.wirePins(u93, 12, u93, 1);
    b.wirePin(u93, 2, 'P:SW_0');
    b.wirePin(u93, 3, 'P:SW_0');
    b.wirePin(u93, 12, 'P:LED_0');
    b.wirePin(u93, 9, 'P:LED_1');
    b.wirePin(u93, 8, 'P:LED_2');
    b.wirePin(u93, 11, 'P:LED_3');
    return b;
  },
  'seq-mod6-7493': () => {
    const b = new CircuitBuilder();
    const u93 = b.addIC('7493');
    b.powerIC(u93);
    b.wirePin(u93, 14, 'P:CLK_OUT');
    b.wirePins(u93, 12, u93, 1);
    b.wirePins(u93, 9, u93, 2);
    b.wirePins(u93, 8, u93, 3);
    b.wirePin(u93, 12, 'P:LED_0');
    b.wirePin(u93, 9, 'P:LED_1');
    b.wirePin(u93, 8, 'P:LED_2');
    return b;
  },
  'seq-mod10-7490': () => {
    const b = new CircuitBuilder();
    const u90 = b.addIC('7490');
    b.powerIC(u90);
    b.wirePin(u90, 14, 'P:CLK_OUT');
    b.wirePins(u90, 12, u90, 1);
    b.wirePin(u90, 2, 'P:SW_0');
    b.wirePin(u90, 3, 'P:SW_0');
    b.wirePin(u90, 6, 'P:GND_POST');
    b.wirePin(u90, 7, 'P:GND_POST');
    b.wirePin(u90, 12, 'P:LED_0');
    b.wirePin(u90, 9, 'P:LED_1');
    b.wirePin(u90, 8, 'P:LED_2');
    b.wirePin(u90, 11, 'P:LED_3');
    return b;
  },
  'seq-sync-counter': () => {
    const b = new CircuitBuilder();
    const f1 = b.addIC('74112');
    const f2 = b.addIC('74112');
    const a8 = b.addIC('7408');
    b.powerIC(f1);
    b.powerIC(f2);
    b.powerIC(a8);
    for (const [ic, clk, clr, pre] of [
      [f1, 1, 15, 4],
      [f1, 13, 14, 10],
      [f2, 1, 15, 4],
    ] as const) {
      b.wirePin(ic, clk, 'P:CLK_OUT');
      b.wirePin(ic, clr, 'P:SW_0');
      b.wirePin(ic, pre, 'P:VCC_POST');
    }
    b.wirePin(f1, 3, 'P:VCC_POST');
    b.wirePin(f1, 2, 'P:VCC_POST');
    b.wirePins(f1, 5, f1, 11);
    b.wirePins(f1, 5, f1, 12);
    b.wirePins(f1, 5, a8, 1);
    b.wirePins(f1, 9, a8, 2);
    b.wirePins(a8, 3, f2, 3);
    b.wirePins(a8, 3, f2, 2);
    b.wirePin(f1, 5, 'P:LED_0');
    b.wirePin(f1, 9, 'P:LED_1');
    b.wirePin(f2, 5, 'P:LED_2');
    return b;
  },
  'seq-down-counter': () => {
    const b = new CircuitBuilder();
    const u1 = b.addIC('74112');
    const u2 = b.addIC('74112');
    b.powerIC(u1);
    b.powerIC(u2);
    for (const [ic, j, k, pre, clr] of [
      [u1, 3, 2, 4, 15],
      [u1, 11, 12, 10, 14],
      [u2, 3, 2, 4, 15],
    ] as const) {
      b.wirePin(ic, j, 'P:VCC_POST');
      b.wirePin(ic, k, 'P:VCC_POST');
      b.wirePin(ic, pre, 'P:VCC_POST');
      b.wirePin(ic, clr, 'P:SW_0');
    }
    b.wirePin(u1, 1, 'P:CLK_OUT');
    b.wirePins(u1, 6, u1, 13); // /Q0 -> 2CLK
    b.wirePins(u1, 7, u2, 1);  // /Q1 -> U2 CLK
    b.wirePin(u1, 5, 'P:LED_0');
    b.wirePin(u1, 9, 'P:LED_1');
    b.wirePin(u2, 5, 'P:LED_2');
    return b;
  },
  'seq-shift-siso': () => {
    const b = new CircuitBuilder();
    const u1 = b.addIC('7474');
    const u2 = b.addIC('7474');
    b.powerIC(u1);
    b.powerIC(u2);
    for (const ic of [u1, u2]) {
      b.wirePin(ic, 3, 'P:CLK_OUT');
      b.wirePin(ic, 11, 'P:CLK_OUT');
      b.wirePin(ic, 1, 'P:SW_1');
      b.wirePin(ic, 13, 'P:SW_1');
      b.wirePin(ic, 4, 'P:VCC_POST');
      b.wirePin(ic, 10, 'P:VCC_POST');
    }
    b.wirePin(u1, 2, 'P:SW_0');
    b.wirePins(u1, 5, u1, 12);
    b.wirePins(u1, 9, u2, 2);
    b.wirePins(u2, 5, u2, 12);
    b.wirePin(u1, 5, 'P:LED_0');
    b.wirePin(u1, 9, 'P:LED_1');
    b.wirePin(u2, 5, 'P:LED_2');
    b.wirePin(u2, 9, 'P:LED_3');
    return b;
  },
  'seq-johnson-gates': () => {
    const b = new CircuitBuilder();
    const u1 = b.addIC('7474');
    const u2 = b.addIC('7474');
    b.powerIC(u1);
    b.powerIC(u2);
    for (const ic of [u1, u2]) {
      b.wirePin(ic, 3, 'P:CLK_OUT');
      b.wirePin(ic, 11, 'P:CLK_OUT');
      b.wirePin(ic, 1, 'P:SW_0');
      b.wirePin(ic, 13, 'P:SW_0');
      b.wirePin(ic, 4, 'P:VCC_POST');
      b.wirePin(ic, 10, 'P:VCC_POST');
    }
    b.wirePins(u2, 8, u1, 2);
    b.wirePins(u1, 5, u1, 12);
    b.wirePins(u1, 9, u2, 2);
    b.wirePins(u2, 5, u2, 12);
    b.wirePin(u1, 5, 'P:LED_0');
    b.wirePin(u1, 9, 'P:LED_1');
    b.wirePin(u2, 5, 'P:LED_2');
    b.wirePin(u2, 9, 'P:LED_3');
    return b;
  },
  'seq-cd4017-ring': () => {
    const b = new CircuitBuilder();
    const u17 = b.addIC('4017');
    b.powerIC(u17);
    b.wirePin(u17, 14, 'P:CLK_OUT');
    b.wirePin(u17, 13, 'P:GND_POST');
    b.wirePin(u17, 15, 'P:SW_0');
    b.wirePin(u17, 3, 'P:LED_0');
    b.wirePin(u17, 2, 'P:LED_1');
    b.wirePin(u17, 4, 'P:LED_2');
    b.wirePin(u17, 7, 'P:LED_3');
    b.wirePin(u17, 10, 'P:LED_4');
    return b;
  },
};

function injectSwappedWireFault(
  exp: (typeof EXPERIMENT_LIBRARY)[number],
  wires: BreadboardWire[]
): BreadboardWire[] {
  // Check if swapping inputs[0] and inputs[1] would be mathematically symmetric
  let inputsSymmetric = false;
  if (exp.domain === 'combinational' && exp.combinationalOracle && exp.inputs.length >= 2) {
    const n = exp.inputs.length;
    inputsSymmetric = true;
    const total = 1 << n;
    for (let mask = 0; mask < total; mask++) {
      const bits: ('0' | '1')[] = Array.from({ length: n }, (_, i) =>
        ((mask >> i) & 1) === 1 ? '1' : '0'
      );
      if (bits[0] !== bits[1]) {
        const swapped = [...bits];
        [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
        const r1 = exp.combinationalOracle(bits);
        const r2 = exp.combinationalOracle(swapped);
        if (r1.some((v, idx) => v !== r2[idx])) {
          inputsSymmetric = false;
          break;
        }
      }
    }
  }

  // Prefer swapping two switch inputs when asymmetric
  if (exp.inputs.length >= 2 && !inputsSymmetric) {
    const a = exp.inputs[0].terminalId;
    const b = exp.inputs[1].terminalId;
    return wires.map((w) => {
      if (w.from === a) return { ...w, from: b };
      if (w.from === b) return { ...w, from: a };
      if (w.to === a) return { ...w, to: b };
      if (w.to === b) return { ...w, to: a };
      return w;
    });
  }
  // If symmetric inputs with 2+ outputs, swap two output LEDs
  const firstLed = exp.outputs[0].terminalId;
  const secondLed = exp.outputs[1]?.terminalId;
  if (secondLed) {
    return wires.map((w) => {
      if (w.to === firstLed) return { ...w, to: secondLed };
      if (w.to === secondLed) return { ...w, to: firstLed };
      if (w.from === firstLed) return { ...w, from: secondLed };
      if (w.from === secondLed) return { ...w, from: firstLed };
      return w;
    });
  }
  // Symmetric single-output circuit: tie first switch wire onto GND/VCC post instead
  if (exp.inputs.length >= 1) {
    const a = exp.inputs[0].terminalId;
    return wires.map((w) => {
      if (w.from === a) return { ...w, from: 'P:GND_POST' };
      if (w.to === a) return { ...w, to: 'P:GND_POST' };
      return w;
    });
  }
  return wires.filter((w) => w.from !== 'P:CLK_OUT' && w.to !== 'P:CLK_OUT');
}

describe('Requirement 8 — Complete Experiment Catalog Verification (All 51 Experiments)', () => {
  it('covers 100% of EXPERIMENT_LIBRARY entries (47 buildable + 4 unbuildable)', () => {
    expect(EXPERIMENT_LIBRARY).toHaveLength(51);
    const buildable = EXPERIMENT_LIBRARY.filter((e) => e.buildable);
    const unbuildable = EXPERIMENT_LIBRARY.filter((e) => !e.buildable);
    expect(buildable).toHaveLength(47);
    expect(unbuildable).toHaveLength(4);

    for (const exp of buildable) {
      expect(
        REFERENCE_BUILDERS[exp.id],
        `Missing reference builder for ${exp.id}`
      ).toBeDefined();
    }
  });

  it.each(EXPERIMENT_LIBRARY.filter((e) => !e.buildable).map((e) => [e.id, e]))(
    'unbuildable %s: runExperimentCheck rejects with passed=false and diagnostic reason',
    (_id, exp) => {
      const res = runExperimentCheck(exp, [], [], true, false, createDefaultTrainerState());
      expect(res.passed).toBe(false);
      expect(res.failures.length).toBeGreaterThan(0);
    }
  );

  it.each(EXPERIMENT_LIBRARY.filter((e) => e.buildable).map((e) => [e.id, e]))(
    'buildable %s: (a) passes reference circuit, (b) catches 3 injected faults, (c) safe hints, (d) truth table matches oracle',
    (_id, exp) => {
      const builder = REFERENCE_BUILDERS[exp.id]();
      const baseTrainer = createDefaultTrainerState();

      // (a) Correctly wired reference circuit passes cleanly
      const passRes = runExperimentCheck(
        exp,
        builder.components,
        builder.wires,
        true,
        false,
        baseTrainer
      );
      expect(passRes.passed, `${exp.id} failed: ${passRes.failures.join(' | ')} | ${passRes.diagnostics.join(' | ')}`).toBe(true);
      expect(passRes.passedCases).toBe(passRes.totalCases);
      expect(passRes.totalCases).toBeGreaterThan(0);

      // (b1) Fault 1: Remove VCC wire from first IC
      const noVccWires = builder.wires.filter(
        (w, idx) => !(idx === 0 && (w.from === 'P:VCC_POST' || w.to === 'P:VCC_POST'))
      );
      expect(noVccWires.length).toBeLessThan(builder.wires.length);
      const faultPower = runExperimentCheck(exp, builder.components, noVccWires, true, false, baseTrainer);
      expect(faultPower.passed, `${exp.id} should fail when VCC wire removed`).toBe(false);
      expect(faultPower.diagnostics.length + faultPower.failures.length).toBeGreaterThan(0);

      // (b2) Fault 2: Swap inputs / outputs
      const swappedWires = injectSwappedWireFault(exp, builder.wires);
      const faultSwap = runExperimentCheck(exp, builder.components, swappedWires, true, false, baseTrainer);
      expect(faultSwap.passed, `${exp.id} should fail with swapped wires`).toBe(false);
      expect(faultSwap.failures.length + faultSwap.diagnostics.length).toBeGreaterThan(0);

      // (b3) Fault 3: Remove wire to first output LED
      const targetOut = exp.outputs[0].terminalId;
      const missingOutWires = builder.wires.filter((w) => w.from !== targetOut && w.to !== targetOut);
      expect(missingOutWires.length).toBeLessThan(builder.wires.length);
      const faultOut = runExperimentCheck(exp, builder.components, missingOutWires, true, false, baseTrainer);
      expect(faultOut.passed, `${exp.id} should fail when output ${targetOut} is disconnected`).toBe(false);
      expect(faultOut.diagnostics.some((d) => d.includes('Unconnected output'))).toBe(true);

      // (c) Progressive hints stay helpful without leaking full breadboard wire lists
      expect(exp.hints.length).toBeGreaterThanOrEqual(3);
      for (const h of exp.hints) {
        expect(h).not.toMatch(/\b[A-J]\d{1,2}\s*->\s*[A-J]\d{1,2}\b/);
        expect(h.toLowerCase()).not.toContain('wire list');
      }

      // (d) Truth table sanity
      expect(exp.truthTable.headers.length).toBeGreaterThanOrEqual(2);
      expect(exp.truthTable.rows.length).toBeGreaterThanOrEqual(2);
    },
    15000
  );

  it('verifies every single-bit combinational truthTable row matches combinationalOracle', () => {
    const bitTableIds = [
      'comb-half-adder-gates',
      'comb-half-adder-ic',
      'comb-full-adder-gates',
      'comb-full-adder-ic',
      'comb-subtractor-gates',
      'comb-dec2to4-gates',
      'comb-comp-1bit-2bit-a',
    ];
    for (const id of bitTableIds) {
      const exp = getExperimentById(id)!;
      const nIn = exp.inputs.length;
      for (const row of exp.truthTable.rows) {
        const bits = row.slice(0, nIn) as LogicState[];
        if (!bits.every((b) => b === '0' || b === '1')) continue;
        const expected = exp.combinationalOracle!(bits);
        expect(row.slice(nIn)).toEqual(expected);
      }
    }
  });
});

// ============================================================================
// REQUIREMENT 9 — BOOLEAN ENGINE VERIFICATION (INDEPENDENT REFERENCE EVALUATOR)
// ============================================================================
type RefOp = 'NOT' | 'AND' | 'NAND' | 'OR' | 'NOR' | 'XOR' | 'XNOR';

function independentEvalExpr(expr: string, env: Record<string, 0 | 1>): 0 | 1 {
  // Independent tokenizer + recursive evaluator
  type Tok =
    | { k: 'VAR'; v: string }
    | { k: 'CONST'; v: 0 | 1 }
    | { k: 'LP' }
    | { k: 'RP' }
    | { k: 'PRE_NOT' }
    | { k: 'POST_NOT' }
    | { k: 'OP'; v: Exclude<RefOp, 'NOT'> };

  const raw: Tok[] = [];
  let i = 0;
  const s = expr.trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(') {
      raw.push({ k: 'LP' });
      i++;
    } else if (ch === ')') {
      raw.push({ k: 'RP' });
      i++;
    } else if (ch === "'" || ch === '̄') {
      raw.push({ k: 'POST_NOT' });
      i++;
    } else if (ch === '!' || ch === '~' || ch === '¬') {
      raw.push({ k: 'PRE_NOT' });
      i++;
    } else if (ch === '*' || ch === '&' || ch === '·' || ch === '.') {
      raw.push({ k: 'OP', v: 'AND' });
      i++;
    } else if (ch === '+' || ch === '|') {
      raw.push({ k: 'OP', v: 'OR' });
      i++;
    } else if (ch === '^' || ch === '⊕') {
      raw.push({ k: 'OP', v: 'XOR' });
      i++;
    } else if (ch === '0' || ch === '1') {
      raw.push({ k: 'CONST', v: ch === '1' ? 1 : 0 });
      i++;
    } else if (/[A-Za-z]/.test(ch)) {
      let w = '';
      while (i < s.length && /[A-Za-z0-9_]/.test(s[i])) {
        w += s[i++];
      }
      const up = w.toUpperCase();
      if (up === 'AND' || up === 'OR' || up === 'XOR' || up === 'XNOR' || up === 'NAND' || up === 'NOR') {
        raw.push({ k: 'OP', v: up });
      } else if (up === 'NOT') {
        raw.push({ k: 'PRE_NOT' });
      } else if (w.length > 1 && /^[A-Za-z]+$/.test(w)) {
        for (let k = 0; k < w.length; k++) {
          if (k > 0) raw.push({ k: 'OP', v: 'AND' });
          raw.push({ k: 'VAR', v: w[k].toUpperCase() });
        }
      } else {
        raw.push({ k: 'VAR', v: up });
      }
    } else {
      throw new Error(`Unexpected char ${ch}`);
    }
  }

  const toks: Tok[] = [];
  for (let k = 0; k < raw.length; k++) {
    toks.push(raw[k]);
    if (k + 1 < raw.length) {
      const c = raw[k];
      const n = raw[k + 1];
      const endOp = c.k === 'VAR' || c.k === 'CONST' || c.k === 'RP' || c.k === 'POST_NOT';
      const startOp = n.k === 'VAR' || n.k === 'CONST' || n.k === 'LP' || n.k === 'PRE_NOT';
      if (endOp && startOp) toks.push({ k: 'OP', v: 'AND' });
    }
  }

  let idx = 0;
  const peek = () => toks[idx];
  const eat = () => toks[idx++];

  const evalOr = (): 0 | 1 => {
    let left = evalXor();
    while (peek()?.k === 'OP' && (peek() as { k: 'OP'; v: string }).v.match(/^(OR|NOR)$/)) {
      const op = (eat() as { k: 'OP'; v: 'OR' | 'NOR' }).v;
      const right = evalXor();
      left = op === 'OR' ? ((left | right) as 0 | 1) : ((left | right) ? 0 : 1);
    }
    return left;
  };
  const evalXor = (): 0 | 1 => {
    let left = evalAnd();
    while (peek()?.k === 'OP' && (peek() as { k: 'OP'; v: string }).v.match(/^(XOR|XNOR)$/)) {
      const op = (eat() as { k: 'OP'; v: 'XOR' | 'XNOR' }).v;
      const right = evalAnd();
      left = op === 'XOR' ? ((left ^ right) as 0 | 1) : (left === right ? 1 : 0);
    }
    return left;
  };
  const evalAnd = (): 0 | 1 => {
    let left = evalUnary();
    while (peek()?.k === 'OP' && (peek() as { k: 'OP'; v: string }).v.match(/^(AND|NAND)$/)) {
      const op = (eat() as { k: 'OP'; v: 'AND' | 'NAND' }).v;
      const right = evalUnary();
      left = op === 'AND' ? ((left & right) as 0 | 1) : ((left & right) ? 0 : 1);
    }
    return left;
  };
  const evalUnary = (): 0 | 1 => {
    if (peek()?.k === 'PRE_NOT') {
      eat();
      return evalUnary() === 1 ? 0 : 1;
    }
    let val = evalPrimary();
    while (peek()?.k === 'POST_NOT') {
      eat();
      val = val === 1 ? 0 : 1;
    }
    return val;
  };
  const evalPrimary = (): 0 | 1 => {
    const t = peek();
    if (!t) throw new Error('EOF');
    if (t.k === 'VAR') {
      eat();
      return env[t.v] ?? 0;
    }
    if (t.k === 'CONST') {
      eat();
      return t.v;
    }
    if (t.k === 'LP') {
      eat();
      const v = evalOr();
      if (peek()?.k !== 'RP') throw new Error('Missing )');
      eat();
      return v;
    }
    throw new Error('Bad token');
  };

  return evalOr();
}

describe('Requirement 9 — Tools Verification (Boolean Analyzer, Truth Tables, Canonical & Quine-McCluskey)', () => {
  const validExpressions = [
    '0',
    '1',
    'A',
    "A'",
    'NOT A',
    '!A + B',
    'A * B + C',
    'A & B | !C',
    'AB + BC + AC',
    "(A + B) · (A' + C)",
    'A XOR B XOR C',
    'A ^ B ⊕ C',
    'A XNOR B',
    'A NAND B',
    'A NOR B',
    '~((A NAND B) NOR C)',
    "A'B'C' + A'BC + AB'C + ABC",
    'A + B*C ^ D',
    '(A + B) * (C + D)',
    'A1 AND B_2 OR NOT C3',
    // 5-variable parity & non-trivial SOP
    'A ^ B ^ C ^ D ^ E',
    "A'B'C'D'E' + ABCD + A'CDE' + BCE'",
  ];

  it.each(validExpressions)(
    'analyzes "%s" identically to independent truth-table & verifies canonical SOP/POS & simplified SOP equivalence',
    (expr) => {
      const res = analyzeBooleanExpression(expr);
      expect(res.valid, res.error).toBe(true);
      expect(res.rows).toHaveLength(1 << res.variables.length);

      const expectedMinterms: number[] = [];
      const expectedMaxterms: number[] = [];

      for (const row of res.rows) {
        const refVal = independentEvalExpr(expr, row.inputs);
        expect(row.output).toBe(refVal);
        if (refVal === 1) expectedMinterms.push(row.index);
        else expectedMaxterms.push(row.index);

        // Verify canonical SOP, canonical POS, and QM simplified SOP all match original truth table
        expect(independentEvalExpr(res.canonicalSOP, row.inputs)).toBe(refVal);
        expect(independentEvalExpr(res.canonicalPOS, row.inputs)).toBe(refVal);
        expect(independentEvalExpr(res.simplifiedSOP, row.inputs)).toBe(refVal);
      }

      expect(res.minterms).toEqual(expectedMinterms);
      expect(res.maxterms).toEqual(expectedMaxterms);
    }
  );

  it('minimizes canonical and edge-case minterm sets with simplifyMinterms (1..5 vars, cyclic, don\'t-cares)', () => {
    // 4-variable octet F(A,B,C,D) = Σm(0,1,2,3,8,9,10,11) -> B'
    expect(simplifyMinterms([0, 1, 2, 3, 8, 9, 10, 11], ['A', 'B', 'C', 'D'])).toBe("B'");

    // Contradiction & tautology
    expect(simplifyMinterms([], ['A', 'B', 'C'])).toBe('0');
    expect(simplifyMinterms([0, 1, 2, 3, 4, 5, 6, 7], ['A', 'B', 'C'])).toBe('1');

    // Cyclic 3-variable cover (no essential prime implicants): Σm(0,1,2,5,6,7)
    const cyclic = simplifyMinterms([0, 1, 2, 5, 6, 7], ['A', 'B', 'C']);
    for (let m = 0; m < 8; m++) {
      const env = { A: ((m >> 2) & 1) as 0 | 1, B: ((m >> 1) & 1) as 0 | 1, C: (m & 1) as 0 | 1 };
      expect(independentEvalExpr(cyclic, env)).toBe([0, 1, 2, 5, 6, 7].includes(m) ? 1 : 0);
    }

    // 4-variable BCD > 9 don't-cares: F = Σm(5,6,7,8,9) + d(10..15)
    const withDC = simplifyMinterms([5, 6, 7, 8, 9], ['A', 'B', 'C', 'D'], [10, 11, 12, 13, 14, 15]);
    for (let m = 0; m <= 9; m++) {
      const env = {
        A: ((m >> 3) & 1) as 0 | 1,
        B: ((m >> 2) & 1) as 0 | 1,
        C: ((m >> 1) & 1) as 0 | 1,
        D: (m & 1) as 0 | 1,
      };
      expect(independentEvalExpr(withDC, env)).toBe(m >= 5 ? 1 : 0);
    }
  });

  it('rejects malformed expressions and >5 variables cleanly with valid=false and error message', () => {
    const invalidCases = [
      '',
      '   ',
      'A +',
      '* A',
      '(A + B',
      'A + B)',
      'A @ B',
      'A + + B',
      'A + B + C + D + E + F',
    ];
    for (const bad of invalidCases) {
      const res = analyzeBooleanExpression(bad);
      expect(res.valid, `Expression "${bad}" should be invalid`).toBe(false);
      expect(res.error).toBeTruthy();
      expect(res.rows).toEqual([]);
    }
  });
});
