export interface CombinationalExperiment {
  id: string;
  title: string;
  category: string;
  icNumbers: string[];
  inputs: string[];
  outputs: string[];
  expressions: { label: string; expr: string }[];
  description: string;
  wiringNotes: string[];
  evaluate: (inp: Record<string, 0 | 1>) => Record<string, 0 | 1>;
}

export const COMBINATIONAL_EXPERIMENTS: CombinationalExperiment[] = [
  {
    id: 'half-adder',
    title: 'Half Adder',
    category: 'Arithmetic',
    icNumbers: ['74LS86 (XOR)', '74LS08 (AND)'],
    inputs: ['A', 'B'],
    outputs: ['Sum', 'Carry'],
    expressions: [
      { label: 'Sum', expr: 'A ⊕ B' },
      { label: 'Carry', expr: 'A · B' },
    ],
    description: 'Adds two single-bit binary digits A and B, generating Sum and Carry outputs.',
    wiringNotes: [
      'Connect inputs A and B to 74LS86 Pins 1 & 2; read Sum from Pin 3.',
      'Parallel A and B to 74LS08 Pins 1 & 2; read Carry from Pin 3.',
    ],
    evaluate: ({ A, B }) => ({
      Sum: (A ^ B) as 0 | 1,
      Carry: (A & B) as 0 | 1,
    }),
  },
  {
    id: 'full-adder',
    title: 'Full Adder',
    category: 'Arithmetic',
    icNumbers: ['74LS86', '74LS08', '74LS32'],
    inputs: ['A', 'B', 'Cin'],
    outputs: ['Sum', 'Cout'],
    expressions: [
      { label: 'Sum', expr: 'A ⊕ B ⊕ Cin' },
      { label: 'Cout', expr: 'A·B + Cin·(A ⊕ B)' },
    ],
    description: 'Adds three single-bit numbers (A, B, and Carry-In Cin) for multi-bit ripple adders.',
    wiringNotes: [
      'Gate 1 XOR computes P = A ⊕ B; Gate 2 XOR computes Sum = P ⊕ Cin.',
      'AND1 = A·B, AND2 = P·Cin; OR gate combines AND1 + AND2 to Cout.',
    ],
    evaluate: ({ A, B, Cin }) => {
      const s = A + B + Cin;
      return { Sum: (s & 1) as 0 | 1, Cout: (s >> 1) as 0 | 1 };
    },
  },
  {
    id: 'half-subtractor',
    title: 'Half Subtractor',
    category: 'Arithmetic',
    icNumbers: ['74LS86', '74LS04', '74LS08'],
    inputs: ['A', 'B'],
    outputs: ['Diff', 'Borrow'],
    expressions: [
      { label: 'Diff', expr: 'A ⊕ B' },
      { label: 'Borrow', expr: "A' · B" },
    ],
    description: 'Computes binary subtraction A - B producing Difference and Borrow outputs.',
    wiringNotes: [
      'Feed A and B to 74LS86 for Diff.',
      'Invert A via 74LS04 Pin 1→2, then AND A\' with B on 74LS08 for Borrow.',
    ],
    evaluate: ({ A, B }) => ({
      Diff: (A ^ B) as 0 | 1,
      Borrow: ((A === 0 ? 1 : 0) & B) as 0 | 1,
    }),
  },
  {
    id: 'full-subtractor',
    title: 'Full Subtractor',
    category: 'Arithmetic',
    icNumbers: ['74LS86', '74LS04', '74LS08', '74LS32'],
    inputs: ['A', 'B', 'Bin'],
    outputs: ['Diff', 'Bout'],
    expressions: [
      { label: 'Diff', expr: 'A ⊕ B ⊕ Bin' },
      { label: 'Bout', expr: "A'·B + Bin·(A ⊕ B)'" },
    ],
    description: 'Performs A - B - Bin across cascaded multi-bit subtraction stages.',
    wiringNotes: [
      'Use two XOR stages for Diff = A ⊕ B ⊕ Bin.',
      'Combine A\'·B and Bin·(A⊕B)\' through OR gate for Borrow Out.',
    ],
    evaluate: ({ A, B, Bin }) => {
      const d = A - B - Bin;
      return {
        Diff: ((d & 1) === 1 ? 1 : 0) as 0 | 1,
        Bout: (d < 0 ? 1 : 0) as 0 | 1,
      };
    },
  },
  {
    id: 'mux-4to1',
    title: '4-to-1 Multiplexer',
    category: 'Data Routing',
    icNumbers: ['74LS153', '74LS04', '74LS08', '74LS32'],
    inputs: ['S1', 'S0', 'D0', 'D1', 'D2', 'D3'],
    outputs: ['Y'],
    expressions: [
      { label: 'Y', expr: "S1'S0'D0 + S1'S0D1 + S1S0'D2 + S1S0D3" },
    ],
    description: 'Routes one of four data lines (D0–D3) to output Y based on 2-bit select (S1, S0).',
    wiringNotes: [
      'On 74LS153: connect S1→Pin 2 (B), S0→Pin 14 (A), Strobe Pin 1→GND, data to Pins 6..3.',
    ],
    evaluate: ({ S1, S0, D0, D1, D2, D3 }) => {
      const idx = (S1 << 1) | S0;
      const arr = [D0, D1, D2, D3];
      return { Y: arr[idx] };
    },
  },
  {
    id: 'demux-1to4',
    title: '1-to-4 Demultiplexer',
    category: 'Data Routing',
    icNumbers: ['74LS138', '74LS04', '74LS08'],
    inputs: ['D', 'S1', 'S0'],
    outputs: ['Y0', 'Y1', 'Y2', 'Y3'],
    expressions: [
      { label: 'Y0', expr: "D·S1'·S0'" },
      { label: 'Y1', expr: "D·S1'·S0" },
      { label: 'Y2', expr: "D·S1·S0'" },
      { label: 'Y3', expr: 'D·S1·S0' },
    ],
    description: 'Distributes a single input D onto one of four selected output channels.',
    wiringNotes: [
      'Route D to the Enable input of a 2-to-4 decoder (or G1 on 74LS138).',
    ],
    evaluate: ({ D, S1, S0 }) => {
      const sel = (S1 << 1) | S0;
      return {
        Y0: sel === 0 ? D : 0,
        Y1: sel === 1 ? D : 0,
        Y2: sel === 2 ? D : 0,
        Y3: sel === 3 ? D : 0,
      };
    },
  },
  {
    id: 'priority-encoder-4to2',
    title: '4-to-2 Priority Encoder',
    category: 'Encoding / Decoding',
    icNumbers: ['74LS147 (10-to-4)', '74LS32', '74LS08'],
    inputs: ['D3', 'D2', 'D1', 'D0'],
    outputs: ['Q1', 'Q0', 'V'],
    expressions: [
      { label: 'Q1', expr: 'D3 + D2' },
      { label: 'Q0', expr: "D3 + D2'·D1" },
      { label: 'Valid (V)', expr: 'D3 + D2 + D1 + D0' },
    ],
    description: 'Outputs binary index of the highest-order active input (D3 has highest priority).',
    wiringNotes: [
      'Valid flag V indicates at least one input line is active.',
    ],
    evaluate: ({ D3, D2, D1, D0 }) => {
      if (D3) return { Q1: 1, Q0: 1, V: 1 };
      if (D2) return { Q1: 1, Q0: 0, V: 1 };
      if (D1) return { Q1: 0, Q0: 1, V: 1 };
      if (D0) return { Q1: 0, Q0: 0, V: 1 };
      return { Q1: 0, Q0: 0, V: 0 };
    },
  },
  {
    id: 'decoder-2to4',
    title: '2-to-4 Line Decoder',
    category: 'Encoding / Decoding',
    icNumbers: ['74LS138 (3-to-8)', '74LS04', '74LS08'],
    inputs: ['EN', 'A1', 'A0'],
    outputs: ['Y0', 'Y1', 'Y2', 'Y3'],
    expressions: [
      { label: 'Yi', expr: 'EN · m_i(A1, A0)' },
    ],
    description: 'Asserts exactly one minterm output line when Enable (EN) is HIGH.',
    wiringNotes: [
      'Tie C (Pin 3) LOW on 74LS138 to use as an active-LOW 2-to-4 decoder on Y0\'–Y3\'.',
    ],
    evaluate: ({ EN, A1, A0 }) => {
      if (!EN) return { Y0: 0, Y1: 0, Y2: 0, Y3: 0 };
      const idx = (A1 << 1) | A0;
      return {
        Y0: idx === 0 ? 1 : 0,
        Y1: idx === 1 ? 1 : 0,
        Y2: idx === 2 ? 1 : 0,
        Y3: idx === 3 ? 1 : 0,
      };
    },
  },
  {
    id: 'comparator-2bit',
    title: '2-Bit Magnitude Comparator',
    category: 'Comparison',
    icNumbers: ['74LS266 (XNOR)', '74LS08', '74LS32', '74LS04'],
    inputs: ['A1', 'A0', 'B1', 'B0'],
    outputs: ['A>B', 'A=B', 'A<B'],
    expressions: [
      { label: 'A = B', expr: '(A1 ⊙ B1) · (A0 ⊙ B0)' },
      { label: 'A > B', expr: "A1·B1' + (A1 ⊙ B1)·A0·B0'" },
      { label: 'A < B', expr: "A1'·B1 + (A1 ⊙ B1)·A0'·B0" },
    ],
    description: 'Compares two 2-bit unsigned numbers A[1:0] and B[1:0].',
    wiringNotes: [
      'Use 74LS266 XNOR gates to check bit-level equality x1 and x0, then AND them for A=B.',
    ],
    evaluate: ({ A1, A0, B1, B0 }) => {
      const a = (A1 << 1) | A0;
      const b = (B1 << 1) | B0;
      return {
        'A>B': a > b ? 1 : 0,
        'A=B': a === b ? 1 : 0,
        'A<B': a < b ? 1 : 0,
      };
    },
  },
  {
    id: 'parity-generator',
    title: '4-Bit Parity Generator',
    category: 'Error Detection',
    icNumbers: ['74LS86 (XOR)', '74LS04'],
    inputs: ['D3', 'D2', 'D1', 'D0'],
    outputs: ['Peven', 'Podd'],
    expressions: [
      { label: 'P_even', expr: 'D3 ⊕ D2 ⊕ D1 ⊕ D0' },
      { label: 'P_odd', expr: "(D3 ⊕ D2 ⊕ D1 ⊕ D0)'" },
    ],
    description: 'Generates even and odd parity bits for single-bit error detection across 4-bit words.',
    wiringNotes: [
      'Cascade three XOR gates inside a single 74LS86 IC to compute 4-bit XOR parity.',
    ],
    evaluate: ({ D3, D2, D1, D0 }) => {
      const p = (D3 ^ D2 ^ D1 ^ D0) as 0 | 1;
      return { Peven: p, Podd: (p ^ 1) as 0 | 1 };
    },
  },
  {
    id: 'parity-checker',
    title: '5-Bit Even Parity Checker',
    category: 'Error Detection',
    icNumbers: ['74LS86 (XOR)'],
    inputs: ['D3', 'D2', 'D1', 'D0', 'P_in'],
    outputs: ['Error'],
    expressions: [
      { label: 'Error', expr: 'D3 ⊕ D2 ⊕ D1 ⊕ D0 ⊕ P_in' },
    ],
    description: 'Verifies received 4 data bits + parity bit; Error=1 indicates odd number of bit flips.',
    wiringNotes: [
      'All four XOR gates of a single 74LS86 chip implement a 5-bit parity checker.',
    ],
    evaluate: ({ D3, D2, D1, D0, P_in }) => ({
      Error: (D3 ^ D2 ^ D1 ^ D0 ^ P_in) as 0 | 1,
    }),
  },
  {
    id: 'code-converter-bin-gray',
    title: '4-Bit Binary to Gray Converter',
    category: 'Code Conversion',
    icNumbers: ['74LS86 (XOR)'],
    inputs: ['B3', 'B2', 'B1', 'B0'],
    outputs: ['G3', 'G2', 'G1', 'G0'],
    expressions: [
      { label: 'G3', expr: 'B3' },
      { label: 'G2', expr: 'B3 ⊕ B2' },
      { label: 'G1', expr: 'B2 ⊕ B1' },
      { label: 'G0', expr: 'B1 ⊕ B0' },
    ],
    description: 'Converts standard binary into unit-distance Gray code where adjacent codes differ by 1 bit.',
    wiringNotes: [
      'Pass B3 directly to G3; use 3 gates of a 74LS86 for G2, G1, and G0.',
    ],
    evaluate: ({ B3, B2, B1, B0 }) => ({
      G3: B3,
      G2: (B3 ^ B2) as 0 | 1,
      G1: (B2 ^ B1) as 0 | 1,
      G0: (B1 ^ B0) as 0 | 1,
    }),
  },
];

export interface SequentialModuleSpec {
  id: string;
  title: string;
  category: 'Latches' | 'Flip-Flops' | 'Registers' | 'Counters';
  triggerType: string;
  icRef: string;
  description: string;
  characteristicEq: string;
  inputs: string[];
  outputs: string[];
  stateTable: { headers: string[]; rows: string[][] };
}

export const SEQUENTIAL_MODULES: SequentialModuleSpec[] = [
  {
    id: 'sr-latch',
    title: 'SR Latch (NOR Cross-Coupled)',
    category: 'Latches',
    triggerType: 'Level-Sensitive (Async)',
    icRef: '74LS02 (Quad NOR)',
    description: 'Basic 1-bit bistable memory element. S=1 sets Q=1; R=1 resets Q=0; S=R=1 is forbidden.',
    characteristicEq: "Q(next) = S + R'·Q  (S·R = 0)",
    inputs: ['S', 'R'],
    outputs: ['Q', "Q'"],
    stateTable: {
      headers: ['S', 'R', 'Q(next)', 'State'],
      rows: [
        ['0', '0', 'Q(prev)', 'Hold'],
        ['0', '1', '0', 'Reset'],
        ['1', '0', '1', 'Set'],
        ['1', '1', 'Invalid', 'Forbidden'],
      ],
    },
  },
  {
    id: 'd-latch',
    title: 'Gated D Latch',
    category: 'Latches',
    triggerType: 'Level-Sensitive (EN = 1)',
    icRef: '74LS75 / 74LS00 + 74LS04',
    description: 'Transparent while Enable (EN) is HIGH (Q follows D); holds stored bit when EN is LOW.',
    characteristicEq: 'Q(next) = EN·D + EN\'·Q',
    inputs: ['D', 'EN'],
    outputs: ['Q', "Q'"],
    stateTable: {
      headers: ['EN', 'D', 'Q(next)', 'Mode'],
      rows: [
        ['0', 'X', 'Q(prev)', 'Latched / Hold'],
        ['1', '0', '0', 'Transparent 0'],
        ['1', '1', '1', 'Transparent 1'],
      ],
    },
  },
  {
    id: 'sr-ff',
    title: 'Clocked SR Flip-Flop',
    category: 'Flip-Flops',
    triggerType: 'Rising Edge (↑ CLK)',
    icRef: '74LS74 / Discrete NAND',
    description: 'Synchronous SR storage element that samples S and R strictly on the rising clock edge.',
    characteristicEq: "Q(next) = S + R'·Q  on CLK ↑",
    inputs: ['S', 'R', 'CLK'],
    outputs: ['Q', "Q'"],
    stateTable: {
      headers: ['CLK', 'S', 'R', 'Q(next)'],
      rows: [
        ['↑', '0', '0', 'Q(prev) Hold'],
        ['↑', '0', '1', '0 (Reset)'],
        ['↑', '1', '0', '1 (Set)'],
        ['↑', '1', '1', 'Invalid'],
      ],
    },
  },
  {
    id: 'd-ff',
    title: 'D Flip-Flop (Data / Delay)',
    category: 'Flip-Flops',
    triggerType: 'Rising Edge (↑ CLK)',
    icRef: '74LS74',
    description: 'Eliminates the invalid state of SR. Captures input D at rising clock edge and holds until next edge.',
    characteristicEq: 'Q(next) = D  on CLK ↑',
    inputs: ['D', 'CLK'],
    outputs: ['Q', "Q'"],
    stateTable: {
      headers: ['CLK', 'D', 'Q(next)', "Q'(next)"],
      rows: [
        ['↑', '0', '0', '1'],
        ['↑', '1', '1', '0'],
        ['0/1/↓', 'X', 'Q(prev)', "Q'(prev)"],
      ],
    },
  },
  {
    id: 'jk-ff',
    title: 'JK Flip-Flop',
    category: 'Flip-Flops',
    triggerType: 'Rising / Falling Edge',
    icRef: '74LS76 / 74LS112',
    description: 'Universal flip-flop: J=K=1 cleanly toggles Q instead of entering an invalid state.',
    characteristicEq: "Q(next) = J·Q' + K'·Q",
    inputs: ['J', 'K', 'CLK'],
    outputs: ['Q', "Q'"],
    stateTable: {
      headers: ['CLK', 'J', 'K', 'Q(next)', 'Mode'],
      rows: [
        ['↑', '0', '0', 'Q(prev)', 'Hold'],
        ['↑', '0', '1', '0', 'Reset'],
        ['↑', '1', '0', '1', 'Set'],
        ['↑', '1', '1', "Q'(prev)", 'Toggle'],
      ],
    },
  },
  {
    id: 't-ff',
    title: 'T Flip-Flop (Toggle)',
    category: 'Flip-Flops',
    triggerType: 'Rising Edge (↑ CLK)',
    icRef: '74LS76 (J=K=T)',
    description: 'Single-input counter building block: toggles output on clock edge when T=1; holds when T=0.',
    characteristicEq: 'Q(next) = T ⊕ Q',
    inputs: ['T', 'CLK'],
    outputs: ['Q', "Q'"],
    stateTable: {
      headers: ['CLK', 'T', 'Q(next)', 'Mode'],
      rows: [
        ['↑', '0', 'Q(prev)', 'Hold'],
        ['↑', '1', "Q'(prev)", 'Toggle (÷2)'],
      ],
    },
  },
  {
    id: 'pipo-register',
    title: '4-Bit Parallel-In Parallel-Out Register',
    category: 'Registers',
    triggerType: 'Rising Edge (↑ CLK)',
    icRef: '2 × 74LS74',
    description: 'Four D flip-flops sharing a common clock that simultaneously latch a 4-bit word D[3:0].',
    characteristicEq: 'Q[3:0](next) = D[3:0] on CLK ↑',
    inputs: ['D3..D0', 'CLK', 'CLR'],
    outputs: ['Q3..Q0'],
    stateTable: {
      headers: ['CLR', 'CLK', 'D[3:0]', 'Q[3:0]'],
      rows: [
        ['1', 'X', 'XXXX', '0000'],
        ['0', '↑', 'd3 d2 d1 d0', 'd3 d2 d1 d0'],
      ],
    },
  },
  {
    id: 'shift-register',
    title: '4-Bit Serial-In Shift Register (SISO/SIPO)',
    category: 'Registers',
    triggerType: 'Rising Edge (↑ CLK)',
    icRef: '2 × 74LS74',
    description: 'Shifts serial input D_in across 4 D-FF stages: Q0 ← D_in, Q1 ← Q0, Q2 ← Q1, Q3 ← Q2.',
    characteristicEq: 'Q_i(next) = Q_{i-1}',
    inputs: ['D_in', 'CLK', 'CLR'],
    outputs: ['Q3', 'Q2', 'Q1', 'Q0'],
    stateTable: {
      headers: ['Clock Cycle', 'D_in', 'Q3 Q2 Q1 Q0'],
      rows: [
        ['Reset', '0', '0 0 0 0'],
        ['T1', '1', '0 0 0 1'],
        ['T2', '0', '0 0 1 0'],
        ['T3', '1', '0 1 0 1'],
      ],
    },
  },
  {
    id: 'async-counter',
    title: '4-Bit Asynchronous Ripple Counter',
    category: 'Counters',
    triggerType: 'Ripple (Q_i clocks Q_{i+1})',
    icRef: '74LS93 / 2 × 74LS76',
    description: 'Each flip-flop toggles on the falling edge of the previous stage, counting 0000 → 1111.',
    characteristicEq: 'Mod-16 Binary Count (0–15)',
    inputs: ['CLK', 'CLR'],
    outputs: ['Q3', 'Q2', 'Q1', 'Q0'],
    stateTable: {
      headers: ['Pulse', 'Q3 Q2 Q1 Q0', 'Decimal'],
      rows: [
        ['0', '0 0 0 0', '0'],
        ['1', '0 0 0 1', '1'],
        ['2', '0 0 1 0', '2'],
        ['15', '1 1 1 1', '15'],
      ],
    },
  },
  {
    id: 'sync-counter',
    title: '4-Bit Synchronous Binary Counter',
    category: 'Counters',
    triggerType: 'Common CLK (↑)',
    icRef: '74LS163 / 2 × 74LS76 + 74LS08',
    description: 'All flip-flops share the master clock so transitions occur simultaneously with zero ripple skew.',
    characteristicEq: 'T0=1, T1=Q0, T2=Q1·Q0, T3=Q2·Q1·Q0',
    inputs: ['CLK', 'EN', 'CLR'],
    outputs: ['Q3', 'Q2', 'Q1', 'Q0'],
    stateTable: {
      headers: ['EN', 'CLK', 'Q[3:0]'],
      rows: [
        ['0', '↑', 'Hold'],
        ['1', '↑', '(Q + 1) mod 16'],
      ],
    },
  },
  {
    id: 'ring-counter',
    title: '4-Bit Ring Counter (Mod-4)',
    category: 'Counters',
    triggerType: 'Common CLK (↑)',
    icRef: '2 × 74LS74',
    description: 'Circular shift register initialized to 1000 that rotates a single HIGH bit through 4 states.',
    characteristicEq: 'Q0(next) = Q3, Q_{i}(next) = Q_{i-1}',
    inputs: ['CLK', 'PRESET_1000'],
    outputs: ['Q3', 'Q2', 'Q1', 'Q0'],
    stateTable: {
      headers: ['Step', 'Q3 Q2 Q1 Q0'],
      rows: [
        ['0', '1 0 0 0'],
        ['1', '0 1 0 0'],
        ['2', '0 0 1 0'],
        ['3', '0 0 0 1'],
      ],
    },
  },
  {
    id: 'johnson-counter',
    title: '4-Bit Johnson (Twisted Ring) Counter (Mod-8)',
    category: 'Counters',
    triggerType: 'Common CLK (↑)',
    icRef: '2 × 74LS74 (or CD4017 for 5-stage)',
    description: "Feeds inverted last stage Q3' back into Q0, yielding 2N = 8 glitch-free Gray-like states.",
    characteristicEq: "Q0(next) = Q3', Q_{i}(next) = Q_{i-1}",
    inputs: ['CLK', 'CLR'],
    outputs: ['Q3', 'Q2', 'Q1', 'Q0'],
    stateTable: {
      headers: ['Step', 'Q3 Q2 Q1 Q0'],
      rows: [
        ['0', '0 0 0 0'],
        ['1', '0 0 0 1'],
        ['2', '0 0 1 1'],
        ['3', '0 1 1 1'],
        ['4', '1 1 1 1'],
        ['5', '1 1 1 0'],
        ['6', '1 1 0 0'],
        ['7', '1 0 0 0'],
      ],
    },
  },
];

export interface UniversityExperiment {
  id: string;
  code: string;
  title: string;
  objective: string;
  requiredComponents: string[];
  requiredICs: string[];
  pinConfiguration: string;
  breadboardGuide: string[];
  procedure: string[];
  truthTable: { headers: string[]; rows: string[][] };
  presetId?: string;
}

export const UNIVERSITY_EXPERIMENTS: UniversityExperiment[] = [
  {
    id: 'exp-01',
    code: 'EXP-01',
    title: 'Verification of Basic & Universal Logic Gates (74LS00, 74LS08, 74LS32, 74LS04)',
    objective:
      'To verify the truth tables of TTL basic gates (AND, OR, NOT) and demonstrate how 74LS00 NAND gates realize NOT, AND, and OR functions.',
    requiredComponents: ['830-Point Breadboard', '+5V DC Supply', '2 Logic Switches', 'LED + 330Ω Resistor', 'Jumper Wires'],
    requiredICs: ['74LS08', '74LS00', '74LS32', '74LS04'],
    pinConfiguration: 'Standard 14-pin DIP: Pin 14 = +5V VCC, Pin 7 = GND. Quad 2-input gates: (1,2)->3, (4,5)->6, (9,10)->8, (12,13)->11.',
    breadboardGuide: [
      'Seat the 74LS08 straddling the center IC channel at Columns 20–26 (Row E top, Row F bottom).',
      'Wire Pin 14 (Col 20, Row A) to the +5V red power rail and Pin 7 (Col 26, Row J) to the GND blue rail.',
      'Connect Logic Switch A to Pin 1 (Col 20, Row F) and Logic Switch B to Pin 2 (Col 21, Row F).',
      'Connect Pin 3 (Col 22, Row F) to LED Anode and LED Cathode to GND.',
    ],
    procedure: [
      'Turn ON the +5V DC trainer supply and verify no short-circuit diagnostic warnings appear.',
      'Step through all 4 binary combinations (00, 01, 10, 11) on Switches A and B.',
      'Observe the LED and Logic Probe reading on Pin 3 and record each output in your observation table.',
      'Replace 74LS08 with 74LS00 and repeat to verify NAND logic.',
    ],
    truthTable: {
      headers: ['A', 'B', 'AND (7408)', 'NAND (7400)', 'OR (7432)'],
      rows: [
        ['0', '0', '0', '1', '0'],
        ['0', '1', '0', '1', '1'],
        ['1', '0', '0', '1', '1'],
        ['1', '1', '1', '0', '1'],
      ],
    },
    presetId: 'preset-7408-and',
  },
  {
    id: 'exp-02',
    code: 'EXP-02',
    title: 'Design & Construction of Half Adder and Full Adder Circuits',
    objective:
      'To design, wire on a breadboard, and verify binary addition using 74LS86 (XOR), 74LS08 (AND), and 74LS32 (OR) ICs.',
    requiredComponents: ['830-Point Breadboard', '3 Logic Switches (A, B, Cin)', '2 LEDs (Sum, Carry)', 'Jumper Wires'],
    requiredICs: ['74LS86', '74LS08', '74LS32'],
    pinConfiguration: '74LS86, 74LS08, 74LS32 all share identical 14-pin VCC (14) and GND (7) pinouts.',
    breadboardGuide: [
      'Place 74LS86 at Col 16 and 74LS08 at Col 30 across the center IC trench.',
      'Power both chips: Pin 14 → +5V, Pin 7 → GND.',
      'Connect A and B to both 74LS86 (Pins 1,2) and 74LS08 (Pins 1,2).',
      'Wire 74LS86 Pin 3 to the SUM LED and 74LS08 Pin 3 to the CARRY LED.',
    ],
    procedure: [
      'Apply power and verify both ICs report valid VCC/GND status.',
      'Test all 4 input states for the Half Adder (00, 01, 10, 11) and record Sum and Carry.',
      'Extend with a second XOR/AND stage and 74LS32 OR gate to verify all 8 states of a Full Adder.',
    ],
    truthTable: {
      headers: ['A', 'B', 'Sum (A⊕B)', 'Carry (A·B)'],
      rows: [
        ['0', '0', '0', '0'],
        ['0', '1', '1', '0'],
        ['1', '0', '1', '0'],
        ['1', '1', '0', '1'],
      ],
    },
    presetId: 'preset-half-adder',
  },
  {
    id: 'exp-03',
    code: 'EXP-03',
    title: '3-to-8 Line Decoder & Boolean Function Realization (74LS138)',
    objective:
      'To verify the active-LOW decoding behavior of the 74LS138 IC and observe enable-gating conditions.',
    requiredComponents: ['Breadboard', '6 Switches (C, B, A, G1, G2A\', G2B\')', '8 LEDs / Logic Probe'],
    requiredICs: ['74LS138'],
    pinConfiguration: '16-pin DIP: Pin 16 = VCC, Pin 8 = GND. Select: A=1, B=2, C=3. Enables: G2A\'=4, G2B\'=5, G1=6. Outputs Y0\'..Y7\' = Pins 15..9, 7.',
    breadboardGuide: [
      'Place 74LS138 across center gap; connect Pin 16 to +5V and Pin 8 to GND.',
      'Tie G1 (Pin 6) to +5V and G2A\' (Pin 4), G2B\' (Pin 5) to GND to enable decoding.',
      'Connect binary switches to C (Pin 3), B (Pin 2), and A (Pin 1).',
    ],
    procedure: [
      'Disable G1 (set LOW) and verify all outputs Y0\'–Y7\' remain HIGH (1).',
      'Enable G1=1, G2A\'=0, G2B\'=0 and sweep CBA from 000 to 111.',
      'Confirm exactly one output drops LOW (0) corresponding to each binary address.',
    ],
    truthTable: {
      headers: ['C', 'B', 'A', 'Active LOW Output'],
      rows: [
        ['0', '0', '0', 'Y0\' = 0 (Pin 15)'],
        ['0', '0', '1', 'Y1\' = 0 (Pin 14)'],
        ['0', '1', '0', 'Y2\' = 0 (Pin 13)'],
        ['1', '1', '1', 'Y7\' = 0 (Pin 7)'],
      ],
    },
  },
  {
    id: 'exp-04',
    code: 'EXP-04',
    title: '8-to-1 Multiplexer Logic Synthesis (74LS151)',
    objective:
      'To verify 8-to-1 data selection on the 74LS151 and implement a 3-variable Boolean function directly via MUX lookup.',
    requiredComponents: ['Breadboard', 'Select Switches (C, B, A)', 'Data Ties (+5V/GND)', 'Output LED'],
    requiredICs: ['74LS151'],
    pinConfiguration: '16-pin DIP: Pin 16 = VCC, Pin 8 = GND, Strobe G\' = Pin 7 (tie LOW), Outputs Y = Pin 5, W\' = Pin 6.',
    breadboardGuide: [
      'Connect Pin 16 to +5V, Pin 8 to GND, and Strobe G\' (Pin 7) to GND.',
      'Connect select lines A (11), B (10), C (9) to input switches.',
      'Tie data inputs D0–D7 (Pins 4,3,2,1,15,14,13,12) to +5V or GND to program F(C,B,A) = Σm(1,2,4,7).',
    ],
    procedure: [
      'Program D1=D2=D4=D7=+5V and D0=D3=D5=D6=GND.',
      'Sweep CBA from 000 to 111 and verify Y (Pin 5) equals 1 only at minterms 1, 2, 4, 7.',
      'Verify W\' (Pin 6) is always the exact complement of Y.',
    ],
    truthTable: {
      headers: ['C B A', 'Selected Input', 'Y (Pin 5)', 'W\' (Pin 6)'],
      rows: [
        ['0 0 0', 'D0 = 0', '0', '1'],
        ['0 0 1', 'D1 = 1', '1', '0'],
        ['0 1 0', 'D2 = 1', '1', '0'],
        ['1 1 1', 'D7 = 1', '1', '0'],
      ],
    },
  },
  {
    id: 'exp-05',
    code: 'EXP-05',
    title: 'BCD Decade Counter & Frequency Division (74LS90)',
    objective:
      'To construct a Mod-10 BCD decade counter using the 74LS90 IC and observe the 0–9 binary count sequence.',
    requiredComponents: ['Breadboard', '1Hz Clock Generator', '4 Output LEDs (QD, QC, QB, QA)', 'Jumper Wires'],
    requiredICs: ['74LS90'],
    pinConfiguration: 'CAUTION: Pin 5 = VCC (+5V), Pin 10 = GND! CKA = Pin 14, CKB = Pin 1. Outputs: QA=12, QB=9, QC=8, QD=11.',
    breadboardGuide: [
      'Power Pin 5 (+5V) and Pin 10 (GND) — never assume Pin 14/7 on a 74LS90!',
      'Tie reset pins R0(1)=2, R0(2)=3, R9(1)=6, R9(2)=7 to GND for normal counting.',
      'Connect QA (Pin 12) to CKB (Pin 1) to cascade Mod-2 into Mod-5.',
      'Feed 1Hz clock to CKA (Pin 14) and connect LEDs to QA, QB, QC, QD.',
    ],
    procedure: [
      'Load the 74LS90 preset or wire manually and toggle Power ON.',
      'Observe LEDs counting 0000 (0) through 1001 (9), then wrapping cleanly back to 0000.',
      'Verify that raising R0(1) and R0(2) HIGH asynchronously clears the counter to 0000.',
    ],
    truthTable: {
      headers: ['Clock Pulse', 'QD', 'QC', 'QB', 'QA', 'BCD'],
      rows: [
        ['0', '0', '0', '0', '0', '0'],
        ['1', '0', '0', '0', '1', '1'],
        ['5', '0', '1', '0', '1', '5'],
        ['9', '1', '0', '0', '1', '9'],
        ['10', '0', '0', '0', '0', '0 (Wrap)'],
      ],
    },
    presetId: 'preset-7490-counter',
  },
];

export interface ChallengeItem {
  id: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  type: 'truth-table' | 'gate-id' | 'boolean-min';
  title: string;
  prompt: string;
  hint: string;
  // For gate-id / multiple-choice
  options?: string[];
  correctOption?: number;
  explanation: string;
  // For truth-table fill
  headers?: string[];
  rows?: { inputs: (0 | 1)[]; expectedOutput: 0 | 1 }[];
  // For boolean minimization
  targetMinterms?: number[];
  variables?: string[];
}

export const CHALLENGES: ChallengeItem[] = [
  {
    id: 'ch-b1',
    difficulty: 'Beginner',
    type: 'gate-id',
    title: 'Identify the Universal Equivalence',
    prompt:
      'Which single 2-input gate outputs HIGH (1) ONLY when both inputs are LOW (0), and is used inside the Apollo Guidance Computer as its sole logic element?',
    hint: 'Think about De Morgan’s equivalent of an AND gate with inverted inputs: A\' · B\' = (A + B)\'.',
    options: ['NAND Gate (74LS00)', 'NOR Gate (74LS02)', 'XNOR Gate (74LS266)', 'AND Gate (74LS08)'],
    correctOption: 1,
    explanation:
      'The NOR gate outputs 1 solely when A=0 and B=0. Because any Boolean expression can be synthesized from NOR gates, it is functionally complete.',
  },
  {
    id: 'ch-b2',
    difficulty: 'Beginner',
    type: 'truth-table',
    title: 'Complete the XOR Parity Truth Table',
    prompt: 'Fill in the output column Y = A ⊕ B for all four input combinations.',
    hint: 'An XOR gate outputs 1 whenever the two inputs are DIFFERENT (one is 1, one is 0).',
    headers: ['A', 'B', 'Y = A ⊕ B'],
    rows: [
      { inputs: [0, 0], expectedOutput: 0 },
      { inputs: [0, 1], expectedOutput: 1 },
      { inputs: [1, 0], expectedOutput: 1 },
      { inputs: [1, 1], expectedOutput: 0 },
    ],
    explanation: 'XOR produces 1 for odd parity (01 and 10) and 0 when inputs match (00 and 11).',
  },
  {
    id: 'ch-i1',
    difficulty: 'Intermediate',
    type: 'truth-table',
    title: 'Full Adder Carry-Out Verification',
    prompt: 'Complete the Carry-Out (Cout) column for a 3-input Full Adder (A, B, Cin).',
    hint: 'Carry-Out is HIGH (1) whenever AT LEAST TWO of the three inputs (A, B, Cin) are 1.',
    headers: ['A', 'B', 'Cin', 'Cout'],
    rows: [
      { inputs: [0, 0, 0], expectedOutput: 0 },
      { inputs: [0, 0, 1], expectedOutput: 0 },
      { inputs: [0, 1, 0], expectedOutput: 0 },
      { inputs: [0, 1, 1], expectedOutput: 1 },
      { inputs: [1, 0, 0], expectedOutput: 0 },
      { inputs: [1, 0, 1], expectedOutput: 1 },
      { inputs: [1, 1, 0], expectedOutput: 1 },
      { inputs: [1, 1, 1], expectedOutput: 1 },
    ],
    explanation: 'Cout = AB + BCin + ACin, which evaluates to 1 for minterms m3, m5, m6, m7.',
  },
  {
    id: 'ch-i2',
    difficulty: 'Intermediate',
    type: 'boolean-min',
    title: 'Minimize SOP Expression via K-Map',
    prompt: 'Enter a minimized Boolean expression in variables A, B, C for F(A, B, C) = Σm(0, 2, 4, 6).',
    hint: 'Write out the binary values for 0 (000), 2 (010), 4 (100), and 6 (110). Notice what stays constant in all four!',
    variables: ['A', 'B', 'C'],
    targetMinterms: [0, 2, 4, 6],
    explanation: 'All four even minterms share C = 0 regardless of A and B, so F simplifies cleanly to C\' (or !C).',
  },
  {
    id: 'ch-a1',
    difficulty: 'Advanced',
    type: 'boolean-min',
    title: '4-Variable Majority & Hazard-Free Minimization',
    prompt: 'Enter a Boolean expression in A, B, C, D equivalent to F(A, B, C, D) = Σm(0, 1, 2, 3, 8, 9, 10, 11).',
    hint: 'Group minterms 0–3 (A=0, B=0) with minterms 8–11 (A=1, B=0). Which single variable eliminates A, C, and D?',
    variables: ['A', 'B', 'C', 'D'],
    targetMinterms: [0, 1, 2, 3, 8, 9, 10, 11],
    explanation: 'Combining the 8-cell octet across rows 00 and 10 yields F = B\'.',
  },
  {
    id: 'ch-a2',
    difficulty: 'Advanced',
    type: 'gate-id',
    title: '74LS90 Hardware Pinout Diagnostics',
    prompt:
      'A student wires a 74LS90 decade counter with +5V on Pin 14 and GND on Pin 7 (like a 74LS08), and nothing lights up. What is the hardware root cause?',
    hint: 'Check the 74LS90 datasheet in the IC Library—Pin 14 is actually CKA, not VCC!',
    options: [
      '74LS90 requires +12V CMOS supply instead of +5V',
      '74LS90 uses non-standard power pins: VCC is Pin 5 and GND is Pin 10',
      '74LS90 outputs are open-collector and cannot drive LEDs',
      '74LS90 only counts on rising edges when Pin 7 is HIGH',
    ],
    correctOption: 1,
    explanation:
      'On 74LS90, 74LS93, and 74LS76/74LS83, power pins are located near the middle (VCC = Pin 5, GND = Pin 10 on 7490/7493). Pin 14 on 7490 is CKA!',
  },
];
