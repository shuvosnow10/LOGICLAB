import { GateType, LogicState } from '../types/electronics';

export interface GateDefinition {
  type: GateType;
  name: string;
  category: 'Fundamental' | 'Universal' | 'Special';
  booleanExpr: string;
  minInputs: number;
  maxInputs: number;
  supportsEnable?: boolean;
  icReferences: string[];
  explanation: string;
  applications: string[];
}

export const GATE_DEFINITIONS: GateDefinition[] = [
  {
    type: 'AND',
    name: 'AND Gate',
    category: 'Fundamental',
    booleanExpr: 'Y = A · B',
    minInputs: 2,
    maxInputs: 4,
    icReferences: ['74LS08 (TTL)', 'CD4081 (CMOS)'],
    explanation:
      'Outputs HIGH (1) exclusively when every input is simultaneously HIGH (1). If any input is LOW (0), the output is forced LOW.',
    applications: [
      'Safety interlock & dual-key authorization systems',
      'Clock signal gating and enable masks',
      'Half Adder Carry generation (C = A · B)',
    ],
  },
  {
    type: 'OR',
    name: 'OR Gate',
    category: 'Fundamental',
    booleanExpr: 'Y = A + B',
    minInputs: 2,
    maxInputs: 4,
    icReferences: ['74LS32 (TTL)', 'CD4071 (CMOS)'],
    explanation:
      'Outputs HIGH (1) whenever at least one input is HIGH (1). Output is LOW (0) only when all inputs are LOW.',
    applications: [
      'Alarm trigger aggregation from multiple sensors',
      'Sum-of-Products (SOP) minterm summation stage',
      'Interrupt request (IRQ) line combining',
    ],
  },
  {
    type: 'NOT',
    name: 'NOT Gate (Inverter)',
    category: 'Fundamental',
    booleanExpr: "Y = A'",
    minInputs: 1,
    maxInputs: 1,
    icReferences: ['74LS04 (TTL)', 'CD4069 (CMOS)'],
    explanation:
      'Inverts the input logic state: HIGH (1) becomes LOW (0) and LOW (0) becomes HIGH (1). Essential for active-LOW control and complements.',
    applications: [
      'Generating inverted clock phases',
      'Active-LOW chip enable / reset conversion',
      '1’s complement bitwise arithmetic inversion',
    ],
  },
  {
    type: 'NAND',
    name: 'NAND Gate',
    category: 'Universal',
    booleanExpr: "Y = (A · B)'",
    minInputs: 2,
    maxInputs: 4,
    icReferences: ['74LS00 (TTL)', 'CD4011 (CMOS)'],
    explanation:
      'Inverted AND gate: outputs LOW (0) only when all inputs are HIGH (1). Because any Boolean function can be built solely from NAND gates, it is a Universal Gate.',
    applications: [
      'Universal gate synthesis (NAND-only ASIC / TTL design)',
      'Active-LOW SR latches for switch debouncing',
      'NAND Flash non-volatile memory arrays',
    ],
  },
  {
    type: 'NOR',
    name: 'NOR Gate',
    category: 'Universal',
    booleanExpr: "Y = (A + B)'",
    minInputs: 2,
    maxInputs: 4,
    icReferences: ['74LS02 (TTL)', 'CD4001 (CMOS)'],
    explanation:
      'Inverted OR gate: outputs HIGH (1) only when all inputs are LOW (0). Like NAND, NOR is functionally complete and can implement any digital system.',
    applications: [
      'Active-HIGH SR memory latches',
      'Zero-detector circuits across multi-bit buses',
      'Apollo Guidance Computer (built entirely from NOR gates)',
    ],
  },
  {
    type: 'XOR',
    name: 'XOR Gate (Exclusive-OR)',
    category: 'Special',
    booleanExpr: 'Y = A ⊕ B',
    minInputs: 2,
    maxInputs: 4,
    icReferences: ['74LS86 (TTL)', 'CD4070 (CMOS)'],
    explanation:
      'Outputs HIGH (1) when an odd number of inputs are HIGH (for 2 inputs, when A ≠ B). Performs modulo-2 binary addition.',
    applications: [
      'Binary Adder Sum bit (Sum = A ⊕ B ⊕ Cin)',
      'Even/Odd parity bit generation and error checking',
      'Programmable inverter / Binary-to-Gray code conversion',
    ],
  },
  {
    type: 'XNOR',
    name: 'XNOR Gate (Equivalence)',
    category: 'Special',
    booleanExpr: "Y = (A ⊕ B)'",
    minInputs: 2,
    maxInputs: 4,
    icReferences: ['74LS266 (TTL)', 'CD4077 (CMOS)'],
    explanation:
      'Outputs HIGH (1) when an even number of inputs are HIGH (for 2 inputs, when A = B). Known as the digital coincidence/equivalence gate.',
    applications: [
      'Multi-bit magnitude equality comparators (A == B)',
      'Even parity verification on serial links',
      'Address matching in CPU cache tag comparators',
    ],
  },
  {
    type: 'BUFFER',
    name: 'Buffer Gate',
    category: 'Special',
    booleanExpr: 'Y = A',
    minInputs: 1,
    maxInputs: 1,
    icReferences: ['74LS07', '74LS244'],
    explanation:
      'Transfers input logic level directly to output without inversion while restoring voltage levels and increasing current fan-out drive capability.',
    applications: [
      'Driving high-capacitance clock distribution trees',
      'Isolating sensitive logic stages from heavy loads',
      'Controlled propagation delay insertion',
    ],
  },
  {
    type: 'TRISTATE',
    name: 'Tri-State Buffer',
    category: 'Special',
    booleanExpr: 'Y = EN ? A : Z',
    minInputs: 1,
    maxInputs: 1,
    supportsEnable: true,
    icReferences: ['74LS125 (Active-LOW EN)', '74LS126 (Active-HIGH EN)'],
    explanation:
      'Features a Data input (A) and Enable control (EN). When EN = 1, Y = A. When EN = 0, output enters High Impedance (Z), electrically disconnecting from the bus.',
    applications: [
      'Sharing bidirectional CPU data buses across RAM/ROM/IO',
      'Preventing bus contention between multiple drivers',
      'Multiplexed register bank read-out',
    ],
  },
];

export function evaluateGateLogic(
  type: GateType,
  inputs: LogicState[],
  enable: LogicState = '1'
): LogicState {
  if (type === 'TRISTATE') {
    if (enable === '0') return 'Z';
    if (enable === 'X' || enable === 'Z') return 'X';
    const a = inputs[0] ?? 'X';
    return a === 'Z' ? 'X' : a;
  }

  if (type === 'BUFFER') {
    const a = inputs[0] ?? 'X';
    return a === 'Z' ? 'X' : a;
  }

  if (type === 'NOT') {
    const a = inputs[0] ?? 'X';
    if (a === '0') return '1';
    if (a === '1') return '0';
    return 'X';
  }

  const normalized = inputs.map((v) => (v === 'Z' ? 'X' : v));

  if (type === 'AND') {
    if (normalized.includes('0')) return '0';
    if (normalized.includes('X')) return 'X';
    return '1';
  }

  if (type === 'NAND') {
    if (normalized.includes('0')) return '1';
    if (normalized.includes('X')) return 'X';
    return '0';
  }

  if (type === 'OR') {
    if (normalized.includes('1')) return '1';
    if (normalized.includes('X')) return 'X';
    return '0';
  }

  if (type === 'NOR') {
    if (normalized.includes('1')) return '0';
    if (normalized.includes('X')) return 'X';
    return '1';
  }

  if (type === 'XOR') {
    if (normalized.includes('X')) return 'X';
    const ones = normalized.filter((v) => v === '1').length;
    return ones % 2 === 1 ? '1' : '0';
  }

  if (type === 'XNOR') {
    if (normalized.includes('X')) return 'X';
    const ones = normalized.filter((v) => v === '1').length;
    return ones % 2 === 0 ? '1' : '0';
  }

  return 'X';
}
