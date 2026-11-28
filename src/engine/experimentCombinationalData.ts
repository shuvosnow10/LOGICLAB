import { LogicState } from '../types/electronics';
import { GateDiagramSpec, LabExperiment } from './experimentTypes';

function makeSimpleBoxDiagram(
  title: string,
  gates: GateDiagramSpec['gates'],
  connections: GateDiagramSpec['connections'],
  caption: string,
  width = 320,
  height = 150
): GateDiagramSpec {
  return { title, width, height, gates, connections, caption };
}

export const COMBINATIONAL_EXPERIMENTS: LabExperiment[] = [
  // =========================================================================
  // 1. HALF ADDER (A: Basic Gates, B: Dedicated IC)
  // =========================================================================
  {
    id: 'comb-half-adder-gates',
    groupId: 'half-adder',
    groupTitle: '1-Bit Half Adder',
    variant: 'gates',
    variantLabel: 'A: Basic Gates (7486 + 7408)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7486', '7408'],
    objective:
      'Construct a 1-bit Half Adder that adds bits A and B to produce Sum (S) and Carry (C) using XOR and AND gates.',
    equations: ['Sum = A ⊕ B', 'Carry = A · B'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A', description: 'Addend bit A (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'B', description: 'Addend bit B (Switch S1)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Sum', description: 'Sum output S (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'Carry', description: 'Carry output C (LED L1)' },
    ],
    truthTable: {
      headers: ['A (S0)', 'B (S1)', 'Sum (L0)', 'Carry (L1)'],
      rows: [
        ['0', '0', '0', '0'],
        ['0', '1', '1', '0'],
        ['1', '0', '1', '0'],
        ['1', '1', '0', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      'Half Adder (XOR + AND)',
      [
        { id: 'xor1', kind: 'XOR', label: '74LS86', x: 130, y: 40, inputs: ['A', 'B'], outputs: ['Sum'] },
        { id: 'and1', kind: 'AND', label: '74LS08', x: 130, y: 105, inputs: ['A', 'B'], outputs: ['Carry'] },
      ],
      [
        { from: 'S0 (A)', to: 'xor1, and1' },
        { from: 'S1 (B)', to: 'xor1, and1' },
        { from: 'xor1', to: 'L0 (Sum)' },
        { from: 'and1', to: 'L1 (Carry)' },
      ],
      'Sum uses one 74LS86 XOR gate; Carry uses one 74LS08 AND gate sharing inputs A and B.'
    ),
    combinationalOracle: ([a, b]) => [a !== b ? '1' : '0', a === '1' && b === '1' ? '1' : '0'],
    hints: [
      'A Half Adder splits addition into two parallel operations on the same input pair: exclusive-OR for Sum and AND for Carry.',
      'Power both 74LS86 and 74LS08 (Pin 14 to +5V, Pin 7 to GND), then fan S0 and S1 into both Gate 1 inputs.',
      'Check that L0 reads Pin 3 of 74LS86 (Sum) and L1 reads Pin 3 of 74LS08 (Carry). Unused inputs do not drive L0/L1.',
    ],
    maxScore: 100,
  },
  {
    id: 'comb-half-adder-ic',
    groupId: 'half-adder',
    groupTitle: '1-Bit Half Adder',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS83A)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7483'],
    objective:
      'Use a dedicated 74LS83A 4-bit binary adder IC as a 1-bit Half Adder by tying Carry-In C0 and upper operand bits to GND.',
    equations: ['Σ1 = A1 ⊕ B1 (with C0 = 0)', 'Σ2 = A1 · B1 (with A2 = B2 = 0)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A1', description: 'Bit A1 (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'B1', description: 'Bit B1 (Switch S1)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Sum', description: 'Σ1 output (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'Carry', description: 'Σ2 carry stage output (LED L1)' },
    ],
    constantTies: [
      'Tie C0 (Pin 13) to GND (0V)',
      'Tie A2, B2, A3, B3, A4, B4 (Pins 8, 7, 3, 4, 1, 16) to GND (0V)',
      'Note 74LS83A non-standard power: Pin 5 = VCC (+5V), Pin 12 = GND (0V)!',
    ],
    truthTable: {
      headers: ['A1 (S0)', 'B1 (S1)', 'Σ1 Sum (L0)', 'Σ2 Carry (L1)'],
      rows: [
        ['0', '0', '0', '0'],
        ['0', '1', '1', '0'],
        ['1', '0', '1', '0'],
        ['1', '1', '0', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS83A Single-Stage Half Adder',
      [
        {
          id: 'adder',
          kind: 'IC_BOX',
          label: '74LS83A',
          x: 155,
          y: 72,
          inputs: ['A1(S0)', 'B1(S1)', 'C0=0', 'A2..B4=0'],
          outputs: ['Σ1->L0', 'Σ2->L1'],
        },
      ],
      [
        { from: 'S0, S1', to: 'A1 (Pin 10), B1 (Pin 11)' },
        { from: 'GND', to: 'C0 (Pin 13), A2..B4' },
      ],
      'When C0=0 and A2=B2=0, bit 1 carry ripples directly into Σ2 (Pin 6), giving the Half Adder Carry!'
    ),
    combinationalOracle: ([a, b]) => [a !== b ? '1' : '0', a === '1' && b === '1' ? '1' : '0'],
    hints: [
      'A 4-bit adder reduces to a 1-bit Half Adder when Carry-In C0 and bits A2..B4 are tied LOW (0V).',
      'Watch out! 74LS83A uses non-standard power pins: Pin 5 is +5V VCC and Pin 12 is GND.',
      'Route A1 (Pin 10) from S0, B1 (Pin 11) from S1, C0 (Pin 13) & A2/B2 (Pins 8, 7) to GND, then read Σ1 (Pin 9 -> L0) and Σ2 (Pin 6 -> L1).',
    ],
    maxScore: 100,
  },

  // =========================================================================
  // 2. FULL ADDER (A: Basic Gates, B: Dedicated IC)
  // =========================================================================
  {
    id: 'comb-full-adder-gates',
    groupId: 'full-adder',
    groupTitle: '1-Bit Full Adder',
    variant: 'gates',
    variantLabel: 'A: Basic Gates (7486 + 7408 + 7432)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7486', '7408', '7432'],
    objective:
      'Implement a 1-bit Full Adder from two Half Adders and an OR gate to add A, B, and Carry-In (Cin).',
    equations: ['Sum = A ⊕ B ⊕ Cin', 'Cout = (A · B) + (Cin · (A ⊕ B))'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A', description: 'Bit A (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'B', description: 'Bit B (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'Cin', description: 'Carry-In Cin (Switch S2)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Sum', description: 'Sum output (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'Cout', description: 'Carry-Out output (LED L1)' },
    ],
    truthTable: {
      headers: ['A', 'B', 'Cin', 'Sum (L0)', 'Cout (L1)'],
      rows: [
        ['0', '0', '0', '0', '0'],
        ['0', '0', '1', '1', '0'],
        ['0', '1', '0', '1', '0'],
        ['0', '1', '1', '0', '1'],
        ['1', '0', '0', '1', '0'],
        ['1', '0', '1', '0', '1'],
        ['1', '1', '0', '0', '1'],
        ['1', '1', '1', '1', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      'Full Adder (2 XOR + 2 AND + 1 OR)',
      [
        { id: 'x1', kind: 'XOR', label: 'XOR1', x: 90, y: 35, inputs: ['A', 'B'], outputs: ['P'] },
        { id: 'x2', kind: 'XOR', label: 'XOR2', x: 220, y: 35, inputs: ['P', 'Cin'], outputs: ['Sum'] },
        { id: 'a1', kind: 'AND', label: 'AND1', x: 90, y: 105, inputs: ['A', 'B'], outputs: ['G'] },
        { id: 'a2', kind: 'AND', label: 'AND2', x: 170, y: 80, inputs: ['P', 'Cin'], outputs: ['C1'] },
        { id: 'o1', kind: 'OR', label: 'OR1', x: 255, y: 98, inputs: ['C1', 'G'], outputs: ['Cout'] },
      ],
      [
        { from: 'XOR1 (A⊕B)', to: 'XOR2 & AND2' },
        { from: 'AND1, AND2', to: 'OR1 -> Cout' },
      ],
      'Cascade two XOR gates in 74LS86 for Sum, combine two 74LS08 AND terms through 74LS32 OR for Cout.'
    ),
    combinationalOracle: ([a, b, c]) => {
      const s = (a === '1' ? 1 : 0) + (b === '1' ? 1 : 0) + (c === '1' ? 1 : 0);
      return [(s & 1) ? '1' : '0', s >= 2 ? '1' : '0'];
    },
    hints: [
      'A Full Adder is two cascaded Half Adders: first compute P = A ⊕ B and G = A · B, then combine P with Cin.',
      'Use two gates on 74LS86 (XOR1 for A⊕B, XOR2 for (A⊕B)⊕Cin -> L0), two gates on 74LS08, and one gate on 74LS32 for Cout -> L1.',
      'Verify that Cin (S2) connects to BOTH the second XOR gate and the second AND gate, and all three ICs share +5V and GND.',
    ],
    maxScore: 150,
  },
  {
    id: 'comb-full-adder-ic',
    groupId: 'full-adder',
    groupTitle: '1-Bit Full Adder',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS83A)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7483'],
    objective:
      'Use stage 1 of a 74LS83A 4-bit Full Adder (A1, B1, C0) to realize a complete 1-bit Full Adder.',
    equations: ['Σ1 = A1 ⊕ B1 ⊕ C0', 'Σ2 = Cout1 (when A2 = B2 = 0)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A1', description: 'Bit A1 (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'B1', description: 'Bit B1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'C0', description: 'Carry-In C0 (Switch S2)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Sum', description: 'Σ1 output (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'Cout', description: 'Σ2 carry stage output (LED L1)' },
    ],
    constantTies: [
      'Tie A2, B2, A3, B3, A4, B4 to GND (0V)',
      'Power 74LS83A: Pin 5 = +5V VCC, Pin 12 = GND',
    ],
    truthTable: {
      headers: ['A1', 'B1', 'C0', 'Σ1 (L0)', 'Σ2 (L1)'],
      rows: [
        ['0', '0', '0', '0', '0'],
        ['0', '0', '1', '1', '0'],
        ['0', '1', '0', '1', '0'],
        ['0', '1', '1', '0', '1'],
        ['1', '0', '0', '1', '0'],
        ['1', '0', '1', '0', '1'],
        ['1', '1', '0', '0', '1'],
        ['1', '1', '1', '1', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS83A Single-Stage Full Adder',
      [
        {
          id: 'adder',
          kind: 'IC_BOX',
          label: '74LS83A',
          x: 155,
          y: 72,
          inputs: ['A1(S0)', 'B1(S1)', 'C0(S2)'],
          outputs: ['Σ1->L0', 'Σ2->L1'],
        },
      ],
      [{ from: 'S0, S1, S2', to: 'A1, B1, C0' }],
      'Stage 1 adds A1 + B1 + C0; with A2=B2=0, the internal carry ripples straight out on Σ2 (Pin 6).'
    ),
    combinationalOracle: ([a, b, c]) => {
      const s = (a === '1' ? 1 : 0) + (b === '1' ? 1 : 0) + (c === '1' ? 1 : 0);
      return [(s & 1) ? '1' : '0', s >= 2 ? '1' : '0'];
    },
    hints: [
      'Feed S2 into C0 (Pin 13) of the 74LS83A while keeping higher bit inputs A2, B2 grounded.',
      'Remember non-standard power on 74LS83A: Pin 5 (+5V) and Pin 12 (GND).',
      'Check A1=Pin 10 (S0), B1=Pin 11 (S1), C0=Pin 13 (S2), A2=Pin 8 (GND), B2=Pin 7 (GND), Σ1=Pin 9 (L0), Σ2=Pin 6 (L1).',
    ],
    maxScore: 100,
  },

  // =========================================================================
  // 3. HALF & FULL SUBTRACTOR (A: Basic Gates, B: 4-Bit 7483 + 7404)
  // =========================================================================
  {
    id: 'comb-subtractor-gates',
    groupId: 'subtractor',
    groupTitle: 'Subtractor (Full & 4-Bit Two’s Complement)',
    variant: 'gates',
    variantLabel: 'A: Basic Gates Full Subtractor (7486+7404+7408+7432)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7486', '7404', '7408', '7432'],
    objective:
      'Build a 1-bit Full Subtractor computing Difference D = A − B − Bin and Borrow-Out Bout.',
    equations: [
      'Diff = A ⊕ B ⊕ Bin',
      "Bout = (A' · B) + (Bin · (A ⊕ B)')",
    ],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A', description: 'Minuend A (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'B', description: 'Subtrahend B (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'Bin', description: 'Borrow-In Bin (Switch S2)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Diff', description: 'Difference D (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'Bout', description: 'Borrow-Out Bout (LED L1)' },
    ],
    truthTable: {
      headers: ['A', 'B', 'Bin', 'Diff (L0)', 'Bout (L1)'],
      rows: [
        ['0', '0', '0', '0', '0'],
        ['0', '0', '1', '1', '1'],
        ['0', '1', '0', '1', '1'],
        ['0', '1', '1', '0', '1'],
        ['1', '0', '0', '1', '0'],
        ['1', '0', '1', '0', '0'],
        ['1', '1', '0', '0', '0'],
        ['1', '1', '1', '1', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '1-Bit Full Subtractor',
      [
        { id: 'x1', kind: 'XOR', label: 'XOR1', x: 85, y: 35, inputs: ['A', 'B'], outputs: ['P'] },
        { id: 'x2', kind: 'XOR', label: 'XOR2', x: 225, y: 35, inputs: ['P', 'Bin'], outputs: ['Diff'] },
        { id: 'n1', kind: 'NOT', label: 'NOT1', x: 85, y: 95, inputs: ['A'], outputs: ["A'"] },
        { id: 'a1', kind: 'AND', label: 'AND1', x: 155, y: 112, inputs: ["A'", 'B'], outputs: ['B1'] },
        { id: 'o1', kind: 'OR', label: 'OR1', x: 260, y: 105, inputs: ['B1', 'B2'], outputs: ['Bout'] },
      ],
      [
        { from: '74LS04', to: "Inverts A and (A⊕B)" },
        { from: '74LS08 + 74LS32', to: 'Bout -> L1' },
      ],
      'Identical to a Full Adder except the minuend terms feeding the two AND gates are inverted via 74LS04.'
    ),
    combinationalOracle: ([a, b, bin]) => {
      const av = a === '1' ? 1 : 0;
      const bv = b === '1' ? 1 : 0;
      const biv = bin === '1' ? 1 : 0;
      const diff = av - bv - biv;
      return [((diff & 1) !== 0) ? '1' : '0', diff < 0 ? '1' : '0'];
    },
    hints: [
      'Difference D = A ⊕ B ⊕ Bin matches Full Adder Sum; only Borrow-Out uses inverted inputs A\' and (A⊕B)\'.',
      'Use two 74LS04 inverters: invert A before AND1 (A\'·B), and invert (A⊕B) before AND2 ((A⊕B)\'·Bin).',
      'OR the outputs of AND1 and AND2 with 74LS32 to drive LED L1 (Bout).',
    ],
    maxScore: 180,
  },
  {
    id: 'comb-subtractor-ic',
    groupId: 'subtractor',
    groupTitle: 'Subtractor (Full & 4-Bit Two’s Complement)',
    variant: 'ic',
    variantLabel: 'B: Dedicated 4-Bit Subtractor (7483 + 7404)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7483', '7404'],
    objective:
      'Perform 4-bit two’s-complement subtraction (A − B = A + B\' + 1) using a 74LS83A adder and 74LS04 hex inverter.',
    equations: [
      "S = A + (~B) + 1  (with C0 = +5V)",
      'C4 = 1 means A ≥ B (no borrow); C4 = 0 means A < B (borrow)',
    ],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A0', description: 'A LSB (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'A1', description: 'A bit 1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'A2', description: 'A bit 2 (Switch S2)' },
      { terminalId: 'P:SW_3', symbol: 'A3', description: 'A MSB (Switch S3)' },
      { terminalId: 'P:SW_4', symbol: 'B0', description: 'B LSB (Switch S4)' },
      { terminalId: 'P:SW_5', symbol: 'B1', description: 'B bit 1 (Switch S5)' },
      { terminalId: 'P:SW_6', symbol: 'B2', description: 'B bit 2 (Switch S6)' },
      { terminalId: 'P:SW_7', symbol: 'B3', description: 'B MSB (Switch S7)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'D0', description: 'Result bit 0 (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'D1', description: 'Result bit 1 (LED L1)' },
      { terminalId: 'P:LED_2', symbol: 'D2', description: 'Result bit 2 (LED L2)' },
      { terminalId: 'P:LED_3', symbol: 'D3', description: 'Result bit 3 (LED L3)' },
      { terminalId: 'P:LED_4', symbol: 'C4', description: 'Carry-out / ~Borrow (LED L4)' },
    ],
    constantTies: ['Tie C0 (Pin 13 of 74LS83A) to +5V HIGH for the +1 in two’s complement'],
    truthTable: {
      headers: ['A (S3..S0)', 'B (S7..S4)', 'D (L3..L0)', 'C4 (L4)'],
      rows: [
        ['0101 (5)', '0011 (3)', '0010 (2)', '1 (≥0)'],
        ['1001 (9)', '0100 (4)', '0101 (5)', '1 (≥0)'],
        ['0011 (3)', '0011 (3)', '0000 (0)', '1 (≥0)'],
        ['0010 (2)', '0101 (5)', '1101 (-3)', '0 (<0)'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '4-Bit Two’s Complement Subtractor',
      [
        { id: 'inv', kind: 'NOT', label: '74LS04 (×4)', x: 85, y: 95, inputs: ['B3..B0'], outputs: ["B3'..B0'"] },
        { id: 'add', kind: 'IC_BOX', label: '74LS83A', x: 220, y: 74, inputs: ['A3..A0', "B3'..B0'", 'C0=1'], outputs: ['D3..D0', 'C4'] },
      ],
      [
        { from: 'S4..S7', to: '74LS04 -> B1..B4' },
        { from: '+5V', to: 'C0 (Pin 13)' },
      ],
      'Inverting B with 74LS04 gives one’s complement; tying C0=+5V adds +1 to form two’s complement subtraction.'
    ),
    combinationalOracle: (bits) => {
      const valA =
        (bits[0] === '1' ? 1 : 0) +
        (bits[1] === '1' ? 2 : 0) +
        (bits[2] === '1' ? 4 : 0) +
        (bits[3] === '1' ? 8 : 0);
      const valB =
        (bits[4] === '1' ? 1 : 0) +
        (bits[5] === '1' ? 2 : 0) +
        (bits[6] === '1' ? 4 : 0) +
        (bits[7] === '1' ? 8 : 0);
      const total = valA + (15 - valB) + 1;
      const out: LogicState[] = [
        (total & 1) ? '1' : '0',
        (total & 2) ? '1' : '0',
        (total & 4) ? '1' : '0',
        (total & 8) ? '1' : '0',
        total >= 16 ? '1' : '0',
      ];
      return out;
    },
    hints: [
      'Two’s complement subtraction computes A + (~B) + 1 using a standard binary adder.',
      'Pass S4..S7 through four inverters on the 74LS04 before wiring them to B1..B4 on 74LS83A, and tie C0 (Pin 13) to +5V.',
      'Verify non-standard power on 74LS83A (Pin 5=+5V, Pin 12=GND) and connect outputs Σ1..Σ4, C4 to LEDs L0..L4.',
    ],
    maxScore: 220,
  },

  // =========================================================================
  // 4. 4-BIT RIPPLE-CARRY ADDER (A: Honest Unbuildable, B: Dedicated 74LS83A)
  // =========================================================================
  {
    id: 'comb-ripple-adder-gates',
    groupId: 'ripple-adder-4bit',
    groupTitle: '4-Bit Ripple-Carry Adder',
    variant: 'gates',
    variantLabel: 'A: Basic Gates (Unbuildable: 5 ICs / 20 Gates)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: false,
    unbuildableReason:
      'Building a 4-bit ripple-carry adder strictly from 74LS00/08/32/86 basic gates requires 4 Full Adders = 8 XOR + 8 AND + 4 OR gates (2×74LS86 + 2×74LS08 + 1×74LS32 = 5 DIP ICs and 50+ jumper wires), exceeding clean single-breadboard wiring density. Switch to Variant B (Dedicated 74LS83A IC) to build and verify it.',
    requiredICs: ['7486', '7408', '7432'],
    objective:
      'Compare basic-gate scaling against MSI integration: a 4-bit ripple adder needs 20 discrete logic gates cascaded over 4 carry stages.',
    equations: ['Si = Ai ⊕ Bi ⊕ Ci', 'Ci+1 = (Ai · Bi) + (Ci · (Ai ⊕ Bi))'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A0', description: 'Operand A bit 0' },
      { terminalId: 'P:SW_1', symbol: 'A1', description: 'Operand A bit 1' },
      { terminalId: 'P:SW_2', symbol: 'A2', description: 'Operand A bit 2' },
      { terminalId: 'P:SW_3', symbol: 'A3', description: 'Operand A bit 3' },
      { terminalId: 'P:SW_4', symbol: 'B0', description: 'Operand B bit 0' },
      { terminalId: 'P:SW_5', symbol: 'B1', description: 'Operand B bit 1' },
      { terminalId: 'P:SW_6', symbol: 'B2', description: 'Operand B bit 2' },
      { terminalId: 'P:SW_7', symbol: 'B3', description: 'Operand B bit 3' },
      { terminalId: 'P:SW_8', symbol: 'C0', description: 'Carry-In C0' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'S0', description: 'Sum bit 0' },
      { terminalId: 'P:LED_1', symbol: 'S1', description: 'Sum bit 1' },
      { terminalId: 'P:LED_2', symbol: 'S2', description: 'Sum bit 2' },
      { terminalId: 'P:LED_3', symbol: 'S3', description: 'Sum bit 3' },
      { terminalId: 'P:LED_4', symbol: 'C4', description: 'Carry-Out C4' },
    ],
    truthTable: {
      headers: ['A (3..0)', 'B (3..0)', 'C0', 'Sum (3..0)', 'C4'],
      rows: [
        ['0011 (3)', '0100 (4)', '0', '0111 (7)', '0'],
        ['1010 (10)', '0101 (5)', '1', '0000 (0)', '1'],
        ['1111 (15)', '0001 (1)', '0', '0000 (0)', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '4-Stage Discrete Ripple Carry Architecture',
      [
        { id: 'fa0', kind: 'IC_BOX', label: 'FA0', x: 55, y: 72, inputs: ['A0,B0,C0'], outputs: ['S0,C1'] },
        { id: 'fa1', kind: 'IC_BOX', label: 'FA1', x: 125, y: 72, inputs: ['A1,B1,C1'], outputs: ['S1,C2'] },
        { id: 'fa2', kind: 'IC_BOX', label: 'FA2', x: 195, y: 72, inputs: ['A2,B2,C2'], outputs: ['S2,C3'] },
        { id: 'fa3', kind: 'IC_BOX', label: 'FA3', x: 265, y: 72, inputs: ['A3,B3,C3'], outputs: ['S3,C4'] },
      ],
      [{ from: 'C1 -> C2 -> C3', to: '8 XOR + 8 AND + 4 OR' }],
      'Five 14-pin ICs are needed to realize 4 Full Adders discretely — illustrating why MSI 74LS83A exists.'
    ),
    hints: [
      'Each Full Adder consumes 2 XOR + 2 AND + 1 OR gates, so 4 bits require 20 discrete gates (5 DIP packages).',
      'Use Variant B (74LS83A) on the single breadboard to test all 512 input combinations cleanly.',
      'In digital design, MSI adders replace 20 gates and eliminate long inter-IC ripple wire capacitance.',
    ],
    maxScore: 0,
  },
  {
    id: 'comb-ripple-adder-ic',
    groupId: 'ripple-adder-4bit',
    groupTitle: '4-Bit Ripple-Carry Adder',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS83A)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7483'],
    objective:
      'Wire and verify a complete 4-bit binary full adder using a single 74LS83A MSI package across switches S0–S8 and LEDs L0–L4.',
    equations: ['{C4, Σ4, Σ3, Σ2, Σ1} = A[3:0] + B[3:0] + C0'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A1', description: 'A bit 0 (Switch S0 -> Pin 10)' },
      { terminalId: 'P:SW_1', symbol: 'A2', description: 'A bit 1 (Switch S1 -> Pin 8)' },
      { terminalId: 'P:SW_2', symbol: 'A3', description: 'A bit 2 (Switch S2 -> Pin 3)' },
      { terminalId: 'P:SW_3', symbol: 'A4', description: 'A bit 3 (Switch S3 -> Pin 1)' },
      { terminalId: 'P:SW_4', symbol: 'B1', description: 'B bit 0 (Switch S4 -> Pin 11)' },
      { terminalId: 'P:SW_5', symbol: 'B2', description: 'B bit 1 (Switch S5 -> Pin 7)' },
      { terminalId: 'P:SW_6', symbol: 'B3', description: 'B bit 2 (Switch S6 -> Pin 4)' },
      { terminalId: 'P:SW_7', symbol: 'B4', description: 'B bit 3 (Switch S7 -> Pin 16)' },
      { terminalId: 'P:SW_8', symbol: 'C0', description: 'Carry-In C0 (Switch S8 -> Pin 13)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Σ1', description: 'Sum bit 0 (Pin 9 -> L0)' },
      { terminalId: 'P:LED_1', symbol: 'Σ2', description: 'Sum bit 1 (Pin 6 -> L1)' },
      { terminalId: 'P:LED_2', symbol: 'Σ3', description: 'Sum bit 2 (Pin 2 -> L2)' },
      { terminalId: 'P:LED_3', symbol: 'Σ4', description: 'Sum bit 3 (Pin 15 -> L3)' },
      { terminalId: 'P:LED_4', symbol: 'C4', description: 'Carry-Out (Pin 14 -> L4)' },
    ],
    constantTies: ['Non-standard VCC/GND: Pin 5 = +5V VCC, Pin 12 = GND!'],
    truthTable: {
      headers: ['A (S3..S0)', 'B (S7..S4)', 'C0 (S8)', 'Σ (L3..L0)', 'C4 (L4)'],
      rows: [
        ['0000 (0)', '0000 (0)', '0', '0000 (0)', '0'],
        ['0101 (5)', '0011 (3)', '0', '1000 (8)', '0'],
        ['1111 (15)', '0001 (1)', '0', '0000 (0)', '1'],
        ['1111 (15)', '1111 (15)', '1', '1111 (15)', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS83A 4-Bit Fast-Carry Binary Adder',
      [
        {
          id: 'u83',
          kind: 'IC_BOX',
          label: '74LS83A',
          x: 155,
          y: 72,
          inputs: ['A4..A1 (S3..S0)', 'B4..B1 (S7..S4)', 'C0 (S8)'],
          outputs: ['Σ4..Σ1 (L3..L0)', 'C4 (L4)'],
        },
      ],
      [{ from: '16-pin DIP', to: 'Pin 5=+5V, Pin 12=GND' }],
      'Single 16-pin DIP replaces 20 discrete gates. CHECK tests all 512 combinations (16 × 16 × 2).'
    ),
    combinationalOracle: (bits) => {
      const a =
        (bits[0] === '1' ? 1 : 0) +
        (bits[1] === '1' ? 2 : 0) +
        (bits[2] === '1' ? 4 : 0) +
        (bits[3] === '1' ? 8 : 0);
      const b =
        (bits[4] === '1' ? 1 : 0) +
        (bits[5] === '1' ? 2 : 0) +
        (bits[6] === '1' ? 4 : 0) +
        (bits[7] === '1' ? 8 : 0);
      const c0 = bits[8] === '1' ? 1 : 0;
      const sum = a + b + c0;
      return [
        (sum & 1) ? '1' : '0',
        (sum & 2) ? '1' : '0',
        (sum & 4) ? '1' : '0',
        (sum & 8) ? '1' : '0',
        sum >= 16 ? '1' : '0',
      ];
    },
    hints: [
      '74LS83A has non-standard power corners: connect Pin 5 to +5V and Pin 12 to GND before wiring data pins.',
      'Group A inputs on S0..S3 (Pins 10, 8, 3, 1), Group B on S4..S7 (Pins 11, 7, 4, 16), and Carry-In C0 on S8 (Pin 13).',
      'Sum bits Σ1..Σ4 are Pins 9, 6, 2, 15 (wire to L0..L3) and Carry-Out C4 is Pin 14 (wire to L4).',
    ],
    maxScore: 250,
  },

  // =========================================================================
  // 5. MULTIPLEXERS (2-to-1, 4-to-1, 8-to-1)
  // =========================================================================
  {
    id: 'comb-mux2-gates',
    groupId: 'mux-2to1',
    groupTitle: '2-to-1 Multiplexer',
    variant: 'gates',
    variantLabel: 'A: Basic Gates (7404 + 7408 + 7432)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7404', '7408', '7432'],
    objective:
      'Build a 2-to-1 data selector that routes D0 (when SEL=0) or D1 (when SEL=1) to output Y.',
    equations: ["Y = (D0 · SEL') + (D1 · SEL)"],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'D0', description: 'Data input 0 (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'D1', description: 'Data input 1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'SEL', description: 'Select line SEL (Switch S2)' },
    ],
    outputs: [{ terminalId: 'P:LED_0', symbol: 'Y', description: 'Selected output Y (LED L0)' }],
    truthTable: {
      headers: ['SEL (S2)', 'D0 (S0)', 'D1 (S1)', 'Y (L0)'],
      rows: [
        ['0', '0', 'X', '0'],
        ['0', '1', 'X', '1'],
        ['1', 'X', '0', '0'],
        ['1', 'X', '1', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '2-to-1 MUX (Sum-of-Products)',
      [
        { id: 'n1', kind: 'NOT', label: '74LS04', x: 75, y: 40, inputs: ['SEL'], outputs: ["SEL'"] },
        { id: 'a1', kind: 'AND', label: 'AND1', x: 155, y: 42, inputs: ['D0', "SEL'"], outputs: ['M0'] },
        { id: 'a2', kind: 'AND', label: 'AND2', x: 155, y: 102, inputs: ['D1', 'SEL'], outputs: ['M1'] },
        { id: 'o1', kind: 'OR', label: '74LS32', x: 250, y: 72, inputs: ['M0', 'M1'], outputs: ['Y'] },
      ],
      [
        { from: "SEL'", to: 'AND1' },
        { from: 'SEL', to: 'AND2' },
        { from: 'M0, M1', to: 'OR -> L0' },
      ],
      'Classic 2-level SOP multiplexer: inverter creates SEL\', two AND gates mask D0/D1, and OR combines them.'
    ),
    combinationalOracle: ([d0, d1, sel]) => [sel === '0' ? d0 : d1],
    hints: [
      'A 2:1 MUX implements Y = (D0 · SEL\') + (D1 · SEL) using 1 NOT, 2 AND, and 1 OR gate.',
      'Invert S2 (SEL) via 74LS04 so Gate 1 of 74LS08 sees (D0, SEL\') and Gate 2 sees (D1, SEL).',
      'Combine Pins 3 and 6 of 74LS08 through 74LS32 Gate 1 (Pins 1, 2 -> Pin 3) to LED L0.',
    ],
    maxScore: 120,
  },
  {
    id: 'comb-mux2-ic',
    groupId: 'mux-2to1',
    groupTitle: '2-to-1 Multiplexer',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS157)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['74157'],
    objective:
      'Use Channel 1 of a 74LS157 Quad 2-to-1 Multiplexer with active-LOW Strobe (/G) grounded.',
    equations: ["1Y = (/G)' · ((1A · SELECT') + (1B · SELECT))"],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '1A', description: 'Channel 1A (S0 -> Pin 2)' },
      { terminalId: 'P:SW_1', symbol: '1B', description: 'Channel 1B (S1 -> Pin 3)' },
      { terminalId: 'P:SW_2', symbol: 'SEL', description: 'SELECT A/B (S2 -> Pin 1)' },
    ],
    outputs: [{ terminalId: 'P:LED_0', symbol: '1Y', description: 'Output 1Y (Pin 4 -> L0)' }],
    constantTies: ['Tie /G Strobe (Pin 15) to GND (0V) to enable the multiplexer'],
    truthTable: {
      headers: ['/G (Pin 15)', 'SEL (S2)', '1A (S0)', '1B (S1)', '1Y (L0)'],
      rows: [
        ['0', '0', '0/1', 'X', '1A'],
        ['0', '1', 'X', '0/1', '1B'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS157 Quad 2-to-1 Multiplexer',
      [
        {
          id: 'm157',
          kind: 'IC_BOX',
          label: '74LS157',
          x: 155,
          y: 72,
          inputs: ['1A (Pin 2)', '1B (Pin 3)', 'SEL (Pin 1)', '/G=0 (Pin 15)'],
          outputs: ['1Y (Pin 4 -> L0)'],
        },
      ],
      [{ from: '16-pin DIP', to: 'Pin 16=+5V, Pin 8=GND' }],
      'Active-LOW strobe /G must be tied to GND; otherwise all four Y outputs stay forced LOW.'
    ),
    combinationalOracle: ([a, b, sel]) => [sel === '0' ? a : b],
    hints: [
      'The 74LS157 has an active-LOW enable (/G on Pin 15). If left floating HIGH, output 1Y stays 0.',
      'Connect Pin 16 to +5V, Pin 8 to GND, and Pin 15 (/G) to GND.',
      'Wire S0 -> Pin 2 (1A), S1 -> Pin 3 (1B), S2 -> Pin 1 (SELECT), and Pin 4 (1Y) -> L0.',
    ],
    maxScore: 100,
  },

  {
    id: 'comb-mux4-gates',
    groupId: 'mux-4to1',
    groupTitle: '4-to-1 Multiplexer',
    variant: 'gates',
    variantLabel: 'A: Basic Gates (7404 + 2×7408 + 7432)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7404', '7408', '7432'],
    objective:
      'Construct a 4-to-1 Multiplexer using minterm decode AND gates and a 4-input OR reduction tree.',
    equations: ["Y = D0·S1'·S0' + D1·S1'·S0 + D2·S1·S0' + D3·S1·S0"],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'D0', description: 'Data D0 (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'D1', description: 'Data D1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'D2', description: 'Data D2 (Switch S2)' },
      { terminalId: 'P:SW_3', symbol: 'D3', description: 'Data D3 (Switch S3)' },
      { terminalId: 'P:SW_4', symbol: 'SEL0', description: 'Select LSB SEL0 (Switch S4)' },
      { terminalId: 'P:SW_5', symbol: 'SEL1', description: 'Select MSB SEL1 (Switch S5)' },
    ],
    outputs: [{ terminalId: 'P:LED_0', symbol: 'Y', description: 'Selected Output Y (LED L0)' }],
    truthTable: {
      headers: ['SEL1 (S5)', 'SEL0 (S4)', 'Y (L0)'],
      rows: [
        ['0', '0', 'D0 (S0)'],
        ['0', '1', 'D1 (S1)'],
        ['1', '0', 'D2 (S2)'],
        ['1', '1', 'D3 (S3)'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '4-to-1 MUX via 2-Input Gate Tree',
      [
        { id: 'dec', kind: 'AND', label: 'Decode M0..M3 (7408 #1)', x: 95, y: 42, inputs: ['SEL1, SEL0'], outputs: ['m0..m3'] },
        { id: 'mask', kind: 'AND', label: 'Mask D0..D3 (7408 #2)', x: 180, y: 95, inputs: ['Di', 'mi'], outputs: ['P0..P3'] },
        { id: 'or3', kind: 'OR', label: 'OR Tree (7432)', x: 265, y: 72, inputs: ['P0..P3'], outputs: ['Y'] },
      ],
      [{ from: 'm_i = minterm(SEL1,SEL0)', to: 'P_i = D_i · m_i -> OR -> L0' }],
      'Use one 74LS08 to decode the 4 select minterms m0..m3, a second 74LS08 to AND each D_i·m_i, and 3 gates of 74LS32 to OR all 4 products.'
    ),
    combinationalOracle: ([d0, d1, d2, d3, sel0, sel1]) => {
      const idx = (sel1 === '1' ? 2 : 0) + (sel0 === '1' ? 1 : 0);
      return [[d0, d1, d2, d3][idx]];
    },
    hints: [
      'A 4:1 MUX with 2-input gates cleanly factors into two 74LS08 packages: first compute the 4 minterms of (SEL1, SEL0), then AND each minterm with D0..D3.',
      'Invert S4 (SEL0) and S5 (SEL1) using 74LS04, form m0..m3 on the first 74LS08, multiply m_i·D_i on the second 74LS08.',
      'Combine the four masked signals through a balanced 2-stage OR tree (3 gates of 74LS32) to drive L0.',
    ],
    maxScore: 200,
  },
  {
    id: 'comb-mux4-ic',
    groupId: 'mux-4to1',
    groupTitle: '4-to-1 Multiplexer',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS153)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['74153'],
    objective:
      'Use Channel 1 of a 74LS153 Dual 4-to-1 Multiplexer with active-LOW enable /1G grounded.',
    equations: ['1Y = (/1G)\' · D[B,A]  (B=SEL1, A=SEL0)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '1C0', description: 'Input 1C0 (S0 -> Pin 6)' },
      { terminalId: 'P:SW_1', symbol: '1C1', description: 'Input 1C1 (S1 -> Pin 5)' },
      { terminalId: 'P:SW_2', symbol: '1C2', description: 'Input 1C2 (S2 -> Pin 4)' },
      { terminalId: 'P:SW_3', symbol: '1C3', description: 'Input 1C3 (S3 -> Pin 3)' },
      { terminalId: 'P:SW_4', symbol: 'A (SEL0)', description: 'Select A LSB (S4 -> Pin 14)' },
      { terminalId: 'P:SW_5', symbol: 'B (SEL1)', description: 'Select B MSB (S5 -> Pin 2)' },
    ],
    outputs: [{ terminalId: 'P:LED_0', symbol: '1Y', description: 'Output 1Y (Pin 7 -> LED L0)' }],
    constantTies: ['Tie /1G (Pin 1) to GND (0V) to enable Channel 1'],
    truthTable: {
      headers: ['B (S5)', 'A (S4)', '/1G (Pin 1)', '1Y (Pin 7 -> L0)'],
      rows: [
        ['0', '0', '0', '1C0 (S0)'],
        ['0', '1', '0', '1C1 (S1)'],
        ['1', '0', '0', '1C2 (S2)'],
        ['1', '1', '0', '1C3 (S3)'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS153 Channel 1 (4-to-1 MUX)',
      [
        {
          id: 'm153',
          kind: 'IC_BOX',
          label: '74LS153',
          x: 155,
          y: 72,
          inputs: ['1C0..1C3 (Pins 6,5,4,3)', 'A=14, B=2', '/1G=1 (GND)'],
          outputs: ['1Y (Pin 7 -> L0)'],
        },
      ],
      [{ from: '16-pin DIP', to: 'Pin 16=+5V, Pin 8=GND' }],
      'Note the reverse pin order 1C0..1C3 on Pins 6, 5, 4, 3 and A (LSB) on Pin 14, B (MSB) on Pin 2.'
    ),
    combinationalOracle: ([d0, d1, d2, d3, sel0, sel1]) => {
      const idx = (sel1 === '1' ? 2 : 0) + (sel0 === '1' ? 1 : 0);
      return [[d0, d1, d2, d3][idx]];
    },
    hints: [
      '74LS153 requires active-LOW strobe /1G (Pin 1) tied to GND before Channel 1 outputs anything other than 0.',
      'On 74LS153, data pins run descending: 1C0=Pin 6, 1C1=Pin 5, 1C2=Pin 4, 1C3=Pin 3, and 1Y=Pin 7.',
      'Select inputs are A (LSB) on Pin 14 (S4) and B (MSB) on Pin 2 (S5).',
    ],
    maxScore: 140,
  },

  {
    id: 'comb-mux8-gates',
    groupId: 'mux-8to1',
    groupTitle: '8-to-1 Multiplexer',
    variant: 'gates',
    variantLabel: 'A: Basic Gates (Unbuildable: ~9 ICs)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: false,
    unbuildableReason:
      'Constructing an 8-to-1 Multiplexer exclusively from 2-input basic gates requires decoding 8 3-variable minterms plus masking 8 data lines and a 7-gate OR tree (~25–30 two-input gates across 8–9 DIP ICs). Use Variant B (Dedicated 74LS151 8-to-1 MUX) instead.',
    requiredICs: ['7404', '7408', '7432'],
    objective:
      'Analyze why an 8-to-1 MUX motivates MSI data selectors like the 74LS151 rather than discrete 2-input gate trees.',
    equations: ['Y = Σ(i=0..7) Di · mi(C, B, A)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'D0', description: 'Data D0' },
      { terminalId: 'P:SW_1', symbol: 'D1', description: 'Data D1' },
      { terminalId: 'P:SW_2', symbol: 'D2', description: 'Data D2' },
      { terminalId: 'P:SW_3', symbol: 'D3', description: 'Data D3' },
      { terminalId: 'P:SW_4', symbol: 'D4', description: 'Data D4' },
      { terminalId: 'P:SW_5', symbol: 'D5', description: 'Data D5' },
      { terminalId: 'P:SW_6', symbol: 'D6', description: 'Data D6' },
      { terminalId: 'P:SW_7', symbol: 'D7', description: 'Data D7' },
      { terminalId: 'P:SW_8', symbol: 'A', description: 'Select LSB' },
      { terminalId: 'P:SW_9', symbol: 'B', description: 'Select Mid' },
      { terminalId: 'P:SW_10', symbol: 'C', description: 'Select MSB' },
    ],
    outputs: [{ terminalId: 'P:LED_0', symbol: 'Y', description: 'Output Y' }],
    truthTable: {
      headers: ['C B A', 'Selected Y'],
      rows: [
        ['0 0 0', 'D0'],
        ['0 1 1', 'D3'],
        ['1 0 1', 'D5'],
        ['1 1 1', 'D7'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '8-to-1 Discrete Complexity',
      [
        { id: 'g', kind: 'IC_BOX', label: '~9 ICs Needed', x: 160, y: 72, inputs: ['D0..D7', 'C,B,A'], outputs: ['Y'] },
      ],
      [],
      'Switch to Variant B (74LS151) for a single-chip 8-to-1 MUX with both Y and W (inverted) outputs.'
    ),
    hints: [
      'Each 3-input minterm needs two 2-input AND gates, plus another AND gate per data line and 7 OR gates.',
      'Select Variant B to build this circuit on one 16-pin 74LS151 IC.',
      '74LS151 gives both true (Y, Pin 5) and complemented (W, Pin 6) multiplexed outputs.',
    ],
    maxScore: 0,
  },
  {
    id: 'comb-mux8-ic',
    groupId: 'mux-8to1',
    groupTitle: '8-to-1 Multiplexer',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS151)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['74151'],
    objective:
      'Wire a 74LS151 8-to-1 Multiplexer across switches S0–S10 and observe both true (Y) and inverted (W) outputs.',
    equations: ['Y = D[C,B,A]', "W = Y'"],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'D0', description: 'D0 (S0 -> Pin 4)' },
      { terminalId: 'P:SW_1', symbol: 'D1', description: 'D1 (S1 -> Pin 3)' },
      { terminalId: 'P:SW_2', symbol: 'D2', description: 'D2 (S2 -> Pin 2)' },
      { terminalId: 'P:SW_3', symbol: 'D3', description: 'D3 (S3 -> Pin 1)' },
      { terminalId: 'P:SW_4', symbol: 'D4', description: 'D4 (S4 -> Pin 15)' },
      { terminalId: 'P:SW_5', symbol: 'D5', description: 'D5 (S5 -> Pin 14)' },
      { terminalId: 'P:SW_6', symbol: 'D6', description: 'D6 (S6 -> Pin 13)' },
      { terminalId: 'P:SW_7', symbol: 'D7', description: 'D7 (S7 -> Pin 12)' },
      { terminalId: 'P:SW_8', symbol: 'A', description: 'Select A LSB (S8 -> Pin 11)' },
      { terminalId: 'P:SW_9', symbol: 'B', description: 'Select B (S9 -> Pin 10)' },
      { terminalId: 'P:SW_10', symbol: 'C', description: 'Select C MSB (S10 -> Pin 9)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Y', description: 'Output Y (Pin 5 -> LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'W', description: 'Complemented Output W (Pin 6 -> LED L1)' },
    ],
    constantTies: ['Tie /G Strobe (Pin 7) to GND (0V) to enable the 74LS151'],
    truthTable: {
      headers: ['C(S10) B(S9) A(S8)', '/G (Pin 7)', 'Y (Pin 5 -> L0)', 'W (Pin 6 -> L1)'],
      rows: [
        ['0 0 0', '0', 'D0 (S0)', "D0'"],
        ['0 1 0', '0', 'D2 (S2)', "D2'"],
        ['1 0 1', '0', 'D5 (S5)', "D5'"],
        ['1 1 1', '0', 'D7 (S7)', "D7'"],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS151 8-to-1 Data Selector / MUX',
      [
        {
          id: 'm151',
          kind: 'IC_BOX',
          label: '74LS151',
          x: 155,
          y: 72,
          inputs: ['D0..D3 (4,3,2,1)', 'D4..D7 (15..12)', 'A,B,C (11,10,9)'],
          outputs: ['Y (5->L0)', 'W (6->L1)'],
        },
      ],
      [{ from: '/G (Pin 7)', to: 'GND (0V)' }],
      'Verify Pin 7 (/G) is grounded; Pin 16 is +5V and Pin 8 is GND.'
    ),
    combinationalOracle: (bits) => {
      const sel =
        (bits[10] === '1' ? 4 : 0) +
        (bits[9] === '1' ? 2 : 0) +
        (bits[8] === '1' ? 1 : 0);
      const y = bits[sel];
      return [y, y === '1' ? '0' : '1'];
    },
    hints: [
      'Remember to tie active-LOW strobe /G (Pin 7) to GND so the 74LS151 is enabled.',
      'D0..D3 sit on Pins 4, 3, 2, 1 (S0..S3); D4..D7 sit on Pins 15, 14, 13, 12 (S4..S7); select C,B,A on Pins 9,10,11.',
      'Wire Pin 5 (Y) -> L0 and Pin 6 (W = Y\') -> L1.',
    ],
    maxScore: 220,
  },

  // =========================================================================
  // 6. 1-TO-4 DEMUX & 2-TO-4 DECODER
  // =========================================================================
  {
    id: 'comb-demux4-gates',
    groupId: 'demux-1to4',
    groupTitle: '1-to-4 Demultiplexer',
    variant: 'gates',
    variantLabel: 'A: Basic Gates (7404 + 2×7408)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7404', '7408'],
    objective:
      'Route a single Data input DIN onto one of four active-HIGH output channels Y0..Y3 selected by (S1, S0).',
    equations: ["Y0 = DIN·B'·A'", "Y1 = DIN·B'·A", "Y2 = DIN·B·A'", 'Y3 = DIN·B·A'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'DIN', description: 'Data Input DIN (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'A', description: 'Select LSB A (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'B', description: 'Select MSB B (Switch S2)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Y0', description: 'Output channel 0 (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'Y1', description: 'Output channel 1 (LED L1)' },
      { terminalId: 'P:LED_2', symbol: 'Y2', description: 'Output channel 2 (LED L2)' },
      { terminalId: 'P:LED_3', symbol: 'Y3', description: 'Output channel 3 (LED L3)' },
    ],
    truthTable: {
      headers: ['B (S2)', 'A (S1)', 'DIN (S0)', 'Y0..Y3 (L0..L3)'],
      rows: [
        ['0', '0', '1', '1 0 0 0'],
        ['0', '1', '1', '0 1 0 0'],
        ['1', '0', '1', '0 0 1 0'],
        ['1', '1', '1', '0 0 0 1'],
        ['X', 'X', '0', '0 0 0 0'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '1-to-4 Active-HIGH DEMUX',
      [
        { id: 'dec', kind: 'AND', label: 'Minterms m0..m3 (7408 #1)', x: 115, y: 50, inputs: ['B, A'], outputs: ['m0..m3'] },
        { id: 'gate', kind: 'AND', label: 'DIN · mi (7408 #2)', x: 230, y: 95, inputs: ['DIN', 'm0..m3'], outputs: ['Y0..Y3'] },
      ],
      [{ from: '74LS04', to: "Creates A' and B'" }],
      'A 1:4 DEMUX is a 2:4 Decoder whose Enable input receives DIN.'
    ),
    combinationalOracle: ([din, a, b]) => {
      if (din === '0') return ['0', '0', '0', '0'];
      const idx = (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      return [0, 1, 2, 3].map((i) => (i === idx ? '1' : '0'));
    },
    hints: [
      'Think of a 1:4 Demultiplexer as a 2:4 Decoder gated by DIN.',
      'Use one 74LS08 to form the four minterms of (B, A) using A\' and B\' from 74LS04, then AND each minterm with DIN in the second 74LS08.',
      'Wire the four final gate outputs to LEDs L0, L1, L2, L3.',
    ],
    maxScore: 180,
  },
  {
    id: 'comb-demux4-ic',
    groupId: 'demux-1to4',
    groupTitle: '1-to-4 Demultiplexer',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS139 Active-LOW)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['74139'],
    objective:
      'Use half of a 74LS139 Dual 2-to-4 Decoder as a 1-to-4 active-LOW Demultiplexer by feeding DATA into /1G.',
    equations: ['/1Yi = 0 iff /1G = 0 AND {1B, 1A} = i (Active-LOW)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '/1G (DATA)', description: 'Active-LOW Data/Enable /1G (S0 -> Pin 1)' },
      { terminalId: 'P:SW_1', symbol: '1A', description: 'Select LSB 1A (S1 -> Pin 2)' },
      { terminalId: 'P:SW_2', symbol: '1B', description: 'Select MSB 1B (S2 -> Pin 3)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: '/1Y0', description: 'Channel 0 active-LOW (Pin 4 -> L0)' },
      { terminalId: 'P:LED_1', symbol: '/1Y1', description: 'Channel 1 active-LOW (Pin 5 -> L1)' },
      { terminalId: 'P:LED_2', symbol: '/1Y2', description: 'Channel 2 active-LOW (Pin 6 -> L2)' },
      { terminalId: 'P:LED_3', symbol: '/1Y3', description: 'Channel 3 active-LOW (Pin 7 -> L3)' },
    ],
    truthTable: {
      headers: ['/1G (S0)', '1B (S2)', '1A (S1)', '/1Y0../1Y3 (L0..L3)'],
      rows: [
        ['1 (Disabled)', 'X', 'X', '1 1 1 1'],
        ['0 (Active)', '0', '0', '0 1 1 1'],
        ['0 (Active)', '0', '1', '1 0 1 1'],
        ['0 (Active)', '1', '0', '1 1 0 1'],
        ['0 (Active)', '1', '1', '1 1 1 0'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS139 as Active-LOW 1:4 DEMUX',
      [
        {
          id: 'd139',
          kind: 'IC_BOX',
          label: '74LS139',
          x: 155,
          y: 72,
          inputs: ['/1G=S0 (Pin 1)', '1A=S1 (Pin 2)', '1B=S2 (Pin 3)'],
          outputs: ['/1Y0../1Y3 (Pins 4..7)'],
        },
      ],
      [{ from: 'Pin 16=+5V', to: 'Pin 8=GND' }],
      '74LS139 outputs are active-LOW: the selected LED turns OFF (0) when S0 (/1G) goes LOW (0).'
    ),
    combinationalOracle: ([g, a, b]) => {
      if (g === '1') return ['1', '1', '1', '1'];
      const idx = (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      return [0, 1, 2, 3].map((i) => (i === idx ? '0' : '1'));
    },
    hints: [
      'A decoder\'s active-LOW enable (/1G on Pin 1) acts directly as the serial data line for an active-LOW demultiplexer.',
      'When /1G (S0) is HIGH, all four outputs /1Y0../1Y3 stay HIGH (1). Flip S0 LOW (0) to send the LOW pulse to the selected channel.',
      'Check Pins 2=1A (S1), 3=1B (S2), and Pins 4..7 (/1Y0../1Y3 -> L0..L3).',
    ],
    maxScore: 140,
  },

  // =========================================================================
  // 7. DECODERS (2-to-4 & 3-to-8)
  // =========================================================================
  {
    id: 'comb-dec2to4-gates',
    groupId: 'decoder-2to4',
    groupTitle: '2-to-4 Decoder',
    variant: 'gates',
    variantLabel: 'A: Basic Gates Active-HIGH (7404 + 7408)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7404', '7408'],
    objective:
      'Decode a 2-bit binary code (B, A) into four mutually exclusive active-HIGH one-hot outputs Y0..Y3.',
    equations: ["Y0 = B'·A'", "Y1 = B'·A", "Y2 = B·A'", 'Y3 = B·A'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A', description: 'LSB input A (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'B', description: 'MSB input B (Switch S1)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Y0', description: 'Minterm 0 (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'Y1', description: 'Minterm 1 (LED L1)' },
      { terminalId: 'P:LED_2', symbol: 'Y2', description: 'Minterm 2 (LED L2)' },
      { terminalId: 'P:LED_3', symbol: 'Y3', description: 'Minterm 3 (LED L3)' },
    ],
    truthTable: {
      headers: ['B (S1)', 'A (S0)', 'Y0 (L0)', 'Y1 (L1)', 'Y2 (L2)', 'Y3 (L3)'],
      rows: [
        ['0', '0', '1', '0', '0', '0'],
        ['0', '1', '0', '1', '0', '0'],
        ['1', '0', '0', '0', '1', '0'],
        ['1', '1', '0', '0', '0', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '2-to-4 Active-HIGH Decoder',
      [
        { id: 'inv', kind: 'NOT', label: '74LS04 (×2)', x: 85, y: 50, inputs: ['A, B'], outputs: ["A', B'"] },
        { id: 'and4', kind: 'AND', label: '74LS08 (×4)', x: 220, y: 72, inputs: ["A/A', B/B'"], outputs: ['Y0..Y3'] },
      ],
      [{ from: '4 AND gates', to: 'L0..L3 one-hot' }],
      'All four gates inside a single 74LS08 are used to generate minterms m0 through m3.'
    ),
    combinationalOracle: ([a, b]) => {
      const idx = (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      return [0, 1, 2, 3].map((i) => (i === idx ? '1' : '0'));
    },
    hints: [
      'Use two inverters on 74LS04 to produce A\' and B\' alongside A and B.',
      'Wire the four combinations (B\',A\'), (B\',A), (B,A\'), (B,A) into the four gates of a single 74LS08.',
      'Connect Gate 1..4 outputs (Pins 3, 6, 8, 11) to LEDs L0, L1, L2, L3 in binary order.',
    ],
    maxScore: 120,
  },
  {
    id: 'comb-dec2to4-ic',
    groupId: 'decoder-2to4',
    groupTitle: '2-to-4 Decoder',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS139 Active-LOW)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['74139'],
    objective:
      'Use Decoder 1 inside a 74LS139 Dual 2-to-4 Decoder with active-LOW enable /1G grounded.',
    equations: ['/1Yi = 0 iff {1B, 1A} = i (when /1G = 0)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '1A', description: 'LSB Select 1A (S0 -> Pin 2)' },
      { terminalId: 'P:SW_1', symbol: '1B', description: 'MSB Select 1B (S1 -> Pin 3)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: '/1Y0', description: 'Active-LOW Y0 (Pin 4 -> L0)' },
      { terminalId: 'P:LED_1', symbol: '/1Y1', description: 'Active-LOW Y1 (Pin 5 -> L1)' },
      { terminalId: 'P:LED_2', symbol: '/1Y2', description: 'Active-LOW Y2 (Pin 6 -> L2)' },
      { terminalId: 'P:LED_3', symbol: '/1Y3', description: 'Active-LOW Y3 (Pin 7 -> L3)' },
    ],
    constantTies: ['Tie /1G Enable (Pin 1) to GND (0V)'],
    truthTable: {
      headers: ['1B (S1)', '1A (S0)', '/1Y0../1Y3 (L0..L3)'],
      rows: [
        ['0', '0', '0 1 1 1'],
        ['0', '1', '1 0 1 1'],
        ['1', '0', '1 1 0 1'],
        ['1', '1', '1 1 1 0'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS139 Active-LOW 2-to-4 Decoder',
      [
        {
          id: 'd139',
          kind: 'IC_BOX',
          label: '74LS139',
          x: 155,
          y: 72,
          inputs: ['1A (Pin 2)', '1B (Pin 3)', '/1G=0 (Pin 1)'],
          outputs: ['/1Y0../1Y3 (4..7)'],
        },
      ],
      [{ from: 'Pin 1 (/1G)', to: 'GND (0V)' }],
      'Unlike basic AND gates, 74LS139 outputs are active-LOW (selected channel reads 0, others stay 1).'
    ),
    combinationalOracle: ([a, b]) => {
      const idx = (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      return [0, 1, 2, 3].map((i) => (i === idx ? '0' : '1'));
    },
    hints: [
      'Ground Pin 1 (/1G) to enable Decoder 1 on the 74LS139.',
      'Connect S0 -> Pin 2 (1A), S1 -> Pin 3 (1B), and Pins 4..7 -> L0..L3.',
      'Remember 74LS139 outputs are active-LOW: the matching LED turns OFF while the other 3 stay ON.',
    ],
    maxScore: 100,
  },

  {
    id: 'comb-dec3to8-gates',
    groupId: 'decoder-3to8',
    groupTitle: '3-to-8 Decoder',
    variant: 'gates',
    variantLabel: 'A: Basic Gates (Unbuildable: ~5 ICs)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: false,
    unbuildableReason:
      'Building a 3-to-8 Decoder strictly from 2-input AND gates (74LS08) and inverters (74LS04) requires 16 two-input AND gates (4×74LS08) + 1×74LS04 = 5 DIP ICs and 40+ jumpers. Use Variant B (Dedicated 74LS138 3-to-8 Decoder IC) instead.',
    requiredICs: ['7404', '7408'],
    objective:
      'Understand why 3-to-8 address decoding uses dedicated MSI 74LS138 ICs instead of 5 discrete SSI packages.',
    equations: ['Ym = C* · B* · A*  for m = 0..7'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A', description: 'Select LSB A' },
      { terminalId: 'P:SW_1', symbol: 'B', description: 'Select B' },
      { terminalId: 'P:SW_2', symbol: 'C', description: 'Select MSB C' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Y0', description: 'Output 0' },
      { terminalId: 'P:LED_1', symbol: 'Y1', description: 'Output 1' },
      { terminalId: 'P:LED_2', symbol: 'Y2', description: 'Output 2' },
      { terminalId: 'P:LED_3', symbol: 'Y3', description: 'Output 3' },
      { terminalId: 'P:LED_4', symbol: 'Y4', description: 'Output 4' },
      { terminalId: 'P:LED_5', symbol: 'Y5', description: 'Output 5' },
      { terminalId: 'P:LED_6', symbol: 'Y6', description: 'Output 6' },
      { terminalId: 'P:LED_7', symbol: 'Y7', description: 'Output 7' },
    ],
    truthTable: {
      headers: ['C B A', 'Active Minterm'],
      rows: [
        ['0 0 0', 'Y0'],
        ['0 1 1', 'Y3'],
        ['1 0 1', 'Y5'],
        ['1 1 1', 'Y7'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '3-to-8 Discrete Gate Complexity',
      [{ id: 'b', kind: 'IC_BOX', label: '16 ANDs + 3 NOTs', x: 160, y: 72, inputs: ['C, B, A'], outputs: ['Y0..Y7'] }],
      [],
      'Switch to Variant B (74LS138) to implement all 8 decoded lines in a single 16-pin IC.'
    ),
    hints: [
      'A 3-input AND built from 2-input ANDs takes 2 gates per output × 8 outputs = 16 AND gates (4×74LS08).',
      'Open Variant B (74LS138) to wire the classic 3-to-8 decoder on one IC.',
      'Notice the 74LS138 also includes 3 hardware enable pins (G1, /G2A, /G2B) for memory chip-select expansion.',
    ],
    maxScore: 0,
  },
  {
    id: 'comb-dec3to8-ic',
    groupId: 'decoder-3to8',
    groupTitle: '3-to-8 Decoder',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS138 Active-LOW)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['74138'],
    objective:
      'Decode 3-bit address (C, B, A) into 8 active-LOW lines /Y0../Y7 using a 74LS138 IC.',
    equations: ['/Yi = 0 iff G1=1, /G2A=0, /G2B=0 AND {C,B,A} = i'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A', description: 'LSB A (S0 -> Pin 1)' },
      { terminalId: 'P:SW_1', symbol: 'B', description: 'B (S1 -> Pin 2)' },
      { terminalId: 'P:SW_2', symbol: 'C', description: 'MSB C (S2 -> Pin 3)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: '/Y0', description: 'Pin 15 -> L0' },
      { terminalId: 'P:LED_1', symbol: '/Y1', description: 'Pin 14 -> L1' },
      { terminalId: 'P:LED_2', symbol: '/Y2', description: 'Pin 13 -> L2' },
      { terminalId: 'P:LED_3', symbol: '/Y3', description: 'Pin 12 -> L3' },
      { terminalId: 'P:LED_4', symbol: '/Y4', description: 'Pin 11 -> L4' },
      { terminalId: 'P:LED_5', symbol: '/Y5', description: 'Pin 10 -> L5' },
      { terminalId: 'P:LED_6', symbol: '/Y6', description: 'Pin 9 -> L6' },
      { terminalId: 'P:LED_7', symbol: '/Y7', description: 'Pin 7 -> L7' },
    ],
    constantTies: [
      'Tie G1 (Pin 6) to +5V HIGH',
      'Tie /G2A (Pin 4) and /G2B (Pin 5) to GND (0V)',
    ],
    truthTable: {
      headers: ['C(S2) B(S1) A(S0)', 'Active-LOW Output'],
      rows: [
        ['0 0 0', '/Y0 = 0 (L0 OFF)'],
        ['0 0 1', '/Y1 = 0 (L1 OFF)'],
        ['0 1 0', '/Y2 = 0 (L2 OFF)'],
        ['1 1 1', '/Y7 = 0 (L7 OFF)'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS138 3-to-8 Active-LOW Decoder',
      [
        {
          id: 'd138',
          kind: 'IC_BOX',
          label: '74LS138',
          x: 155,
          y: 72,
          inputs: ['A,B,C (1,2,3)', 'G1=1 (6)', '/G2A,/G2B=0 (4,5)'],
          outputs: ['/Y0../Y7 (15..9, 7)'],
        },
      ],
      [{ from: 'Pin 16=+5V', to: 'Pin 8=GND' }],
      'Note active-HIGH G1 (Pin 6 -> +5V) AND active-LOW /G2A, /G2B (Pins 4, 5 -> GND) must all be satisfied.'
    ),
    combinationalOracle: ([a, b, c]) => {
      const idx = (c === '1' ? 4 : 0) + (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      return Array.from({ length: 8 }, (_, i) => (i === idx ? '0' : '1'));
    },
    hints: [
      '74LS138 has three enable pins that must ALL be active: G1 (Pin 6) = +5V, /G2A (Pin 4) = GND, /G2B (Pin 5) = GND.',
      'Select inputs A, B, C sit on Pins 1, 2, 3 (from S0, S1, S2).',
      'Outputs /Y0../Y6 descend down Pins 15, 14, 13, 12, 11, 10, 9 -> L0..L6, and /Y7 is on Pin 7 -> L7.',
    ],
    maxScore: 200,
  },

  // =========================================================================
  // 8. ENCODERS (4-to-2 Priority, 8-to-3 Priority 74LS148, 10-to-4 74LS147)
  // =========================================================================
  {
    id: 'comb-enc-priority-gates',
    groupId: 'encoder-priority',
    groupTitle: 'Priority Encoder (4-to-2 & 8-to-3)',
    variant: 'gates',
    variantLabel: 'A: Basic Gates 4-to-2 Priority (7404+7408+7432)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7404', '7408', '7432'],
    objective:
      'Build a 4-to-2 Priority Encoder (D3 highest priority down to D0) outputting binary code (Q1, Q0) plus Valid indicator V.',
    equations: [
      'Q1 = D3 + D2',
      "Q0 = D3 + (D2' · D1)",
      'V = D3 + D2 + D1 + D0',
    ],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'D0', description: 'Lowest priority D0 (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'D1', description: 'Input D1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'D2', description: 'Input D2 (Switch S2)' },
      { terminalId: 'P:SW_3', symbol: 'D3', description: 'Highest priority D3 (Switch S3)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q0', description: 'Encoded LSB Q0 (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'Q1', description: 'Encoded MSB Q1 (LED L1)' },
      { terminalId: 'P:LED_2', symbol: 'V', description: 'Valid input indicator V (LED L2)' },
    ],
    truthTable: {
      headers: ['D3', 'D2', 'D1', 'D0', 'Q1 (L1)', 'Q0 (L0)', 'V (L2)'],
      rows: [
        ['0', '0', '0', '0', '0', '0', '0'],
        ['0', '0', '0', '1', '0', '0', '1'],
        ['0', '0', '1', 'X', '0', '1', '1'],
        ['0', '1', 'X', 'X', '1', '0', '1'],
        ['1', 'X', 'X', 'X', '1', '1', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '4-to-2 Priority Encoder',
      [
        { id: 'n', kind: 'NOT', label: '74LS04', x: 75, y: 40, inputs: ['D2'], outputs: ["D2'"] },
        { id: 'a', kind: 'AND', label: '74LS08', x: 155, y: 40, inputs: ["D2'", 'D1'], outputs: ["D2'·D1"] },
        { id: 'o', kind: 'OR', label: '74LS32 (×4)', x: 245, y: 78, inputs: ['D0..D3'], outputs: ['Q1,Q0,V'] },
      ],
      [{ from: 'Q1 = D3 + D2', to: 'Q0 = D3 + D2\'·D1' }],
      'D3 overrides all lower inputs: Q1 = D3+D2, Q0 = D3+(D2\'·D1), Valid V = D3+D2+D1+D0.'
    ),
    combinationalOracle: ([d0, d1, d2, d3]) => {
      if (d3 === '1') return ['1', '1', '1'];
      if (d2 === '1') return ['0', '1', '1'];
      if (d1 === '1') return ['1', '0', '1'];
      if (d0 === '1') return ['0', '0', '1'];
      return ['0', '0', '0'];
    },
    hints: [
      'Use 74LS32 OR gates: Gate 1 computes Q1 = D3 + D2 (L1), Gate 2 computes D1 + D0, and Gate 3 computes V = Q1 + (D1 + D0) -> L2.',
      'For Q0, invert D2 with 74LS04, AND D2\' with D1 in 74LS08, then OR with D3 in the 4th gate of 74LS32 -> L0.',
      'When D3=1, both Q1 and Q0 stay HIGH regardless of D0..D2.',
    ],
    maxScore: 180,
  },
  {
    id: 'comb-enc-priority-ic',
    groupId: 'encoder-priority',
    groupTitle: 'Priority Encoder (4-to-2 & 8-to-3)',
    variant: 'ic',
    variantLabel: 'B: Dedicated 8-to-3 IC (74LS148 Active-LOW)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['74148'],
    objective:
      'Wire a 74LS148 8-to-3 Active-LOW Priority Encoder across switches S0–S7 and observe outputs /A0../A2, /GS, and /EO.',
    equations: ['Active-LOW priority 7 > 6 > ... > 0 when /EI = 0'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '/0', description: 'Active-LOW input 0 (S0 -> Pin 10)' },
      { terminalId: 'P:SW_1', symbol: '/1', description: 'Active-LOW input 1 (S1 -> Pin 11)' },
      { terminalId: 'P:SW_2', symbol: '/2', description: 'Active-LOW input 2 (S2 -> Pin 12)' },
      { terminalId: 'P:SW_3', symbol: '/3', description: 'Active-LOW input 3 (S3 -> Pin 13)' },
      { terminalId: 'P:SW_4', symbol: '/4', description: 'Active-LOW input 4 (S4 -> Pin 1)' },
      { terminalId: 'P:SW_5', symbol: '/5', description: 'Active-LOW input 5 (S5 -> Pin 2)' },
      { terminalId: 'P:SW_6', symbol: '/6', description: 'Active-LOW input 6 (S6 -> Pin 3)' },
      { terminalId: 'P:SW_7', symbol: '/7', description: 'Active-LOW input 7 highest (S7 -> Pin 4)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: '/A0', description: 'Output /A0 (Pin 9 -> L0)' },
      { terminalId: 'P:LED_1', symbol: '/A1', description: 'Output /A1 (Pin 7 -> L1)' },
      { terminalId: 'P:LED_2', symbol: '/A2', description: 'Output /A2 (Pin 6 -> L2)' },
      { terminalId: 'P:LED_3', symbol: '/GS', description: 'Group Signal /GS (Pin 14 -> L3)' },
      { terminalId: 'P:LED_4', symbol: '/EO', description: 'Enable Out /EO (Pin 15 -> L4)' },
    ],
    constantTies: ['Tie /EI (Pin 5) to GND (0V) to enable the priority encoder'],
    truthTable: {
      headers: ['Lowest/Highest Active (0)', '/A2 (L2)', '/A1 (L1)', '/A0 (L0)', '/GS (L3)', '/EO (L4)'],
      rows: [
        ['None (S0..S7 = 1)', '1', '1', '1', '1', '0'],
        ['/7 = 0 (S7=0)', '0', '0', '0', '0', '1'],
        ['/5 = 0, /7=1,/6=1', '0', '1', '0', '0', '1'],
        ['/0 = 0 only', '1', '1', '1', '0', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS148 8-to-3 Active-LOW Priority Encoder',
      [
        {
          id: 'e148',
          kind: 'IC_BOX',
          label: '74LS148',
          x: 155,
          y: 72,
          inputs: ['/0../3 (10..13)', '/4../7 (1..4)', '/EI=0 (Pin 5)'],
          outputs: ['/A0,/A1,/A2 (9,7,6)', '/GS (14)', '/EO (15)'],
        },
      ],
      [{ from: 'Pin 16=+5V', to: 'Pin 8=GND' }],
      'Both inputs and outputs are active-LOW! S7=0 forces /A2..A0 = 000 (~7).'
    ),
    combinationalOracle: (bits) => {
      // bits[0..7] are /0../7 (active LOW)
      let highest = -1;
      for (let i = 7; i >= 0; i--) {
        if (bits[i] === '0') {
          highest = i;
          break;
        }
      }
      if (highest === -1) {
        return ['1', '1', '1', '1', '0']; // /A0=1,/A1=1,/A2=1,/GS=1,/EO=0
      }
      const a0 = (highest & 1) ? '0' : '1';
      const a1 = (highest & 2) ? '0' : '1';
      const a2 = (highest & 4) ? '0' : '1';
      return [a0, a1, a2, '0', '1']; // /GS=0, /EO=1
    },
    hints: [
      '74LS148 is active-LOW everywhere: set /EI (Pin 5) = GND, pull S0..S7 HIGH for idle, and drop any switch LOW to request its priority.',
      'Check Pin mapping: /0../3 = Pins 10, 11, 12, 13; /4../7 = Pins 1, 2, 3, 4; Outputs /A0=Pin 9, /A1=Pin 7, /A2=Pin 6.',
      'When no input is LOW, /GS=1 and /EO=0. When /7 (S7) is LOW, /A2..A0 = 000 (bitwise NOT of 7).',
    ],
    maxScore: 220,
  },

  // 10-to-4 Priority Encoder (74LS147)
  {
    id: 'comb-enc10to4-ic',
    groupId: 'encoder-10to4',
    groupTitle: '10-to-4 BCD Priority Encoder (74LS147)',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS147 Active-LOW)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['74147'],
    objective:
      'Encode decimal keys 1–9 (active-LOW) into active-LOW 4-bit BCD (/D, /C, /B, /A) using a 74LS147 IC.',
    equations: ['Highest active-LOW key k∈{1..9} outputs ~BCD(k) on {/D, /C, /B, /A}'],
    inputs: [
      { terminalId: 'P:SW_1', symbol: '/1', description: 'Decimal 1 (S1 -> Pin 10)' },
      { terminalId: 'P:SW_2', symbol: '/2', description: 'Decimal 2 (S2 -> Pin 11)' },
      { terminalId: 'P:SW_3', symbol: '/3', description: 'Decimal 3 (S3 -> Pin 12)' },
      { terminalId: 'P:SW_4', symbol: '/4', description: 'Decimal 4 (S4 -> Pin 1)' },
      { terminalId: 'P:SW_5', symbol: '/5', description: 'Decimal 5 (S5 -> Pin 2)' },
      { terminalId: 'P:SW_6', symbol: '/6', description: 'Decimal 6 (S6 -> Pin 3)' },
      { terminalId: 'P:SW_7', symbol: '/7', description: 'Decimal 7 (S7 -> Pin 4)' },
      { terminalId: 'P:SW_8', symbol: '/8', description: 'Decimal 8 (S8 -> Pin 5)' },
      { terminalId: 'P:SW_9', symbol: '/9', description: 'Decimal 9 highest (S9 -> Pin 13)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: '/A', description: 'BCD LSB /A (Pin 9 -> L0)' },
      { terminalId: 'P:LED_1', symbol: '/B', description: 'BCD /B (Pin 7 -> L1)' },
      { terminalId: 'P:LED_2', symbol: '/C', description: 'BCD /C (Pin 6 -> L2)' },
      { terminalId: 'P:LED_3', symbol: '/D', description: 'BCD MSB /D (Pin 14 -> L3)' },
    ],
    truthTable: {
      headers: ['Highest Active (0)', '/D (L3)', '/C (L2)', '/B (L1)', '/A (L0)'],
      rows: [
        ['None (0 implied)', '1', '1', '1', '1'],
        ['/9 = 0 (S9=0)', '0', '1', '1', '0'],
        ['/5 = 0', '1', '0', '1', '0'],
        ['/1 = 0', '1', '1', '1', '0'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS147 10-to-4 BCD Priority Encoder',
      [
        {
          id: 'e147',
          kind: 'IC_BOX',
          label: '74LS147',
          x: 155,
          y: 72,
          inputs: ['/1../3 (10..12)', '/4../8 (1..5)', '/9 (Pin 13)'],
          outputs: ['/A (9), /B (7)', '/C (6), /D (14)'],
        },
      ],
      [{ from: 'Pin 16=+5V', to: 'Pin 8=GND (Pin 15=NC)' }],
      'Note Pin 15 is NC; S1..S9 map to /1../9 (0 = decimal key pressed).'
    ),
    combinationalOracle: (bits) => {
      // bits[0..8] correspond to S1..S9 (/1../9)
      let val = 0;
      for (let i = 8; i >= 0; i--) {
        if (bits[i] === '0') {
          val = i + 1;
          break;
        }
      }
      return [
        (val & 1) ? '0' : '1',
        (val & 2) ? '0' : '1',
        (val & 4) ? '0' : '1',
        (val & 8) ? '0' : '1',
      ];
    },
    hints: [
      'Notice the input switches start at S1 (Pin 10 = /1) through S9 (Pin 13 = /9). Decimal 0 is implied when all /1../9 are HIGH.',
      'Pin 15 on the 74LS147 is No Connect (NC). Outputs are /A=Pin 9, /B=Pin 7, /C=Pin 6, /D=Pin 14.',
      'Outputs are active-LOW BCD: pressing /9 (S9=0) produces /D/C/B/A = 0110 (complement of 1001).',
    ],
    maxScore: 200,
  },

  // =========================================================================
  // 9. MAGNITUDE COMPARATORS (1-Bit, 2-Bit, and 4-Bit 74LS85 Unverified)
  // =========================================================================
  {
    id: 'comb-comp-1bit-2bit-a',
    groupId: 'comparator-1-2bit',
    groupTitle: '1-Bit & 2-Bit Magnitude Comparator',
    variant: 'gates',
    variantLabel: 'A: 1-Bit Comparator (74266 + 7404 + 7408)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['74266', '7404', '7408'],
    objective:
      'Build a 1-bit Magnitude Comparator indicating A > B, A = B, and A < B using XNOR, NOT, and AND gates.',
    equations: ['GT = A · B\'', 'EQ = (A ⊕ B)\'', 'LT = A\' · B'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A', description: 'Operand A (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'B', description: 'Operand B (Switch S1)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'A>B', description: 'Greater-Than (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'A=B', description: 'Equal (LED L1)' },
      { terminalId: 'P:LED_2', symbol: 'A<B', description: 'Less-Than (LED L2)' },
    ],
    truthTable: {
      headers: ['A (S0)', 'B (S1)', 'A>B (L0)', 'A=B (L1)', 'A<B (L2)'],
      rows: [
        ['0', '0', '0', '1', '0'],
        ['0', '1', '0', '0', '1'],
        ['1', '0', '1', '0', '0'],
        ['1', '1', '0', '1', '0'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '1-Bit Magnitude Comparator',
      [
        { id: 'xnor', kind: 'XNOR', label: '74LS266', x: 155, y: 72, inputs: ['A', 'B'], outputs: ['A=B'] },
        { id: 'gt', kind: 'AND', label: 'A · B\'', x: 245, y: 35, inputs: ['A', "B'"], outputs: ['A>B'] },
        { id: 'lt', kind: 'AND', label: 'A\' · B', x: 245, y: 112, inputs: ["A'", 'B'], outputs: ['A<B'] },
      ],
      [{ from: '74LS04 + 74LS08', to: 'GT & LT' }],
      '74LS266 XNOR computes equality directly; 74LS04 + 74LS08 compute A·B\' and A\'·B.'
    ),
    combinationalOracle: ([a, b]) => [
      a === '1' && b === '0' ? '1' : '0',
      a === b ? '1' : '0',
      a === '0' && b === '1' ? '1' : '0',
    ],
    hints: [
      'Equality is simply XNOR: use Gate 1 of 74LS266 (Pins 1, 2 -> Pin 3) to drive L1.',
      'Invert A and B with 74LS04, then use two 74LS08 AND gates for A·B\' (L0) and A\'·B (L2).',
      'Exactly one of L0, L1, L2 must be HIGH for every input combination.',
    ],
    maxScore: 140,
  },
  {
    id: 'comb-comp-1bit-2bit-b',
    groupId: 'comparator-1-2bit',
    groupTitle: '1-Bit & 2-Bit Magnitude Comparator',
    variant: 'ic',
    variantLabel: 'B: 2-Bit Comparator (74266 + 7404 + 7408 + 7432)',
    domain: 'combinational',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['74266', '7404', '7408', '7432'],
    objective:
      'Compare two 2-bit numbers A=(A1,A0) and B=(B1,B0) by computing A=B, A>B, and deriving A<B = (GT + EQ)\'.',
    equations: [
      'E1 = A1 ⊙ B1,  E0 = A0 ⊙ B0',
      'EQ = E1 · E0',
      "GT = (A1·B1') + (E1 · A0 · B0')",
      "LT = (GT + EQ)'",
    ],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A0', description: 'A LSB (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'A1', description: 'A MSB (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'B0', description: 'B LSB (Switch S2)' },
      { terminalId: 'P:SW_3', symbol: 'B1', description: 'B MSB (Switch S3)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'A>B', description: 'Greater-Than (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'A=B', description: 'Equal (LED L1)' },
      { terminalId: 'P:LED_2', symbol: 'A<B', description: 'Less-Than (LED L2)' },
    ],
    truthTable: {
      headers: ['A1 A0', 'B1 B0', 'A>B (L0)', 'A=B (L1)', 'A<B (L2)'],
      rows: [
        ['1 0 (2)', '0 1 (1)', '1', '0', '0'],
        ['1 1 (3)', '1 1 (3)', '0', '1', '0'],
        ['0 1 (1)', '1 0 (2)', '0', '0', '1'],
        ['1 0 (2)', '1 1 (3)', '0', '0', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '2-Bit Comparator (4 ICs, 13 Gates Budget)',
      [
        { id: 'xnor', kind: 'XNOR', label: '74LS266 (E1, E0)', x: 85, y: 40, inputs: ['A1,B1', 'A0,B0'], outputs: ['E1,E0'] },
        { id: 'and', kind: 'AND', label: '74LS08 (×4)', x: 175, y: 72, inputs: ['E1,E0,A,B\''], outputs: ['EQ, GT_terms'] },
        { id: 'or', kind: 'OR', label: '74LS32 + NOT', x: 265, y: 82, inputs: ['GT, EQ'], outputs: ['GT, LT'] },
      ],
      [{ from: 'LT = (GT + EQ)\'', to: 'Saves 2 extra ANDs!' }],
      'Fits cleanly within 1×74266 + 1×7408 (all 4 gates) + 1×7432 + 1×7404 by computing LT = (GT + EQ)\'.'
    ),
    combinationalOracle: ([a0, a1, b0, b1]) => {
      const av = (a1 === '1' ? 2 : 0) + (a0 === '1' ? 1 : 0);
      const bv = (b1 === '1' ? 2 : 0) + (b0 === '1' ? 1 : 0);
      return [av > bv ? '1' : '0', av === bv ? '1' : '0', av < bv ? '1' : '0'];
    },
    hints: [
      'Compute E1 = A1⊙B1 and E0 = A0⊙B0 using 74LS266. Then Gate 1 of 74LS08 gives EQ = E1·E0 (-> L1).',
      'Use the remaining 3 AND gates of 74LS08 for: T1 = A1·B1\', T2 = A0·B0\', and T3 = E1·T2; then 74LS32 Gate 1 computes GT = T1 + T3 (-> L0).',
      'Derive LT directly via De Morgan trichotomy: OR (GT, EQ) in 74LS32 Gate 2, then invert in 74LS04 -> L2.',
    ],
    maxScore: 240,
  },

  {
    id: 'comb-comp-4bit-unverified',
    groupId: 'comparator-4bit',
    groupTitle: '4-Bit Magnitude Comparator (74LS85)',
    variant: 'ic',
    variantLabel: 'B: Dedicated 74LS85 (Excluded — Unverified)',
    domain: 'combinational',
    tier: 'Advanced',
    buildable: false,
    unbuildableReason:
      '74LS85 (4-Bit Magnitude Comparator) is intentionally excluded from the verified IC catalog (`UNVERIFIED_ICS`: "pinout needs datasheet verification"), and building a 4-bit comparator from discrete 2-input gates requires ~10 ICs. Review the theory & truth table below — CHECK is disabled so no unverified pinout is simulated.',
    requiredICs: [],
    objective:
      'Understand 4-bit cascading magnitude comparison (A>B, A=B, A<B) and why unverified IC pinouts (74LS85) are gated out of the simulator.',
    equations: [
      'A = B iff (A3⊙B3)·(A2⊙B2)·(A1⊙B1)·(A0⊙B0) · (IA=B)',
      'A > B compares MSB (bit 3) downward whenever higher bits are equal',
    ],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A0..A3', description: '4-bit operand A' },
      { terminalId: 'P:SW_4', symbol: 'B0..B3', description: '4-bit operand B' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'A>B', description: 'Greater-Than' },
      { terminalId: 'P:LED_1', symbol: 'A=B', description: 'Equal' },
      { terminalId: 'P:LED_2', symbol: 'A<B', description: 'Less-Than' },
    ],
    truthTable: {
      headers: ['Comparing Bit', 'Condition', 'A>B', 'A=B', 'A<B'],
      rows: [
        ['A3 vs B3', 'A3 > B3', '1', '0', '0'],
        ['A3 vs B3', 'A3 < B3', '0', '0', '1'],
        ['A3 = B3..A0 = B0', 'Cascade IA=B=1', '0', '1', '0'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS85 Excluded Notice',
      [{ id: 'u85', kind: 'IC_BOX', label: '74LS85 (Unverified)', x: 160, y: 72, inputs: ['A3..A0, B3..B0'], outputs: ['GT, EQ, LT'] }],
      [],
      'Flagged in UNVERIFIED_ICS ("pinout needs datasheet verification"). Use the 1-Bit / 2-Bit Comparator experiment to build & check live.'
    ),
    hints: [
      '74LS85 is excluded in gateCatalog.ts until its pinout is verified against the datasheet.',
      'Practice 1-bit and 2-bit magnitude comparison in the previous experiment using verified 74LS266, 74LS04, 74LS08, and 74LS32 ICs.',
      'A 4-bit comparator checks MSB equality first (E3..E0 = A_i ⊙ B_i) before propagating lesser bits.',
    ],
    maxScore: 0,
  },

  // =========================================================================
  // 10. 4-BIT PARITY GENERATOR & CHECKER (7486)
  // =========================================================================
  {
    id: 'comb-parity-gen',
    groupId: 'parity-gen-check',
    groupTitle: '4-Bit Parity Generator & Checker',
    variant: 'gates',
    variantLabel: 'A: Even & Odd Parity Generator (74LS86)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7486'],
    objective:
      'Generate both Even Parity (Pe) and Odd Parity (Po) bits for a 4-bit data word (D3..D0) using a single 74LS86 Quad XOR IC.',
    equations: [
      'P_even = D3 ⊕ D2 ⊕ D1 ⊕ D0',
      'P_odd = P_even ⊕ 1  (uses 4th XOR gate tied to +5V as inverter)',
    ],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'D0', description: 'Data bit 0 (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'D1', description: 'Data bit 1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'D2', description: 'Data bit 2 (Switch S2)' },
      { terminalId: 'P:SW_3', symbol: 'D3', description: 'Data bit 3 (Switch S3)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Pe', description: 'Even Parity bit (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'Po', description: 'Odd Parity bit (LED L1)' },
    ],
    truthTable: {
      headers: ['D3 D2 D1 D0', '# of 1s', 'Pe (L0)', 'Po (L1)'],
      rows: [
        ['0 0 0 0', '0 (Even)', '0', '1'],
        ['0 0 0 1', '1 (Odd)', '1', '0'],
        ['0 1 1 0', '2 (Even)', '0', '1'],
        ['1 1 1 0', '3 (Odd)', '1', '0'],
        ['1 1 1 1', '4 (Even)', '0', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '4-Bit Even & Odd Parity Generator (1×74LS86)',
      [
        { id: 'x1', kind: 'XOR', label: 'XOR1', x: 80, y: 35, inputs: ['D0', 'D1'], outputs: ['P01'] },
        { id: 'x2', kind: 'XOR', label: 'XOR2', x: 80, y: 105, inputs: ['D2', 'D3'], outputs: ['P23'] },
        { id: 'x3', kind: 'XOR', label: 'XOR3', x: 180, y: 70, inputs: ['P01', 'P23'], outputs: ['Pe'] },
        { id: 'x4', kind: 'XOR', label: 'XOR4 (INV)', x: 268, y: 105, inputs: ['Pe', '+5V'], outputs: ['Po'] },
      ],
      [{ from: 'XOR4 second input', to: 'Tie to +5V to invert Pe -> Po' }],
      'All four XOR gates in one 74LS86 suffice: 3 gates cascade for Pe, the 4th inverts Pe to Po!'
    ),
    combinationalOracle: (bits) => {
      const ones = bits.filter((b) => b === '1').length;
      const pe: LogicState = ones % 2 === 1 ? '1' : '0';
      const po: LogicState = pe === '1' ? '0' : '1';
      return [pe, po];
    },
    hints: [
      'Cascade 3 XOR gates: (D0⊕D1) ⊕ (D2⊕D3) produces Even Parity Pe -> wire to L0.',
      'Use the 4th XOR gate in 74LS86 as a programmable inverter: X ⊕ 1 = X\'.',
      'Feed Pe and +5V HIGH into XOR4 to obtain Odd Parity Po -> wire to L1.',
    ],
    maxScore: 130,
  },
  {
    id: 'comb-parity-checker',
    groupId: 'parity-gen-check',
    groupTitle: '4-Bit Parity Generator & Checker',
    variant: 'ic',
    variantLabel: 'B: 5-Bit Even Parity Checker (74LS86)',
    domain: 'combinational',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7486'],
    objective:
      'Check a received 4-bit word (D3..D0) plus received Even Parity bit P for single-bit transmission errors using one 74LS86 IC.',
    equations: ['Error = D3 ⊕ D2 ⊕ D1 ⊕ D0 ⊕ P  (Error = 1 when total 1s is odd)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'D0', description: 'Received D0 (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'D1', description: 'Received D1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'D2', description: 'Received D2 (Switch S2)' },
      { terminalId: 'P:SW_3', symbol: 'D3', description: 'Received D3 (Switch S3)' },
      { terminalId: 'P:SW_4', symbol: 'P', description: 'Received Parity bit P (Switch S4)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'ERR', description: 'Parity Error flag (1 = Error, LED L0)' },
    ],
    truthTable: {
      headers: ['D3..D0', 'P (S4)', 'Total 1s', 'ERR (L0)'],
      rows: [
        ['0000', '0', '0 (Valid Even)', '0'],
        ['0001', '1', '2 (Valid Even)', '0'],
        ['0001', '0', '1 (1-bit Error)', '1'],
        ['1110', '1', '4 (Valid Even)', '0'],
        ['1111', '1', '5 (Error)', '1'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '5-Bit Even Parity Error Checker (1×74LS86)',
      [
        { id: 'x1', kind: 'XOR', label: 'XOR1', x: 75, y: 35, inputs: ['D0', 'D1'], outputs: ['T1'] },
        { id: 'x2', kind: 'XOR', label: 'XOR2', x: 75, y: 105, inputs: ['D2', 'D3'], outputs: ['T2'] },
        { id: 'x3', kind: 'XOR', label: 'XOR3', x: 170, y: 70, inputs: ['T1', 'T2'], outputs: ['T3'] },
        { id: 'x4', kind: 'XOR', label: 'XOR4', x: 262, y: 70, inputs: ['T3', 'P'], outputs: ['ERR'] },
      ],
      [{ from: '4 XOR gates', to: 'ERR -> L0' }],
      'All 4 XOR gates in a single 74LS86 compute the 5-bit XOR sum; ERR=1 flags any odd number of flipped bits.'
    ),
    combinationalOracle: (bits) => {
      const ones = bits.filter((b) => b === '1').length;
      return [ones % 2 === 1 ? '1' : '0'];
    },
    hints: [
      'A 5-bit parity checker XORs all 4 data bits together with the received parity bit P.',
      'Use XOR1 (D0⊕D1), XOR2 (D2⊕D3), XOR3 (T1⊕T2), and XOR4 (T3⊕P) on a single 74LS86.',
      'Output of XOR4 goes directly to LED L0 (lights up when an error makes the total count of 1s odd).',
    ],
    maxScore: 140,
  },

  // =========================================================================
  // 11. BINARY <-> GRAY CODE CONVERTER (7486)
  // =========================================================================
  {
    id: 'comb-bin-to-gray',
    groupId: 'code-bin-gray',
    groupTitle: '4-Bit Binary ↔ Gray Code Converter',
    variant: 'gates',
    variantLabel: 'A: Binary-to-Gray (74LS86)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7486'],
    objective:
      'Convert a 4-bit binary number (B3..B0) into unit-distance Gray code (G3..G0) where consecutive codes differ by only 1 bit.',
    equations: ['G3 = B3', 'G2 = B3 ⊕ B2', 'G1 = B2 ⊕ B1', 'G0 = B1 ⊕ B0'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'B0', description: 'Binary LSB (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'B1', description: 'Binary bit 1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'B2', description: 'Binary bit 2 (Switch S2)' },
      { terminalId: 'P:SW_3', symbol: 'B3', description: 'Binary MSB (Switch S3)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'G0', description: 'Gray bit 0 (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'G1', description: 'Gray bit 1 (LED L1)' },
      { terminalId: 'P:LED_2', symbol: 'G2', description: 'Gray bit 2 (LED L2)' },
      { terminalId: 'P:LED_3', symbol: 'G3', description: 'Gray MSB (LED L3)' },
    ],
    truthTable: {
      headers: ['Binary B3..B0', 'Gray G3..G0'],
      rows: [
        ['0000', '0000'],
        ['0011', '0010'],
        ['0100', '0110'],
        ['1000', '1100'],
        ['1111', '1000'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '4-Bit Binary-to-Gray (1×74LS86)',
      [
        { id: 'x1', kind: 'XOR', label: 'XOR1 (G0)', x: 140, y: 30, inputs: ['B1', 'B0'], outputs: ['G0'] },
        { id: 'x2', kind: 'XOR', label: 'XOR2 (G1)', x: 140, y: 72, inputs: ['B2', 'B1'], outputs: ['G1'] },
        { id: 'x3', kind: 'XOR', label: 'XOR3 (G2)', x: 140, y: 114, inputs: ['B3', 'B2'], outputs: ['G2'] },
      ],
      [{ from: 'B3 (S3)', to: 'Direct wire -> G3 (L3)' }],
      'MSB passes straight through (G3 = B3); only 3 XOR gates of one 74LS86 compute G2, G1, G0.'
    ),
    combinationalOracle: ([b0, b1, b2, b3]) => [
      b1 !== b0 ? '1' : '0',
      b2 !== b1 ? '1' : '0',
      b3 !== b2 ? '1' : '0',
      b3,
    ],
    hints: [
      'G3 equals B3 directly — wire S3 straight to L3.',
      'Use 3 XOR gates on one 74LS86: G2 = B3⊕B2, G1 = B2⊕B1, G0 = B1⊕B0.',
      'Connect G0, G1, G2 outputs to L0, L1, L2.',
    ],
    maxScore: 130,
  },
  {
    id: 'comb-gray-to-bin',
    groupId: 'code-bin-gray',
    groupTitle: '4-Bit Binary ↔ Gray Code Converter',
    variant: 'ic',
    variantLabel: 'B: Gray-to-Binary (74LS86)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7486'],
    objective:
      'Convert a 4-bit Gray code (G3..G0) back into standard weighted Binary (B3..B0) using chained XOR gates.',
    equations: ['B3 = G3', 'B2 = B3 ⊕ G2', 'B1 = B2 ⊕ G1', 'B0 = B1 ⊕ G0'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'G0', description: 'Gray LSB (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'G1', description: 'Gray bit 1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'G2', description: 'Gray bit 2 (Switch S2)' },
      { terminalId: 'P:SW_3', symbol: 'G3', description: 'Gray MSB (Switch S3)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'B0', description: 'Binary LSB (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'B1', description: 'Binary bit 1 (LED L1)' },
      { terminalId: 'P:LED_2', symbol: 'B2', description: 'Binary bit 2 (LED L2)' },
      { terminalId: 'P:LED_3', symbol: 'B3', description: 'Binary MSB (LED L3)' },
    ],
    truthTable: {
      headers: ['Gray G3..G0', 'Binary B3..B0'],
      rows: [
        ['0000', '0000'],
        ['0010', '0011'],
        ['0110', '0100'],
        ['1100', '1000'],
        ['1000', '1111'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '4-Bit Gray-to-Binary Cascade (1×74LS86)',
      [
        { id: 'x1', kind: 'XOR', label: 'XOR1', x: 95, y: 40, inputs: ['G3', 'G2'], outputs: ['B2'] },
        { id: 'x2', kind: 'XOR', label: 'XOR2', x: 180, y: 72, inputs: ['B2', 'G1'], outputs: ['B1'] },
        { id: 'x3', kind: 'XOR', label: 'XOR3', x: 265, y: 105, inputs: ['B1', 'G0'], outputs: ['B0'] },
      ],
      [{ from: 'G3 (S3)', to: 'Direct wire -> B3 (L3)' }],
      'Notice Gray-to-Binary ripples serially from MSB down to LSB using 3 XOR gates.'
    ),
    combinationalOracle: ([g0, g1, g2, g3]) => {
      const b3 = g3;
      const b2: LogicState = b3 !== g2 ? '1' : '0';
      const b1: LogicState = b2 !== g1 ? '1' : '0';
      const b0: LogicState = b1 !== g0 ? '1' : '0';
      return [b0, b1, b2, b3];
    },
    hints: [
      'B3 equals G3 directly (wire S3 to L3).',
      'Chain 3 XOR gates from MSB down: B2 = G3⊕G2, then B1 = B2⊕G1, then B0 = B1⊕G0.',
      'Route B0, B1, B2 to LEDs L0, L1, L2.',
    ],
    maxScore: 140,
  },

  // =========================================================================
  // 12. BCD-TO-EXCESS-3 CONVERTER (A: Basic Gates, B: 74LS83A)
  // =========================================================================
  {
    id: 'comb-bcd-excess3-gates',
    groupId: 'code-bcd-excess3',
    groupTitle: 'BCD-to-Excess-3 Code Converter',
    variant: 'gates',
    variantLabel: 'A: Basic Gates (7404 + 7408 + 7432 + 7486)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7404', '7408', '7432', '7486'],
    objective:
      'Convert valid 8421 BCD inputs (0..9) into self-complementing Excess-3 code using minimized Boolean equations.',
    equations: [
      "E0 = B0'",
      "E1 = (B1 ⊕ B0)'",
      'E2 = B2 ⊕ (B1 + B0)',
      'E3 = B3 + (B2 · (B1 + B0))',
    ],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'B0', description: 'BCD bit 0 (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'B1', description: 'BCD bit 1 (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'B2', description: 'BCD bit 2 (Switch S2)' },
      { terminalId: 'P:SW_3', symbol: 'B3', description: 'BCD bit 3 (Switch S3)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'E0', description: 'Excess-3 bit 0 (LED L0)' },
      { terminalId: 'P:LED_1', symbol: 'E1', description: 'Excess-3 bit 1 (LED L1)' },
      { terminalId: 'P:LED_2', symbol: 'E2', description: 'Excess-3 bit 2 (LED L2)' },
      { terminalId: 'P:LED_3', symbol: 'E3', description: 'Excess-3 bit 3 (LED L3)' },
    ],
    truthTable: {
      headers: ['BCD B3..B0', 'Decimal', 'Excess-3 E3..E0 (L3..L0)'],
      rows: [
        ['0000', '0', '0011 (3)'],
        ['0011', '3', '0110 (6)'],
        ['0100', '4', '0111 (7)'],
        ['0111', '7', '1010 (10)'],
        ['1001', '9', '1100 (12)'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      'Minimized BCD-to-Excess-3 (4 ICs, 7 Gates)',
      [
        { id: 'n1', kind: 'NOT', label: 'NOT (B0, X1)', x: 75, y: 38, inputs: ['B0'], outputs: ['E0'] },
        { id: 'o1', kind: 'OR', label: 'OR1 (B1+B0)', x: 145, y: 95, inputs: ['B1', 'B0'], outputs: ['T'] },
        { id: 'x2', kind: 'XOR', label: '7486 (E2, ~E1)', x: 225, y: 48, inputs: ['B2, T'], outputs: ['E2, E1'] },
        { id: 'ao', kind: 'AND', label: '7408 + 7432', x: 265, y: 110, inputs: ['B3, B2·T'], outputs: ['E3'] },
      ],
      [{ from: 'Notice shared term T = B1 + B0', to: 'Feeds both E2 and E3!' }],
      'Factoring T = B1 + B0 cuts the entire converter down to 2 NOT + 2 XOR + 2 OR + 1 AND.'
    ),
    combinationalOracle: ([b0, b1, b2, b3]) => {
      const bcd =
        (b0 === '1' ? 1 : 0) +
        (b1 === '1' ? 2 : 0) +
        (b2 === '1' ? 4 : 0) +
        (b3 === '1' ? 8 : 0);
      // For invalid BCD >= 10, formula still uniquely evaluates (and CHECK evaluates BCD 0..9 or full formula)
      const val = bcd <= 9 ? bcd + 3 : ((bcd + 3) & 15);
      // Note: Exact minimized Boolean formula matches bcd+3 for 0..9 and uniquely:
      const e0: LogicState = b0 === '1' ? '0' : '1';
      const e1: LogicState = b1 === b0 ? '1' : '0';
      const t = b1 === '1' || b0 === '1';
      const e2: LogicState = (b2 === '1') !== t ? '1' : '0';
      const e3: LogicState = b3 === '1' || (b2 === '1' && t) ? '1' : '0';
      void val;
      return [e0, e1, e2, e3];
    },
    hints: [
      'Factor out T = B1 + B0 using 74LS32 Gate 1: both E2 and E3 depend on it!',
      'E0 = NOT(B0) (-> L0). Compute B1⊕B0 in 74LS86 and invert it with 74LS04 for E1 (-> L1).',
      'Compute E2 = B2 ⊕ T in 74LS86 (-> L2), and E3 = B3 + (B2 · T) using 74LS08 + 74LS32 (-> L3).',
    ],
    maxScore: 220,
  },
  {
    id: 'comb-bcd-excess3-ic',
    groupId: 'code-bcd-excess3',
    groupTitle: 'BCD-to-Excess-3 Code Converter',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS83A adding +3)',
    domain: 'combinational',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7483'],
    objective:
      'Convert 8421 BCD (0..9) into Excess-3 by wiring a 74LS83A 4-bit adder to compute BCD + 0011 (+3).',
    equations: ['Excess-3 = A[3:0] + 0011  (with B1=1, B2=1, B3=0, B4=0, C0=0)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'A1', description: 'BCD bit 0 (S0 -> Pin 10)' },
      { terminalId: 'P:SW_1', symbol: 'A2', description: 'BCD bit 1 (S1 -> Pin 8)' },
      { terminalId: 'P:SW_2', symbol: 'A3', description: 'BCD bit 2 (S2 -> Pin 3)' },
      { terminalId: 'P:SW_3', symbol: 'A4', description: 'BCD bit 3 (S3 -> Pin 1)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'E0', description: 'Σ1 (Pin 9 -> L0)' },
      { terminalId: 'P:LED_1', symbol: 'E1', description: 'Σ2 (Pin 6 -> L1)' },
      { terminalId: 'P:LED_2', symbol: 'E2', description: 'Σ3 (Pin 2 -> L2)' },
      { terminalId: 'P:LED_3', symbol: 'E3', description: 'Σ4 (Pin 15 -> L3)' },
    ],
    constantTies: [
      'Tie B1 (Pin 11) and B2 (Pin 7) to +5V HIGH (binary 0011 = 3)',
      'Tie B3 (Pin 4), B4 (Pin 16), and C0 (Pin 13) to GND (0V)',
      'Non-standard power: Pin 5 = +5V VCC, Pin 12 = GND',
    ],
    truthTable: {
      headers: ['BCD A (S3..S0)', 'Constant B', 'Excess-3 Σ (L3..L0)'],
      rows: [
        ['0000 (0)', '0011 (3)', '0011 (3)'],
        ['0100 (4)', '0011 (3)', '0111 (7)'],
        ['0101 (5)', '0011 (3)', '1000 (8)'],
        ['1001 (9)', '0011 (3)', '1100 (12)'],
      ],
    },
    gateDiagram: makeSimpleBoxDiagram(
      '74LS83A Constant +3 Adder',
      [
        {
          id: 'add3',
          kind: 'IC_BOX',
          label: '74LS83A',
          x: 155,
          y: 72,
          inputs: ['A4..A1 (S3..S0)', 'B4..B1 = 0011', 'C0 = 0'],
          outputs: ['Σ4..Σ1 (L3..L0)'],
        },
      ],
      [{ from: 'Pins 11, 7 -> +5V', to: 'Pins 4, 16, 13 -> GND' }],
      'Hardwiring operand B to 0011 turns a general 4-bit adder into a 1-chip BCD-to-Excess-3 converter!'
    ),
    combinationalOracle: ([b0, b1, b2, b3]) => {
      const v =
        (b0 === '1' ? 1 : 0) +
        (b1 === '1' ? 2 : 0) +
        (b2 === '1' ? 4 : 0) +
        (b3 === '1' ? 8 : 0) +
        3;
      return [
        (v & 1) ? '1' : '0',
        (v & 2) ? '1' : '0',
        (v & 4) ? '1' : '0',
        (v & 8) ? '1' : '0',
      ];
    },
    hints: [
      'Excess-3 simply adds binary 3 (0011) to the 4-bit BCD input.',
      'Tie B1 (Pin 11) and B2 (Pin 7) to +5V, and tie B3 (Pin 4), B4 (Pin 16), and C0 (Pin 13) to GND.',
      'Wire S0..S3 to A1..A4 (Pins 10, 8, 3, 1) and Σ1..Σ4 (Pins 9, 6, 2, 15) to L0..L3. Don\'t forget Pin 5=+5V, Pin 12=GND!',
    ],
    maxScore: 150,
  },
];
