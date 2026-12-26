import { BreadboardWire, TrainerPanelState } from '../types/electronics';
import { createDefaultTrainerState } from './breadboardEngine';
import { BREADBOARD_PRESETS, BreadboardPreset } from './presetsAndStorage';

const switchesWith = (vals: Record<number, '0' | '1'>): ('0' | '1')[] =>
  Array.from({ length: 16 }, (_, i) => vals[i] ?? '0');

const makeTrainerState = (vals: Record<number, '0' | '1'> = {}): TrainerPanelState => ({
  ...createDefaultTrainerState(),
  switches: switchesWith(vals),
});

export const COMBINATIONAL_BREADBOARD_PRESETS: Record<string, BreadboardPreset> = {
  // Preserve existing Half Adder preset verbatim
  'half-adder': BREADBOARD_PRESETS[1],

  'full-adder': {
    id: 'comb-full-adder',
    name: 'Full Adder (74LS86 + 74LS08 + 74LS32)',
    description:
      '1-bit Full Adder: S0=A, S1=B, S2=Cin -> L0=Sum (A⊕B⊕Cin), L1=Cout (A·B + Cin·(A⊕B)).',
    components: [
      { id: 'ic-xor', kind: 'IC', icId: '7486', label: 'U1: 74LS86', col: 8, row: 'E' },
      { id: 'ic-and', kind: 'IC', icId: '7408', label: 'U2: 74LS08', col: 22, row: 'E' },
      { id: 'ic-or', kind: 'IC', icId: '7432', label: 'U3: 74LS32', col: 36, row: 'E' },
    ],
    wires: [
      // Power connections
      { id: 'fa-u1-vcc', from: 'R:TOP_POS:5', to: 'T:8:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'fa-u1-gnd', from: 'R:BOT_NEG:10', to: 'T:14:J', color: '#334155', label: 'U1 GND' },
      { id: 'fa-u2-vcc', from: 'R:TOP_POS:16', to: 'T:22:A', color: '#EF4444', label: 'U2 VCC' },
      { id: 'fa-u2-gnd', from: 'R:BOT_NEG:21', to: 'T:28:J', color: '#334155', label: 'U2 GND' },
      { id: 'fa-u3-vcc', from: 'R:TOP_POS:28', to: 'T:36:A', color: '#EF4444', label: 'U3 VCC' },
      { id: 'fa-u3-gnd', from: 'R:BOT_NEG:33', to: 'T:42:J', color: '#334155', label: 'U3 GND' },
      // Inputs A (S0), B (S1), Cin (S2)
      { id: 'fa-a-u1', from: 'P:SW_0', to: 'T:8:H', color: '#00D9FF', label: 'A -> U1 1A' },
      { id: 'fa-b-u1', from: 'P:SW_1', to: 'T:9:H', color: '#7C5CFF', label: 'B -> U1 1B' },
      { id: 'fa-cin-u1', from: 'P:SW_2', to: 'T:12:H', color: '#F59E0B', label: 'Cin -> U1 2B' },
      // XOR1 P = A ⊕ B -> XOR2 & AND2
      { id: 'fa-p-xor2', from: 'T:10:G', to: 'T:11:G', color: '#3B82F6', label: 'P -> U1 2A' },
      { id: 'fa-sum-led', from: 'T:13:I', to: 'P:LED_0', color: '#00E5A0', label: 'Sum -> L0' },
      // AND1 = A · B, AND2 = P · Cin
      { id: 'fa-a-u2', from: 'T:8:I', to: 'T:22:I', color: '#00D9FF', label: 'A -> U2 1A' },
      { id: 'fa-b-u2', from: 'T:9:I', to: 'T:23:I', color: '#7C5CFF', label: 'B -> U2 1B' },
      { id: 'fa-p-u2', from: 'T:10:H', to: 'T:25:H', color: '#3B82F6', label: 'P -> U2 2A' },
      { id: 'fa-cin-u2', from: 'T:12:I', to: 'T:26:I', color: '#F59E0B', label: 'Cin -> U2 2B' },
      // OR1 Cout = AND1 + AND2
      { id: 'fa-and1-or', from: 'T:24:H', to: 'T:36:H', color: '#3B82F6', label: 'A·B -> U3 1A' },
      { id: 'fa-and2-or', from: 'T:27:H', to: 'T:37:H', color: '#F59E0B', label: 'P·Cin -> U3 1B' },
      { id: 'fa-cout-led', from: 'T:38:I', to: 'P:LED_1', color: '#00E5A0', label: 'Cout -> L1' },
    ],
    trainerState: makeTrainerState({ 0: '1', 1: '1', 2: '1' }),
  },

  'half-subtractor': {
    id: 'comb-half-subtractor',
    name: 'Half Subtractor (74LS86 + 74LS04 + 74LS08)',
    description:
      "Half Subtractor (A - B): S0=A, S1=B -> L0=Diff (A⊕B), L1=Borrow (A'·B).",
    components: [
      { id: 'ic-xor', kind: 'IC', icId: '7486', label: 'U1: 74LS86', col: 8, row: 'E' },
      { id: 'ic-not', kind: 'IC', icId: '7404', label: 'U2: 74LS04', col: 22, row: 'E' },
      { id: 'ic-and', kind: 'IC', icId: '7408', label: 'U3: 74LS08', col: 36, row: 'E' },
    ],
    wires: [
      { id: 'hs-u1-vcc', from: 'R:TOP_POS:5', to: 'T:8:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'hs-u1-gnd', from: 'R:BOT_NEG:10', to: 'T:14:J', color: '#334155', label: 'U1 GND' },
      { id: 'hs-u2-vcc', from: 'R:TOP_POS:16', to: 'T:22:A', color: '#EF4444', label: 'U2 VCC' },
      { id: 'hs-u2-gnd', from: 'R:BOT_NEG:21', to: 'T:28:J', color: '#334155', label: 'U2 GND' },
      { id: 'hs-u3-vcc', from: 'R:TOP_POS:28', to: 'T:36:A', color: '#EF4444', label: 'U3 VCC' },
      { id: 'hs-u3-gnd', from: 'R:BOT_NEG:33', to: 'T:42:J', color: '#334155', label: 'U3 GND' },
      // Inputs A (S0), B (S1) -> Diff
      { id: 'hs-a-xor', from: 'P:SW_0', to: 'T:8:H', color: '#00D9FF', label: 'A -> U1 1A' },
      { id: 'hs-b-xor', from: 'P:SW_1', to: 'T:9:H', color: '#7C5CFF', label: 'B -> U1 1B' },
      { id: 'hs-diff-led', from: 'T:10:I', to: 'P:LED_0', color: '#00E5A0', label: 'Diff -> L0' },
      // Borrow = A' · B
      { id: 'hs-a-not', from: 'T:8:I', to: 'T:22:I', color: '#00D9FF', label: 'A -> U2 1A' },
      { id: 'hs-anot-and', from: 'T:23:H', to: 'T:36:H', color: '#F59E0B', label: "A' -> U3 1A" },
      { id: 'hs-b-and', from: 'T:9:I', to: 'T:37:I', color: '#7C5CFF', label: 'B -> U3 1B' },
      { id: 'hs-borrow-led', from: 'T:38:I', to: 'P:LED_1', color: '#3B82F6', label: 'Borrow -> L1' },
    ],
    trainerState: makeTrainerState({ 0: '0', 1: '1' }),
  },

  'full-subtractor': {
    id: 'comb-full-subtractor',
    name: 'Full Subtractor (74LS86 + 74LS04 + 74LS08 + 74LS32)',
    description:
      "Full Subtractor (A - B - Bin): S0=A, S1=B, S2=Bin -> L0=Diff, L1=Bout (A'·B + Bin·(A⊕B)').",
    components: [
      { id: 'ic-xor', kind: 'IC', icId: '7486', label: 'U1: 74LS86', col: 6, row: 'E' },
      { id: 'ic-not', kind: 'IC', icId: '7404', label: 'U2: 74LS04', col: 18, row: 'E' },
      { id: 'ic-and', kind: 'IC', icId: '7408', label: 'U3: 74LS08', col: 30, row: 'E' },
      { id: 'ic-or', kind: 'IC', icId: '7432', label: 'U4: 74LS32', col: 42, row: 'E' },
    ],
    wires: [
      { id: 'fs-u1-vcc', from: 'R:TOP_POS:3', to: 'T:6:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'fs-u1-gnd', from: 'R:BOT_NEG:8', to: 'T:12:J', color: '#334155', label: 'U1 GND' },
      { id: 'fs-u2-vcc', from: 'R:TOP_POS:13', to: 'T:18:A', color: '#EF4444', label: 'U2 VCC' },
      { id: 'fs-u2-gnd', from: 'R:BOT_NEG:18', to: 'T:24:J', color: '#334155', label: 'U2 GND' },
      { id: 'fs-u3-vcc', from: 'R:TOP_POS:23', to: 'T:30:A', color: '#EF4444', label: 'U3 VCC' },
      { id: 'fs-u3-gnd', from: 'R:BOT_NEG:28', to: 'T:36:J', color: '#334155', label: 'U3 GND' },
      { id: 'fs-u4-vcc', from: 'R:TOP_POS:33', to: 'T:42:A', color: '#EF4444', label: 'U4 VCC' },
      { id: 'fs-u4-gnd', from: 'R:BOT_NEG:38', to: 'T:48:J', color: '#334155', label: 'U4 GND' },
      // Inputs A (S0), B (S1), Bin (S2) -> Diff
      { id: 'fs-a-xor1', from: 'P:SW_0', to: 'T:6:H', color: '#00D9FF', label: 'A -> U1 1A' },
      { id: 'fs-b-xor1', from: 'P:SW_1', to: 'T:7:H', color: '#7C5CFF', label: 'B -> U1 1B' },
      { id: 'fs-p-xor2', from: 'T:8:G', to: 'T:9:G', color: '#3B82F6', label: 'A⊕B -> U1 2A' },
      { id: 'fs-bin-xor2', from: 'P:SW_2', to: 'T:10:H', color: '#F59E0B', label: 'Bin -> U1 2B' },
      { id: 'fs-diff-led', from: 'T:11:I', to: 'P:LED_0', color: '#00E5A0', label: 'Diff -> L0' },
      // Inverters: A' and (A⊕B)'
      { id: 'fs-a-not', from: 'T:6:I', to: 'T:18:I', color: '#00D9FF', label: 'A -> U2 1A' },
      { id: 'fs-p-not', from: 'T:8:H', to: 'T:20:H', color: '#3B82F6', label: 'A⊕B -> U2 2A' },
      // AND1 = A' · B, AND2 = Bin · (A⊕B)'
      { id: 'fs-anot-and1', from: 'T:19:H', to: 'T:30:H', color: '#00D9FF', label: "A' -> U3 1A" },
      { id: 'fs-b-and1', from: 'T:7:I', to: 'T:31:I', color: '#7C5CFF', label: 'B -> U3 1B' },
      { id: 'fs-bin-and2', from: 'T:10:I', to: 'T:33:I', color: '#F59E0B', label: 'Bin -> U3 2A' },
      { id: 'fs-pnot-and2', from: 'T:21:H', to: 'T:34:H', color: '#3B82F6', label: "(A⊕B)' -> U3 2B" },
      // OR1 Bout
      { id: 'fs-t1-or', from: 'T:32:H', to: 'T:42:H', color: '#00D9FF', label: "A'·B -> U4 1A" },
      { id: 'fs-t2-or', from: 'T:35:H', to: 'T:43:H', color: '#F59E0B', label: "Bin·(A⊕B)' -> U4 1B" },
      { id: 'fs-bout-led', from: 'T:44:I', to: 'P:LED_1', color: '#00E5A0', label: 'Bout -> L1' },
    ],
    trainerState: makeTrainerState({ 0: '0', 1: '1', 2: '1' }),
  },

  'mux-4to1': {
    id: 'comb-mux-4to1',
    name: '4-to-1 Multiplexer (74LS153)',
    description:
      '4-to-1 MUX using 74LS153: S0=S1 (Select MSB), S1=S0 (Select LSB), S2..S5=D0..D3 -> L0=Y.',
    components: [
      { id: 'ic-153', kind: 'IC', icId: '74153', label: 'U1: 74LS153', col: 22, row: 'E' },
    ],
    wires: [
      { id: 'mux-vcc', from: 'R:TOP_POS:16', to: 'T:22:A', color: '#EF4444', label: 'Pin 16 +5V' },
      { id: 'mux-gnd', from: 'R:BOT_NEG:22', to: 'T:29:J', color: '#334155', label: 'Pin 8 GND' },
      // Enable MUX 1 active-LOW strobe 1/G (Pin 1 = 22:F)
      { id: 'mux-strobe', from: 'R:BOT_NEG:17', to: 'T:22:H', color: '#334155', label: '1/G -> GND' },
      // Select lines: B (MSB, Pin 2 = 23:F) <- S0 (S1), A (LSB, Pin 14 = 24:E) <- S1 (S0)
      { id: 'mux-sel1', from: 'P:SW_0', to: 'T:23:H', color: '#F59E0B', label: 'S1 -> Pin 2 (B)' },
      { id: 'mux-sel0', from: 'P:SW_1', to: 'T:24:B', color: '#F59E0B', label: 'S0 -> Pin 14 (A)' },
      // Data lines: D0->Pin6(27:F), D1->Pin5(26:F), D2->Pin4(25:F), D3->Pin3(24:F)
      { id: 'mux-d0', from: 'P:SW_2', to: 'T:27:H', color: '#00D9FF', label: 'D0 -> Pin 6 (1C0)' },
      { id: 'mux-d1', from: 'P:SW_3', to: 'T:26:H', color: '#00D9FF', label: 'D1 -> Pin 5 (1C1)' },
      { id: 'mux-d2', from: 'P:SW_4', to: 'T:25:H', color: '#7C5CFF', label: 'D2 -> Pin 4 (1C2)' },
      { id: 'mux-d3', from: 'P:SW_5', to: 'T:24:H', color: '#7C5CFF', label: 'D3 -> Pin 3 (1C3)' },
      // Output 1Y (Pin 7 = 28:F) -> L0
      { id: 'mux-y-led', from: 'T:28:I', to: 'P:LED_0', color: '#00E5A0', label: '1Y -> L0' },
    ],
    trainerState: makeTrainerState({ 0: '1', 1: '0', 4: '1' }),
  },

  'demux-1to4': {
    id: 'comb-demux-1to4',
    name: '1-to-4 Demultiplexer (74LS138 + 74LS04)',
    description:
      '1-to-4 DEMUX: S0=D (Data/Enable), S1=S1, S2=S0 -> active-HIGH outputs L0..L3 = Y0..Y3.',
    components: [
      { id: 'ic-138', kind: 'IC', icId: '74138', label: 'U1: 74LS138', col: 16, row: 'E' },
      { id: 'ic-04', kind: 'IC', icId: '7404', label: 'U2: 74LS04', col: 32, row: 'E' },
    ],
    wires: [
      { id: 'dm-u1-vcc', from: 'R:TOP_POS:12', to: 'T:16:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'dm-u1-gnd', from: 'R:BOT_NEG:18', to: 'T:23:J', color: '#334155', label: 'U1 GND' },
      { id: 'dm-u2-vcc', from: 'R:TOP_POS:24', to: 'T:32:A', color: '#EF4444', label: 'U2 VCC' },
      { id: 'dm-u2-gnd', from: 'R:BOT_NEG:29', to: 'T:38:J', color: '#334155', label: 'U2 GND' },
      // Tie C=0, /G2A=0, /G2B=0
      { id: 'dm-c-gnd', from: 'R:BOT_NEG:14', to: 'T:18:J', color: '#334155', label: 'C -> GND' },
      { id: 'dm-g2a-gnd', from: 'R:BOT_NEG:15', to: 'T:19:J', color: '#334155', label: '/G2A -> GND' },
      { id: 'dm-g2b-gnd', from: 'R:BOT_NEG:16', to: 'T:20:J', color: '#334155', label: '/G2B -> GND' },
      // Inputs: S0=D -> G1 (Pin 6 = 21:F), S1=S1 -> B (Pin 2 = 17:F), S2=S0 -> A (Pin 1 = 16:F)
      { id: 'dm-d', from: 'P:SW_0', to: 'T:21:H', color: '#F59E0B', label: 'D -> G1' },
      { id: 'dm-s1', from: 'P:SW_1', to: 'T:17:H', color: '#00D9FF', label: 'S1 -> B' },
      { id: 'dm-s0', from: 'P:SW_2', to: 'T:16:H', color: '#7C5CFF', label: 'S0 -> A' },
      // Invert active-LOW /Y0../Y3 (Pins 15,14,13,12 = 17:E..20:E) via 74LS04
      { id: 'dm-inv0-in', from: 'T:17:B', to: 'T:32:H', color: '#3B82F6', label: '/Y0 -> U2 1A' },
      { id: 'dm-inv1-in', from: 'T:18:B', to: 'T:34:H', color: '#3B82F6', label: '/Y1 -> U2 2A' },
      { id: 'dm-inv2-in', from: 'T:19:B', to: 'T:36:H', color: '#3B82F6', label: '/Y2 -> U2 3A' },
      { id: 'dm-inv3-in', from: 'T:20:B', to: 'T:37:B', color: '#3B82F6', label: '/Y3 -> U2 4A' },
      // Outputs Y0..Y3 -> L0..L3
      { id: 'dm-y0', from: 'T:33:I', to: 'P:LED_0', color: '#00E5A0', label: 'Y0 -> L0' },
      { id: 'dm-y1', from: 'T:35:I', to: 'P:LED_1', color: '#00E5A0', label: 'Y1 -> L1' },
      { id: 'dm-y2', from: 'T:37:I', to: 'P:LED_2', color: '#00E5A0', label: 'Y2 -> L2' },
      { id: 'dm-y3', from: 'T:38:C', to: 'P:LED_3', color: '#00E5A0', label: 'Y3 -> L3' },
    ],
    trainerState: makeTrainerState({ 0: '1', 1: '1', 2: '0' }),
  },

  'priority-encoder-4to2': {
    id: 'comb-priority-encoder-4to2',
    name: '4-to-2 Priority Encoder (74LS04 + 74LS08 + 74LS32)',
    description:
      "4-to-2 Priority Encoder: S0=D3, S1=D2, S2=D1, S3=D0 -> L0=Q1 (D3+D2), L1=Q0 (D3+D2'·D1), L2=V.",
    components: [
      { id: 'ic-not', kind: 'IC', icId: '7404', label: 'U1: 74LS04', col: 8, row: 'E' },
      { id: 'ic-and', kind: 'IC', icId: '7408', label: 'U2: 74LS08', col: 22, row: 'E' },
      { id: 'ic-or', kind: 'IC', icId: '7432', label: 'U3: 74LS32', col: 36, row: 'E' },
    ],
    wires: [
      { id: 'pe-u1-vcc', from: 'R:TOP_POS:5', to: 'T:8:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'pe-u1-gnd', from: 'R:BOT_NEG:10', to: 'T:14:J', color: '#334155', label: 'U1 GND' },
      { id: 'pe-u2-vcc', from: 'R:TOP_POS:16', to: 'T:22:A', color: '#EF4444', label: 'U2 VCC' },
      { id: 'pe-u2-gnd', from: 'R:BOT_NEG:21', to: 'T:28:J', color: '#334155', label: 'U2 GND' },
      { id: 'pe-u3-vcc', from: 'R:TOP_POS:28', to: 'T:36:A', color: '#EF4444', label: 'U3 VCC' },
      { id: 'pe-u3-gnd', from: 'R:BOT_NEG:33', to: 'T:42:J', color: '#334155', label: 'U3 GND' },
      // Inputs D3 (S0), D2 (S1), D1 (S2), D0 (S3)
      { id: 'pe-d3', from: 'P:SW_0', to: 'T:36:H', color: '#F59E0B', label: 'D3 -> U3 1A' },
      { id: 'pe-d2-not', from: 'P:SW_1', to: 'T:8:H', color: '#00D9FF', label: 'D2 -> U1 1A' },
      { id: 'pe-d2-or', from: 'T:8:I', to: 'T:37:H', color: '#00D9FF', label: 'D2 -> U3 1B' },
      { id: 'pe-d1-and', from: 'P:SW_2', to: 'T:23:H', color: '#7C5CFF', label: 'D1 -> U2 1B' },
      { id: 'pe-d0-or', from: 'P:SW_3', to: 'T:40:B', color: '#3B82F6', label: 'D0 -> U3 3B' },
      // D2' · D1
      { id: 'pe-d2not-and', from: 'T:9:H', to: 'T:22:H', color: '#00D9FF', label: "D2' -> U2 1A" },
      // Q1 = D3 + D2 -> L0
      { id: 'pe-q1-led', from: 'T:38:I', to: 'P:LED_0', color: '#00E5A0', label: 'Q1 -> L0' },
      // Q0 = D3 + D2'·D1 -> L1
      { id: 'pe-d3-or2', from: 'T:36:I', to: 'T:39:I', color: '#F59E0B', label: 'D3 -> U3 2A' },
      { id: 'pe-t0-or2', from: 'T:24:H', to: 'T:40:H', color: '#7C5CFF', label: "D2'·D1 -> U3 2B" },
      { id: 'pe-q0-led', from: 'T:41:I', to: 'P:LED_1', color: '#00E5A0', label: 'Q0 -> L1' },
      // Valid V = Q1 + (D1 + D0) -> L2
      { id: 'pe-d1-or3', from: 'T:23:I', to: 'T:41:B', color: '#7C5CFF', label: 'D1 -> U3 3A' },
      { id: 'pe-q1-or4', from: 'T:38:H', to: 'T:38:B', color: '#00E5A0', label: 'Q1 -> U3 4A' },
      { id: 'pe-d10-or4', from: 'T:42:B', to: 'T:37:B', color: '#3B82F6', label: 'D1+D0 -> U3 4B' },
      { id: 'pe-v-led', from: 'T:39:C', to: 'P:LED_2', color: '#00E5A0', label: 'Valid V -> L2' },
    ],
    trainerState: makeTrainerState({ 1: '1', 3: '1' }),
  },

  'decoder-2to4': {
    id: 'comb-decoder-2to4',
    name: '2-to-4 Line Decoder (74LS138 + 74LS04)',
    description:
      '2-to-4 Decoder: S0=EN, S1=A1 (MSB), S2=A0 (LSB) -> active-HIGH outputs L0..L3 = Y0..Y3.',
    components: [
      { id: 'ic-138', kind: 'IC', icId: '74138', label: 'U1: 74LS138', col: 16, row: 'E' },
      { id: 'ic-04', kind: 'IC', icId: '7404', label: 'U2: 74LS04', col: 32, row: 'E' },
    ],
    wires: [
      { id: 'dec-u1-vcc', from: 'R:TOP_POS:12', to: 'T:16:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'dec-u1-gnd', from: 'R:BOT_NEG:18', to: 'T:23:J', color: '#334155', label: 'U1 GND' },
      { id: 'dec-u2-vcc', from: 'R:TOP_POS:24', to: 'T:32:A', color: '#EF4444', label: 'U2 VCC' },
      { id: 'dec-u2-gnd', from: 'R:BOT_NEG:29', to: 'T:38:J', color: '#334155', label: 'U2 GND' },
      // Tie C=0, /G2A=0, /G2B=0
      { id: 'dec-c-gnd', from: 'R:BOT_NEG:14', to: 'T:18:J', color: '#334155', label: 'C -> GND' },
      { id: 'dec-g2a-gnd', from: 'R:BOT_NEG:15', to: 'T:19:J', color: '#334155', label: '/G2A -> GND' },
      { id: 'dec-g2b-gnd', from: 'R:BOT_NEG:16', to: 'T:20:J', color: '#334155', label: '/G2B -> GND' },
      // Inputs: S0=EN -> G1 (Pin 6), S1=A1 -> B (Pin 2), S2=A0 -> A (Pin 1)
      { id: 'dec-en', from: 'P:SW_0', to: 'T:21:H', color: '#F59E0B', label: 'EN -> G1' },
      { id: 'dec-a1', from: 'P:SW_1', to: 'T:17:H', color: '#00D9FF', label: 'A1 -> B' },
      { id: 'dec-a0', from: 'P:SW_2', to: 'T:16:H', color: '#7C5CFF', label: 'A0 -> A' },
      // Invert /Y0../Y3 to active-HIGH Y0..Y3
      { id: 'dec-inv0-in', from: 'T:17:B', to: 'T:32:H', color: '#3B82F6', label: '/Y0 -> U2 1A' },
      { id: 'dec-inv1-in', from: 'T:18:B', to: 'T:34:H', color: '#3B82F6', label: '/Y1 -> U2 2A' },
      { id: 'dec-inv2-in', from: 'T:19:B', to: 'T:36:H', color: '#3B82F6', label: '/Y2 -> U2 3A' },
      { id: 'dec-inv3-in', from: 'T:20:B', to: 'T:37:B', color: '#3B82F6', label: '/Y3 -> U2 4A' },
      { id: 'dec-y0', from: 'T:33:I', to: 'P:LED_0', color: '#00E5A0', label: 'Y0 -> L0' },
      { id: 'dec-y1', from: 'T:35:I', to: 'P:LED_1', color: '#00E5A0', label: 'Y1 -> L1' },
      { id: 'dec-y2', from: 'T:37:I', to: 'P:LED_2', color: '#00E5A0', label: 'Y2 -> L2' },
      { id: 'dec-y3', from: 'T:38:C', to: 'P:LED_3', color: '#00E5A0', label: 'Y3 -> L3' },
    ],
    trainerState: makeTrainerState({ 0: '1', 1: '1', 2: '1' }),
  },

  'comparator-2bit': {
    id: 'comb-comparator-2bit',
    name: '2-Bit Magnitude Comparator (74LS266 + 74LS04 + 74LS08 + 74LS32)',
    description:
      'Compares A[1:0] (S0=A1, S1=A0) and B[1:0] (S2=B1, S3=B0) -> L0 (A>B), L1 (A=B), L2 (A<B).',
    components: [
      { id: 'ic-xnor', kind: 'IC', icId: '74266', label: 'U1: 74LS266', col: 4, row: 'E' },
      { id: 'ic-not', kind: 'IC', icId: '7404', label: 'U2: 74LS04', col: 15, row: 'E' },
      { id: 'ic-and1', kind: 'IC', icId: '7408', label: 'U3: 74LS08', col: 26, row: 'E' },
      { id: 'ic-and2', kind: 'IC', icId: '7408', label: 'U4: 74LS08', col: 37, row: 'E' },
      { id: 'ic-or', kind: 'IC', icId: '7432', label: 'U5: 74LS32', col: 48, row: 'E' },
    ],
    wires: [
      { id: 'cmp-u1-vcc', from: 'R:TOP_POS:2', to: 'T:4:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'cmp-u1-gnd', from: 'R:BOT_NEG:7', to: 'T:10:J', color: '#334155', label: 'U1 GND' },
      { id: 'cmp-u2-vcc', from: 'R:TOP_POS:11', to: 'T:15:A', color: '#EF4444', label: 'U2 VCC' },
      { id: 'cmp-u2-gnd', from: 'R:BOT_NEG:16', to: 'T:21:J', color: '#334155', label: 'U2 GND' },
      { id: 'cmp-u3-vcc', from: 'R:TOP_POS:19', to: 'T:26:A', color: '#EF4444', label: 'U3 VCC' },
      { id: 'cmp-u3-gnd', from: 'R:BOT_NEG:24', to: 'T:32:J', color: '#334155', label: 'U3 GND' },
      { id: 'cmp-u4-vcc', from: 'R:TOP_POS:28', to: 'T:37:A', color: '#EF4444', label: 'U4 VCC' },
      { id: 'cmp-u4-gnd', from: 'R:BOT_NEG:33', to: 'T:43:J', color: '#334155', label: 'U4 GND' },
      { id: 'cmp-u5-vcc', from: 'R:TOP_POS:37', to: 'T:48:A', color: '#EF4444', label: 'U5 VCC' },
      { id: 'cmp-u5-gnd', from: 'R:BOT_NEG:42', to: 'T:54:J', color: '#334155', label: 'U5 GND' },
      // Inputs A1(S0), A0(S1), B1(S2), B0(S3)
      { id: 'cmp-a1-xnor', from: 'P:SW_0', to: 'T:4:H', color: '#00D9FF', label: 'A1 -> U1 1A' },
      { id: 'cmp-a1-not', from: 'T:4:I', to: 'T:19:H', color: '#00D9FF', label: 'A1 -> U2 3A' },
      { id: 'cmp-a1-and', from: 'T:19:I', to: 'T:26:H', color: '#00D9FF', label: 'A1 -> U3 1A' },
      { id: 'cmp-b1-xnor', from: 'P:SW_2', to: 'T:5:H', color: '#7C5CFF', label: 'B1 -> U1 1B' },
      { id: 'cmp-b1-not', from: 'T:5:I', to: 'T:15:H', color: '#7C5CFF', label: 'B1 -> U2 1A' },
      { id: 'cmp-b1-and', from: 'T:15:I', to: 'T:38:H', color: '#7C5CFF', label: 'B1 -> U4 1B' },
      { id: 'cmp-a0-xnor', from: 'P:SW_1', to: 'T:8:H', color: '#3B82F6', label: 'A0 -> U1 2A' },
      { id: 'cmp-a0-not', from: 'T:8:I', to: 'T:20:B', color: '#3B82F6', label: 'A0 -> U2 4A' },
      { id: 'cmp-a0-and', from: 'T:20:C', to: 'T:29:H', color: '#3B82F6', label: 'A0 -> U3 2A' },
      { id: 'cmp-b0-xnor', from: 'P:SW_3', to: 'T:9:H', color: '#F59E0B', label: 'B0 -> U1 2B' },
      { id: 'cmp-b0-not', from: 'T:9:I', to: 'T:17:H', color: '#F59E0B', label: 'B0 -> U2 2A' },
      { id: 'cmp-b0-and', from: 'T:17:I', to: 'T:41:H', color: '#F59E0B', label: 'B0 -> U4 2B' },
      // Equal x1·x0 -> A=B (L1)
      { id: 'cmp-x1-eq', from: 'T:6:H', to: 'T:28:B', color: '#00E5A0', label: 'x1 -> U3 4A' },
      { id: 'cmp-x0-eq', from: 'T:7:H', to: 'T:27:B', color: '#00E5A0', label: 'x0 -> U3 4B' },
      { id: 'cmp-eq-led', from: 'T:29:C', to: 'P:LED_1', color: '#00E5A0', label: 'A=B -> L1' },
      // A > B = A1·B1' + x1·A0·B0'
      { id: 'cmp-b1not-and', from: 'T:16:H', to: 'T:27:H', color: '#00D9FF', label: "B1' -> U3 1B" },
      { id: 'cmp-b0not-and', from: 'T:18:H', to: 'T:30:H', color: '#3B82F6', label: "B0' -> U3 2B" },
      { id: 'cmp-x1-gt0', from: 'T:6:G', to: 'T:31:B', color: '#00E5A0', label: 'x1 -> U3 3A' },
      { id: 'cmp-gt0in-gt0', from: 'T:31:H', to: 'T:30:B', color: '#3B82F6', label: "A0·B0' -> U3 3B" },
      { id: 'cmp-gt1-or', from: 'T:28:H', to: 'T:48:H', color: '#00D9FF', label: "A1·B1' -> U5 1A" },
      { id: 'cmp-gt0-or', from: 'T:32:B', to: 'T:49:H', color: '#3B82F6', label: "x1·A0·B0' -> U5 1B" },
      { id: 'cmp-gt-led', from: 'T:50:I', to: 'P:LED_0', color: '#00E5A0', label: 'A>B -> L0' },
      // A < B = A1'·B1 + x1·A0'·B0
      { id: 'cmp-a1not-and', from: 'T:20:H', to: 'T:37:H', color: '#7C5CFF', label: "A1' -> U4 1A" },
      { id: 'cmp-a0not-and', from: 'T:21:B', to: 'T:40:H', color: '#F59E0B', label: "A0' -> U4 2A" },
      { id: 'cmp-x1-lt0', from: 'T:6:I', to: 'T:42:B', color: '#00E5A0', label: 'x1 -> U4 3A' },
      { id: 'cmp-lt0in-lt0', from: 'T:42:H', to: 'T:41:B', color: '#F59E0B', label: "A0'·B0 -> U4 3B" },
      { id: 'cmp-lt1-or', from: 'T:39:H', to: 'T:51:H', color: '#7C5CFF', label: "A1'·B1 -> U5 2A" },
      { id: 'cmp-lt0-or', from: 'T:43:B', to: 'T:52:H', color: '#F59E0B', label: "x1·A0'·B0 -> U5 2B" },
      { id: 'cmp-lt-led', from: 'T:53:I', to: 'P:LED_2', color: '#00E5A0', label: 'A<B -> L2' },
    ],
    trainerState: makeTrainerState({ 0: '1', 1: '0', 2: '0', 3: '1' }),
  },

  'parity-generator': {
    id: 'comb-parity-generator',
    name: '4-Bit Parity Generator (74LS86 + 74LS04)',
    description:
      '4-Bit Even/Odd Parity Generator: S0..S3 = D3..D0 -> L0 = Peven, L1 = Podd.',
    components: [
      { id: 'ic-xor', kind: 'IC', icId: '7486', label: 'U1: 74LS86', col: 16, row: 'E' },
      { id: 'ic-not', kind: 'IC', icId: '7404', label: 'U2: 74LS04', col: 30, row: 'E' },
    ],
    wires: [
      { id: 'pg-u1-vcc', from: 'R:TOP_POS:12', to: 'T:16:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'pg-u1-gnd', from: 'R:BOT_NEG:17', to: 'T:22:J', color: '#334155', label: 'U1 GND' },
      { id: 'pg-u2-vcc', from: 'R:TOP_POS:23', to: 'T:30:A', color: '#EF4444', label: 'U2 VCC' },
      { id: 'pg-u2-gnd', from: 'R:BOT_NEG:28', to: 'T:36:J', color: '#334155', label: 'U2 GND' },
      // D3..D0 -> XOR1 & XOR2
      { id: 'pg-d3', from: 'P:SW_0', to: 'T:16:H', color: '#00D9FF', label: 'D3 -> U1 1A' },
      { id: 'pg-d2', from: 'P:SW_1', to: 'T:17:H', color: '#00D9FF', label: 'D2 -> U1 1B' },
      { id: 'pg-d1', from: 'P:SW_2', to: 'T:19:H', color: '#7C5CFF', label: 'D1 -> U1 2A' },
      { id: 'pg-d0', from: 'P:SW_3', to: 'T:20:H', color: '#7C5CFF', label: 'D0 -> U1 2B' },
      // XOR3 combines (D3⊕D2) ⊕ (D1⊕D0) -> Peven (L0)
      { id: 'pg-x1-x3', from: 'T:18:H', to: 'T:21:B', color: '#3B82F6', label: 'D3⊕D2 -> U1 3A' },
      { id: 'pg-x2-x3', from: 'T:21:H', to: 'T:20:B', color: '#3B82F6', label: 'D1⊕D0 -> U1 3B' },
      { id: 'pg-peven-led', from: 'T:22:C', to: 'P:LED_0', color: '#00E5A0', label: 'Peven -> L0' },
      // Podd = Peven' -> L1
      { id: 'pg-peven-not', from: 'T:22:B', to: 'T:30:H', color: '#F59E0B', label: 'Peven -> U2 1A' },
      { id: 'pg-podd-led', from: 'T:31:I', to: 'P:LED_1', color: '#F59E0B', label: 'Podd -> L1' },
    ],
    trainerState: makeTrainerState({ 0: '1', 1: '0', 2: '1', 3: '1' }),
  },

  'parity-checker': {
    id: 'comb-parity-checker',
    name: '5-Bit Even Parity Checker (74LS86)',
    description:
      '5-Bit Even Parity Checker using all 4 gates of 74LS86: S0..S3=D3..D0, S4=P_in -> L0=Error.',
    components: [
      { id: 'ic-xor', kind: 'IC', icId: '7486', label: 'U1: 74LS86', col: 22, row: 'E' },
    ],
    wires: [
      { id: 'pc-vcc', from: 'R:TOP_POS:16', to: 'T:22:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'pc-gnd', from: 'R:BOT_NEG:21', to: 'T:28:J', color: '#334155', label: 'U1 GND' },
      // D3..D0 -> Gate 1 & Gate 2
      { id: 'pc-d3', from: 'P:SW_0', to: 'T:22:H', color: '#00D9FF', label: 'D3 -> 1A' },
      { id: 'pc-d2', from: 'P:SW_1', to: 'T:23:H', color: '#00D9FF', label: 'D2 -> 1B' },
      { id: 'pc-d1', from: 'P:SW_2', to: 'T:25:H', color: '#7C5CFF', label: 'D1 -> 2A' },
      { id: 'pc-d0', from: 'P:SW_3', to: 'T:26:H', color: '#7C5CFF', label: 'D0 -> 2B' },
      // Gate 3 combines D3⊕D2 and D1⊕D0
      { id: 'pc-x1-x3', from: 'T:24:H', to: 'T:27:B', color: '#3B82F6', label: '1Y -> 3A' },
      { id: 'pc-x2-x3', from: 'T:27:H', to: 'T:26:B', color: '#3B82F6', label: '2Y -> 3B' },
      // Gate 4 XORs P_in (S4) -> Error (L0)
      { id: 'pc-x3-x4', from: 'T:28:B', to: 'T:24:B', color: '#3B82F6', label: '3Y -> 4A' },
      { id: 'pc-pin', from: 'P:SW_4', to: 'T:23:B', color: '#F59E0B', label: 'P_in -> 4B' },
      { id: 'pc-err-led', from: 'T:25:C', to: 'P:LED_0', color: '#00E5A0', label: 'Error -> L0' },
    ],
    trainerState: makeTrainerState({ 0: '1', 1: '0', 2: '1', 3: '1', 4: '0' }),
  },

  'code-converter-bin-gray': {
    id: 'comb-bin-to-gray',
    name: '4-Bit Binary to Gray Converter (74LS86)',
    description:
      'Binary to Gray Converter: S0..S3 = B3..B0 -> L0..L3 = G3..G0 (G3=B3, G2=B3⊕B2, G1=B2⊕B1, G0=B1⊕B0).',
    components: [
      { id: 'ic-xor', kind: 'IC', icId: '7486', label: 'U1: 74LS86', col: 22, row: 'E' },
    ],
    wires: [
      { id: 'bg-vcc', from: 'R:TOP_POS:16', to: 'T:22:A', color: '#EF4444', label: 'U1 VCC' },
      { id: 'bg-gnd', from: 'R:BOT_NEG:21', to: 'T:28:J', color: '#334155', label: 'U1 GND' },
      // G3 = B3 (pass-through from B3 strip to L0)
      { id: 'bg-b3', from: 'P:SW_0', to: 'T:22:H', color: '#00D9FF', label: 'B3 -> 1A' },
      { id: 'bg-g3-led', from: 'T:22:I', to: 'P:LED_0', color: '#00E5A0', label: 'G3 = B3 -> L0' },
      // G2 = B3 ⊕ B2 -> L1
      { id: 'bg-b2', from: 'P:SW_1', to: 'T:23:H', color: '#7C5CFF', label: 'B2 -> 1B' },
      { id: 'bg-g2-led', from: 'T:24:I', to: 'P:LED_1', color: '#00E5A0', label: 'G2 -> L1' },
      // G1 = B2 ⊕ B1 -> L2
      { id: 'bg-b2-g2', from: 'T:23:I', to: 'T:25:H', color: '#7C5CFF', label: 'B2 -> 2A' },
      { id: 'bg-b1', from: 'P:SW_2', to: 'T:26:H', color: '#3B82F6', label: 'B1 -> 2B' },
      { id: 'bg-g1-led', from: 'T:27:I', to: 'P:LED_2', color: '#00E5A0', label: 'G1 -> L2' },
      // G0 = B1 ⊕ B0 -> L3
      { id: 'bg-b1-g3', from: 'T:26:I', to: 'T:27:B', color: '#3B82F6', label: 'B1 -> 3A' },
      { id: 'bg-b0', from: 'P:SW_3', to: 'T:26:B', color: '#F59E0B', label: 'B0 -> 3B' },
      { id: 'bg-g0-led', from: 'T:28:C', to: 'P:LED_3', color: '#00E5A0', label: 'G0 -> L3' },
    ],
    trainerState: makeTrainerState({ 0: '1', 1: '0', 2: '1', 3: '0' }),
  },
};

function cloneWires(wires: BreadboardWire[]): BreadboardWire[] {
  return wires.map((w) => ({ ...w }));
}

export function getCombinationalBreadboardPreset(experimentId: string): BreadboardPreset {
  const found = COMBINATIONAL_BREADBOARD_PRESETS[experimentId];
  if (!found) {
    return BREADBOARD_PRESETS[0];
  }
  return {
    ...found,
    components: found.components.map((c) => ({ ...c })),
    wires: cloneWires(found.wires),
    trainerState: found.trainerState
      ? { ...found.trainerState, switches: [...found.trainerState.switches] }
      : createDefaultTrainerState(),
  };
}
