import { ICDefinition, ICPin } from '../types/electronics';

export interface UnverifiedICNotice {
  number: string;
  name: string;
  status: 'pinout needs datasheet verification';
}

/**
 * Optional ICs left out because verified datasheet pin tables were not supplied.
 */
export const UNVERIFIED_ICS: UnverifiedICNotice[] = [
  { number: '74LS75', name: '4-Bit Bistable D Latch', status: 'pinout needs datasheet verification' },
  { number: '74LS279', name: 'Quad /S-/R Latch', status: 'pinout needs datasheet verification' },
  { number: '74LS194', name: '4-Bit Bidirectional Universal Shift Register', status: 'pinout needs datasheet verification' },
  { number: '74LS85', name: '4-Bit Magnitude Comparator', status: 'pinout needs datasheet verification' },
];

/**
 * Validates every IC definition in a catalog:
 * - pinCount must be 14, 16, 24, 28, or 40
 * - pins array must contain exact pin numbers 1..pinCount with no duplicates or gaps
 */
const SUPPORTED_DIP_PIN_COUNTS = new Set([8, 14, 16, 20, 24, 28, 40]);

export function validateICCatalog(catalog: ICDefinition[]): ICDefinition[] {
  const seenIds = new Set<string>();
  for (const ic of catalog) {
    if (seenIds.has(ic.id)) {
      throw new Error(`Duplicate IC id "${ic.id}" in catalog.`);
    }
    seenIds.add(ic.id);

    if (!SUPPORTED_DIP_PIN_COUNTS.has(ic.pinCount)) {
      throw new Error(`IC "${ic.number}" has unsupported pinCount ${ic.pinCount}.`);
    }

    const seenPins = new Set<number>();
    for (const pin of ic.pins) {
      if (!Number.isInteger(pin.number) || pin.number < 1 || pin.number > ic.pinCount) {
        throw new Error(
          `IC "${ic.number}" has out-of-range pin number ${pin.number} (expected 1..${ic.pinCount}).`
        );
      }
      if (seenPins.has(pin.number)) {
        throw new Error(`IC "${ic.number}" has duplicate pin number ${pin.number}.`);
      }
      seenPins.add(pin.number);
    }

    for (let p = 1; p <= ic.pinCount; p++) {
      if (!seenPins.has(p)) {
        throw new Error(`IC "${ic.number}" is missing pin number ${p} (1..${ic.pinCount}).`);
      }
    }
  }
  return catalog;
}

function quadGatePins(
  gatePrefix: string,
  reversed = false,
  vccLabel = 'VCC',
  gndLabel = 'GND'
): ICPin[] {
  if (reversed) {
    return [
      { number: 1, name: '1Y', direction: 'OUTPUT', description: 'Gate 1 Output' },
      { number: 2, name: '1A', direction: 'INPUT', description: 'Gate 1 Input A' },
      { number: 3, name: '1B', direction: 'INPUT', description: 'Gate 1 Input B' },
      { number: 4, name: '2Y', direction: 'OUTPUT', description: 'Gate 2 Output' },
      { number: 5, name: '2A', direction: 'INPUT', description: 'Gate 2 Input A' },
      { number: 6, name: '2B', direction: 'INPUT', description: 'Gate 2 Input B' },
      { number: 7, name: gndLabel, direction: 'GND', description: 'Ground (0V)' },
      { number: 8, name: '3A', direction: 'INPUT', description: 'Gate 3 Input A' },
      { number: 9, name: '3B', direction: 'INPUT', description: 'Gate 3 Input B' },
      { number: 10, name: '3Y', direction: 'OUTPUT', description: 'Gate 3 Output' },
      { number: 11, name: '4A', direction: 'INPUT', description: 'Gate 4 Input A' },
      { number: 12, name: '4B', direction: 'INPUT', description: 'Gate 4 Input B' },
      { number: 13, name: '4Y', direction: 'OUTPUT', description: 'Gate 4 Output' },
      { number: 14, name: vccLabel, direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ];
  }
  return [
    { number: 1, name: '1A', direction: 'INPUT', description: `${gatePrefix} Gate 1 Input A` },
    { number: 2, name: '1B', direction: 'INPUT', description: `${gatePrefix} Gate 1 Input B` },
    { number: 3, name: '1Y', direction: 'OUTPUT', description: `${gatePrefix} Gate 1 Output` },
    { number: 4, name: '2A', direction: 'INPUT', description: `${gatePrefix} Gate 2 Input A` },
    { number: 5, name: '2B', direction: 'INPUT', description: `${gatePrefix} Gate 2 Input B` },
    { number: 6, name: '2Y', direction: 'OUTPUT', description: `${gatePrefix} Gate 2 Output` },
    { number: 7, name: gndLabel, direction: 'GND', description: 'Ground (0V)' },
    { number: 8, name: '3Y', direction: 'OUTPUT', description: `${gatePrefix} Gate 3 Output` },
    { number: 9, name: '3A', direction: 'INPUT', description: `${gatePrefix} Gate 3 Input A` },
    { number: 10, name: '3B', direction: 'INPUT', description: `${gatePrefix} Gate 3 Input B` },
    { number: 11, name: '4Y', direction: 'OUTPUT', description: `${gatePrefix} Gate 4 Output` },
    { number: 12, name: '4A', direction: 'INPUT', description: `${gatePrefix} Gate 4 Input A` },
    { number: 13, name: '4B', direction: 'INPUT', description: `${gatePrefix} Gate 4 Input B` },
    { number: 14, name: vccLabel, direction: 'VCC', description: 'Supply Voltage (+5V)' },
  ];
}

function cmosQuadGatePins(gatePrefix: string): ICPin[] {
  return [
    { number: 1, name: '1A', direction: 'INPUT', description: `${gatePrefix} Gate 1 Input A` },
    { number: 2, name: '1B', direction: 'INPUT', description: `${gatePrefix} Gate 1 Input B` },
    { number: 3, name: '1Y', direction: 'OUTPUT', description: `${gatePrefix} Gate 1 Output` },
    { number: 4, name: '2Y', direction: 'OUTPUT', description: `${gatePrefix} Gate 2 Output` },
    { number: 5, name: '2A', direction: 'INPUT', description: `${gatePrefix} Gate 2 Input A` },
    { number: 6, name: '2B', direction: 'INPUT', description: `${gatePrefix} Gate 2 Input B` },
    { number: 7, name: 'VSS', direction: 'GND', description: 'Ground (0V)' },
    { number: 8, name: '3A', direction: 'INPUT', description: `${gatePrefix} Gate 3 Input A` },
    { number: 9, name: '3B', direction: 'INPUT', description: `${gatePrefix} Gate 3 Input B` },
    { number: 10, name: '3Y', direction: 'OUTPUT', description: `${gatePrefix} Gate 3 Output` },
    { number: 11, name: '4Y', direction: 'OUTPUT', description: `${gatePrefix} Gate 4 Output` },
    { number: 12, name: '4A', direction: 'INPUT', description: `${gatePrefix} Gate 4 Input A` },
    { number: 13, name: '4B', direction: 'INPUT', description: `${gatePrefix} Gate 4 Input B` },
    { number: 14, name: 'VDD', direction: 'VCC', description: 'Positive Supply (+3V to +15V)' },
  ];
}

function hexInverterPins(vccLabel = 'VCC', gndLabel = 'GND'): ICPin[] {
  return [
    { number: 1, name: '1A', direction: 'INPUT', description: 'Inverter 1 Input' },
    { number: 2, name: '1Y', direction: 'OUTPUT', description: 'Inverter 1 Output' },
    { number: 3, name: '2A', direction: 'INPUT', description: 'Inverter 2 Input' },
    { number: 4, name: '2Y', direction: 'OUTPUT', description: 'Inverter 2 Output' },
    { number: 5, name: '3A', direction: 'INPUT', description: 'Inverter 3 Input' },
    { number: 6, name: '3Y', direction: 'OUTPUT', description: 'Inverter 3 Output' },
    { number: 7, name: gndLabel, direction: 'GND', description: 'Ground (0V)' },
    { number: 8, name: '4Y', direction: 'OUTPUT', description: 'Inverter 4 Output' },
    { number: 9, name: '4A', direction: 'INPUT', description: 'Inverter 4 Input' },
    { number: 10, name: '5Y', direction: 'OUTPUT', description: 'Inverter 5 Output' },
    { number: 11, name: '5A', direction: 'INPUT', description: 'Inverter 5 Input' },
    { number: 12, name: '6Y', direction: 'OUTPUT', description: 'Inverter 6 Output' },
    { number: 13, name: '6A', direction: 'INPUT', description: 'Inverter 6 Input' },
    { number: 14, name: vccLabel, direction: 'VCC', description: 'Supply Voltage (+5V)' },
  ];
}

const RAW_IC_CATALOG: ICDefinition[] = [
  {
    id: '7400',
    number: '74LS00',
    name: 'Quad 2-Input NAND Gate',
    family: 'TTL (74LS)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four independent 2-input NAND gates in a 14-pin DIP package. Universal gate building block.',
    datasheetSummary: "Y = (A · B)' · Totem-pole outputs · Standard TTL logic levels",
    supplyVoltage: '4.75V – 5.25V (Nominal 5.0V)',
    propagationDelay: '9 ns typical (1 unit delay in sim)',
    pins: quadGatePins('NAND'),
    functionTable: {
      headers: ['A', 'B', "Y = (A·B)'"],
      rows: [
        ['0', '0', '1'],
        ['0', '1', '1'],
        ['1', '0', '1'],
        ['1', '1', '0'],
      ],
    },
    practicalExample: 'Build cross-coupled SR latches, gated D latches, or universal combinational logic.',
  },
  {
    id: '7402',
    number: '74LS02',
    name: 'Quad 2-Input NOR Gate',
    family: 'TTL (74LS)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four independent 2-input NOR gates. Note: Output-first pin order (Pin 1 is 1Y).',
    datasheetSummary: "Y = (A + B)' · Output-first pin order per gate",
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '10 ns typical (1 unit delay in sim)',
    pins: quadGatePins('NOR', true),
    functionTable: {
      headers: ['A', 'B', "Y = (A+B)'"],
      rows: [
        ['0', '0', '1'],
        ['0', '1', '0'],
        ['1', '0', '0'],
        ['1', '1', '0'],
      ],
    },
    practicalExample: 'Build an active-high SR latch using cross-coupled NOR gates (Pins 1–6).',
  },
  {
    id: '7404',
    number: '74LS04',
    name: 'Hex Inverter (NOT Gate)',
    family: 'TTL (74LS)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Six independent single-input inverting logic gates.',
    datasheetSummary: "Y = A' · Six channels in 14-pin DIP",
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '9 ns typical (1 unit delay in sim)',
    pins: hexInverterPins(),
    functionTable: {
      headers: ['A', "Y = A'"],
      rows: [
        ['0', '1'],
        ['1', '0'],
      ],
    },
    practicalExample: 'Signal inversion, gated D-latch complement, and odd-inverter ring oscillator experiments.',
  },
  {
    id: '7408',
    number: '74LS08',
    name: 'Quad 2-Input AND Gate',
    family: 'TTL (74LS)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four independent 2-input positive-AND gates.',
    datasheetSummary: 'Y = A · B · High only when both inputs are HIGH',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '8 ns typical',
    pins: quadGatePins('AND'),
    functionTable: {
      headers: ['A', 'B', 'Y = A·B'],
      rows: [
        ['0', '0', '0'],
        ['0', '1', '0'],
        ['1', '0', '0'],
        ['1', '1', '1'],
      ],
    },
    practicalExample: 'Half-adder Carry output (C = A·B) and clock gating / enable circuits.',
  },
  {
    id: '7432',
    number: '74LS32',
    name: 'Quad 2-Input OR Gate',
    family: 'TTL (74LS)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four independent 2-input positive-OR gates.',
    datasheetSummary: 'Y = A + B · High when either or both inputs are HIGH',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '10 ns typical',
    pins: quadGatePins('OR'),
    functionTable: {
      headers: ['A', 'B', 'Y = A+B'],
      rows: [
        ['0', '0', '0'],
        ['0', '1', '1'],
        ['1', '0', '1'],
        ['1', '1', '1'],
      ],
    },
    practicalExample: 'Combining Sum-of-Products minterms and Full Adder carry-out stage.',
  },
  {
    id: '7486',
    number: '74LS86',
    name: 'Quad 2-Input XOR Gate',
    family: 'TTL (74LS)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four independent 2-input Exclusive-OR gates.',
    datasheetSummary: 'Y = A ⊕ B · Outputs HIGH when inputs differ',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '12 ns typical',
    pins: quadGatePins('XOR'),
    functionTable: {
      headers: ['A', 'B', 'Y = A⊕B'],
      rows: [
        ['0', '0', '0'],
        ['0', '1', '1'],
        ['1', '0', '1'],
        ['1', '1', '0'],
      ],
    },
    practicalExample: 'Half/Full Adder Sum bit, Binary-to-Gray converter, and parity bit generator.',
  },
  {
    id: '74266',
    number: '74LS266',
    name: 'Quad 2-Input XNOR Gate',
    family: 'TTL (74LS)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four independent 2-input Exclusive-NOR (equivalence) gates.',
    datasheetSummary: "Y = (A ⊕ B)' · Outputs HIGH when both inputs match",
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '18 ns typical',
    pins: [
      { number: 1, name: '1A', direction: 'INPUT', description: 'XNOR Gate 1 Input A' },
      { number: 2, name: '1B', direction: 'INPUT', description: 'XNOR Gate 1 Input B' },
      { number: 3, name: '1Y', direction: 'OUTPUT', description: 'XNOR Gate 1 Output' },
      { number: 4, name: '2Y', direction: 'OUTPUT', description: 'XNOR Gate 2 Output' },
      { number: 5, name: '2A', direction: 'INPUT', description: 'XNOR Gate 2 Input A' },
      { number: 6, name: '2B', direction: 'INPUT', description: 'XNOR Gate 2 Input B' },
      { number: 7, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 8, name: '3A', direction: 'INPUT', description: 'XNOR Gate 3 Input A' },
      { number: 9, name: '3B', direction: 'INPUT', description: 'XNOR Gate 3 Input B' },
      { number: 10, name: '3Y', direction: 'OUTPUT', description: 'XNOR Gate 3 Output' },
      { number: 11, name: '4Y', direction: 'OUTPUT', description: 'XNOR Gate 4 Output' },
      { number: 12, name: '4A', direction: 'INPUT', description: 'XNOR Gate 4 Input A' },
      { number: 13, name: '4B', direction: 'INPUT', description: 'XNOR Gate 4 Input B' },
      { number: 14, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['A', 'B', "Y = (A⊕B)'"],
      rows: [
        ['0', '0', '1'],
        ['0', '1', '0'],
        ['1', '0', '0'],
        ['1', '1', '1'],
      ],
    },
    practicalExample: 'Bit-wise equality comparator and even-parity checker.',
  },
  // DEDICATED PART 2 ICs (EXACT PINOUTS)
  {
    id: '7474',
    number: '74LS74',
    name: 'Dual Positive-Edge D Flip-Flop',
    family: 'TTL (74LS)',
    category: 'Flip-Flops',
    pinCount: 14,
    description: 'Two independent D-type positive-edge-triggered flip-flops with active-LOW asynchronous Preset (1/PRE, 2/PRE) and Clear (1/CLR, 2/CLR).',
    datasheetSummary: 'Rising-edge (↑) triggered · Async active-LOW /PRE & /CLR',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '25 ns typical',
    pins: [
      { number: 1, name: '1/CLR', direction: 'INPUT', activeLow: true, description: 'FF1 Async Clear (Active LOW)' },
      { number: 2, name: '1D', direction: 'INPUT', description: 'FF1 Data Input' },
      { number: 3, name: '1CLK', direction: 'CLOCK', description: 'FF1 Clock (Rising Edge ↑)' },
      { number: 4, name: '1/PRE', direction: 'INPUT', activeLow: true, description: 'FF1 Async Preset (Active LOW)' },
      { number: 5, name: '1Q', direction: 'OUTPUT', description: 'FF1 True Output' },
      { number: 6, name: '1/Q', direction: 'OUTPUT', activeLow: true, description: 'FF1 Complement Output' },
      { number: 7, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 8, name: '2/Q', direction: 'OUTPUT', activeLow: true, description: 'FF2 Complement Output' },
      { number: 9, name: '2Q', direction: 'OUTPUT', description: 'FF2 True Output' },
      { number: 10, name: '2/PRE', direction: 'INPUT', activeLow: true, description: 'FF2 Async Preset (Active LOW)' },
      { number: 11, name: '2CLK', direction: 'CLOCK', description: 'FF2 Clock (Rising Edge ↑)' },
      { number: 12, name: '2D', direction: 'INPUT', description: 'FF2 Data Input' },
      { number: 13, name: '2/CLR', direction: 'INPUT', activeLow: true, description: 'FF2 Async Clear (Active LOW)' },
      { number: 14, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['/PRE', '/CLR', 'CLK', 'D', 'Q', '/Q'],
      rows: [
        ['0', '1', 'X', 'X', '1', '0'],
        ['1', '0', 'X', 'X', '0', '1'],
        ['0', '0', 'X', 'X', '1', '1'],
        ['1', '1', '↑', '1', '1', '0'],
        ['1', '1', '↑', '0', '0', '1'],
        ['1', '1', '0/1', 'X', 'Q0', '/Q0'],
      ],
    },
    practicalExample: '2-bit shift register, divide-by-2 frequency divider (wire 1/Q to 1D), and clock synchronizer.',
  },
  {
    id: '7473',
    number: '74LS73A',
    displayName: '7473 / 74LS73A',
    aliases: ['7473', '73', '74LS73', '74LS73A'],
    name: 'Dual Negative-Edge JK Flip-Flop with Clear',
    family: 'TTL (74LS)',
    category: 'Flip-Flops',
    pinCount: 14,
    description: 'Two independent falling-edge JK flip-flops with active-LOW asynchronous Clear (1/CLR, 2/CLR). Tie /CLR HIGH (+5V) for normal operation. Non-standard power pins: VCC = Pin 4, GND = Pin 11.',
    datasheetSummary: 'Falling-edge (↓) triggered · Async /CLR · VCC = Pin 4, GND = Pin 11',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '20 ns typical',
    pins: [
      { number: 1, name: '1CLK', direction: 'CLOCK', description: 'FF1 Clock (Falling Edge ↓)' },
      { number: 2, name: '1/CLR', direction: 'INPUT', activeLow: true, description: 'FF1 Async Clear (Active LOW — tie HIGH for normal operation)' },
      { number: 3, name: '1K', direction: 'INPUT', description: 'FF1 K Input (stable before ↓ CLK)' },
      { number: 4, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V) [Pin 4!]' },
      { number: 5, name: '2CLK', direction: 'CLOCK', description: 'FF2 Clock (Falling Edge ↓)' },
      { number: 6, name: '2/CLR', direction: 'INPUT', activeLow: true, description: 'FF2 Async Clear (Active LOW — tie HIGH for normal operation)' },
      { number: 7, name: '2J', direction: 'INPUT', description: 'FF2 J Input (stable before ↓ CLK)' },
      { number: 8, name: '2/Q', direction: 'OUTPUT', activeLow: true, description: 'FF2 Complement Output' },
      { number: 9, name: '2Q', direction: 'OUTPUT', description: 'FF2 True Output' },
      { number: 10, name: '2K', direction: 'INPUT', description: 'FF2 K Input (stable before ↓ CLK)' },
      { number: 11, name: 'GND', direction: 'GND', description: 'Ground (0V) [Pin 11!]' },
      { number: 12, name: '1Q', direction: 'OUTPUT', description: 'FF1 True Output' },
      { number: 13, name: '1/Q', direction: 'OUTPUT', activeLow: true, description: 'FF1 Complement Output' },
      { number: 14, name: '1J', direction: 'INPUT', description: 'FF1 J Input (stable before ↓ CLK)' },
    ],
    functionTable: {
      headers: ['/CLR', 'CLK', 'J', 'K', 'Q', '/Q'],
      rows: [
        ['0', 'X', 'X', 'X', '0', '1'],
        ['1', '↓', '0', '0', 'Q0', '/Q0'],
        ['1', '↓', '0', '1', '0', '1'],
        ['1', '↓', '1', '0', '1', '0'],
        ['1', '↓', '1', '1', '/Q0', 'Q0'],
        ['1', '↑ / 0 / 1', 'X', 'X', 'Q0', '/Q0'],
      ],
    },
    functionTableNote:
      'Tie /CLR (Pins 2, 6) HIGH (+5V) for normal clocked operation; floating TTL /CLR reads HIGH with a warning. Flip-flops power up at X until cleared or clocked to a known state. Setup and hold times are not modeled; J and K must be stable before the falling edge (↓).',
    practicalExample: '2-bit ripple counter (wire 1Q Pin 12 to 2CLK Pin 5 with J=K=1) and divide-by-2 stages.',
  },
  {
    id: '7476',
    number: '74LS76A',
    displayName: '7476 / 74LS76A',
    aliases: ['7476', '76', '74LS76', '74LS76A'],
    name: 'Dual Negative-Edge JK Flip-Flop with Preset & Clear',
    family: 'TTL (74LS)',
    category: 'Flip-Flops',
    pinCount: 16,
    description: 'Two independent falling-edge JK flip-flops with active-LOW asynchronous Preset (/PRE) and Clear (/CLR). Tie /PRE and /CLR HIGH (+5V) for normal operation. Non-standard power pins: VCC = Pin 5, GND = Pin 13.',
    datasheetSummary: 'Falling-edge (↓) triggered · Async /PRE & /CLR · VCC = Pin 5, GND = Pin 13',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '20 ns typical',
    pins: [
      { number: 1, name: '1CLK', direction: 'CLOCK', description: 'FF1 Clock (Falling Edge ↓)' },
      { number: 2, name: '1/PRE', direction: 'INPUT', activeLow: true, description: 'FF1 Async Preset (Active LOW — tie HIGH for normal operation)' },
      { number: 3, name: '1/CLR', direction: 'INPUT', activeLow: true, description: 'FF1 Async Clear (Active LOW — tie HIGH for normal operation)' },
      { number: 4, name: '1J', direction: 'INPUT', description: 'FF1 J Input (stable before ↓ CLK)' },
      { number: 5, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V) [Pin 5!]' },
      { number: 6, name: '2CLK', direction: 'CLOCK', description: 'FF2 Clock (Falling Edge ↓)' },
      { number: 7, name: '2/PRE', direction: 'INPUT', activeLow: true, description: 'FF2 Async Preset (Active LOW — tie HIGH for normal operation)' },
      { number: 8, name: '2/CLR', direction: 'INPUT', activeLow: true, description: 'FF2 Async Clear (Active LOW — tie HIGH for normal operation)' },
      { number: 9, name: '2J', direction: 'INPUT', description: 'FF2 J Input (stable before ↓ CLK)' },
      { number: 10, name: '2/Q', direction: 'OUTPUT', activeLow: true, description: 'FF2 Complement Output' },
      { number: 11, name: '2Q', direction: 'OUTPUT', description: 'FF2 True Output' },
      { number: 12, name: '2K', direction: 'INPUT', description: 'FF2 K Input (stable before ↓ CLK)' },
      { number: 13, name: 'GND', direction: 'GND', description: 'Ground (0V) [Pin 13!]' },
      { number: 14, name: '1/Q', direction: 'OUTPUT', activeLow: true, description: 'FF1 Complement Output' },
      { number: 15, name: '1Q', direction: 'OUTPUT', description: 'FF1 True Output' },
      { number: 16, name: '1K', direction: 'INPUT', description: 'FF1 K Input (stable before ↓ CLK)' },
    ],
    functionTable: {
      headers: ['/PRE', '/CLR', 'CLK', 'J', 'K', 'Q', '/Q'],
      rows: [
        ['0', '1', 'X', 'X', 'X', '1', '0'],
        ['1', '0', 'X', 'X', 'X', '0', '1'],
        ['0', '0', 'X', 'X', 'X', '1', '1 (non-stable)'],
        ['1', '1', '↓', '0', '0', 'Q0', '/Q0'],
        ['1', '1', '↓', '0', '1', '0', '1'],
        ['1', '1', '↓', '1', '0', '1', '0'],
        ['1', '1', '↓', '1', '1', '/Q0', 'Q0'],
        ['1', '1', '↑ / 0 / 1', 'X', 'X', 'Q0', '/Q0'],
      ],
    },
    functionTableNote:
      'Tie /PRE (Pins 2, 7) and /CLR (Pins 3, 8) HIGH (+5V) for normal clocked operation; floating TTL /PRE or /CLR reads HIGH with a warning. Releasing /PRE=0 and /CLR=0 together yields X with a race warning. Setup and hold times are not modeled; J and K must be stable before the falling edge (↓).',
    practicalExample: 'Presettable ripple/synchronous counters, shift registers, and toggle dividers.',
  },
  {
    id: '74112',
    number: '74LS112',
    name: 'Dual Negative-Edge JK Flip-Flop',
    family: 'TTL (74LS)',
    category: 'Flip-Flops',
    pinCount: 16,
    description: 'Dual falling-edge JK flip-flop with asynchronous active-LOW Preset (/PRE) and Clear (/CLR).',
    datasheetSummary: 'Falling-edge (↓) triggered · Async active-LOW /PRE & /CLR · Pin 16 VCC, Pin 8 GND',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '16 ns typical',
    pins: [
      { number: 1, name: '1CLK', direction: 'CLOCK', description: 'FF1 Clock (Falling Edge ↓)' },
      { number: 2, name: '1K', direction: 'INPUT', description: 'FF1 K Input' },
      { number: 3, name: '1J', direction: 'INPUT', description: 'FF1 J Input' },
      { number: 4, name: '1/PRE', direction: 'INPUT', activeLow: true, description: 'FF1 Async Preset (Active LOW)' },
      { number: 5, name: '1Q', direction: 'OUTPUT', description: 'FF1 True Output' },
      { number: 6, name: '1/Q', direction: 'OUTPUT', activeLow: true, description: 'FF1 Complement Output' },
      { number: 7, name: '2/Q', direction: 'OUTPUT', activeLow: true, description: 'FF2 Complement Output' },
      { number: 8, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 9, name: '2Q', direction: 'OUTPUT', description: 'FF2 True Output' },
      { number: 10, name: '2/PRE', direction: 'INPUT', activeLow: true, description: 'FF2 Async Preset (Active LOW)' },
      { number: 11, name: '2J', direction: 'INPUT', description: 'FF2 J Input' },
      { number: 12, name: '2K', direction: 'INPUT', description: 'FF2 K Input' },
      { number: 13, name: '2CLK', direction: 'CLOCK', description: 'FF2 Clock (Falling Edge ↓)' },
      { number: 14, name: '2/CLR', direction: 'INPUT', activeLow: true, description: 'FF2 Async Clear (Active LOW)' },
      { number: 15, name: '1/CLR', direction: 'INPUT', activeLow: true, description: 'FF1 Async Clear (Active LOW)' },
      { number: 16, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['/PRE', '/CLR', 'CLK', 'J', 'K', 'Q', '/Q'],
      rows: [
        ['0', '1', 'X', 'X', 'X', '1', '0'],
        ['1', '0', 'X', 'X', 'X', '0', '1'],
        ['1', '1', '↓', '0', '0', 'Q0', '/Q0'],
        ['1', '1', '↓', '0', '1', '0', '1'],
        ['1', '1', '↓', '1', '0', '1', '0'],
        ['1', '1', '↓', '1', '1', '/Q0', 'Q0'],
      ],
    },
    practicalExample: '2-bit ripple counter and toggle/JK sequential state machines.',
  },
  {
    id: '7483',
    number: '74LS83A',
    name: '4-Bit Binary Full Adder',
    family: 'TTL (74LS)',
    category: 'Arithmetic',
    pinCount: 16,
    description: 'Computes 4-bit binary addition A + B + C0 producing Sum outputs S1..S4 and Carry-out C4.',
    datasheetSummary: 'VCC = Pin 5, GND = Pin 12 · Fast look-ahead carry propagation',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '16 ns sum',
    pins: [
      { number: 1, name: 'A4', direction: 'INPUT', description: 'Operand A Bit 4 (MSB)' },
      { number: 2, name: 'S3', direction: 'OUTPUT', description: 'Sum Bit 3' },
      { number: 3, name: 'A3', direction: 'INPUT', description: 'Operand A Bit 3' },
      { number: 4, name: 'B3', direction: 'INPUT', description: 'Operand B Bit 3' },
      { number: 5, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V) [Pin 5!]' },
      { number: 6, name: 'S2', direction: 'OUTPUT', description: 'Sum Bit 2' },
      { number: 7, name: 'B2', direction: 'INPUT', description: 'Operand B Bit 2' },
      { number: 8, name: 'A2', direction: 'INPUT', description: 'Operand A Bit 2' },
      { number: 9, name: 'S1', direction: 'OUTPUT', description: 'Sum Bit 1 (LSB)' },
      { number: 10, name: 'A1', direction: 'INPUT', description: 'Operand A Bit 1 (LSB)' },
      { number: 11, name: 'B1', direction: 'INPUT', description: 'Operand B Bit 1 (LSB)' },
      { number: 12, name: 'GND', direction: 'GND', description: 'Ground (0V) [Pin 12!]' },
      { number: 13, name: 'C0', direction: 'INPUT', description: 'Carry Input' },
      { number: 14, name: 'C4', direction: 'OUTPUT', description: 'Carry Output' },
      { number: 15, name: 'S4', direction: 'OUTPUT', description: 'Sum Bit 4 (MSB)' },
      { number: 16, name: 'B4', direction: 'INPUT', description: 'Operand B Bit 4 (MSB)' },
    ],
    functionTable: {
      headers: ['A4..A1', 'B4..B1', 'C0', 'C4', 'S4..S1'],
      rows: [
        ['0011 (3)', '0101 (5)', '0', '0', '1000 (8)'],
        ['1001 (9)', '0111 (7)', '0', '1', '0000 (16)'],
        ['1111 (15)', '0000 (0)', '1', '1', '0000 (16)'],
      ],
    },
    practicalExample: '4-bit parallel binary adder/subtractor (using XOR gates on B inputs and C0=1).',
  },
  {
    id: '74138',
    number: '74LS138',
    name: '3-to-8 Line Decoder / Demultiplexer',
    family: 'TTL (74LS)',
    category: 'Combinational MSI',
    pinCount: 16,
    description: 'Decodes 3 binary address inputs (A, B, C) into 8 mutually exclusive active-LOW outputs (/Y0–/Y7).',
    datasheetSummary: 'Enables: G1=1, /G2A=0, /G2B=0 · Active-LOW outputs (/Y0–/Y7)',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '21 ns typical',
    pins: [
      { number: 1, name: 'A', direction: 'INPUT', description: 'Address Input A (LSB)' },
      { number: 2, name: 'B', direction: 'INPUT', description: 'Address Input B' },
      { number: 3, name: 'C', direction: 'INPUT', description: 'Address Input C (MSB)' },
      { number: 4, name: '/G2A', direction: 'INPUT', activeLow: true, description: 'Active-LOW Enable 2A' },
      { number: 5, name: '/G2B', direction: 'INPUT', activeLow: true, description: 'Active-LOW Enable 2B' },
      { number: 6, name: 'G1', direction: 'INPUT', description: 'Active-HIGH Enable 1' },
      { number: 7, name: '/Y7', direction: 'OUTPUT', activeLow: true, description: 'Decoded Output 7 (Active LOW)' },
      { number: 8, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 9, name: '/Y6', direction: 'OUTPUT', activeLow: true, description: 'Decoded Output 6 (Active LOW)' },
      { number: 10, name: '/Y5', direction: 'OUTPUT', activeLow: true, description: 'Decoded Output 5 (Active LOW)' },
      { number: 11, name: '/Y4', direction: 'OUTPUT', activeLow: true, description: 'Decoded Output 4 (Active LOW)' },
      { number: 12, name: '/Y3', direction: 'OUTPUT', activeLow: true, description: 'Decoded Output 3 (Active LOW)' },
      { number: 13, name: '/Y2', direction: 'OUTPUT', activeLow: true, description: 'Decoded Output 2 (Active LOW)' },
      { number: 14, name: '/Y1', direction: 'OUTPUT', activeLow: true, description: 'Decoded Output 1 (Active LOW)' },
      { number: 15, name: '/Y0', direction: 'OUTPUT', activeLow: true, description: 'Decoded Output 0 (Active LOW)' },
      { number: 16, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['G1', '/G2A', '/G2B', 'C', 'B', 'A', 'Active Output'],
      rows: [
        ['0', 'X', 'X', 'X', 'X', 'X', 'All 1 (Disabled)'],
        ['X', '1', 'X', 'X', 'X', 'X', 'All 1 (Disabled)'],
        ['X', 'X', '1', 'X', 'X', 'X', 'All 1 (Disabled)'],
        ['1', '0', '0', '0', '0', '0', '/Y0 = 0, others 1'],
        ['1', '0', '0', '0', '0', '1', '/Y1 = 0, others 1'],
        ['1', '0', '0', '1', '1', '1', '/Y7 = 0, others 1'],
      ],
    },
    practicalExample: 'Memory chip-select address decoder and 3-variable minterm generator.',
  },
  {
    id: '74139',
    number: '74LS139',
    name: 'Dual 2-to-4 Line Decoder / Demultiplexer',
    family: 'TTL (74LS)',
    category: 'Combinational MSI',
    pinCount: 16,
    description: 'Two independent 2-to-4 decoders with individual active-LOW enable inputs (1/G, 2/G) and active-LOW outputs (/Y0–/Y3).',
    datasheetSummary: 'Dual independent 2-to-4 decoders · Active-LOW enables & outputs',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '18 ns typical',
    pins: [
      { number: 1, name: '1/G', direction: 'INPUT', activeLow: true, description: 'Decoder 1 Enable (Active LOW)' },
      { number: 2, name: '1A', direction: 'INPUT', description: 'Decoder 1 Address A (LSB)' },
      { number: 3, name: '1B', direction: 'INPUT', description: 'Decoder 1 Address B (MSB)' },
      { number: 4, name: '1/Y0', direction: 'OUTPUT', activeLow: true, description: 'Decoder 1 Output 0 (Active LOW)' },
      { number: 5, name: '1/Y1', direction: 'OUTPUT', activeLow: true, description: 'Decoder 1 Output 1 (Active LOW)' },
      { number: 6, name: '1/Y2', direction: 'OUTPUT', activeLow: true, description: 'Decoder 1 Output 2 (Active LOW)' },
      { number: 7, name: '1/Y3', direction: 'OUTPUT', activeLow: true, description: 'Decoder 1 Output 3 (Active LOW)' },
      { number: 8, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 9, name: '2/Y3', direction: 'OUTPUT', activeLow: true, description: 'Decoder 2 Output 3 (Active LOW)' },
      { number: 10, name: '2/Y2', direction: 'OUTPUT', activeLow: true, description: 'Decoder 2 Output 2 (Active LOW)' },
      { number: 11, name: '2/Y1', direction: 'OUTPUT', activeLow: true, description: 'Decoder 2 Output 1 (Active LOW)' },
      { number: 12, name: '2/Y0', direction: 'OUTPUT', activeLow: true, description: 'Decoder 2 Output 0 (Active LOW)' },
      { number: 13, name: '2B', direction: 'INPUT', description: 'Decoder 2 Address B (MSB)' },
      { number: 14, name: '2A', direction: 'INPUT', description: 'Decoder 2 Address A (LSB)' },
      { number: 15, name: '2/G', direction: 'INPUT', activeLow: true, description: 'Decoder 2 Enable (Active LOW)' },
      { number: 16, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['/G', 'B', 'A', '/Y0', '/Y1', '/Y2', '/Y3'],
      rows: [
        ['1', 'X', 'X', '1', '1', '1', '1'],
        ['0', '0', '0', '0', '1', '1', '1'],
        ['0', '0', '1', '1', '0', '1', '1'],
        ['0', '1', '0', '1', '1', '0', '1'],
        ['0', '1', '1', '1', '1', '1', '0'],
      ],
    },
    practicalExample: 'Dual bank memory decoding or 1-of-4 demultiplexing using /G as data input.',
  },
  {
    id: '74147',
    number: '74LS147',
    name: '10-to-4 Decimal Priority Encoder',
    family: 'TTL (74LS)',
    category: 'Combinational MSI',
    pinCount: 16,
    description: 'Encodes 9 active-LOW decimal data inputs (I1–I9) into inverted 4-bit BCD (/A LSB .. /D MSB). Pin 15 is NC.',
    datasheetSummary: 'All inputs (I1–I9) and outputs (/A–/D) active LOW · Highest input wins',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '16 ns typical',
    pins: [
      { number: 1, name: 'I4', direction: 'INPUT', activeLow: true, description: 'Decimal Input 4 (Active LOW)' },
      { number: 2, name: 'I5', direction: 'INPUT', activeLow: true, description: 'Decimal Input 5 (Active LOW)' },
      { number: 3, name: 'I6', direction: 'INPUT', activeLow: true, description: 'Decimal Input 6 (Active LOW)' },
      { number: 4, name: 'I7', direction: 'INPUT', activeLow: true, description: 'Decimal Input 7 (Active LOW)' },
      { number: 5, name: 'I8', direction: 'INPUT', activeLow: true, description: 'Decimal Input 8 (Active LOW)' },
      { number: 6, name: '/C', direction: 'OUTPUT', activeLow: true, description: 'BCD Output C (2^2, Active LOW)' },
      { number: 7, name: '/B', direction: 'OUTPUT', activeLow: true, description: 'BCD Output B (2^1, Active LOW)' },
      { number: 8, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 9, name: '/A', direction: 'OUTPUT', activeLow: true, description: 'BCD Output A (LSB, Active LOW)' },
      { number: 10, name: 'I1', direction: 'INPUT', activeLow: true, description: 'Decimal Input 1 (Active LOW)' },
      { number: 11, name: 'I2', direction: 'INPUT', activeLow: true, description: 'Decimal Input 2 (Active LOW)' },
      { number: 12, name: 'I3', direction: 'INPUT', activeLow: true, description: 'Decimal Input 3 (Active LOW)' },
      { number: 13, name: 'I9', direction: 'INPUT', activeLow: true, description: 'Decimal Input 9 (Highest Priority, Active LOW)' },
      { number: 14, name: '/D', direction: 'OUTPUT', activeLow: true, description: 'BCD Output D (MSB, Active LOW)' },
      { number: 15, name: 'NC', direction: 'NC', description: 'No Internal Connection' },
      { number: 16, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['Highest Active LOW', '/D', '/C', '/B', '/A'],
      rows: [
        ['None (I1..I9 = 1)', '1', '1', '1', '1'],
        ['I9 = 0', '0', '1', '1', '0'],
        ['I8 = 0', '0', '1', '1', '1'],
        ['I4 = 0', '1', '0', '1', '1'],
        ['I1 = 0', '1', '1', '1', '0'],
      ],
    },
    practicalExample: 'Decimal keypad encoding and active-LOW priority request arbitration.',
  },
  {
    id: '74148',
    number: '74LS148',
    name: '8-to-3 Line Priority Encoder',
    family: 'TTL (74LS)',
    category: 'Combinational MSI',
    pinCount: 16,
    description: 'Encodes 8 active-LOW inputs (I0–I7) into 3-bit inverted binary (/A2, /A1, /A0) with active-LOW enable (/EI), Group Signal (/GS), and Enable Out (/EO).',
    datasheetSummary: 'All inputs & outputs active LOW · Priority I7 (highest) down to I0',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '17 ns typical',
    pins: [
      { number: 1, name: 'I4', direction: 'INPUT', activeLow: true, description: 'Data Input 4 (Active LOW)' },
      { number: 2, name: 'I5', direction: 'INPUT', activeLow: true, description: 'Data Input 5 (Active LOW)' },
      { number: 3, name: 'I6', direction: 'INPUT', activeLow: true, description: 'Data Input 6 (Active LOW)' },
      { number: 4, name: 'I7', direction: 'INPUT', activeLow: true, description: 'Data Input 7 (Highest Priority, Active LOW)' },
      { number: 5, name: '/EI', direction: 'INPUT', activeLow: true, description: 'Enable Input (Active LOW)' },
      { number: 6, name: '/A2', direction: 'OUTPUT', activeLow: true, description: 'Binary Output A2 (MSB, Active LOW)' },
      { number: 7, name: '/A1', direction: 'OUTPUT', activeLow: true, description: 'Binary Output A1 (Active LOW)' },
      { number: 8, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 9, name: '/A0', direction: 'OUTPUT', activeLow: true, description: 'Binary Output A0 (LSB, Active LOW)' },
      { number: 10, name: 'I0', direction: 'INPUT', activeLow: true, description: 'Data Input 0 (Lowest Priority, Active LOW)' },
      { number: 11, name: 'I1', direction: 'INPUT', activeLow: true, description: 'Data Input 1 (Active LOW)' },
      { number: 12, name: 'I2', direction: 'INPUT', activeLow: true, description: 'Data Input 2 (Active LOW)' },
      { number: 13, name: 'I3', direction: 'INPUT', activeLow: true, description: 'Data Input 3 (Active LOW)' },
      { number: 14, name: '/GS', direction: 'OUTPUT', activeLow: true, description: 'Group Signal (LOW when enabled & any I=0)' },
      { number: 15, name: '/EO', direction: 'OUTPUT', activeLow: true, description: 'Enable Output (LOW when enabled & all I=1)' },
      { number: 16, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['/EI', 'Highest Active LOW', '/A2', '/A1', '/A0', '/GS', '/EO'],
      rows: [
        ['1', 'X', '1', '1', '1', '1', '1'],
        ['0', 'None (I0..I7 = 1)', '1', '1', '1', '1', '0'],
        ['0', 'I7 = 0', '0', '0', '0', '0', '1'],
        ['0', 'I4 = 0', '0', '1', '1', '0', '1'],
        ['0', 'I0 = 0', '1', '1', '1', '0', '1'],
      ],
    },
    practicalExample: '8-level interrupt controller and cascadable multi-chip priority encoders using /EO -> /EI.',
  },
  {
    id: '74151',
    number: '74LS151',
    name: '8-to-1 Multiplexer / Data Selector',
    family: 'TTL (74LS)',
    category: 'Combinational MSI',
    pinCount: 16,
    description: 'Selects 1 of 8 data inputs (D0–D7) based on 3 select lines (A, B, C) with complementary outputs Y and /Y.',
    datasheetSummary: 'Strobe /G (Pin 7) active LOW · Outputs Y (Pin 5) and /Y (Pin 6)',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '18 ns typical',
    pins: [
      { number: 1, name: 'D3', direction: 'INPUT', description: 'Data Input 3' },
      { number: 2, name: 'D2', direction: 'INPUT', description: 'Data Input 2' },
      { number: 3, name: 'D1', direction: 'INPUT', description: 'Data Input 1' },
      { number: 4, name: 'D0', direction: 'INPUT', description: 'Data Input 0' },
      { number: 5, name: 'Y', direction: 'OUTPUT', description: 'True Multiplexed Output' },
      { number: 6, name: '/Y', direction: 'OUTPUT', activeLow: true, description: 'Inverted Multiplexed Output' },
      { number: 7, name: '/G', direction: 'INPUT', activeLow: true, description: 'Active-LOW Strobe Enable' },
      { number: 8, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 9, name: 'C', direction: 'INPUT', description: 'Select Input C (MSB)' },
      { number: 10, name: 'B', direction: 'INPUT', description: 'Select Input B' },
      { number: 11, name: 'A', direction: 'INPUT', description: 'Select Input A (LSB)' },
      { number: 12, name: 'D7', direction: 'INPUT', description: 'Data Input 7' },
      { number: 13, name: 'D6', direction: 'INPUT', description: 'Data Input 6' },
      { number: 14, name: 'D5', direction: 'INPUT', description: 'Data Input 5' },
      { number: 15, name: 'D4', direction: 'INPUT', description: 'Data Input 4' },
      { number: 16, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['/G', 'C', 'B', 'A', 'Y', '/Y'],
      rows: [
        ['1', 'X', 'X', 'X', '0', '1'],
        ['0', '0', '0', '0', 'D0', '/D0'],
        ['0', '0', '0', '1', 'D1', '/D1'],
        ['0', '1', '1', '1', 'D7', '/D7'],
      ],
    },
    practicalExample: 'Implementing arbitrary 3- or 4-variable Boolean functions directly without discrete gates.',
  },
  {
    id: '74153',
    number: '74LS153',
    name: 'Dual 4-to-1 Multiplexer',
    family: 'TTL (74LS)',
    category: 'Combinational MSI',
    pinCount: 16,
    description: 'Two independent 4-to-1 multiplexers sharing common select lines A and B with separate active-LOW strobes (1/G, 2/G).',
    datasheetSummary: 'Shared A (Pin 14), B (Pin 2) · Individual strobes 1/G and 2/G',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '17 ns typical',
    pins: [
      { number: 1, name: '1/G', direction: 'INPUT', activeLow: true, description: 'MUX 1 Strobe (Active LOW)' },
      { number: 2, name: 'B', direction: 'INPUT', description: 'Select Input B (MSB)' },
      { number: 3, name: '1C3', direction: 'INPUT', description: 'MUX 1 Data 3' },
      { number: 4, name: '1C2', direction: 'INPUT', description: 'MUX 1 Data 2' },
      { number: 5, name: '1C1', direction: 'INPUT', description: 'MUX 1 Data 1' },
      { number: 6, name: '1C0', direction: 'INPUT', description: 'MUX 1 Data 0' },
      { number: 7, name: '1Y', direction: 'OUTPUT', description: 'MUX 1 Output' },
      { number: 8, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 9, name: '2Y', direction: 'OUTPUT', description: 'MUX 2 Output' },
      { number: 10, name: '2C0', direction: 'INPUT', description: 'MUX 2 Data 0' },
      { number: 11, name: '2C1', direction: 'INPUT', description: 'MUX 2 Data 1' },
      { number: 12, name: '2C2', direction: 'INPUT', description: 'MUX 2 Data 2' },
      { number: 13, name: '2C3', direction: 'INPUT', description: 'MUX 2 Data 3' },
      { number: 14, name: 'A', direction: 'INPUT', description: 'Select Input A (LSB)' },
      { number: 15, name: '2/G', direction: 'INPUT', activeLow: true, description: 'MUX 2 Strobe (Active LOW)' },
      { number: 16, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['/G', 'B', 'A', 'Output Y'],
      rows: [
        ['1', 'X', 'X', '0'],
        ['0', '0', '0', 'C0'],
        ['0', '0', '1', 'C1'],
        ['0', '1', '0', 'C2'],
        ['0', '1', '1', 'C3'],
      ],
    },
    practicalExample: 'Full-adder Sum and Carry implementation using a single 74LS153 chip.',
  },
  {
    id: '74157',
    number: '74LS157',
    name: 'Quad 2-to-1 Multiplexer',
    family: 'TTL (74LS)',
    category: 'Combinational MSI',
    pinCount: 16,
    description: 'Selects between two 4-bit nibbles (1A–4A or 1B–4B) onto 4 outputs (1Y–4Y).',
    datasheetSummary: 'Common SEL (Pin 1) and active-LOW /G strobe (Pin 15)',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '14 ns typical',
    pins: [
      { number: 1, name: 'SEL', direction: 'INPUT', description: 'Word Select (0=A, 1=B)' },
      { number: 2, name: '1A', direction: 'INPUT', description: 'Bit 1 Input A' },
      { number: 3, name: '1B', direction: 'INPUT', description: 'Bit 1 Input B' },
      { number: 4, name: '1Y', direction: 'OUTPUT', description: 'Bit 1 Output' },
      { number: 5, name: '2A', direction: 'INPUT', description: 'Bit 2 Input A' },
      { number: 6, name: '2B', direction: 'INPUT', description: 'Bit 2 Input B' },
      { number: 7, name: '2Y', direction: 'OUTPUT', description: 'Bit 2 Output' },
      { number: 8, name: 'GND', direction: 'GND', description: 'Ground (0V)' },
      { number: 9, name: '3Y', direction: 'OUTPUT', description: 'Bit 3 Output' },
      { number: 10, name: '3B', direction: 'INPUT', description: 'Bit 3 Input B' },
      { number: 11, name: '3A', direction: 'INPUT', description: 'Bit 3 Input A' },
      { number: 12, name: '4Y', direction: 'OUTPUT', description: 'Bit 4 Output' },
      { number: 13, name: '4B', direction: 'INPUT', description: 'Bit 4 Input B' },
      { number: 14, name: '4A', direction: 'INPUT', description: 'Bit 4 Input A' },
      { number: 15, name: '/G', direction: 'INPUT', activeLow: true, description: 'Strobe Enable (Active LOW)' },
      { number: 16, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V)' },
    ],
    functionTable: {
      headers: ['/G', 'SEL', '1Y..4Y'],
      rows: [
        ['1', 'X', '0 (All LOW)'],
        ['0', '0', '1A..4A'],
        ['0', '1', '1B..4B'],
      ],
    },
    practicalExample: 'ALU operand bus routing and multiplexed 7-segment display digit selection.',
  },
  {
    id: '7490',
    number: '74LS90',
    name: 'BCD Decade Counter (Mod-2 & Mod-5)',
    family: 'TTL (74LS)',
    category: 'Counters',
    pinCount: 14,
    description: '4-bit falling-edge decade counter (0–9). Wire QA (Pin 12) to CKB (Pin 1) for full 0–9 BCD counting. VCC=Pin 5, GND=Pin 10.',
    datasheetSummary: 'VCC = Pin 5, GND = Pin 10 · Mod-2 (CKA↓->QA) & Mod-5 (CKB↓->QB,QC,QD)',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '42 MHz max f_clk',
    pins: [
      { number: 1, name: 'CKB', direction: 'CLOCK', description: 'Mod-5 Clock Input (Falling Edge ↓)' },
      { number: 2, name: 'R0(1)', direction: 'INPUT', description: 'Reset-to-0 Input 1 (Active HIGH)' },
      { number: 3, name: 'R0(2)', direction: 'INPUT', description: 'Reset-to-0 Input 2 (Active HIGH)' },
      { number: 4, name: 'NC', direction: 'NC', description: 'No Connection' },
      { number: 5, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V) [Pin 5!]' },
      { number: 6, name: 'R9(1)', direction: 'INPUT', description: 'Set-to-9 Input 1 (Active HIGH)' },
      { number: 7, name: 'R9(2)', direction: 'INPUT', description: 'Set-to-9 Input 2 (Active HIGH)' },
      { number: 8, name: 'QC', direction: 'OUTPUT', description: 'BCD Output C (Weight 4)' },
      { number: 9, name: 'QB', direction: 'OUTPUT', description: 'BCD Output B (Weight 2)' },
      { number: 10, name: 'GND', direction: 'GND', description: 'Ground (0V) [Pin 10!]' },
      { number: 11, name: 'QD', direction: 'OUTPUT', description: 'BCD Output D (Weight 8)' },
      { number: 12, name: 'QA', direction: 'OUTPUT', description: 'BCD Output A (Weight 1)' },
      { number: 13, name: 'NC', direction: 'NC', description: 'No Connection' },
      { number: 14, name: 'CKA', direction: 'CLOCK', description: 'Mod-2 Clock Input (Falling Edge ↓)' },
    ],
    functionTable: {
      headers: ['R0(1)&R0(2)', 'R9(1)&R9(2)', 'QD QC QB QA'],
      rows: [
        ['1', '0', '0 0 0 0 (Reset 0)'],
        ['X', '1', '1 0 0 1 (Set 9)'],
        ['0', '0', 'Counts 0000 → 1001 (QA→CKB)'],
      ],
    },
    practicalExample: 'Digital clock BCD decade stage driving the Trainer 7-segment display.',
  },
  {
    id: '7493',
    number: '74LS93',
    name: '4-Bit Binary Ripple Counter (Mod-16)',
    family: 'TTL (74LS)',
    category: 'Counters',
    pinCount: 14,
    description: '4-bit falling-edge binary counter (0–15). Wire QA (Pin 12) to CKB (Pin 1) for full Mod-16 binary count. VCC=Pin 5, GND=Pin 10.',
    datasheetSummary: 'VCC = Pin 5, GND = Pin 10 · Mod-2 (CKA↓->QA) + Mod-8 (CKB↓->QB,QC,QD)',
    supplyVoltage: '4.75V – 5.25V',
    propagationDelay: '42 MHz max f_clk',
    pins: [
      { number: 1, name: 'CKB', direction: 'CLOCK', description: 'Mod-8 Clock Input (Falling Edge ↓)' },
      { number: 2, name: 'R0(1)', direction: 'INPUT', description: 'Async Reset Input 1 (Active HIGH)' },
      { number: 3, name: 'R0(2)', direction: 'INPUT', description: 'Async Reset Input 2 (Active HIGH)' },
      { number: 4, name: 'NC', direction: 'NC', description: 'No Connection' },
      { number: 5, name: 'VCC', direction: 'VCC', description: 'Supply Voltage (+5V) [Pin 5!]' },
      { number: 6, name: 'NC', direction: 'NC', description: 'No Connection' },
      { number: 7, name: 'NC', direction: 'NC', description: 'No Connection' },
      { number: 8, name: 'QC', direction: 'OUTPUT', description: 'Binary Output C (2^2)' },
      { number: 9, name: 'QB', direction: 'OUTPUT', description: 'Binary Output B (2^1)' },
      { number: 10, name: 'GND', direction: 'GND', description: 'Ground (0V) [Pin 10!]' },
      { number: 11, name: 'QD', direction: 'OUTPUT', description: 'Binary Output D (2^3)' },
      { number: 12, name: 'QA', direction: 'OUTPUT', description: 'Binary Output A (2^0)' },
      { number: 13, name: 'NC', direction: 'NC', description: 'No Connection' },
      { number: 14, name: 'CKA', direction: 'CLOCK', description: 'Mod-2 Clock Input (Falling Edge ↓)' },
    ],
    functionTable: {
      headers: ['R0(1)', 'R0(2)', 'QD QC QB QA'],
      rows: [
        ['1', '1', '0 0 0 0 (Reset 0)'],
        ['0', 'X', 'Counts 0000 → 1111 (QA→CKB)'],
        ['X', '0', 'Counts 0000 → 1111 (QA→CKB)'],
      ],
    },
    practicalExample: 'Frequency divider by 2, 4, 8, or 16; Mod-N counter via R0(1)/R0(2) feedback.',
  },
  // CMOS 4000 SERIES
  {
    id: '4011',
    number: 'CD4011',
    name: 'CMOS Quad 2-Input NAND Gate',
    family: 'CMOS (CD4000)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four CMOS 2-input NAND gates. Symmetric CMOS pinout (1Y=3, 2Y=4, 3Y=10, 4Y=11).',
    datasheetSummary: 'Wide supply range (+3V to +15V) · Symmetric CMOS pinout',
    supplyVoltage: '3.0V – 15.0V (5V in LogicLab)',
    propagationDelay: '60 ns @ 5V',
    pins: cmosQuadGatePins('CMOS NAND'),
    functionTable: {
      headers: ['A', 'B', "Y = (A·B)'"],
      rows: [
        ['0', '0', '1'],
        ['0', '1', '1'],
        ['1', '0', '1'],
        ['1', '1', '0'],
      ],
    },
    practicalExample: 'Low-power battery logic and debounced switch latches.',
  },
  {
    id: '4017',
    number: 'CD4017',
    name: 'CMOS 5-Stage Johnson Decade Counter',
    family: 'CMOS (CD4000)',
    category: 'Counters',
    pinCount: 16,
    description: '10-output decoded decade counter (Q0–Q9). Advances one HIGH output per rising CLK edge.',
    datasheetSummary: "10 sequential one-hot outputs Q0–Q9 · Carry Out (/CO) cycles every 10 clocks",
    supplyVoltage: '3.0V – 15.0V (5V in LogicLab)',
    propagationDelay: '5 MHz max @ 5V',
    pins: [
      { number: 1, name: 'Q5', direction: 'OUTPUT', description: 'Decoded Output 5' },
      { number: 2, name: 'Q1', direction: 'OUTPUT', description: 'Decoded Output 1' },
      { number: 3, name: 'Q0', direction: 'OUTPUT', description: 'Decoded Output 0' },
      { number: 4, name: 'Q2', direction: 'OUTPUT', description: 'Decoded Output 2' },
      { number: 5, name: 'Q6', direction: 'OUTPUT', description: 'Decoded Output 6' },
      { number: 6, name: 'Q7', direction: 'OUTPUT', description: 'Decoded Output 7' },
      { number: 7, name: 'Q3', direction: 'OUTPUT', description: 'Decoded Output 3' },
      { number: 8, name: 'VSS', direction: 'GND', description: 'Ground (0V)' },
      { number: 9, name: 'Q8', direction: 'OUTPUT', description: 'Decoded Output 8' },
      { number: 10, name: 'Q4', direction: 'OUTPUT', description: 'Decoded Output 4' },
      { number: 11, name: 'Q9', direction: 'OUTPUT', description: 'Decoded Output 9' },
      { number: 12, name: '/CO', direction: 'OUTPUT', description: 'Carry Out (HIGH for 0–4, LOW for 5–9)' },
      { number: 13, name: '/CLKEN', direction: 'INPUT', activeLow: true, description: 'Clock Inhibit (LOW to count)' },
      { number: 14, name: 'CLK', direction: 'CLOCK', description: 'Clock Input (Rising Edge ↑)' },
      { number: 15, name: 'MR', direction: 'INPUT', description: 'Master Reset (Active HIGH -> Q0=1)' },
      { number: 16, name: 'VDD', direction: 'VCC', description: 'Positive Supply' },
    ],
    functionTable: {
      headers: ['MR', '/CLKEN', 'CLK', 'Active Output'],
      rows: [
        ['1', 'X', 'X', 'Q0 = 1, Q1..Q9 = 0'],
        ['0', '0', '↑', 'Advances Q(n) → Q(n+1 mod 10)'],
        ['0', '1', 'X', 'Hold current state'],
      ],
    },
    practicalExample: 'LED chaser sequencer, traffic light state controller, and divide-by-N counter.',
  },
  {
    id: '4069',
    number: 'CD4069',
    name: 'CMOS Hex Inverter',
    family: 'CMOS (CD4000)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Six unbuffered CMOS inverters with ultra-low quiescent current.',
    datasheetSummary: 'Pin-compatible with 7404 · VDD Pin 14, VSS Pin 7',
    supplyVoltage: '3.0V – 15.0V',
    propagationDelay: '55 ns @ 5V',
    pins: hexInverterPins('VDD', 'VSS'),
    functionTable: {
      headers: ['A', "Y = A'"],
      rows: [
        ['0', '1'],
        ['1', '0'],
      ],
    },
    practicalExample: 'CMOS logic inversion and oscillator stages.',
  },
  {
    id: '4070',
    number: 'CD4070',
    name: 'CMOS Quad 2-Input XOR Gate',
    family: 'CMOS (CD4000)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four CMOS 2-input Exclusive-OR gates in symmetric CD4000 pinout.',
    datasheetSummary: 'Y = A ⊕ B · Symmetric pinout',
    supplyVoltage: '3.0V – 15.0V',
    propagationDelay: '140 ns @ 5V',
    pins: cmosQuadGatePins('CMOS XOR'),
    functionTable: {
      headers: ['A', 'B', 'Y = A⊕B'],
      rows: [
        ['0', '0', '0'],
        ['0', '1', '1'],
        ['1', '0', '1'],
        ['1', '1', '0'],
      ],
    },
    practicalExample: 'CMOS parity generation and phase detector circuits.',
  },
  {
    id: '4071',
    number: 'CD4071',
    name: 'CMOS Quad 2-Input OR Gate',
    family: 'CMOS (CD4000)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four CMOS 2-input OR gates in symmetric CD4000 pinout.',
    datasheetSummary: 'Y = A + B · Symmetric pinout',
    supplyVoltage: '3.0V – 15.0V',
    propagationDelay: '125 ns @ 5V',
    pins: cmosQuadGatePins('CMOS OR'),
    functionTable: {
      headers: ['A', 'B', 'Y = A+B'],
      rows: [
        ['0', '0', '0'],
        ['0', '1', '1'],
        ['1', '0', '1'],
        ['1', '1', '1'],
      ],
    },
    practicalExample: 'Low-power combinational OR networks.',
  },
  {
    id: '4081',
    number: 'CD4081',
    name: 'CMOS Quad 2-Input AND Gate',
    family: 'CMOS (CD4000)',
    category: 'Basic Gates',
    pinCount: 14,
    description: 'Four CMOS 2-input AND gates in symmetric CD4000 pinout.',
    datasheetSummary: 'Y = A · B · Symmetric pinout',
    supplyVoltage: '3.0V – 15.0V',
    propagationDelay: '125 ns @ 5V',
    pins: cmosQuadGatePins('CMOS AND'),
    functionTable: {
      headers: ['A', 'B', 'Y = A·B'],
      rows: [
        ['0', '0', '0'],
        ['0', '1', '0'],
        ['1', '0', '0'],
        ['1', '1', '1'],
      ],
    },
    practicalExample: 'CMOS clock gating and battery-powered logic enable circuits.',
  },
];

export const IC_LIBRARY: ICDefinition[] = validateICCatalog(RAW_IC_CATALOG);

const EXTENDED_IC_REGISTRY: ICDefinition[] = [];

export function registerExtendedCatalogICs(ics: ICDefinition[]): void {
  const validated = validateICCatalog(ics);
  for (const ic of validated) {
    if (!IC_LIBRARY.some((existing) => existing.id === ic.id) &&
        !EXTENDED_IC_REGISTRY.some((existing) => existing.id === ic.id)) {
      EXTENDED_IC_REGISTRY.push(ic);
    }
  }
}

export function getICById(id?: string): ICDefinition | undefined {
  if (!id) return undefined;
  const norm = id.trim().toUpperCase();
  const all = [...IC_LIBRARY, ...EXTENDED_IC_REGISTRY];
  return all.find(
    (ic) =>
      ic.id.toUpperCase() === norm ||
      ic.number.toUpperCase() === norm ||
      (ic.aliases?.some((a) => a.toUpperCase() === norm) ?? false) ||
      (norm === '74LS83' && ic.id === '7483') ||
      (norm === '7483A' && ic.id === '7483')
  );
}

export function filterICCatalog(
  query: string,
  seriesFilter: 'ALL' | 'TTL' | 'CMOS' = 'ALL'
): ICDefinition[] {
  const normalizedQuery = query.trim().toLowerCase();
  return IC_LIBRARY.filter((ic) => {
    const matchesSeries =
      seriesFilter === 'ALL' ||
      (seriesFilter === 'TTL' && ic.family.includes('TTL')) ||
      (seriesFilter === 'CMOS' && ic.family.includes('CMOS'));
    if (!matchesSeries) return false;
    if (!normalizedQuery) return true;
    return [
      ic.id,
      ic.number,
      ic.displayName ?? '',
      ...(ic.aliases ?? []),
      ic.name,
      ic.family,
      ic.category,
      ic.description,
    ]
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);
  });
}
