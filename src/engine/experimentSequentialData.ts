import { LabExperiment, StateDiagramSpec } from './experimentTypes';

function makeSeqStateDiagram(
  nodes: StateDiagramSpec['nodes'],
  edges: StateDiagramSpec['edges'],
  note: string,
  width = 320,
  height = 140
): StateDiagramSpec {
  return { width, height, nodes, edges, note };
}

export const SEQUENTIAL_EXPERIMENTS: LabExperiment[] = [
  // =========================================================================
  // 1. SR LATCH (A: Cross-Coupled NOR 7402, B: Cross-Coupled NAND 7400)
  // =========================================================================
  {
    id: 'seq-sr-latch-nor',
    groupId: 'sr-latch',
    groupTitle: 'SR Latch (NOR & NAND)',
    variant: 'gates',
    variantLabel: 'A: Active-HIGH NOR Latch (74LS02)',
    domain: 'sequential',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7402'],
    objective:
      'Build an active-HIGH cross-coupled NOR SR Latch on a 74LS02 IC. Verify Set, Hold, Reset, and understand why S=1, R=1 is forbidden.',
    equations: ["Q = (R + Q')'", "Q' = (S + Q)'", 'S=R=1 forces Q=Q\'=0 (forbidden)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'S', description: 'Active-HIGH Set S (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'R', description: 'Active-HIGH Reset R (Switch S1)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q', description: 'Latch output Q (LED L0)' },
      { terminalId: 'P:LED_1', symbol: "Q'", description: 'Complement output Q\' (LED L1)' },
    ],
    truthTable: {
      headers: ['S (S0)', 'R (S1)', 'Q (L0)', "Q' (L1)", 'Mode'],
      rows: [
        ['0', '0', 'Qprev', "Q'prev", 'Hold (Memory)'],
        ['1', '0', '1', '0', 'Set'],
        ['0', '1', '0', '1', 'Reset'],
        ['1', '1', '0', '0', 'Forbidden (Race if released together)'],
      ],
    },
    gateDiagram: {
      title: 'Cross-Coupled NOR SR Latch (74LS02)',
      width: 320,
      height: 145,
      gates: [
        { id: 'nor1', kind: 'NOR', label: '74LS02 G1', x: 145, y: 40, inputs: ['R', "Q'"], outputs: ['Q'] },
        { id: 'nor2', kind: 'NOR', label: '74LS02 G2', x: 145, y: 105, inputs: ['S', 'Q'], outputs: ["Q'"] },
      ],
      connections: [
        { from: 'Gate 1 Out (Pin 1 -> Q)', to: 'Gate 2 Input (Pin 6) & L0' },
        { from: 'Gate 2 Out (Pin 4 -> Q\')', to: 'Gate 1 Input (Pin 3) & L1' },
      ],
      caption: 'Remember 74LS02 has output-first pins: Pin 1=1Y (Q), Pins 2,3=1A,1B; Pin 4=2Y (Q\'), Pins 5,6=2A,2B.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: 'S=1,R=0' },
        { from: 'q1', to: 'q0', label: 'S=0,R=1' },
        { from: 'q0', to: 'q0', label: '0,0 Hold' },
        { from: 'q1', to: 'q1', label: '0,0 Hold' },
      ],
      'S=1,R=1 drives both outputs LOW and breaks Q ≠ Q\'; excluded from automated pass test.'
    ),
    sequentialSteps: [
      { label: 'Set (S=1, R=0)', switches: { 0: '1', 1: '0' }, expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Hold Set (S=0, R=0)', switches: { 0: '0', 1: '0' }, expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Reset (S=0, R=1)', switches: { 0: '0', 1: '1' }, expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Hold Reset (S=0, R=0)', switches: { 0: '0', 1: '0' }, expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:SW_0', label: 'S (S0)' },
      { terminalId: 'P:SW_1', label: 'R (S1)' },
      { terminalId: 'P:LED_0', label: 'Q (L0)' },
      { terminalId: 'P:LED_1', label: "Q' (L1)" },
    ],
    hints: [
      'A NOR SR latch uses two cross-coupled 2-input NOR gates where each gate\'s output feeds back to one input of the other.',
      'Careful with 74LS02 pinout! Unlike 7400/7408, Pin 1 is output 1Y and Pin 4 is output 2Y. Put R on Gate 1 (so 1Y=Q) and S on Gate 2 (so 2Y=Q\').',
      'Cross-wire Pin 1 -> Pin 6 and Pin 4 -> Pin 3, then connect Pin 1 -> L0 (Q) and Pin 4 -> L1 (Q\').',
    ],
    maxScore: 140,
  },
  {
    id: 'seq-sr-latch-nand',
    groupId: 'sr-latch',
    groupTitle: 'SR Latch (NOR & NAND)',
    variant: 'ic',
    variantLabel: 'B: Active-LOW /S-/R NAND Latch (74LS00)',
    domain: 'sequential',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7400'],
    objective:
      'Construct an active-LOW cross-coupled NAND /S-/R latch on a 74LS00 IC. Idle inputs sit HIGH (1, 1); pulling /S LOW sets Q=1.',
    equations: ["Q = (/S · Q')'", "Q' = (/R · Q)'", '/S=/R=0 is forbidden (Q=Q\'=1)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '/S', description: 'Active-LOW Set /S (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: '/R', description: 'Active-LOW Reset /R (Switch S1)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q', description: 'Latch output Q (LED L0)' },
      { terminalId: 'P:LED_1', symbol: "Q'", description: 'Complement Q\' (LED L1)' },
    ],
    truthTable: {
      headers: ['/S (S0)', '/R (S1)', 'Q (L0)', "Q' (L1)", 'Mode'],
      rows: [
        ['1', '1', 'Qprev', "Q'prev", 'Hold (Idle HIGH)'],
        ['0', '1', '1', '0', 'Set (/S = 0)'],
        ['1', '0', '0', '1', 'Reset (/R = 0)'],
        ['0', '0', '1', '1', 'Forbidden'],
      ],
    },
    gateDiagram: {
      title: 'Cross-Coupled NAND /S-/R Latch (74LS00)',
      width: 320,
      height: 145,
      gates: [
        { id: 'n1', kind: 'NAND', label: '74LS00 G1', x: 145, y: 40, inputs: ['/S', "Q'"], outputs: ['Q'] },
        { id: 'n2', kind: 'NAND', label: '74LS00 G2', x: 145, y: 105, inputs: ['/R', 'Q'], outputs: ["Q'"] },
      ],
      connections: [
        { from: 'Pin 3 (Q)', to: 'Pin 5 & L0' },
        { from: 'Pin 6 (Q\')', to: 'Pin 2 & L1' },
      ],
      caption: 'Idle state is /S=1, /R=1; dropping /S to 0 sets Q=1 while /S=/R=0 is excluded from pass criteria.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: '/S=0,/R=1' },
        { from: 'q1', to: 'q0', label: '/S=1,/R=0' },
        { from: 'q0', to: 'q0', label: '1,1 Hold' },
        { from: 'q1', to: 'q1', label: '1,1 Hold' },
      ],
      'Releasing /S=/R from 0,0 simultaneously to 1,1 triggers a race condition (X).'
    ),
    sequentialSteps: [
      { label: 'Set (/S=0, /R=1)', switches: { 0: '0', 1: '1' }, expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Hold Set (/S=1, /R=1)', switches: { 0: '1', 1: '1' }, expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Reset (/S=1, /R=0)', switches: { 0: '1', 1: '0' }, expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Hold Reset (/S=1, /R=1)', switches: { 0: '1', 1: '1' }, expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:SW_0', label: '/S (S0)' },
      { terminalId: 'P:SW_1', label: '/R (S1)' },
      { terminalId: 'P:LED_0', label: 'Q (L0)' },
      { terminalId: 'P:LED_1', label: "Q' (L1)" },
    ],
    hints: [
      'Use Gate 1 (Pins 1,2->3) and Gate 2 (Pins 4,5->6) of a single 74LS00.',
      'Wire S0 (/S) to Pin 1, S1 (/R) to Pin 4, then cross-couple Pin 3 (Q) -> Pin 5 and Pin 6 (Q\') -> Pin 2.',
      'Hold occurs when BOTH /S and /R are HIGH (1, 1), not LOW.',
    ],
    maxScore: 140,
  },

  // =========================================================================
  // 2. GATED SR & GATED D LATCH (74LS00)
  // =========================================================================
  {
    id: 'seq-gated-sr-latch',
    groupId: 'gated-latch',
    groupTitle: 'Gated SR & Gated D Latch',
    variant: 'gates',
    variantLabel: 'A: Gated SR Latch (74LS00)',
    domain: 'sequential',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7400'],
    objective:
      'Add an active-HIGH Enable (E) steering stage in front of a NAND SR latch using all 4 gates of one 74LS00 IC.',
    equations: ["S' = (S·E)'", "R' = (R·E)'", 'When E=0: holds Q regardless of S,R'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'S', description: 'Set S (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'R', description: 'Reset R (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: 'EN', description: 'Latch Enable E (Switch S2)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q', description: 'Output Q (LED L0)' },
      { terminalId: 'P:LED_1', symbol: "Q'", description: 'Output Q\' (LED L1)' },
    ],
    truthTable: {
      headers: ['EN (S2)', 'S (S0)', 'R (S1)', 'Q (L0)', "Q' (L1)"],
      rows: [
        ['0', 'X', 'X', 'Qprev', "Q'prev (Locked)"],
        ['1', '1', '0', '1', '0 (Set)'],
        ['1', '0', '1', '0', '1 (Reset)'],
        ['1', '0', '0', 'Qprev', "Q'prev (Hold)"],
      ],
    },
    gateDiagram: {
      title: '4-NAND Gated SR Latch (1×74LS00)',
      width: 320,
      height: 145,
      gates: [
        { id: 'g1', kind: 'NAND', label: 'G1 (S,EN)', x: 85, y: 40, inputs: ['S', 'EN'], outputs: ["/S"] },
        { id: 'g2', kind: 'NAND', label: 'G2 (R,EN)', x: 85, y: 105, inputs: ['R', 'EN'], outputs: ["/R"] },
        { id: 'g3', kind: 'NAND', label: 'G3 (Latch Q)', x: 225, y: 40, inputs: ['/S', "Q'"], outputs: ['Q'] },
        { id: 'g4', kind: 'NAND', label: 'G4 (Latch Q\')', x: 225, y: 105, inputs: ['/R', 'Q'], outputs: ["Q'"] },
      ],
      connections: [
        { from: 'G1, G2', to: 'Drive /S, /R of cross-coupled G3, G4' },
      ],
      caption: 'Level-sensitive latch: transparent whenever EN=1 and frozen whenever EN=0.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: 'EN=1,S=1,R=0' },
        { from: 'q1', to: 'q0', label: 'EN=1,S=0,R=1' },
        { from: 'q1', to: 'q1', label: 'EN=0 (any S,R)' },
      ],
      'When EN=0, both steering NANDs output 1, locking the output latch.'
    ),
    sequentialSteps: [
      { label: 'Set while EN=1 (S=1,R=0,EN=1)', switches: { 0: '1', 1: '0', 2: '1' }, expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Lock EN=0, change S=0,R=1 (Q must hold 1)', switches: { 0: '0', 1: '1', 2: '0' }, expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Enable Reset (S=0,R=1,EN=1)', switches: { 0: '0', 1: '1', 2: '1' }, expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Lock EN=0, change S=1,R=0 (Q must hold 0)', switches: { 0: '1', 1: '0', 2: '0' }, expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:SW_2', label: 'EN (S2)' },
      { terminalId: 'P:SW_0', label: 'S (S0)' },
      { terminalId: 'P:SW_1', label: 'R (S1)' },
      { terminalId: 'P:LED_0', label: 'Q (L0)' },
    ],
    hints: [
      'A Gated SR Latch uses Gates 1 & 2 on 74LS00 to NAND S and R with Enable (EN), feeding Gates 3 & 4 cross-coupled latch.',
      'Wire Pin 3 (1Y) -> Pin 9 (3A) and Pin 6 (2Y) -> Pin 12 (4A); cross-couple Pin 8 (3Y = Q) <-> Pin 13 (4B) and Pin 11 (4Y = Q\') <-> Pin 10 (3B).',
      'If EN=0 fails to hold Q, check that S2 goes to BOTH Pin 2 and Pin 5.',
    ],
    maxScore: 170,
  },
  {
    id: 'seq-gated-d-latch',
    groupId: 'gated-latch',
    groupTitle: 'Gated SR & Gated D Latch',
    variant: 'ic',
    variantLabel: 'B: Gated D Latch (Single 74LS00)',
    domain: 'sequential',
    tier: 'Beginner',
    buildable: true,
    requiredICs: ['7400'],
    objective:
      'Eliminate the forbidden SR state using a 4-NAND Gated D Latch on a single 74LS00: Q follows D while EN=1 and latches when EN=0.',
    equations: ["1Y = (D·EN)'", "2Y = (1Y·EN)'", 'Q = D when EN=1; Q = Qprev when EN=0'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'D', description: 'Data input D (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'EN', description: 'Gate Enable EN (Switch S1)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q', description: 'Latched Q (LED L0)' },
      { terminalId: 'P:LED_1', symbol: "Q'", description: 'Latched Q\' (LED L1)' },
    ],
    truthTable: {
      headers: ['EN (S1)', 'D (S0)', 'Q (L0)', "Q' (L1)"],
      rows: [
        ['1', '0', '0', '1 (Transparent 0)'],
        ['1', '1', '1', '0 (Transparent 1)'],
        ['0', 'X', 'Qprev', "Q'prev (Hold)"],
      ],
    },
    gateDiagram: {
      title: '4-NAND Gated D Latch (1×74LS00)',
      width: 320,
      height: 145,
      gates: [
        { id: 'g1', kind: 'NAND', label: 'G1', x: 85, y: 40, inputs: ['D', 'EN'], outputs: ["S'"] },
        { id: 'g2', kind: 'NAND', label: 'G2', x: 85, y: 105, inputs: ["S'", 'EN'], outputs: ["R'"] },
        { id: 'g3', kind: 'NAND', label: 'G3 (Q)', x: 225, y: 40, inputs: ["S'", "Q'"], outputs: ['Q'] },
        { id: 'g4', kind: 'NAND', label: 'G4 (Q\')', x: 225, y: 105, inputs: ["R'", 'Q'], outputs: ["Q'"] },
      ],
      connections: [
        { from: 'Pin 3 (1Y)', to: 'Pin 4 (2A) AND Pin 9 (3A)' },
      ],
      caption: 'Feeding G1 output (S\') into G2 along with EN avoids a separate inverter IC!',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: 'EN=1,D=1' },
        { from: 'q1', to: 'q0', label: 'EN=1,D=0' },
        { from: 'q0', to: 'q0', label: 'EN=0' },
        { from: 'q1', to: 'q1', label: 'EN=0' },
      ],
      'Zero forbidden states: /S and /R are guaranteed complementary whenever EN=1.'
    ),
    sequentialSteps: [
      { label: 'Transparent 1 (D=1, EN=1)', switches: { 0: '1', 1: '1' }, expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Latch 1 while D drops (D=0, EN=0)', switches: { 0: '0', 1: '0' }, expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Transparent 0 (D=0, EN=1)', switches: { 0: '0', 1: '1' }, expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Latch 0 while D rises (D=1, EN=0)', switches: { 0: '1', 1: '0' }, expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:SW_1', label: 'EN (S1)' },
      { terminalId: 'P:SW_0', label: 'D (S0)' },
      { terminalId: 'P:LED_0', label: 'Q (L0)' },
      { terminalId: 'P:LED_1', label: "Q' (L1)" },
    ],
    hints: [
      'A single 74LS00 builds a full Gated D Latch when Gate 2 receives (1Y, EN) instead of a separate inverter.',
      'Connect S0 (D)->Pin 1, S1 (EN)->Pins 2 & 5, Pin 3->Pin 4 & Pin 9, Pin 6->Pin 12.',
      'Cross-couple Gates 3 & 4 (Pin 8->Pin 13 & L0; Pin 11->Pin 10 & L1).',
    ],
    maxScore: 160,
  },

  // =========================================================================
  // 3. D FLIP-FLOP (A: Master-Slave 2×7400 + 7404, B: 74LS74)
  // =========================================================================
  {
    id: 'seq-d-ff-gates',
    groupId: 'd-flip-flop',
    groupTitle: 'Edge-Triggered D Flip-Flop',
    variant: 'gates',
    variantLabel: 'A: Master-Slave D-FF (2×7400 + 7404)',
    domain: 'sequential',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7400', '7404'],
    objective:
      'Construct a negative-edge Master-Slave D Flip-Flop from two gated NAND latches (2×74LS00) and a 74LS04 inverter IC.',
    equations: ['Master tracks D while CLK=1', 'Slave captures Master on falling edge CLK: 1 → 0'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'D', description: 'Data input D (Switch S0)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q', description: 'Slave output Q (LED L0)' },
      { terminalId: 'P:LED_1', symbol: "Q'", description: 'Slave output Q\' (LED L1)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    truthTable: {
      headers: ['CLK Edge', 'D (S0)', 'Qnext (L0)', "Q'next (L1)"],
      rows: [
        ['1 (High)', '0 / 1', 'Qprev (Slave locked)', "Q'prev"],
        ['1 → 0 (↓)', '0', '0', '1'],
        ['1 → 0 (↓)', '1', '1', '0'],
      ],
    },
    gateDiagram: {
      title: 'Master-Slave D Flip-Flop (Negative-Edge)',
      width: 320,
      height: 145,
      gates: [
        { id: 'inv', kind: 'NOT', label: '74LS04', x: 65, y: 105, inputs: ['D, CLK'], outputs: ["D', CLK'"] },
        { id: 'm', kind: 'IC_BOX', label: 'Master (7400 #1)', x: 155, y: 55, inputs: ['D, D\', CLK'], outputs: ['Qm, Qm\''] },
        { id: 's', kind: 'IC_BOX', label: 'Slave (7400 #2)', x: 260, y: 55, inputs: ['Qm, Qm\', CLK\''], outputs: ['Q, Q\''] },
      ],
      connections: [
        { from: 'P:CLK_OUT', to: 'Master CLK & 7404 IN -> CLK\' -> Slave' },
      ],
      caption: 'Master is transparent at CLK=1; when CLK drops 1→0, Master freezes first and Slave opens cleanly.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: '↓ D=1' },
        { from: 'q1', to: 'q0', label: '↓ D=0' },
        { from: 'q0', to: 'q0', label: '↓ D=0' },
        { from: 'q1', to: 'q1', label: '↓ D=1' },
      ],
      'Unlike a transparent latch, changing D while CLK=0 does not alter Q until the next falling clock edge.'
    ),
    sequentialSteps: [
      { label: 'Falling edge with D=1 -> Q=1', switches: { 0: '1' }, clockEdge: 'pulse_high_low', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Change D=0 while CLK=0 (must hold 1)', switches: { 0: '0' }, clockLevel: '0', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Falling edge with D=0 -> Q=0', switches: { 0: '0' }, clockEdge: 'pulse_high_low', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Change D=1 while CLK=0 (must hold 0)', switches: { 0: '1' }, clockLevel: '0', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CLK' },
      { terminalId: 'P:SW_0', label: 'D (S0)' },
      { terminalId: 'P:LED_0', label: 'Q (L0)' },
      { terminalId: 'P:LED_1', label: "Q' (L1)" },
    ],
    hints: [
      'Place two 74LS00 ICs (Master and Slave) plus one 74LS04 (to invert D -> D\' and CLK -> CLK\').',
      'Wire Master (7400 #1) as a Gated SR latch with S=D, R=D\', EN=CLK; feed its outputs (Qm, Qm\') into Slave (7400 #2) enabled by CLK\'.',
      'Remember CLK=1 loads Master and CLK=0 transfers to Slave (falling-edge triggered).',
    ],
    maxScore: 240,
  },
  {
    id: 'seq-d-ff-ic',
    groupId: 'd-flip-flop',
    groupTitle: 'Edge-Triggered D Flip-Flop',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS74 Positive-Edge)',
    domain: 'sequential',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7474'],
    objective:
      'Wire Flip-Flop 1 of a 74LS74 Dual Positive-Edge D Flip-Flop with active-LOW /1PRE & /1CLR tied HIGH (+5V).',
    equations: ['Qnext = D on rising edge CLK (0 → 1) when /PRE = /CLR = 1'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '1D', description: 'Data input 1D (S0 -> Pin 2)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: '1Q', description: 'Output 1Q (Pin 5 -> L0)' },
      { terminalId: 'P:LED_1', symbol: '/1Q', description: 'Output /1Q (Pin 6 -> L1)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Tie /1CLR (Pin 1) and /1PRE (Pin 4) to +5V HIGH!',
      'Wire P:CLK_OUT -> 1CLK (Pin 3)',
    ],
    truthTable: {
      headers: ['/PRE', '/CLR', '1CLK', '1D (S0)', '1Q (L0)', '/1Q (L1)'],
      rows: [
        ['1', '1', '↑ (0→1)', '0', '0', '1'],
        ['1', '1', '↑ (0→1)', '1', '1', '0'],
        ['1', '1', '0 / 1 / ↓', 'X', 'Qprev', '/Qprev'],
      ],
    },
    gateDiagram: {
      title: '74LS74 Flip-Flop 1 (Positive-Edge)',
      width: 320,
      height: 145,
      gates: [
        {
          id: 'ff74',
          kind: 'FF',
          label: '74LS74 (FF1)',
          x: 160,
          y: 72,
          inputs: ['1D (Pin 2)', '1CLK ↑ (Pin 3)', '/PRE=4, /CLR=1 (+5V)'],
          outputs: ['1Q (5->L0)', '/1Q (6->L1)'],
        },
      ],
      connections: [{ from: 'Pin 14=+5V', to: 'Pin 7=GND' }],
      caption: 'Captures 1D exclusively on the rising edge (LOW → HIGH) of CLK OUT.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: '↑ D=1' },
        { from: 'q1', to: 'q0', label: '↑ D=0' },
        { from: 'q0', to: 'q0', label: '↑ D=0' },
        { from: 'q1', to: 'q1', label: '↑ D=1' },
      ],
      'Active-LOW /1PRE (Pin 4) and /1CLR (Pin 1) must be +5V or asynchronous set/clear overrides the clock.'
    ),
    sequentialSteps: [
      { label: 'Rising edge D=1 -> Q=1', switches: { 0: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Change D=0 while CLK=1 (holds 1)', switches: { 0: '0' }, clockLevel: '1', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Falling edge D=0 (holds 1)', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Rising edge D=0 -> Q=0', switches: { 0: '0' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: '1CLK' },
      { terminalId: 'P:SW_0', label: '1D (S0)' },
      { terminalId: 'P:LED_0', label: '1Q (L0)' },
      { terminalId: 'P:LED_1', label: '/1Q (L1)' },
    ],
    hints: [
      '74LS74 Flip-Flop 1 uses Pins 1–6 (plus Pin 14 VCC, Pin 7 GND).',
      'Tie Pin 1 (/1CLR) and Pin 4 (/1PRE) to +5V so asynchronous preset/clear do not stay active.',
      'Wire S0 -> Pin 2 (1D), P:CLK_OUT -> Pin 3 (1CLK), Pin 5 (1Q) -> L0, Pin 6 (/1Q) -> L1.',
    ],
    maxScore: 150,
  },

  // =========================================================================
  // 4. JK FLIP-FLOP (A: 7474 + Gates Excitation, B: 74LS112 Negative-Edge)
  // =========================================================================
  {
    id: 'seq-jk-ff-gates',
    groupId: 'jk-flip-flop',
    groupTitle: 'JK Flip-Flop',
    variant: 'gates',
    variantLabel: 'A: JK via D-FF Excitation (7474+7404+7408+7432)',
    domain: 'sequential',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7474', '7404', '7408', '7432'],
    objective:
      'Synthesize a positive-edge JK Flip-Flop from a 74LS74 D-FF using its characteristic equation D = J·Q\' + K\'·Q, plus active-LOW /CLR reset.',
    equations: ["D = (J · /Q) + (K' · Q)", 'J=K=1 toggles Q on ↑CLK; S2=0 resets Q=0'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'J', description: 'J input (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: 'K', description: 'K input (Switch S1)' },
      { terminalId: 'P:SW_2', symbol: '/CLR', description: 'Async Clear /1CLR (Switch S2: 0=Clear, 1=Run)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q', description: 'Output 1Q (LED L0)' },
      { terminalId: 'P:LED_1', symbol: '/Q', description: 'Output /1Q (LED L1)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: ['Tie /1PRE (Pin 4 of 74LS74) to +5V HIGH; wire S2 -> /1CLR (Pin 1)'],
    truthTable: {
      headers: ['/CLR (S2)', 'CLK', 'J (S0)', 'K (S1)', 'Qnext (L0)'],
      rows: [
        ['0', 'X', 'X', 'X', '0 (Async Reset)'],
        ['1', '↑', '0', '0', 'Qprev (Hold)'],
        ['1', '↑', '1', '0', '1 (Set)'],
        ['1', '↑', '0', '1', '0 (Reset)'],
        ['1', '↑', '1', '1', "Q'prev (Toggle)"],
      ],
    },
    gateDiagram: {
      title: 'JK Flip-Flop from D Flip-Flop (D = J·Q\' + K\'·Q)',
      width: 320,
      height: 145,
      gates: [
        { id: 'inv', kind: 'NOT', label: '7404 (K\')', x: 65, y: 105, inputs: ['K'], outputs: ["K'"] },
        { id: 'and', kind: 'AND', label: '7408 (×2)', x: 135, y: 72, inputs: ['J·Q\'', "K'·Q"], outputs: ['T1, T2'] },
        { id: 'or', kind: 'OR', label: '7432', x: 205, y: 72, inputs: ['T1, T2'], outputs: ['1D'] },
        { id: 'ff', kind: 'FF', label: '74LS74', x: 275, y: 72, inputs: ['1D, ↑CLK'], outputs: ['Q, /Q'] },
      ],
      connections: [{ from: 'Feedback', to: 'Pin 5 (Q) -> AND2, Pin 6 (/Q) -> AND1' }],
      caption: 'Uses excitation logic around 74LS74 to eliminate race-around while realizing full JK behavior.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: 'J=1,K=0 / 1,1' },
        { from: 'q1', to: 'q0', label: 'J=0,K=1 / 1,1' },
        { from: 'q0', to: 'q0', label: 'J=0' },
        { from: 'q1', to: 'q1', label: 'K=0' },
      ],
      'Pulse S2 (/CLR) LOW once to clear power-up X before testing Hold/Toggle.'
    ),
    sequentialSteps: [
      { label: 'Async Clear (S2=0)', switches: { 0: '0', 1: '0', 2: '0' }, clockLevel: '0', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Set (J=1, K=0) on ↑CLK', switches: { 0: '1', 1: '0', 2: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Hold (J=0, K=0) on ↑CLK', switches: { 0: '0', 1: '0', 2: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Toggle 1->0 (J=1, K=1) on ↑CLK', switches: { 0: '1', 1: '1', 2: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Toggle 0->1 (J=1, K=1) on ↑CLK', switches: { 0: '1', 1: '1', 2: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Reset (J=0, K=1) on ↑CLK', switches: { 0: '0', 1: '1', 2: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CLK' },
      { terminalId: 'P:SW_0', label: 'J (S0)' },
      { terminalId: 'P:SW_1', label: 'K (S1)' },
      { terminalId: 'P:LED_0', label: 'Q (L0)' },
    ],
    hints: [
      'Implement D = (J · /Q) + (K\' · Q): invert K with 74LS04, multiply pairs with 74LS08, sum with 74LS32 into 74LS74 Pin 2 (1D).',
      'Tie /1PRE (Pin 4) to +5V and wire S2 to /1CLR (Pin 1) so S2=0 resets Q=0 cleanly from power-up.',
      'Feed Pin 5 (1Q) -> L0 & K\'-AND gate, and Pin 6 (/1Q) -> L1 & J-AND gate.',
    ],
    maxScore: 240,
  },
  {
    id: 'seq-jk-ff-ic',
    groupId: 'jk-flip-flop',
    groupTitle: 'JK Flip-Flop',
    variant: 'ic',
    variantLabel: 'B: Dedicated IC (74LS112 Negative-Edge)',
    domain: 'sequential',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['74112'],
    objective:
      'Wire Flip-Flop 1 of a 74LS112 Dual Negative-Edge JK Flip-Flop and verify Hold, Set, Reset, and Toggle modes.',
    equations: ['Triggers on falling edge CLK (1 → 0)', 'J=K=1 toggles Q ← Q\''],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '1J', description: 'J input (S0 -> Pin 3)' },
      { terminalId: 'P:SW_1', symbol: '1K', description: 'K input (S1 -> Pin 2)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: '1Q', description: 'Output 1Q (Pin 5 -> L0)' },
      { terminalId: 'P:LED_1', symbol: '/1Q', description: 'Output /1Q (Pin 6 -> L1)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Tie /1PRE (Pin 4) and /1CLR (Pin 15) to +5V HIGH!',
      'Power: Pin 16 = +5V VCC, Pin 8 = GND',
    ],
    truthTable: {
      headers: ['1CLK', '1J (S0)', '1K (S1)', '1Qnext (L0)', '/1Qnext (L1)'],
      rows: [
        ['↓ (1→0)', '0', '0', 'Qprev', '/Qprev (Hold)'],
        ['↓ (1→0)', '1', '0', '1', '0 (Set)'],
        ['↓ (1→0)', '0', '1', '0', '1 (Reset)'],
        ['↓ (1→0)', '1', '1', '/Qprev', 'Qprev (Toggle)'],
      ],
    },
    gateDiagram: {
      title: '74LS112 Flip-Flop 1 (Negative-Edge JK)',
      width: 320,
      height: 145,
      gates: [
        {
          id: 'ff112',
          kind: 'FF',
          label: '74LS112 (FF1)',
          x: 160,
          y: 72,
          inputs: ['1J (3), 1K (2)', '1CLK ↓ (Pin 1)', '/PRE=4, /CLR=15 (+5V)'],
          outputs: ['1Q (5->L0)', '/1Q (6->L1)'],
        },
      ],
      connections: [{ from: 'Pin 16=+5V', to: 'Pin 8=GND' }],
      caption: 'Note 74LS112 is 16-pin DIP and triggers on FALLING edge (HIGH → LOW) of Pin 1.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: '↓ J=1,K=0 / 1,1' },
        { from: 'q1', to: 'q0', label: '↓ J=0,K=1 / 1,1' },
        { from: 'q0', to: 'q0', label: '↓ J=0' },
        { from: 'q1', to: 'q1', label: '↓ K=0' },
      ],
      'Falling-edge clock updates Q cleanly on every 1→0 transition of CLK OUT.'
    ),
    sequentialSteps: [
      { label: 'Set (J=1, K=0) on ↓CLK', switches: { 0: '1', 1: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Hold (J=0, K=0) on ↓CLK', switches: { 0: '0', 1: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Toggle 1->0 (J=1, K=1) on ↓CLK', switches: { 0: '1', 1: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Toggle 0->1 (J=1, K=1) on ↓CLK', switches: { 0: '1', 1: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Reset (J=0, K=1) on ↓CLK', switches: { 0: '0', 1: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: '1CLK' },
      { terminalId: 'P:SW_0', label: '1J (S0)' },
      { terminalId: 'P:SW_1', label: '1K (S1)' },
      { terminalId: 'P:LED_0', label: '1Q (L0)' },
    ],
    hints: [
      '74LS112 is a 16-pin IC (Pin 16=+5V, Pin 8=GND). Tie BOTH /1PRE (Pin 4) and /1CLR (Pin 15) to +5V.',
      'Wire 1CLK (Pin 1) <- P:CLK_OUT, 1K (Pin 2) <- S1, 1J (Pin 3) <- S0.',
      'Connect Pin 5 (1Q) -> L0 and Pin 6 (/1Q) -> L1; remember changes occur when clock drops HIGH -> LOW.',
    ],
    maxScore: 160,
  },

  // =========================================================================
  // 5. T FLIP-FLOP (A: 7474 + 7486, B: 74112 J=K=T)
  // =========================================================================
  {
    id: 'seq-t-ff-gates',
    groupId: 't-flip-flop',
    groupTitle: 'T (Toggle) Flip-Flop',
    variant: 'gates',
    variantLabel: 'A: D-FF + XOR (74LS74 + 74LS86)',
    domain: 'sequential',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['7474', '7486'],
    objective:
      'Convert a 74LS74 D Flip-Flop into a divide-by-2 Toggle Flip-Flop using an XOR feedback gate (D = T ⊕ Q).',
    equations: ['D = T ⊕ Q', 'Qnext = Q\' when T=1 on ↑CLK; Qnext = Q when T=0'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'T', description: 'Toggle enable T (Switch S0)' },
      { terminalId: 'P:SW_1', symbol: '/CLR', description: 'Async Reset /1CLR (S1: 0=Clear Q=0, 1=Run)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q', description: 'Output 1Q (LED L0)' },
      { terminalId: 'P:LED_1', symbol: '/Q', description: 'Output /1Q (LED L1)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: ['Tie /1PRE (Pin 4 of 74LS74) to +5V; wire S1 -> /1CLR (Pin 1)'],
    truthTable: {
      headers: ['/CLR (S1)', 'CLK', 'T (S0)', 'Qnext (L0)'],
      rows: [
        ['0', 'X', 'X', '0 (Reset)'],
        ['1', '↑', '0', 'Qprev (Hold)'],
        ['1', '↑', '1', "Q'prev (Toggle ÷2)"],
      ],
    },
    gateDiagram: {
      title: 'T Flip-Flop from 74LS74 + 74LS86',
      width: 320,
      height: 145,
      gates: [
        { id: 'xor', kind: 'XOR', label: '74LS86', x: 105, y: 72, inputs: ['T (S0)', 'Q (fb)'], outputs: ['1D'] },
        { id: 'ff', kind: 'FF', label: '74LS74', x: 235, y: 72, inputs: ['1D, ↑CLK', '/CLR (S1)'], outputs: ['Q, /Q'] },
      ],
      connections: [{ from: 'Pin 5 (1Q)', to: '74LS86 Pin 2 feedback & L0' }],
      caption: 'At T=1, frequency of Q is exactly f_CLK / 2 (fundamental counter building block).',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: '↑ T=1' },
        { from: 'q1', to: 'q0', label: '↑ T=1' },
        { from: 'q0', to: 'q0', label: '↑ T=0' },
        { from: 'q1', to: 'q1', label: '↑ T=0' },
      ],
      'Pulse S1 (/CLR) LOW once to clear power-up X before toggling.'
    ),
    sequentialSteps: [
      { label: 'Reset Q=0 via /CLR (S1=0)', switches: { 0: '0', 1: '0' }, clockLevel: '0', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Hold 0 (T=0, S1=1) on ↑CLK', switches: { 0: '0', 1: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Toggle 0->1 (T=1) on ↑CLK', switches: { 0: '1', 1: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Hold 1 (T=0) on ↑CLK', switches: { 0: '0', 1: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Toggle 1->0 (T=1) on ↑CLK', switches: { 0: '1', 1: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CLK' },
      { terminalId: 'P:SW_0', label: 'T (S0)' },
      { terminalId: 'P:LED_0', label: 'Q (L0)' },
      { terminalId: 'P:LED_1', label: '/Q (L1)' },
    ],
    hints: [
      'Compute D = T ⊕ Q using Gate 1 of 74LS86 (Pins 1, 2 -> Pin 3) and feed Pin 3 into 74LS74 Pin 2 (1D).',
      'Tie /1PRE (Pin 4) to +5V, wire S1 to /1CLR (Pin 1), and wire P:CLK_OUT to 1CLK (Pin 3).',
      'Make sure Pin 5 (1Q) connects BOTH to L0 and back to 74LS86 Pin 2!',
    ],
    maxScore: 170,
  },
  {
    id: 'seq-t-ff-ic',
    groupId: 't-flip-flop',
    groupTitle: 'T (Toggle) Flip-Flop',
    variant: 'ic',
    variantLabel: 'B: JK T-Mode (74LS112 J=K=T)',
    domain: 'sequential',
    tier: 'Intermediate',
    buildable: true,
    requiredICs: ['74112'],
    objective:
      'Configure a 74LS112 JK Flip-Flop as a negative-edge T Flip-Flop by tying 1J and 1K together to Switch S0 (T).',
    equations: ['J = K = T -> Qnext = T ⊕ Q on ↓CLK'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'T', description: 'T -> both 1J (Pin 3) & 1K (Pin 2)' },
      { terminalId: 'P:SW_1', symbol: '/CLR', description: 'Async Reset /1CLR (S1 -> Pin 15: 0=Clear, 1=Run)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: '1Q', description: 'Output 1Q (Pin 5 -> L0)' },
      { terminalId: 'P:LED_1', symbol: '/1Q', description: 'Output /1Q (Pin 6 -> L1)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: ['Tie /1PRE (Pin 4) to +5V; tie 1J (Pin 3) and 1K (Pin 2) together to S0'],
    truthTable: {
      headers: ['/CLR (S1)', '1CLK', 'T (S0)', '1Qnext (L0)'],
      rows: [
        ['0', 'X', 'X', '0 (Reset)'],
        ['1', '↓', '0', 'Qprev (Hold)'],
        ['1', '↓', '1', '/Qprev (Toggle)'],
      ],
    },
    gateDiagram: {
      title: '74LS112 Configured as T Flip-Flop',
      width: 320,
      height: 145,
      gates: [
        {
          id: 't112',
          kind: 'FF',
          label: '74LS112 (J=K=T)',
          x: 160,
          y: 72,
          inputs: ['1J=1K=T (S0)', '1CLK ↓ (Pin 1)', '/CLR (S1->15)'],
          outputs: ['1Q (5->L0)', '/1Q (6->L1)'],
        },
      ],
      connections: [{ from: '/1PRE (Pin 4)', to: '+5V HIGH' }],
      caption: 'Zero external gates needed: tying J=K=T makes a JK flip-flop act directly as a T flip-flop.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q=0', x: 80, y: 70 },
        { id: 'q1', label: 'Q=1', x: 240, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: '↓ T=1' },
        { from: 'q1', to: 'q0', label: '↓ T=1' },
        { from: 'q0', to: 'q0', label: '↓ T=0' },
        { from: 'q1', to: 'q1', label: '↓ T=0' },
      ],
      'Toggle frequency equals half the falling clock frequency.'
    ),
    sequentialSteps: [
      { label: 'Reset Q=0 via /CLR (S1=0)', switches: { 0: '0', 1: '0' }, clockLevel: '1', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Hold 0 (T=0) on ↓CLK', switches: { 0: '0', 1: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
      { label: 'Toggle 0->1 (T=1) on ↓CLK', switches: { 0: '1', 1: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Hold 1 (T=0) on ↓CLK', switches: { 0: '0', 1: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0' } },
      { label: 'Toggle 1->0 (T=1) on ↓CLK', switches: { 0: '1', 1: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: '1CLK' },
      { terminalId: 'P:SW_0', label: 'T (S0)' },
      { terminalId: 'P:LED_0', label: '1Q (L0)' },
      { terminalId: 'P:LED_1', label: '/1Q (L1)' },
    ],
    hints: [
      'Jumper Pin 2 (1K) and Pin 3 (1J) together and connect them to S0.',
      'Wire S1 to Pin 15 (/1CLR) and tie Pin 4 (/1PRE) to +5V.',
      'Connect P:CLK_OUT -> Pin 1 (1CLK), Pin 5 -> L0, Pin 6 -> L1.',
    ],
    maxScore: 150,
  },

  // =========================================================================
  // 6. ASYNCHRONOUS & DEDICATED COUNTERS (3-Bit Ripple 2×74112, 4-Bit 74LS93)
  // =========================================================================
  {
    id: 'seq-async-counter-gates',
    groupId: 'async-counter',
    groupTitle: 'Asynchronous Ripple Up-Counter',
    variant: 'gates',
    variantLabel: 'A: 3-Bit Ripple Counter (2×74LS112)',
    domain: 'sequential',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['74112'],
    objective:
      'Cascade three negative-edge JK Toggle flip-flops (2×74LS112) as a 3-bit asynchronous Up Counter (0→1→2→3→4→5→6→7→0).',
    equations: ['CLK0 = CLK_OUT', 'CLK1 = Q0 (↓Q0 clocks stage 1)', 'CLK2 = Q1 (↓Q1 clocks stage 2)'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '/CLR', description: 'Master Async Clear (S0 -> all /CLR: 0=Reset 000, 1=Count)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q0', description: 'Bit 0 LSB (U1 FF1 Q -> L0)' },
      { terminalId: 'P:LED_1', symbol: 'Q1', description: 'Bit 1 (U1 FF2 Q -> L1)' },
      { terminalId: 'P:LED_2', symbol: 'Q2', description: 'Bit 2 MSB (U2 FF1 Q -> L2)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Tie all J, K, and /PRE pins (on all 3 active FFs) to +5V HIGH',
      'Wire S0 -> all three /CLR pins (/1CLR=Pin 15, /2CLR=Pin 14)',
    ],
    truthTable: {
      headers: ['Clock Pulse', 'Q2 (L2)', 'Q1 (L1)', 'Q0 (L0)', 'Count'],
      rows: [
        ['Reset (/CLR=0)', '0', '0', '0', '0'],
        ['Pulse 1 (↓)', '0', '0', '1', '1'],
        ['Pulse 2 (↓)', '0', '1', '0', '2'],
        ['Pulse 3 (↓)', '0', '1', '1', '3'],
        ['Pulse 4 (↓)', '1', '0', '0', '4'],
      ],
    },
    gateDiagram: {
      title: '3-Bit Ripple Up-Counter (Falling-Edge Cascade)',
      width: 320,
      height: 145,
      gates: [
        { id: 'f0', kind: 'FF', label: 'FF0 (U1.1)', x: 65, y: 72, inputs: ['J=K=1', 'CLK'], outputs: ['Q0->L0'] },
        { id: 'f1', kind: 'FF', label: 'FF1 (U1.2)', x: 160, y: 72, inputs: ['J=K=1', 'Q0'], outputs: ['Q1->L1'] },
        { id: 'f2', kind: 'FF', label: 'FF2 (U2.1)', x: 255, y: 72, inputs: ['J=K=1', 'Q1'], outputs: ['Q2->L2'] },
      ],
      connections: [{ from: 'Q0 -> CLK1 (Pin 13)', to: 'Q1 -> U2 CLK0 (Pin 1)' }],
      caption: 'Because 74LS112 is falling-edge triggered, feeding Q directly into the next CLK produces an UP counter!',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 's0', label: '000', x: 45, y: 35 },
        { id: 's1', label: '001', x: 120, y: 35 },
        { id: 's2', label: '010', x: 195, y: 35 },
        { id: 's3', label: '011', x: 270, y: 35 },
        { id: 's4', label: '100', x: 270, y: 105 },
        { id: 's5', label: '101', x: 195, y: 105 },
        { id: 's6', label: '110', x: 120, y: 105 },
        { id: 's7', label: '111', x: 45, y: 105 },
      ],
      [
        { from: 's0', to: 's1', label: '↓' },
        { from: 's1', to: 's2', label: '↓' },
        { from: 's2', to: 's3', label: '↓' },
        { from: 's3', to: 's4', label: '↓' },
        { from: 's4', to: 's5', label: '↓' },
        { from: 's5', to: 's6', label: '↓' },
        { from: 's6', to: 's7', label: '↓' },
        { from: 's7', to: 's0', label: '↓' },
      ],
      '8-state Mod-8 binary up-counter with ripple propagation delay across stages.'
    ),
    sequentialSteps: [
      { label: 'Reset 000 (/CLR=0)', switches: { 0: '0' }, clockLevel: '1', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0' } },
      { label: 'Pulse 1 -> 001 (1)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '0' } },
      { label: 'Pulse 2 -> 010 (2)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '0' } },
      { label: 'Pulse 3 -> 011 (3)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '0' } },
      { label: 'Pulse 4 -> 100 (4)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '1' } },
      { label: 'Pulse 5 -> 101 (5)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CLK' },
      { terminalId: 'P:LED_0', label: 'Q0 (L0)' },
      { terminalId: 'P:LED_1', label: 'Q1 (L1)' },
      { terminalId: 'P:LED_2', label: 'Q2 (L2)' },
    ],
    hints: [
      'Use U1 (FF1 & FF2) and U2 (FF1) of 74LS112, wiring every J, K, and /PRE pin to +5V for constant Toggle mode.',
      'Tie all three /CLR pins (U1 Pin 15, U1 Pin 14, U2 Pin 15) together to S0 so S0=0 clears the counter to 000.',
      'Cascade clocks: P:CLK_OUT -> U1 Pin 1; U1 Pin 5 (Q0) -> U1 Pin 13 (2CLK) & L0; U1 Pin 9 (Q1) -> U2 Pin 1 & L1; U2 Pin 5 (Q2) -> L2.',
    ],
    maxScore: 260,
  },
  {
    id: 'seq-async-counter-ic',
    groupId: 'async-counter',
    groupTitle: 'Asynchronous Ripple Up-Counter',
    variant: 'ic',
    variantLabel: 'B: Dedicated 4-Bit IC (74LS93)',
    domain: 'sequential',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['7493'],
    objective:
      'Configure a single 74LS93 4-bit binary ripple counter IC to count 0 through 15 with master reset R0(1)/R0(2) controlled by S0.',
    equations: ['QA (Pin 12) -> CKB (Pin 1)', 'Count = {QD, QC, QB, QA} increments on ↓CLK'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'CLR', description: 'Active-HIGH Reset R0 (S0 -> Pins 2 & 3: 1=Clear, 0=Count)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'QA', description: 'Bit 0 LSB (Pin 12 -> L0)' },
      { terminalId: 'P:LED_1', symbol: 'QB', description: 'Bit 1 (Pin 9 -> L1)' },
      { terminalId: 'P:LED_2', symbol: 'QC', description: 'Bit 2 (Pin 8 -> L2)' },
      { terminalId: 'P:LED_3', symbol: 'QD', description: 'Bit 3 MSB (Pin 11 -> L3)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Non-standard power: Pin 5 = +5V VCC, Pin 10 = GND!',
      'Cascade QA (Pin 12) -> CKB (Pin 1)',
      'Wire P:CLK_OUT -> CKA (Pin 14)',
    ],
    truthTable: {
      headers: ['R0 (S0)', 'Clock', 'QD QC QB QA (L3..L0)', 'Decimal'],
      rows: [
        ['1', 'X', '0 0 0 0', '0 (Reset)'],
        ['0', 'Pulse 1 (↓)', '0 0 0 1', '1'],
        ['0', 'Pulse 2 (↓)', '0 0 1 0', '2'],
        ['0', 'Pulse 4 (↓)', '0 1 0 0', '4'],
        ['0', 'Pulse 8 (↓)', '1 0 0 0', '8'],
      ],
    },
    gateDiagram: {
      title: '74LS93 4-Bit Ripple Counter (Mod-16)',
      width: 320,
      height: 145,
      gates: [
        {
          id: 'u93',
          kind: 'IC_BOX',
          label: '74LS93',
          x: 160,
          y: 72,
          inputs: ['CKA (14)<-CLK', 'CKB (1)<-QA (12)', 'R0(1,2)=Pins 2,3<-S0'],
          outputs: ['QA(12), QB(9)', 'QC(8), QD(11)'],
        },
      ],
      connections: [{ from: 'Pin 5 = +5V', to: 'Pin 10 = GND (Pins 4,6,7,13=NC)' }],
      caption: 'Note non-standard Pin 5 (+5V) / Pin 10 (GND) and external QA -> CKB cascade jumper.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'c0', label: '0', x: 55, y: 70 },
        { id: 'c1', label: '1', x: 120, y: 35 },
        { id: 'c2', label: '...', x: 195, y: 35 },
        { id: 'c15', label: '15', x: 265, y: 70 },
      ],
      [
        { from: 'c0', to: 'c1', label: '↓' },
        { from: 'c1', to: 'c2', label: '↓' },
        { from: 'c2', to: 'c15', label: '↓' },
        { from: 'c15', to: 'c0', label: '↓ (Rollover)' },
      ],
      'Counts 0..15 in full binary when both R0(1) and R0(2) are LOW.'
    ),
    sequentialSteps: [
      { label: 'Clear to 0000 (S0=1)', switches: { 0: '1' }, clockLevel: '1', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 1 -> 0001 (1)', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 2 -> 0010 (2)', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 3 -> 0011 (3)', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 4 -> 0100 (4)', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '1', 'P:LED_3': '0' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CKA' },
      { terminalId: 'P:LED_0', label: 'QA (L0)' },
      { terminalId: 'P:LED_1', label: 'QB (L1)' },
      { terminalId: 'P:LED_2', label: 'QC (L2)' },
      { terminalId: 'P:LED_3', label: 'QD (L3)' },
    ],
    hints: [
      '74LS93 power pins are Pin 5 (+5V) and Pin 10 (GND) — not Pins 14/7!',
      'Jumper QA (Pin 12) to CKB (Pin 1) to chain the ÷2 and ÷8 sections into a full 4-bit counter.',
      'Wire S0 to BOTH R0(1) (Pin 2) and R0(2) (Pin 3), P:CLK_OUT -> Pin 14 (CKA), and Pins 12, 9, 8, 11 -> L0..L3.',
    ],
    maxScore: 200,
  },

  // =========================================================================
  // 7. MOD-6 (7493) & MOD-10 BCD DECADE (7490)
  // =========================================================================
  {
    id: 'seq-mod6-7493',
    groupId: 'mod-counters',
    groupTitle: 'Mod-6 & Mod-10 (BCD Decade) Counters',
    variant: 'gates',
    variantLabel: 'A: Mod-6 Counter (74LS93 Reset Feedback)',
    domain: 'sequential',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['7493'],
    objective:
      'Truncate a 74LS93 binary counter to Modulus-6 (counts 0→1→2→3→4→5→0) using its built-in R0(1)·R0(2) NAND reset on state 6 (0110).',
    equations: ['Reset triggers asynchronously at Q = 0110 (6) when QB=1 and QC=1', 'QA (Pin 12) -> CKB (Pin 1)'],
    inputs: [],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'QA', description: 'LSB QA (Pin 12 -> L0)' },
      { terminalId: 'P:LED_1', symbol: 'QB', description: 'Bit 1 QB (Pin 9 -> L1)' },
      { terminalId: 'P:LED_2', symbol: 'QC', description: 'Bit 2 QC (Pin 8 -> L2)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Pin 5 = +5V, Pin 10 = GND',
      'Cascade QA (Pin 12) -> CKB (Pin 1)',
      'Feedback Reset: QB (Pin 9) -> R0(1) (Pin 2), QC (Pin 8) -> R0(2) (Pin 3)',
    ],
    truthTable: {
      headers: ['Clock Pulse', 'QC (L2)', 'QB (L1)', 'QA (L0)', 'State'],
      rows: [
        ['Start', '0', '0', '0', '0'],
        ['Pulse 1 (↓)', '0', '0', '1', '1'],
        ['Pulse 4 (↓)', '1', '0', '0', '4'],
        ['Pulse 5 (↓)', '1', '0', '1', '5'],
        ['Pulse 6 (↓)', '0', '0', '0', '0 (6=110 resets!)'],
      ],
    },
    gateDiagram: {
      title: '74LS93 Mod-6 Counter (Zero Extra ICs)',
      width: 320,
      height: 145,
      gates: [
        {
          id: 'm6',
          kind: 'IC_BOX',
          label: '74LS93 Mod-6',
          x: 160,
          y: 72,
          inputs: ['CKA (14)<-CLK', 'CKB (1)<-QA', 'R0(1)<-QB, R0(2)<-QC'],
          outputs: ['QA(12), QB(9), QC(8)'],
        },
      ],
      connections: [{ from: 'State 6 (QC=1, QB=1)', to: 'R0(1)&R0(2)=11 resets immediately to 000' }],
      caption: 'Because 6 = 0110 has QC=1 and QB=1 (first time both are HIGH), wiring QB and QC to R0(1) and R0(2) needs no extra AND gate!',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: '0', label: '0', x: 60, y: 40 },
        { id: '1', label: '1', x: 160, y: 40 },
        { id: '2', label: '2', x: 260, y: 40 },
        { id: '3', label: '3', x: 260, y: 105 },
        { id: '4', label: '4', x: 160, y: 105 },
        { id: '5', label: '5', x: 60, y: 105 },
      ],
      [
        { from: '0', to: '1', label: '↓' },
        { from: '1', to: '2', label: '↓' },
        { from: '2', to: '3', label: '↓' },
        { from: '3', to: '4', label: '↓' },
        { from: '4', to: '5', label: '↓' },
        { from: '5', to: '0', label: '↓ (6→0)' },
      ],
      'Essential building block for 60-second / 60-minute digital clock dividers!'
    ),
    sequentialSteps: [
      { label: 'Pulse 1 -> 1', clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '0' } },
      { label: 'Pulse 2 -> 2', clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '0' } },
      { label: 'Pulse 3 -> 3', clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '0' } },
      { label: 'Pulse 4 -> 4', clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '1' } },
      { label: 'Pulse 5 -> 5', clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '1' } },
      { label: 'Pulse 6 -> resets to 0', clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CKA' },
      { terminalId: 'P:LED_0', label: 'QA (L0)' },
      { terminalId: 'P:LED_1', label: 'QB (L1)' },
      { terminalId: 'P:LED_2', label: 'QC (L2)' },
    ],
    hints: [
      'Binary 6 is QC=1, QB=1, QA=0. Because 74LS93 resets whenever BOTH R0(1) and R0(2) are HIGH, no external AND gate is needed!',
      'Wire Pin 5 to +5V, Pin 10 to GND, QA (Pin 12) to CKB (Pin 1), and P:CLK_OUT to CKA (Pin 14).',
      'Jumper QB (Pin 9) -> R0(1) (Pin 2) and QC (Pin 8) -> R0(2) (Pin 3), then observe QA, QB, QC on L0..L2.',
    ],
    maxScore: 220,
  },
  {
    id: 'seq-mod10-7490',
    groupId: 'mod-counters',
    groupTitle: 'Mod-6 & Mod-10 (BCD Decade) Counters',
    variant: 'ic',
    variantLabel: 'B: Dedicated Mod-10 BCD (74LS90)',
    domain: 'sequential',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['7490'],
    objective:
      'Wire a 74LS90 Decade Counter in BCD (8-4-2-1) mode (counts 0..9 and rolls over to 0), optionally feeding the Trainer 7-Segment display.',
    equations: ['QA (Pin 12) -> CKB (Pin 1)', 'Divides by 2 × 5 = 10 on ↓CKA'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'CLR', description: 'Reset-to-0 R0(1),R0(2) (S0 -> Pins 2 & 3: 1=Clear, 0=Run)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'QA', description: 'BCD 1s bit (Pin 12 -> L0)' },
      { terminalId: 'P:LED_1', symbol: 'QB', description: 'BCD 2s bit (Pin 9 -> L1)' },
      { terminalId: 'P:LED_2', symbol: 'QC', description: 'BCD 4s bit (Pin 8 -> L2)' },
      { terminalId: 'P:LED_3', symbol: 'QD', description: 'BCD 8s bit (Pin 11 -> L3)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Non-standard power: Pin 5 = +5V VCC, Pin 10 = GND!',
      'Tie R9(1) (Pin 6) and R9(2) (Pin 7) to GND so Set-to-9 does not fire',
      'Jumper QA (Pin 12) -> CKB (Pin 1)',
    ],
    truthTable: {
      headers: ['Pulse', 'QD QC QB QA (L3..L0)', 'BCD Digit'],
      rows: [
        ['Clear (S0=1)', '0 0 0 0', '0'],
        ['Pulse 1 (↓)', '0 0 0 1', '1'],
        ['Pulse 5 (↓)', '0 1 0 1', '5'],
        ['Pulse 9 (↓)', '1 0 0 1', '9'],
        ['Pulse 10 (↓)', '0 0 0 0', '0 (Rollover)'],
      ],
    },
    gateDiagram: {
      title: '74LS90 BCD Decade Counter (Mod-10)',
      width: 320,
      height: 145,
      gates: [
        {
          id: 'u90',
          kind: 'IC_BOX',
          label: '74LS90',
          x: 160,
          y: 72,
          inputs: ['CKA(14)<-CLK', 'CKB(1)<-QA(12)', 'R0(2,3)<-S0, R9(6,7)=GND'],
          outputs: ['QA(12),QB(9),QC(8),QD(11)'],
        },
      ],
      connections: [{ from: 'Optional', to: 'Also wire QA..QD to P:SEG_A..P:SEG_D!' }],
      caption: 'Pin 5=+5V, Pin 10=GND. Keep R9(1), R9(2) grounded and cascade QA -> CKB.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: '0', label: '0', x: 55, y: 70 },
        { id: '1', label: '1', x: 115, y: 35 },
        { id: '5', label: '2..8', x: 195, y: 35 },
        { id: '9', label: '9', x: 265, y: 70 },
      ],
      [
        { from: '0', to: '1', label: '↓' },
        { from: '1', to: '5', label: '↓' },
        { from: '5', to: '9', label: '↓' },
        { from: '9', to: '0', label: '↓ (BCD Wrap)' },
      ],
      'Counts 0 through 9 then wraps to 0 on the 10th falling clock edge.'
    ),
    sequentialSteps: [
      { label: 'Clear BCD=0 (S0=1)', switches: { 0: '1' }, clockLevel: '1', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 1 -> 1', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 2 -> 2', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 3 -> 3', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 4 -> 4', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '1', 'P:LED_3': '0' } },
      { label: 'Pulse 5 -> 5', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '1', 'P:LED_3': '0' } },
      { label: 'Pulse 6 -> 6', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '1', 'P:LED_3': '0' } },
      { label: 'Pulse 7 -> 7', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '1', 'P:LED_3': '0' } },
      { label: 'Pulse 8 -> 8', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '1' } },
      { label: 'Pulse 9 -> 9', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '1' } },
      { label: 'Pulse 10 -> 0 (Rollover)', switches: { 0: '0' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CKA' },
      { terminalId: 'P:LED_0', label: 'QA (L0)' },
      { terminalId: 'P:LED_1', label: 'QB (L1)' },
      { terminalId: 'P:LED_2', label: 'QC (L2)' },
      { terminalId: 'P:LED_3', label: 'QD (L3)' },
    ],
    hints: [
      '74LS90 uses Pin 5 = +5V VCC and Pin 10 = GND. Ground R9(1) (Pin 6) & R9(2) (Pin 7) so it never forces BCD 9.',
      'Jumper QA (Pin 12) -> CKB (Pin 1) and connect P:CLK_OUT -> CKA (Pin 14).',
      'Wire S0 -> R0(1) & R0(2) (Pins 2 & 3) and QA, QB, QC, QD (Pins 12, 9, 8, 11) -> L0..L3.',
    ],
    maxScore: 220,
  },

  // =========================================================================
  // 8. SYNCHRONOUS & DOWN COUNTERS (3-Bit Sync, 3-Bit Down)
  // =========================================================================
  {
    id: 'seq-sync-counter',
    groupId: 'sync-down-counter',
    groupTitle: 'Synchronous & Down 3-Bit Counters',
    variant: 'gates',
    variantLabel: 'A: 3-Bit Synchronous Up-Counter (2×74112 + 7408)',
    domain: 'sequential',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['74112', '7408'],
    objective:
      'Build a glitch-free 3-bit Synchronous Counter where all three flip-flops share the SAME clock and toggle only when lower bits are all 1.',
    equations: ['J0=K0=1', 'J1=K1=Q0', 'J2=K2=Q0 · Q1', 'All CLK pins <- P:CLK_OUT'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '/CLR', description: 'Master Clear (S0 -> all /CLR: 0=Reset, 1=Count)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q0', description: 'Bit 0 LSB (L0)' },
      { terminalId: 'P:LED_1', symbol: 'Q1', description: 'Bit 1 (L1)' },
      { terminalId: 'P:LED_2', symbol: 'Q2', description: 'Bit 2 MSB (L2)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'All 3 CLK inputs (U1 Pin 1, U1 Pin 13, U2 Pin 1) share P:CLK_OUT simultaneously',
      'Tie all /PRE pins to +5V; S0 -> all three /CLR pins',
    ],
    truthTable: {
      headers: ['CLK', 'Q2 (L2)', 'Q1 (L1)', 'Q0 (L0)', 'Next J2,K2'],
      rows: [
        ['Reset', '0', '0', '0', '0'],
        ['Pulse 1 (↓)', '0', '0', '1', '0'],
        ['Pulse 3 (↓)', '0', '1', '1', '1 (Q0·Q1=1)'],
        ['Pulse 4 (↓)', '1', '0', '0', '0'],
      ],
    },
    gateDiagram: {
      title: '3-Bit Synchronous Up Counter',
      width: 320,
      height: 145,
      gates: [
        { id: 'f0', kind: 'FF', label: 'FF0 (J=K=1)', x: 65, y: 50, inputs: ['CLK'], outputs: ['Q0'] },
        { id: 'f1', kind: 'FF', label: 'FF1 (J=K=Q0)', x: 155, y: 50, inputs: ['Q0, CLK'], outputs: ['Q1'] },
        { id: 'a1', kind: 'AND', label: '7408 (Q0·Q1)', x: 195, y: 112, inputs: ['Q0', 'Q1'], outputs: ['J2,K2'] },
        { id: 'f2', kind: 'FF', label: 'FF2 (J=K=Q0·Q1)', x: 265, y: 50, inputs: ['Q0·Q1, CLK'], outputs: ['Q2'] },
      ],
      connections: [{ from: 'Common Clock Bus', to: 'Zero ripple skew between Q0, Q1, Q2' }],
      caption: 'All flip-flops clock simultaneously from P:CLK_OUT; 74LS08 computes Q0·Q1 for FF2.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: '0', label: '000', x: 60, y: 40 },
        { id: '1', label: '001', x: 160, y: 40 },
        { id: '3', label: '011', x: 260, y: 40 },
        { id: '4', label: '100', x: 260, y: 105 },
        { id: '7', label: '111', x: 60, y: 105 },
      ],
      [
        { from: '0', to: '1', label: '↓' },
        { from: '1', to: '3', label: '↓ ..' },
        { from: '3', to: '4', label: '↓ (Q0·Q1=1)' },
        { from: '4', to: '7', label: '↓ ..' },
        { from: '7', to: '0', label: '↓' },
      ],
      'Synchronous transitions eliminate decoding glitches.'
    ),
    sequentialSteps: [
      { label: 'Reset 000', switches: { 0: '0' }, clockLevel: '1', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0' } },
      { label: 'Pulse 1 -> 001 (1)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '0' } },
      { label: 'Pulse 2 -> 010 (2)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '0' } },
      { label: 'Pulse 3 -> 011 (3)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '0' } },
      { label: 'Pulse 4 -> 100 (4)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CLK' },
      { terminalId: 'P:LED_0', label: 'Q0 (L0)' },
      { terminalId: 'P:LED_1', label: 'Q1 (L1)' },
      { terminalId: 'P:LED_2', label: 'Q2 (L2)' },
    ],
    hints: [
      'Every clock pin (U1 Pin 1, U1 Pin 13, U2 Pin 1) connects directly to P:CLK_OUT.',
      'Wire FF0 J=K=+5V, FF1 J=K=Q0, and use Gate 1 of 74LS08 to compute Q0·Q1 for FF2 J=K.',
      'Wire S0 -> all three /CLR pins so S0=0 resets Q2 Q1 Q0 = 000 before counting.',
    ],
    maxScore: 280,
  },
  {
    id: 'seq-down-counter',
    groupId: 'sync-down-counter',
    groupTitle: 'Synchronous & Down 3-Bit Counters',
    variant: 'ic',
    variantLabel: 'B: 3-Bit Ripple Down Counter (2×74112 /Q -> CLK)',
    domain: 'sequential',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['74112'],
    objective:
      'Invert the ripple direction on two 74LS112 ICs by driving each stage\'s falling-edge clock from the previous stage\'s /Q output (0→7→6→5→4...).',
    equations: ['CLK0 = CLK_OUT', 'CLK1 = /Q0', 'CLK2 = /Q1', 'Counts DOWN mod 8'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '/CLR', description: 'Master Clear (S0 -> all /CLR: 0=000, 1=Count Down)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q0', description: 'Bit 0 LSB (L0)' },
      { terminalId: 'P:LED_1', symbol: 'Q1', description: 'Bit 1 (L1)' },
      { terminalId: 'P:LED_2', symbol: 'Q2', description: 'Bit 2 MSB (L2)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Tie all J, K, and /PRE pins to +5V; S0 -> all three /CLR pins',
      'Cascade /Q0 (U1 Pin 6) -> 2CLK (U1 Pin 13), and /Q1 (U1 Pin 7) -> U2 CLK (U2 Pin 1)',
    ],
    truthTable: {
      headers: ['Clock Pulse', 'Q2 (L2)', 'Q1 (L1)', 'Q0 (L0)', 'Decimal'],
      rows: [
        ['Clear (S0=0)', '0', '0', '0', '0'],
        ['Pulse 1 (↓)', '1', '1', '1', '7'],
        ['Pulse 2 (↓)', '1', '1', '0', '6'],
        ['Pulse 3 (↓)', '1', '0', '1', '5'],
        ['Pulse 4 (↓)', '1', '0', '0', '4'],
      ],
    },
    gateDiagram: {
      title: '3-Bit Ripple Down Counter (2×74LS112)',
      width: 320,
      height: 145,
      gates: [
        { id: 'd0', kind: 'FF', label: 'FF0 (U1.1)', x: 65, y: 72, inputs: ['CLK'], outputs: ['Q0, /Q0'] },
        { id: 'd1', kind: 'FF', label: 'FF1 (U1.2)', x: 160, y: 72, inputs: ['/Q0'], outputs: ['Q1, /Q1'] },
        { id: 'd2', kind: 'FF', label: 'FF2 (U2.1)', x: 255, y: 72, inputs: ['/Q1'], outputs: ['Q2'] },
      ],
      connections: [{ from: 'When Q0 goes 0→1', to: '/Q0 drops 1→0, clocking FF1 downward!' }],
      caption: 'Simply shifting the cascade jumper from Q to /Q reverses a falling-edge ripple counter into a Down Counter.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: '0', label: '000', x: 55, y: 40 },
        { id: '7', label: '111', x: 135, y: 40 },
        { id: '6', label: '110', x: 215, y: 40 },
        { id: '5', label: '101', x: 265, y: 105 },
        { id: '1', label: '001', x: 55, y: 105 },
      ],
      [
        { from: '0', to: '7', label: '↓' },
        { from: '7', to: '6', label: '↓' },
        { from: '6', to: '5', label: '↓' },
        { from: '5', to: '1', label: '↓ ..' },
        { from: '1', to: '0', label: '↓' },
      ],
      'Decrements 0 → 7 → 6 → 5 → 4 → 3 → 2 → 1 → 0.'
    ),
    sequentialSteps: [
      { label: 'Clear 000', switches: { 0: '0' }, clockLevel: '1', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0' } },
      { label: 'Pulse 1 -> 111 (7)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '1' } },
      { label: 'Pulse 2 -> 110 (6)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '1' } },
      { label: 'Pulse 3 -> 101 (5)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '1' } },
      { label: 'Pulse 4 -> 100 (4)', switches: { 0: '1' }, clockEdge: 'falling', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CLK' },
      { terminalId: 'P:LED_0', label: 'Q0 (L0)' },
      { terminalId: 'P:LED_1', label: 'Q1 (L1)' },
      { terminalId: 'P:LED_2', label: 'Q2 (L2)' },
    ],
    hints: [
      'Identical to the 3-bit Ripple Up-Counter EXCEPT each next clock connects to /Q instead of Q!',
      'Wire /1Q (U1 Pin 6) -> 2CLK (U1 Pin 13) and /2Q (U1 Pin 7) -> U2 Pin 1.',
      'Observe Q0, Q1, Q2 (not /Q) on L0, L1, L2 to see 0 → 7 → 6 → 5 → 4...',
    ],
    maxScore: 260,
  },

  // =========================================================================
  // 9. 4-BIT SHIFT REGISTER (SISO), RING & JOHNSON COUNTER
  // =========================================================================
  {
    id: 'seq-shift-siso',
    groupId: 'shift-register',
    groupTitle: '4-Bit SISO Shift Register',
    variant: 'gates',
    variantLabel: 'A: 4-Stage Shift Register (2×74LS74)',
    domain: 'sequential',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['7474'],
    objective:
      'Chain four rising-edge D Flip-Flops (2×74LS74) in series so a serial bit on DIN shifts right across Q0 → Q1 → Q2 → Q3 on each clock pulse.',
    equations: ['D0 = DIN', 'D1 = Q0', 'D2 = Q1', 'D3 = Q2', 'All 4 CLK <- P:CLK_OUT'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'DIN', description: 'Serial Data Input (S0 -> U1 Pin 2)' },
      { terminalId: 'P:SW_1', symbol: '/CLR', description: 'Master Clear (S1 -> all 4 /CLR pins: 0=0000, 1=Shift)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q0', description: 'Stage 0 output (U1 Pin 5 -> L0)' },
      { terminalId: 'P:LED_1', symbol: 'Q1', description: 'Stage 1 output (U1 Pin 9 -> L1)' },
      { terminalId: 'P:LED_2', symbol: 'Q2', description: 'Stage 2 output (U2 Pin 5 -> L2)' },
      { terminalId: 'P:LED_3', symbol: 'Q3 (SOUT)', description: 'Serial Out Stage 3 (U2 Pin 9 -> L3)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Tie all four /PRE pins (Pins 4 & 10 on U1 and U2) to +5V HIGH',
      'Tie all four CLK pins (Pins 3 & 11 on U1 and U2) to P:CLK_OUT',
    ],
    truthTable: {
      headers: ['Clock (↑)', 'DIN (S0)', 'Q0 (L0)', 'Q1 (L1)', 'Q2 (L2)', 'Q3 (L3)'],
      rows: [
        ['Clear (S1=0)', 'X', '0', '0', '0', '0'],
        ['Pulse 1', '1', '1', '0', '0', '0'],
        ['Pulse 2', '0', '0', '1', '0', '0'],
        ['Pulse 3', '1', '1', '0', '1', '0'],
        ['Pulse 4', '0', '0', '1', '0', '1'],
      ],
    },
    gateDiagram: {
      title: '4-Bit SISO Shift Register (2×74LS74)',
      width: 320,
      height: 145,
      gates: [
        { id: 's0', kind: 'FF', label: 'FF0', x: 48, y: 72, inputs: ['DIN'], outputs: ['Q0'] },
        { id: 's1', kind: 'FF', label: 'FF1', x: 122, y: 72, inputs: ['Q0'], outputs: ['Q1'] },
        { id: 's2', kind: 'FF', label: 'FF2', x: 196, y: 72, inputs: ['Q1'], outputs: ['Q2'] },
        { id: 's3', kind: 'FF', label: 'FF3', x: 270, y: 72, inputs: ['Q2'], outputs: ['Q3'] },
      ],
      connections: [{ from: 'Common CLK ↑', to: 'Drives Pins 3 & 11 on both U1 & U2' }],
      caption: 'A serial bit takes 4 rising clock edges to emerge at Serial Out Q3 (L3).',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'a', label: '0000', x: 50, y: 70 },
        { id: 'b', label: '1000', x: 125, y: 70 },
        { id: 'c', label: '0100', x: 200, y: 70 },
        { id: 'd', label: '0010', x: 275, y: 70 },
      ],
      [
        { from: 'a', to: 'b', label: 'DIN=1 ↑' },
        { from: 'b', to: 'c', label: 'DIN=0 ↑' },
        { from: 'c', to: 'd', label: 'DIN=0 ↑' },
      ],
      'Each rising clock edge shifts {Q0,Q1,Q2,Q3} <- {DIN,Q0,Q1,Q2} in lockstep.'
    ),
    sequentialSteps: [
      { label: 'Clear 0000', switches: { 0: '0', 1: '0' }, clockLevel: '0', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Shift in 1 -> 1000', switches: { 0: '1', 1: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Shift in 0 -> 0100', switches: { 0: '0', 1: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Shift in 1 -> 1010', switches: { 0: '1', 1: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '1', 'P:LED_3': '0' } },
      { label: 'Shift in 0 -> 0101', switches: { 0: '0', 1: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '0', 'P:LED_3': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CLK' },
      { terminalId: 'P:SW_0', label: 'DIN (S0)' },
      { terminalId: 'P:LED_0', label: 'Q0 (L0)' },
      { terminalId: 'P:LED_1', label: 'Q1 (L1)' },
      { terminalId: 'P:LED_2', label: 'Q2 (L2)' },
      { terminalId: 'P:LED_3', label: 'Q3 (L3)' },
    ],
    hints: [
      'Use two 74LS74 dual D-FFs (4 flip-flops total). Connect all 4 clock pins (Pins 3 & 11 of U1, U2) to P:CLK_OUT.',
      'Tie all 4 /PRE pins (Pins 4 & 10) to +5V, and wire all 4 /CLR pins (Pins 1 & 13) to S1.',
      'Cascade Q0 (U1 Pin 5)->D1 (U1 Pin 12), Q1 (U1 Pin 9)->D2 (U2 Pin 2), Q2 (U2 Pin 5)->D3 (U2 Pin 12).',
    ],
    maxScore: 260,
  },

  {
    id: 'seq-johnson-gates',
    groupId: 'ring-johnson',
    groupTitle: 'Ring & Johnson Counters',
    variant: 'gates',
    variantLabel: 'A: 4-Bit Johnson (Twisted-Ring) Counter (2×74LS74)',
    domain: 'sequential',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['7474'],
    objective:
      'Add inverted feedback (/Q3 -> D0) to a 4-bit shift register to form a self-starting 8-state Mod-8 Johnson Counter.',
    equations: ['D0 = /Q3 (Pin 8 of U2 -> Pin 2 of U1)', 'D1=Q0, D2=Q1, D3=Q2', 'All CLK <- P:CLK_OUT'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: '/CLR', description: 'Master Clear (S0 -> all 4 /CLR pins: 0=0000, 1=Run)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q0', description: 'Stage 0 (L0)' },
      { terminalId: 'P:LED_1', symbol: 'Q1', description: 'Stage 1 (L1)' },
      { terminalId: 'P:LED_2', symbol: 'Q2', description: 'Stage 2 (L2)' },
      { terminalId: 'P:LED_3', symbol: 'Q3', description: 'Stage 3 (L3)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Tie all four /PRE pins to +5V HIGH; all four CLK pins to P:CLK_OUT',
      'Connect /Q3 (U2 Pin 8) back to D0 (U1 Pin 2)',
    ],
    truthTable: {
      headers: ['Clock (↑)', 'Q0 (L0)', 'Q1 (L1)', 'Q2 (L2)', 'Q3 (L3)'],
      rows: [
        ['Clear (S0=0)', '0', '0', '0', '0'],
        ['Pulse 1', '1', '0', '0', '0'],
        ['Pulse 2', '1', '1', '0', '0'],
        ['Pulse 3', '1', '1', '1', '0'],
        ['Pulse 4', '1', '1', '1', '1'],
        ['Pulse 5', '0', '1', '1', '1'],
      ],
    },
    gateDiagram: {
      title: '4-Bit Mod-8 Johnson Counter (2×74LS74)',
      width: 320,
      height: 145,
      gates: [
        { id: 'j0', kind: 'FF', label: 'FF0', x: 50, y: 60, inputs: ["/Q3"], outputs: ['Q0'] },
        { id: 'j1', kind: 'FF', label: 'FF1', x: 122, y: 60, inputs: ['Q0'], outputs: ['Q1'] },
        { id: 'j2', kind: 'FF', label: 'FF2', x: 194, y: 60, inputs: ['Q1'], outputs: ['Q2'] },
        { id: 'j3', kind: 'FF', label: 'FF3', x: 266, y: 60, inputs: ['Q2'], outputs: ['Q3, /Q3'] },
      ],
      connections: [{ from: '/Q3 (U2 Pin 8)', to: 'Twisted feedback -> D0 (U1 Pin 2)' }],
      caption: 'Notice the "walking wave" of 1s filling left-to-right then emptying 0s left-to-right (2N = 8 glitch-free states).',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: '0', label: '0000', x: 45, y: 35 },
        { id: '1', label: '1000', x: 120, y: 35 },
        { id: '2', label: '1100', x: 195, y: 35 },
        { id: '3', label: '1110', x: 270, y: 35 },
        { id: '4', label: '1111', x: 270, y: 105 },
        { id: '5', label: '0111', x: 195, y: 105 },
        { id: '6', label: '0011', x: 120, y: 105 },
        { id: '7', label: '0001', x: 45, y: 105 },
      ],
      [
        { from: '0', to: '1', label: '↑' },
        { from: '1', to: '2', label: '↑' },
        { from: '2', to: '3', label: '↑' },
        { from: '3', to: '4', label: '↑' },
        { from: '4', to: '5', label: '↑' },
        { from: '5', to: '6', label: '↑' },
        { from: '6', to: '7', label: '↑' },
        { from: '7', to: '0', label: '↑' },
      ],
      '8 unique states with only 1 bit changing per clock edge (Gray-adjacent!).'
    ),
    sequentialSteps: [
      { label: 'Clear 0000', switches: { 0: '0' }, clockLevel: '0', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 1 -> 1000', switches: { 0: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 2 -> 1100', switches: { 0: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '0', 'P:LED_3': '0' } },
      { label: 'Pulse 3 -> 1110', switches: { 0: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '1', 'P:LED_3': '0' } },
      { label: 'Pulse 4 -> 1111', switches: { 0: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '1', 'P:LED_2': '1', 'P:LED_3': '1' } },
      { label: 'Pulse 5 -> 0111', switches: { 0: '1' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '1', 'P:LED_3': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CLK' },
      { terminalId: 'P:LED_0', label: 'Q0 (L0)' },
      { terminalId: 'P:LED_1', label: 'Q1 (L1)' },
      { terminalId: 'P:LED_2', label: 'Q2 (L2)' },
      { terminalId: 'P:LED_3', label: 'Q3 (L3)' },
    ],
    hints: [
      'Wire the 4 FFs exactly like the SISO Shift Register, except feed /Q3 (U2 Pin 8) back into D0 (U1 Pin 2).',
      'Verify all 4 CLK pins connect to P:CLK_OUT, all 4 /PRE pins to +5V, and all 4 /CLR pins to S0.',
      'To build a standard non-twisted Ring Counter, you would feed Q3 -> D0 and preset FF0 via /1PRE instead.',
    ],
    maxScore: 280,
  },
  {
    id: 'seq-cd4017-ring',
    groupId: 'ring-johnson',
    groupTitle: 'Ring & Johnson Counters',
    variant: 'ic',
    variantLabel: 'B: Dedicated CD4017 Decade Ring / Johnson Counter',
    domain: 'sequential',
    tier: 'Advanced',
    buildable: true,
    requiredICs: ['4017'],
    objective:
      'Use a CMOS CD4017 (5-stage Johnson counter + built-in 1-of-10 one-hot decoder) to sequence LEDs L0–L4 one-hot on rising clock edges.',
    equations: ['One-hot Qk = 1 when step = k (mod 10) on ↑CLK (Pin 14)', 'MR=1 resets to Q0=1'],
    inputs: [
      { terminalId: 'P:SW_0', symbol: 'MR', description: 'Master Reset (S0 -> Pin 15: 1=Reset Q0, 0=Step)' },
    ],
    outputs: [
      { terminalId: 'P:LED_0', symbol: 'Q0', description: 'Step 0 (Pin 3 -> L0)' },
      { terminalId: 'P:LED_1', symbol: 'Q1', description: 'Step 1 (Pin 2 -> L1)' },
      { terminalId: 'P:LED_2', symbol: 'Q2', description: 'Step 2 (Pin 4 -> L2)' },
      { terminalId: 'P:LED_3', symbol: 'Q3', description: 'Step 3 (Pin 7 -> L3)' },
      { terminalId: 'P:LED_4', symbol: 'Q4', description: 'Step 4 (Pin 10 -> L4)' },
    ],
    clockTerminal: 'P:CLK_OUT',
    constantTies: [
      'Tie CLKEN (Pin 13) to GND (0V) so rising clock edges are enabled (CMOS inputs must never float!)',
      'Power: Pin 16 = +5V VDD, Pin 8 = GND VSS',
    ],
    truthTable: {
      headers: ['MR (S0)', 'CLK (14)', 'Q0 (Pin 3)', 'Q1 (Pin 2)', 'Q2 (Pin 4)', 'Q3 (Pin 7)', 'Q4 (Pin 10)'],
      rows: [
        ['1', 'X', '1', '0', '0', '0', '0'],
        ['0', '↑ #1', '0', '1', '0', '0', '0'],
        ['0', '↑ #2', '0', '0', '1', '0', '0'],
        ['0', '↑ #3', '0', '0', '0', '1', '0'],
        ['0', '↑ #4', '0', '0', '0', '0', '1'],
      ],
    },
    gateDiagram: {
      title: 'CD4017 CMOS Johnson Ring Sequencer',
      width: 320,
      height: 145,
      gates: [
        {
          id: 'u4017',
          kind: 'IC_BOX',
          label: 'CD4017',
          x: 160,
          y: 72,
          inputs: ['CLK ↑ (14)', 'CLKEN=0 (13)', 'MR (15)<-S0'],
          outputs: ['Q0(3), Q1(2), Q2(4)', 'Q3(7), Q4(10)'],
        },
      ],
      connections: [{ from: 'Pin 16=+5V VDD', to: 'Pin 8=GND VSS' }],
      caption: 'CD4017 combines an internal 5-bit Johnson counter with 10 decoded one-hot outputs.',
    },
    stateDiagram: makeSeqStateDiagram(
      [
        { id: 'q0', label: 'Q0', x: 45, y: 70 },
        { id: 'q1', label: 'Q1', x: 105, y: 70 },
        { id: 'q2', label: 'Q2', x: 165, y: 70 },
        { id: 'q3', label: 'Q3', x: 225, y: 70 },
        { id: 'q4', label: 'Q4..9', x: 285, y: 70 },
      ],
      [
        { from: 'q0', to: 'q1', label: '↑' },
        { from: 'q1', to: 'q2', label: '↑' },
        { from: 'q2', to: 'q3', label: '↑' },
        { from: 'q3', to: 'q4', label: '↑' },
      ],
      'Exactly one output is HIGH at any instant; CMOS CLKEN (Pin 13) must be wired to GND.'
    ),
    sequentialSteps: [
      { label: 'Reset to Q0 (MR=1)', switches: { 0: '1' }, clockLevel: '0', expectedOutputs: { 'P:LED_0': '1', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0', 'P:LED_4': '0' } },
      { label: 'Pulse 1 -> Q1', switches: { 0: '0' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '1', 'P:LED_2': '0', 'P:LED_3': '0', 'P:LED_4': '0' } },
      { label: 'Pulse 2 -> Q2', switches: { 0: '0' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '1', 'P:LED_3': '0', 'P:LED_4': '0' } },
      { label: 'Pulse 3 -> Q3', switches: { 0: '0' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '1', 'P:LED_4': '0' } },
      { label: 'Pulse 4 -> Q4', switches: { 0: '0' }, clockEdge: 'rising', expectedOutputs: { 'P:LED_0': '0', 'P:LED_1': '0', 'P:LED_2': '0', 'P:LED_3': '0', 'P:LED_4': '1' } },
    ],
    waveformSeedTerminals: [
      { terminalId: 'P:CLK_OUT', label: 'CLK' },
      { terminalId: 'P:LED_0', label: 'Q0 (L0)' },
      { terminalId: 'P:LED_1', label: 'Q1 (L1)' },
      { terminalId: 'P:LED_2', label: 'Q2 (L2)' },
      { terminalId: 'P:LED_3', label: 'Q3 (L3)' },
      { terminalId: 'P:LED_4', label: 'Q4 (L4)' },
    ],
    hints: [
      'Remember CD4017 is CMOS! An unconnected CLKEN (Pin 13) reads X and blocks counting — tie Pin 13 to GND.',
      'Wire Pin 16 to +5V, Pin 8 to GND, S0 to MR (Pin 15), and P:CLK_OUT to CLK (Pin 14).',
      'CD4017 decoded output pins are non-sequential: Q0=Pin 3, Q1=Pin 2, Q2=Pin 4, Q3=Pin 7, Q4=Pin 10 -> L0..L4.',
    ],
    maxScore: 200,
  },
];
