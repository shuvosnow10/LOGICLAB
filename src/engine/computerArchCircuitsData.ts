import {
  BoardId,
  BreadboardComponent,
  BreadboardRow,
  BreadboardWire,
  HoleId,
  TrainerPanelState,
} from '../types/electronics';
import {
  createDefaultTrainerState,
  getComponentPinPlacements,
  makeTerminalHoleId,
  parseHoleId,
} from './breadboardEngine';
import { BreadboardPreset } from './presetsAndStorage';

export type CompArchCircuitCategory =
  | 'Registers & Shift Registers'
  | 'Bus Buffers & Transceivers'
  | 'Counters & Prescalers'
  | 'Memory & Clock Generation'
  | 'CPU Architecture Demos';

export interface CompArchCircuitControlSignal {
  name: string;
  active: string;
  role: string;
}

export interface CompArchInteractiveControl {
  key: string;
  label: string;
  type: 'toggle' | 'pulse';
}

export interface CompArchInteractiveSnapshot {
  outputs: { label: string; value: string; active?: boolean }[];
  internalSummary: string;
  nextState: Record<string, number>;
}

export interface CompArchCircuitDefinition {
  id: string;
  title: string;
  category: CompArchCircuitCategory;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  isCpuDemo?: boolean;
  ics: string[];
  objective: string;
  explanation: string;
  workingPrinciple: string;
  pinRolesSummary: string[];
  wiringGuidance: string[];
  controlSignals: CompArchCircuitControlSignal[];
  interactiveControls: CompArchInteractiveControl[];
  initialSimState: Record<string, number>;
  evaluateInteractive: (
    state: Record<string, number>,
    pulsedKey?: string
  ) => CompArchInteractiveSnapshot;
  buildPreset: () => BreadboardPreset;
}

// ============================================================================
// Deterministic Pin-Aware Preset Wiring Builder (Core + BB2 + BB3)
// ============================================================================
class PresetWiringBuilder {
  private comps: BreadboardComponent[];
  private wires: BreadboardWire[] = [];
  private usedHoles = new Set<HoleId>();
  private panelFirstTarget = new Map<HoleId, { compId: string; pinName: string }>();
  private posRailIdx: Record<BoardId, number> = { core: 2, bb2: 2, bb3: 2 };
  private negRailIdx: Record<BoardId, number> = { core: 2, bb2: 2, bb3: 2 };
  private pwrVccIdx: Record<'bb2' | 'bb3', number> = { bb2: 1, bb3: 1 };
  private pwrGndIdx: Record<'bb2' | 'bb3', number> = { bb2: 1, bb3: 1 };
  private wireSeq = 1;
  private prefix: string;

  constructor(prefix: string, comps: BreadboardComponent[]) {
    this.prefix = prefix;
    this.comps = comps;
  }

  private compById(id: string): BreadboardComponent {
    const c = this.comps.find((x) => x.id === id);
    if (!c) throw new Error(`Preset "${this.prefix}": missing component ${id}`);
    return c;
  }

  pinHole(compId: string, pinName: string, mode: 'power' | 'signal' = 'signal'): HoleId {
    const comp = this.compById(compId);
    const placements = getComponentPinPlacements(comp);
    const pl = placements.find((p) => p.pinName === pinName);
    if (!pl) {
      throw new Error(`Preset "${this.prefix}": pin "${pinName}" not found on ${compId}`);
    }
    const parsed = parseHoleId(pl.holeId);
    if (!parsed || parsed.kind !== 'TERMINAL') {
      throw new Error(`Preset "${this.prefix}": pin "${pinName}" on ${compId} not on terminal strip`);
    }
    const rows: BreadboardRow[] =
      parsed.row === 'E'
        ? mode === 'power'
          ? ['A', 'B', 'C', 'D']
          : ['B', 'C', 'D', 'A']
        : mode === 'power'
          ? ['J', 'I', 'H', 'G']
          : ['H', 'I', 'G', 'J'];
    for (const r of rows) {
      const h = makeTerminalHoleId(parsed.boardId, parsed.col, r);
      if (!this.usedHoles.has(h)) {
        this.usedHoles.add(h);
        return h;
      }
    }
    throw new Error(`Preset "${this.prefix}": out of free holes on ${compId}:${pinName}`);
  }

  private allocPos(boardId: BoardId): HoleId {
    const idx = this.posRailIdx[boardId]++;
    if (boardId === 'core') return `R:TOP_POS:${idx}` as HoleId;
    if (idx <= 50) return `${boardId === 'bb2' ? 'BB2' : 'BB3'}-R:TOP_POS:${idx}` as HoleId;
    const pIdx = this.pwrVccIdx[boardId]++;
    return `${boardId === 'bb2' ? 'BB2' : 'BB3'}-PWR:VCC:${pIdx}` as HoleId;
  }

  private allocNeg(boardId: BoardId): HoleId {
    const idx = this.negRailIdx[boardId]++;
    if (boardId === 'core') return `R:BOT_NEG:${idx}` as HoleId;
    if (idx <= 50) return `${boardId === 'bb2' ? 'BB2' : 'BB3'}-R:BOT_NEG:${idx}` as HoleId;
    const pIdx = this.pwrGndIdx[boardId]++;
    return `${boardId === 'bb2' ? 'BB2' : 'BB3'}-PWR:GND:${pIdx}` as HoleId;
  }

  wire(from: HoleId, to: HoleId, color: string, label?: string) {
    this.wires.push({
      id: `${this.prefix}-w${this.wireSeq++}`,
      from,
      to,
      color,
      ...(label ? { label } : {}),
    });
  }

  powerIC(compId: string) {
    const comp = this.compById(compId);
    const boardId: BoardId = comp.boardId ?? 'core';
    const placements = getComponentPinPlacements(comp);
    const vcc = placements.find((p) => p.direction === 'VCC');
    const gnd = placements.find((p) => p.direction === 'GND');
    if (vcc) {
      const src =
        boardId === 'core'
          ? this.allocPos('core')
          : (`${boardId === 'bb2' ? 'BB2' : 'BB3'}-PWR:VCC:${this.pwrVccIdx[boardId]++}` as HoleId);
      this.wire(src, this.pinHole(compId, vcc.pinName, 'power'), '#EF4444', `${compId} VCC`);
    }
    if (gnd) {
      const src =
        boardId === 'core'
          ? this.allocNeg('core')
          : (`${boardId === 'bb2' ? 'BB2' : 'BB3'}-PWR:GND:${this.pwrGndIdx[boardId]++}` as HoleId);
      this.wire(src, this.pinHole(compId, gnd.pinName, 'power'), '#334155', `${compId} GND`);
    }
  }

  powerAll() {
    for (const c of this.comps) {
      if (c.kind === 'IC') this.powerIC(c.id);
    }
  }

  tieHigh(compId: string, pinNames: string[]) {
    const boardId: BoardId = this.compById(compId).boardId ?? 'core';
    for (const pn of pinNames) {
      this.wire(this.allocPos(boardId), this.pinHole(compId, pn), '#EF4444', `${pn}=+5V`);
    }
  }

  tieLow(compId: string, pinNames: string[]) {
    const boardId: BoardId = this.compById(compId).boardId ?? 'core';
    for (const pn of pinNames) {
      this.wire(this.allocNeg(boardId), this.pinHole(compId, pn), '#334155', `${pn}=GND`);
    }
  }

  swTo(swIdx: number, compId: string, pinName: string, color = '#00D9FF') {
    const term = `P:SW_${swIdx}` as HoleId;
    const prev = this.panelFirstTarget.get(term);
    if (!prev) {
      this.panelFirstTarget.set(term, { compId, pinName });
      this.wire(term, this.pinHole(compId, pinName), color, `S${swIdx}->${pinName}`);
      return;
    }
    this.pinToPin(prev.compId, prev.pinName, compId, pinName, color, `S${swIdx}->${pinName}`);
  }

  clkTo(compId: string, pinName: string, color = '#3B82F6') {
    const term = 'P:CLK_OUT' as HoleId;
    const prev = this.panelFirstTarget.get(term);
    if (!prev) {
      this.panelFirstTarget.set(term, { compId, pinName });
      this.wire(term, this.pinHole(compId, pinName), color, `CLK->${pinName}`);
      return;
    }
    this.pinToPin(prev.compId, prev.pinName, compId, pinName, color, `CLK->${pinName}`);
  }

  pinToPin(srcComp: string, srcPin: string, dstComp: string, dstPin: string, color = '#7C5CFF', label?: string) {
    this.wire(
      this.pinHole(srcComp, srcPin),
      this.pinHole(dstComp, dstPin),
      color,
      label ?? `${srcPin}->${dstPin}`
    );
  }

  toLed(compId: string, pinName: string, ledIdx: number, color = '#00E5A0') {
    this.wire(this.pinHole(compId, pinName), `P:LED_${ledIdx}` as HoleId, color, `${pinName}->L${ledIdx}`);
  }

  toSevenSeg(compId: string, pins: [string, string, string, string]) {
    const segs: HoleId[] = ['P:SEG_A', 'P:SEG_B', 'P:SEG_C', 'P:SEG_D'];
    pins.forEach((pn, idx) => {
      this.wire(this.pinHole(compId, pn), segs[idx], '#14B8A6', `${pn}->7SEG`);
    });
  }

  build(
    id: string,
    name: string,
    description: string,
    switches: Record<number, '0' | '1'> = {},
    trainerOverrides: Partial<TrainerPanelState> = {}
  ): BreadboardPreset {
    const swArr: ('0' | '1')[] = Array.from({ length: 16 }, (_, i) => switches[i] ?? '0');
    return {
      id,
      name,
      description,
      kit: 'extended',
      components: this.comps,
      wires: this.wires,
      trainerState: {
        ...createDefaultTrainerState(),
        clockMode: 'RUN',
        clockRunning: false,
        clockState: '0',
        ...trainerOverrides,
        switches: swArr,
      },
    };
  }
}

const bitVal = (val: number, b: number) => ((val >> b) & 1);
const fmtBin4 = (n: number) => (n & 0xf).toString(2).padStart(4, '0');
const fmtBin8 = (n: number) => (n & 0xff).toString(2).padStart(8, '0');
const fmtHex = (n: number, digits = 2) => `0x${n.toString(16).toUpperCase().padStart(digits, '0')}`;

export const COMPUTER_ARCH_CIRCUITS: CompArchCircuitDefinition[] = [
  // ==========================================================================
  // 1. REGISTERS & SHIFT REGISTERS
  // ==========================================================================
  {
    id: 'reg-4bit-74173',
    title: '4-Bit 3-State CPU Register (74LS173)',
    category: 'Registers & Shift Registers',
    difficulty: 'Beginner',
    ics: ['74173'],
    objective: 'Latch a 4-bit nibble on rising CLK↑ using active-LOW Input Enables (/IE1,/IE2) and tri-state bus output control (/OE1,/OE2).',
    explanation: 'The 74LS173 is a 4-bit D-type register built specifically for shared CPU buses. Unlike a plain 74LS74, it provides gated load enables (/IE1, /IE2) so the common system clock only updates this register when LOAD is asserted, and 3-state outputs (/OE1, /OE2) so multiple registers can share the same data bus without contention.',
    workingPrinciple: 'When CLR=1 outputs clear to 0000 asynchronously. When CLR=0 and /IE1=/IE2=0, rising edge CLK↑ captures 1D..4D into internal storage. When /OE1=/OE2=0 the stored nibble drives 1Q..4Q; raising either /OE puts outputs into High-Z.',
    pinRolesSummary: [
      'Pins 14,13,12,11 (1D..4D): 4-bit data input word',
      'Pins 9,10 (/IE1,/IE2): Both LOW enables latching on CLK↑',
      'Pin 7 (CLK): Common positive-edge clock',
      'Pin 15 (CLR): Active-HIGH asynchronous clear',
      'Pins 1,2 (/OE1,/OE2): Both LOW enables 3-state outputs 1Q..4Q (Pins 3–6)',
    ],
    wiringGuidance: [
      'Wire Pin 16 (+5V) and Pin 8 (GND).',
      'Connect S0..S3 to 1D..4D, S4 to /IE1 (tie /IE2 LOW), S5 to /OE1 (tie /OE2 LOW), and S6 to CLR.',
      'Wire CLK_OUT to Pin 7 (CLK) and Pins 3..6 (1Q..4Q) to L0..L3.',
    ],
    controlSignals: [
      { name: '/IE1, /IE2', active: 'Active LOW', role: 'Clock Load Enable' },
      { name: '/OE1, /OE2', active: 'Active LOW', role: '3-State Bus Output Enable' },
      { name: 'CLR', active: 'Active HIGH', role: 'Asynchronous Reset to 0000' },
    ],
    interactiveControls: [
      { key: 'd0', label: 'D0', type: 'toggle' },
      { key: 'd1', label: 'D1', type: 'toggle' },
      { key: 'd2', label: 'D2', type: 'toggle' },
      { key: 'd3', label: 'D3', type: 'toggle' },
      { key: 'loadEn', label: '/IE (0=Load)', type: 'toggle' },
      { key: 'oe', label: '/OE (0=Out)', type: 'toggle' },
      { key: 'clr', label: 'CLR (1=Reset)', type: 'toggle' },
      { key: 'clk', label: 'Pulse CLK↑', type: 'pulse' },
    ],
    initialSimState: { d0: 1, d1: 0, d2: 1, d3: 0, loadEn: 0, oe: 0, clr: 0, q: 10 },
    evaluateInteractive: (s, pulsed) => {
      let q = s.q ?? 0;
      if (s.clr === 1) q = 0;
      else if (pulsed === 'clk' && s.loadEn === 0) {
        q = (s.d0 ? 1 : 0) | (s.d1 ? 2 : 0) | (s.d2 ? 4 : 0) | (s.d3 ? 8 : 0);
      }
      const hiZ = s.oe === 1;
      return {
        outputs: [
          { label: 'Stored Q', value: fmtBin4(q), active: q > 0 },
          { label: 'Bus Out (1Q..4Q)', value: hiZ ? 'Hi-Z (ZZZZ)' : fmtBin4(q), active: !hiZ && q > 0 },
        ],
        internalSummary: hiZ ? 'Outputs tri-stated (Z) while latch preserves ' + fmtBin4(q) : `Driving ${fmtBin4(q)} (${q})`,
        nextState: { ...s, q },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('ca-74173', [
        { id: 'u1', kind: 'IC', icId: '74173', label: 'U1: 74LS173', col: 18, row: 'E' },
      ]);
      b.powerAll();
      b.tieLow('u1', ['/IE2', '/OE2']);
      b.swTo(0, 'u1', '1D', '#00D9FF');
      b.swTo(1, 'u1', '2D', '#00D9FF');
      b.swTo(2, 'u1', '3D', '#00D9FF');
      b.swTo(3, 'u1', '4D', '#00D9FF');
      b.swTo(4, 'u1', '/IE1', '#F59E0B');
      b.swTo(5, 'u1', '/OE1', '#7C5CFF');
      b.swTo(6, 'u1', 'CLR', '#EF4444');
      b.clkTo('u1', 'CLK');
      b.toLed('u1', '1Q', 0);
      b.toLed('u1', '2Q', 1);
      b.toLed('u1', '3Q', 2);
      b.toLed('u1', '4Q', 3);
      return b.build(
        'ca-74173',
        '4-Bit 3-State Register (74LS173)',
        'S0..S3 = D0..D3, S4 = /IE1, S5 = /OE1, S6 = CLR, CLK_OUT = CLK, L0..L3 = 1Q..4Q.',
        { 0: '1', 1: '0', 2: '1', 3: '0', 4: '0', 5: '0', 6: '0' }
      );
    },
  },

  {
    id: 'reg-8bit-74273',
    title: '8-Bit Octal D Register with Clear (74LS273)',
    category: 'Registers & Shift Registers',
    difficulty: 'Beginner',
    ics: ['74273'],
    objective: 'Store an 8-bit byte in a single DIP-20 package with synchronous rising-edge capture and asynchronous master reset.',
    explanation: 'The 74LS273 packs 8 positive-edge-triggered D flip-flops sharing one CLK (Pin 11) and one active-LOW /CLR (Pin 1). It is widely used for dedicated CPU Output Registers or Memory Address Registers where always-active outputs are desired.',
    workingPrinciple: 'When /CLR=0 all 8 outputs clear to 0x00 immediately. With /CLR=1, a rising clock edge latches 1D..8D simultaneously to 1Q..8Q.',
    pinRolesSummary: [
      'Pin 1 (/CLR): Active-LOW asynchronous clear',
      'Pin 11 (CLK): Common rising-edge clock',
      'Pins 3,4,7,8,13,14,17,18: 8-bit inputs 1D..8D',
      'Pins 2,5,6,9,12,15,16,19: 8-bit outputs 1Q..8Q',
    ],
    wiringGuidance: [
      'Wire Pin 20 (+5V) and Pin 10 (GND).',
      'Connect S0..S7 to 1D..8D and S8 to /CLR (set S8=1 to enable latching).',
      'Connect CLK_OUT to Pin 11 and wire 1Q..8Q to L0..L7.',
    ],
    controlSignals: [
      { name: '/CLR', active: 'Active LOW', role: 'Clears all 8 flip-flops to 0x00' },
      { name: 'CLK', active: 'Rising Edge ↑', role: 'Latches 8-bit input word' },
    ],
    interactiveControls: [
      { key: 'clrN', label: '/CLR (0=Clear)', type: 'toggle' },
      { key: 'b0', label: 'D0', type: 'toggle' },
      { key: 'b1', label: 'D1', type: 'toggle' },
      { key: 'b2', label: 'D2', type: 'toggle' },
      { key: 'b3', label: 'D3', type: 'toggle' },
      { key: 'b7', label: 'D7 (MSB)', type: 'toggle' },
      { key: 'clk', label: 'Pulse CLK↑', type: 'pulse' },
    ],
    initialSimState: { clrN: 1, b0: 1, b1: 1, b2: 0, b3: 1, b7: 1, byteVal: 0x8b },
    evaluateInteractive: (s, pulsed) => {
      let v = s.byteVal ?? 0;
      if (s.clrN === 0) v = 0;
      else if (pulsed === 'clk') {
        v = (s.b0 ? 1 : 0) | (s.b1 ? 2 : 0) | (s.b2 ? 4 : 0) | (s.b3 ? 8 : 0) | (s.b7 ? 128 : 0);
      }
      return {
        outputs: [
          { label: 'Byte (Hex)', value: fmtHex(v), active: v > 0 },
          { label: 'Binary (Q7..Q0)', value: fmtBin8(v), active: v > 0 },
        ],
        internalSummary: s.clrN === 0 ? 'Async Clear Active (/CLR=0)' : 'Holding latched 8-bit word',
        nextState: { ...s, byteVal: v },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('ca-74273', [
        { id: 'u1', kind: 'IC', icId: '74273', label: 'U1: 74LS273', col: 18, row: 'E' },
      ]);
      b.powerAll();
      for (let i = 0; i < 8; i++) b.swTo(i, 'u1', `${i + 1}D`, '#00D9FF');
      b.swTo(8, 'u1', '/CLR', '#EF4444');
      b.clkTo('u1', 'CLK');
      for (let i = 0; i < 8; i++) b.toLed('u1', `${i + 1}Q`, i);
      return b.build(
        'ca-74273',
        '8-Bit Register (74LS273)',
        'S0..S7 = 1D..8D, S8 = /CLR (1=run), CLK_OUT = CLK, L0..L7 = 1Q..8Q.',
        { 0: '1', 1: '0', 2: '1', 3: '0', 4: '1', 5: '1', 6: '0', 7: '0', 8: '1' }
      );
    },
  },

  {
    id: 'shift-74194',
    title: '4-Bit Universal Bidirectional Shift Register (74LS194)',
    category: 'Registers & Shift Registers',
    difficulty: 'Intermediate',
    ics: ['74194'],
    objective: 'Perform parallel load, arithmetic/logical shift-right, shift-left, and hold operations from mode pins S1, S0.',
    explanation: 'The 74LS194 combines all four register primitives in one chip via mode lines S1, S0: 00 holds, 01 shifts right (SR into QA), 10 shifts left (SL into QD), and 11 loads A..D in parallel.',
    workingPrinciple: 'Asynchronous /CLR resets QA..QD when LOW. Otherwise on each rising CLK↑, the internal D flip-flops select their next bit according to (S1, S0).',
    pinRolesSummary: [
      'Pins 10,9 (S1,S0): 00 Hold, 01 Right, 10 Left, 11 Load',
      'Pin 2 (SR) / Pin 7 (SL): Right/Left serial fill inputs',
      'Pins 3..6 (A..D): Parallel data load inputs',
      'Pins 15..12 (QA..QD): Register outputs',
    ],
    wiringGuidance: [
      'Wire Pin 16 (+5V) and Pin 8 (GND).',
      'Connect S0=/CLR (keep 1), S1=S0, S2=S1, S3=SR, S4=SL, S5..S8=A..D.',
      'Connect CLK_OUT to Pin 11 (CLK) and QA..QD to L0..L3.',
    ],
    controlSignals: [
      { name: 'S1, S0', active: '2-bit Mode', role: '00 Hold · 01 R · 10 L · 11 Load' },
      { name: '/CLR', active: 'Active LOW', role: 'Master Async Reset' },
    ],
    interactiveControls: [
      { key: 'clrN', label: '/CLR (0=Clear)', type: 'toggle' },
      { key: 's1', label: 'S1', type: 'toggle' },
      { key: 's0', label: 'S0', type: 'toggle' },
      { key: 'sr', label: 'SR (Right In)', type: 'toggle' },
      { key: 'sl', label: 'SL (Left In)', type: 'toggle' },
      { key: 'clk', label: 'Pulse CLK↑', type: 'pulse' },
    ],
    initialSimState: { clrN: 1, s1: 1, s0: 1, sr: 0, sl: 0, q: 0b0101 },
    evaluateInteractive: (s, pulsed) => {
      let q = s.q ?? 0;
      if (s.clrN === 0) q = 0;
      else if (pulsed === 'clk') {
        const mode = (s.s1 << 1) | s.s0;
        if (mode === 3) q = 0b1010;
        else if (mode === 1) q = ((q & 0b0111) << 1) | (s.sr ? 1 : 0);
        else if (mode === 2) q = ((q >> 1) & 0b0111) | (s.sl ? 8 : 0);
      }
      const modeLabels = ['Hold', 'Shift Right (SR→QA)', 'Shift Left (SL→QD)', 'Parallel Load (1010)'];
      return {
        outputs: [
          { label: 'QD..QA', value: fmtBin4(q), active: q > 0 },
          { label: 'Mode', value: modeLabels[(s.s1 << 1) | s.s0], active: true },
        ],
        internalSummary: `Mode S1S0=${s.s1}${s.s0} · Register=${fmtBin4(q)}`,
        nextState: { ...s, q },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('ca-74194', [
        { id: 'u1', kind: 'IC', icId: '74194', label: 'U1: 74LS194', col: 18, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'u1', '/CLR', '#EF4444');
      b.swTo(1, 'u1', 'S0', '#F59E0B');
      b.swTo(2, 'u1', 'S1', '#F59E0B');
      b.swTo(3, 'u1', 'SR', '#7C5CFF');
      b.swTo(4, 'u1', 'SL', '#7C5CFF');
      b.swTo(5, 'u1', 'A', '#00D9FF');
      b.swTo(6, 'u1', 'B', '#00D9FF');
      b.swTo(7, 'u1', 'C', '#00D9FF');
      b.swTo(8, 'u1', 'D', '#00D9FF');
      b.clkTo('u1', 'CLK');
      b.toLed('u1', 'QA', 0);
      b.toLed('u1', 'QB', 1);
      b.toLed('u1', 'QC', 2);
      b.toLed('u1', 'QD', 3);
      return b.build(
        'ca-74194',
        'Universal Shift Register (74LS194)',
        'S0=/CLR(1), S1=S0, S2=S1, S3=SR, S4=SL, S5..S8=A..D, CLK_OUT=CLK -> L0..L3.',
        { 0: '1', 1: '1', 2: '1', 3: '1', 4: '0', 5: '1', 6: '0', 7: '1', 8: '0' }
      );
    },
  },

  // ==========================================================================
  // 2. BUS BUFFERS & TRANSCEIVERS
  // ==========================================================================
  {
    id: 'bus-74245',
    title: 'Octal Bidirectional Bus Transceiver (74LS245)',
    category: 'Bus Buffers & Transceivers',
    difficulty: 'Beginner',
    ics: ['74245'],
    objective: 'Control bidirectional bus isolation (/G) and transfer direction (DIR: A→B or B→A) across a shared data channel.',
    explanation: 'The 74LS245 isolates CPU subsystems from external memory/I/O buses. When /G=1 both A and B sides disconnect (High-Z); when /G=0, DIR selects whether A drives B (DIR=1) or B drives A (DIR=0).',
    workingPrinciple: 'Internal back-to-back 3-state buffers enable only one direction at a time to prevent self-contention while isolating idle bus segments.',
    pinRolesSummary: [
      'Pin 1 (DIR): 1 = Bus A → Bus B, 0 = Bus B → Bus A',
      'Pin 19 (/G): Active-LOW transceiver enable (1 = Hi-Z)',
      'Pins 2..9 (A1..A8): A-side bidirectional bus',
      'Pins 18..11 (B1..B8): B-side bidirectional bus',
    ],
    wiringGuidance: [
      'Wire Pin 20 (+5V) and Pin 10 (GND).',
      'S0 controls /G (0=Enable), S1 controls DIR (1=A→B), S2..S5 drive A1..A4, tie A5..A8 LOW.',
      'Connect B1..B4 to L0..L3 (when DIR=1, switch pattern appears on LEDs; set /G=1 to observe Hi-Z).',
    ],
    controlSignals: [
      { name: '/G', active: 'Active LOW', role: 'Enables transceiver (1 = Hi-Z isolation)' },
      { name: 'DIR', active: '1=A→B / 0=B→A', role: 'Bus Transfer Direction' },
    ],
    interactiveControls: [
      { key: 'gN', label: '/G (0=Enable)', type: 'toggle' },
      { key: 'dir', label: 'DIR (1=A→B)', type: 'toggle' },
      { key: 'a0', label: 'A1', type: 'toggle' },
      { key: 'a1', label: 'A2', type: 'toggle' },
      { key: 'a2', label: 'A3', type: 'toggle' },
      { key: 'a3', label: 'A4', type: 'toggle' },
    ],
    initialSimState: { gN: 0, dir: 1, a0: 1, a1: 0, a2: 1, a3: 1 },
    evaluateInteractive: (s) => {
      const aVal = (s.a0 ? 1 : 0) | (s.a1 ? 2 : 0) | (s.a2 ? 4 : 0) | (s.a3 ? 8 : 0);
      const busText =
        s.gN === 1
          ? 'Hi-Z (Isolated)'
          : s.dir === 1
            ? `B1..B4 <= ${fmtBin4(aVal)}`
            : 'A1..A4 <= Bus B';
      return {
        outputs: [
          { label: 'Bus Status', value: busText, active: s.gN === 0 },
          { label: 'Direction', value: s.gN === 1 ? 'Disabled' : s.dir === 1 ? 'A → B' : 'B → A', active: s.gN === 0 },
        ],
        internalSummary: s.gN === 1 ? 'Both A and B buses in High-Z' : 'Active 3-state bus bridge',
        nextState: s,
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('ca-74245', [
        { id: 'u1', kind: 'IC', icId: '74245', label: 'U1: 74LS245', col: 18, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'u1', '/G', '#EF4444');
      b.swTo(1, 'u1', 'DIR', '#F59E0B');
      b.swTo(2, 'u1', 'A1', '#00D9FF');
      b.swTo(3, 'u1', 'A2', '#00D9FF');
      b.swTo(4, 'u1', 'A3', '#00D9FF');
      b.swTo(5, 'u1', 'A4', '#00D9FF');
      b.tieLow('u1', ['A5', 'A6', 'A7', 'A8']);
      b.toLed('u1', 'B1', 0);
      b.toLed('u1', 'B2', 1);
      b.toLed('u1', 'B3', 2);
      b.toLed('u1', 'B4', 3);
      return b.build(
        'ca-74245',
        'Bidirectional Bus Transceiver (74LS245)',
        'S0=/G(0=En), S1=DIR(1=A→B), S2..S5=A1..A4 -> B1..B4 on L0..L3.',
        { 0: '0', 1: '1', 2: '1', 3: '0', 4: '1', 5: '1' }
      );
    },
  },

  // ==========================================================================
  // 3. COUNTERS & PRESCALERS
  // ==========================================================================
  {
    id: 'cnt-74163',
    title: '4-Bit Synchronous Counter w/ Sync Clear (74LS163)',
    category: 'Counters & Prescalers',
    difficulty: 'Intermediate',
    ics: ['74163'],
    objective: 'Demonstrate synchronous presetting (/LOAD), count enabling (ENP·ENT), terminal Ripple Carry Output (RCO), and 7-segment display.',
    explanation: 'The 74LS163 is the industry-standard building block for synchronous CPU Program Counters. Every state transition—including Reset (/CLR) and Jump Load (/LOAD)—waits for the rising clock edge CLK↑ to eliminate asynchronous race glitches.',
    workingPrinciple: 'When ENP=ENT=1 and /LOAD=/CLR=1, count increments 0..15 cleanly on CLK↑. RCO goes HIGH strictly when Q=15 (1111) and ENT=1, allowing ripple-free multi-stage cascading.',
    pinRolesSummary: [
      'Pin 1 (/CLR): Sync Reset to 0000 on CLK↑',
      'Pin 9 (/LOAD): Sync Parallel Load A..D on CLK↑',
      'Pins 7,10 (ENP,ENT): Count Enables (+ ENT gates RCO)',
      'Pins 14..11 (QA..QD) + Pin 15 (RCO): Binary Count & Carry',
    ],
    wiringGuidance: [
      'Wire Pin 16 (+5V) and Pin 8 (GND).',
      'Connect S0=/CLR, S1=/LOAD, S2=ENP, S3=ENT, S4..S7=A..D.',
      'Connect CLK_OUT to Pin 2 (CLK) and QA..QD to L0..L3 + 7-Segment, RCO to L4.',
    ],
    controlSignals: [
      { name: '/CLR', active: 'Sync Active LOW', role: 'Clears counter on next CLK↑' },
      { name: '/LOAD', active: 'Sync Active LOW', role: 'Loads A..D on next CLK↑' },
      { name: 'RCO', active: 'Active HIGH', role: 'High when Q=15 and ENT=1' },
    ],
    interactiveControls: [
      { key: 'clrN', label: '/CLR', type: 'toggle' },
      { key: 'loadN', label: '/LOAD (0=14)', type: 'toggle' },
      { key: 'en', label: 'ENP=ENT', type: 'toggle' },
      { key: 'clk', label: 'Pulse CLK↑', type: 'pulse' },
    ],
    initialSimState: { clrN: 1, loadN: 1, en: 1, count: 14 },
    evaluateInteractive: (s, pulsed) => {
      let c = s.count ?? 0;
      if (pulsed === 'clk') {
        if (s.clrN === 0) c = 0;
        else if (s.loadN === 0) c = 14;
        else if (s.en === 1) c = (c + 1) & 15;
      }
      const rco = s.en === 1 && c === 15 ? 1 : 0;
      return {
        outputs: [
          { label: 'Count (Hex/Dec)', value: `${fmtHex(c, 1)} (${c})`, active: c > 0 },
          { label: 'Binary (QD..QA)', value: fmtBin4(c), active: c > 0 },
          { label: 'RCO', value: String(rco), active: rco === 1 },
        ],
        internalSummary: `74LS163 Count=${c} · RCO=${rco}`,
        nextState: { ...s, count: c },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('ca-74163', [
        { id: 'u1', kind: 'IC', icId: '74163', label: 'U1: 74LS163', col: 18, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'u1', '/CLR', '#EF4444');
      b.swTo(1, 'u1', '/LOAD', '#F59E0B');
      b.swTo(2, 'u1', 'ENP', '#7C5CFF');
      b.swTo(3, 'u1', 'ENT', '#7C5CFF');
      b.swTo(4, 'u1', 'A', '#00D9FF');
      b.swTo(5, 'u1', 'B', '#00D9FF');
      b.swTo(6, 'u1', 'C', '#00D9FF');
      b.swTo(7, 'u1', 'D', '#00D9FF');
      b.clkTo('u1', 'CLK');
      b.toLed('u1', 'QA', 0);
      b.toLed('u1', 'QB', 1);
      b.toLed('u1', 'QC', 2);
      b.toLed('u1', 'QD', 3);
      b.toLed('u1', 'RCO', 4, '#F59E0B');
      b.toSevenSeg('u1', ['QA', 'QB', 'QC', 'QD']);
      return b.build(
        'ca-74163',
        'Synchronous Binary Counter (74LS163)',
        'S0=/CLR(1), S1=/LOAD(1), S2=ENP(1), S3=ENT(1), CLK=Clock -> L0..L3 + 7-Seg, L4=RCO.',
        { 0: '1', 1: '1', 2: '1', 3: '1', 4: '0', 5: '1', 6: '1', 7: '1' }
      );
    },
  },

  {
    id: 'cnt-74193',
    title: 'Dual-Clock Up/Down Binary Counter (74LS193)',
    category: 'Counters & Prescalers',
    difficulty: 'Intermediate',
    ics: ['74193'],
    objective: 'Count UP and DOWN reversibly with Carry (/CO) and Borrow (/BO) terminal signals.',
    explanation: 'Unlike single-clock counters, the 74LS193 provides separate rising-edge UP (Pin 5) and DOWN (Pin 4) clock pins, making reversible Stack Pointers and step-index counters straightforward.',
    workingPrinciple: 'Keep the idle clock HIGH while pulsing the active clock. When Q=15 and UP goes LOW, /CO pulses LOW; when Q=0 and DOWN goes LOW, /BO pulses LOW.',
    pinRolesSummary: [
      'Pin 5 (UP) / Pin 4 (DOWN): Separate rising-edge clocks',
      'Pin 14 (CLR): Active-HIGH Clear · Pin 11 (/LOAD): Active-LOW Load',
      'Pin 12 (/CO) / Pin 13 (/BO): Carry & Borrow outputs (active LOW)',
    ],
    wiringGuidance: [
      'Wire Pin 16 (+5V) and Pin 8 (GND).',
      'S0=CLR (keep 0), S1=/LOAD (keep 1), S2=DOWN (keep 1 when clocking UP with CLK_OUT on UP).',
      'Wire QA..QD to L0..L3, /CO to L4, /BO to L5.',
    ],
    controlSignals: [
      { name: 'UP / DOWN', active: 'Rising Edge ↑', role: 'Separate increment/decrement clocks' },
      { name: '/CO / /BO', active: 'Active LOW', role: 'Terminal carry / borrow signals' },
    ],
    interactiveControls: [
      { key: 'clr', label: 'CLR (1=0)', type: 'toggle' },
      { key: 'up', label: 'Pulse UP↑', type: 'pulse' },
      { key: 'down', label: 'Pulse DOWN↑', type: 'pulse' },
    ],
    initialSimState: { clr: 0, count: 5 },
    evaluateInteractive: (s, pulsed) => {
      let c = s.count ?? 0;
      if (s.clr === 1) c = 0;
      else if (pulsed === 'up') c = (c + 1) & 15;
      else if (pulsed === 'down') c = (c - 1 + 16) & 15;
      return {
        outputs: [
          { label: 'Count', value: `${c} (${fmtBin4(c)})`, active: c > 0 },
          { label: '/CO at 15', value: c === 15 ? 'Armed (Q=15)' : '1', active: c === 15 },
          { label: '/BO at 0', value: c === 0 ? 'Armed (Q=0)' : '1', active: c === 0 },
        ],
        internalSummary: `74LS193 Reversible Count=${c}`,
        nextState: { ...s, count: c },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('ca-74193', [
        { id: 'u1', kind: 'IC', icId: '74193', label: 'U1: 74LS193', col: 18, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'u1', 'CLR', '#EF4444');
      b.swTo(1, 'u1', '/LOAD', '#F59E0B');
      b.swTo(2, 'u1', 'DOWN', '#7C5CFF');
      b.swTo(3, 'u1', 'A', '#00D9FF');
      b.swTo(4, 'u1', 'B', '#00D9FF');
      b.swTo(5, 'u1', 'C', '#00D9FF');
      b.swTo(6, 'u1', 'D', '#00D9FF');
      b.clkTo('u1', 'UP');
      b.toLed('u1', 'QA', 0);
      b.toLed('u1', 'QB', 1);
      b.toLed('u1', 'QC', 2);
      b.toLed('u1', 'QD', 3);
      b.toLed('u1', '/CO', 4, '#F59E0B');
      b.toLed('u1', '/BO', 5, '#7C5CFF');
      return b.build(
        'ca-74193',
        'Up/Down Counter (74LS193)',
        'S0=CLR(0), S1=/LOAD(1), S2=DOWN(1 idle), CLK=UP↑ -> L0..L3, L4=/CO, L5=/BO.',
        { 0: '0', 1: '1', 2: '1', 3: '0', 4: '0', 5: '0', 6: '0' }
      );
    },
  },

  {
    id: 'cnt-7492',
    title: 'Divide-by-12 Ripple Prescaler (74LS92)',
    category: 'Counters & Prescalers',
    difficulty: 'Beginner',
    ics: ['7492'],
    objective: 'Build a Mod-12 clock divider by cascading the internal Mod-2 (CKA→QA) and Mod-6 (CKB→QB,QC,QD) stages.',
    explanation: 'The 74LS92 splits into a Mod-2 flip-flop and a non-binary Mod-6 counter (0,1,2,4,5,6). Note its non-standard power pins: VCC=Pin 5 and GND=Pin 10!',
    workingPrinciple: 'Wiring QA (Pin 12) to CKB (Pin 1) creates a 12-state divider: QA toggles every CKA↓, and QD divides CKA by 12 (6 HIGH / 6 LOW cycles).',
    pinRolesSummary: [
      'Pin 5 (VCC) / Pin 10 (GND): Non-standard center power pins!',
      'Pin 14 (CKA↓) → Pin 12 (QA) wired to Pin 1 (CKB↓)',
      'Pins 6,7 (R0(1),R0(2)): Active-HIGH Reset when both=1',
      'Pins 12,11,9,8: QA, QB, QC, QD',
    ],
    wiringGuidance: [
      'Carefully wire Pin 5 to +5V and Pin 10 to GND.',
      'Jumper QA (Pin 12) to CKB (Pin 1) and connect S0, S1 to R0(1), R0(2).',
      'Wire CLK_OUT to CKA (Pin 14) and QA..QD to L0..L3.',
    ],
    controlSignals: [
      { name: 'R0(1) · R0(2)', active: 'Both HIGH', role: 'Resets count to 0000' },
      { name: 'CKA / CKB', active: 'Falling Edge ↓', role: 'Mod-2 + Mod-6 ripple clocks' },
    ],
    interactiveControls: [
      { key: 'r0', label: 'R0 Reset (1=0)', type: 'toggle' },
      { key: 'clk', label: 'Pulse CKA↓', type: 'pulse' },
    ],
    initialSimState: { r0: 0, step: 0 },
    evaluateInteractive: (s, pulsed) => {
      const mod6 = [0, 1, 2, 4, 5, 6];
      let step = s.step ?? 0;
      if (s.r0 === 1) step = 0;
      else if (pulsed === 'clk') step = (step + 1) % 12;
      const qa = step & 1;
      const hi = mod6[Math.floor(step / 2)];
      const full = (hi << 1) | qa;
      return {
        outputs: [
          { label: 'Step (0..11)', value: String(step), active: step > 0 },
          { label: 'QD QC QB QA', value: fmtBin4(full), active: full > 0 },
        ],
        internalSummary: `Div-12 Stage ${step}/11 (Non-binary Mod-6 upper bits)`,
        nextState: { ...s, step },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('ca-7492', [
        { id: 'u1', kind: 'IC', icId: '7492', label: 'U1: 74LS92', col: 18, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'u1', 'R0(1)', '#EF4444');
      b.swTo(1, 'u1', 'R0(2)', '#EF4444');
      b.clkTo('u1', 'CKA');
      b.pinToPin('u1', 'QA', 'u1', 'CKB', '#7C5CFF', 'QA->CKB');
      b.toLed('u1', 'QA', 0);
      b.toLed('u1', 'QB', 1);
      b.toLed('u1', 'QC', 2);
      b.toLed('u1', 'QD', 3);
      return b.build(
        'ca-7492',
        'Divide-by-12 Counter (74LS92)',
        'QA->CKB cascade, VCC=Pin 5, GND=Pin 10, S0=S1=Reset(0), CLK=CKA -> L0..L3.',
        { 0: '0', 1: '0' }
      );
    },
  },

  // ==========================================================================
  // 4. MEMORY & CLOCK GENERATION
  // ==========================================================================
  {
    id: 'clk-ne555',
    title: 'NE555 Astable Clock & BCD Counter (NE555 + 74LS90)',
    category: 'Memory & Clock Generation',
    difficulty: 'Beginner',
    ics: ['ne555', '7490'],
    objective: 'Generate a free-running digital clock pulse from the NE555 timer (Pin 3) and count pulses with a 74LS90.',
    explanation: 'In discrete CPU builds (like Ben Eater’s 8-bit breadboard computer), an NE555 timer drives the system clock. Bridging TRIG (Pin 2) and THR (Pin 6) places the simulated NE555 into RC astable mode, pulsing OUT (Pin 3) cleanly to clock a downstream counter.',
    workingPrinciple: 'When /RST (Pin 4) is HIGH and Pin 2 is bridged to Pin 6 without static clamping, OUT oscillates 0/1 every ~0.5 s in live simulation. Pin 3 drives 74LS90 CKA (Pin 14) with QA→CKB wired for 0..9 BCD.',
    pinRolesSummary: [
      'NE555 Pin 8 (VCC), Pin 1 (GND), Pin 4 (/RST→+5V)',
      'NE555 Pin 2 (TRIG) bridged to Pin 6 (THR) for Astable mode',
      'NE555 Pin 3 (OUT) → L4 & 74LS90 CKA (Pin 14)',
    ],
    wiringGuidance: [
      'Power NE555 (VCC=Pin 8, GND=Pin 1) and tie /RST (Pin 4) to +5V.',
      'Jumper NE555 Pin 2 to Pin 6 to enable astable oscillation.',
      'Wire Pin 3 (OUT) to L4 and to 74LS90 CKA (Pin 14); wire QA..QD to L0..L3 + 7-Seg.',
    ],
    controlSignals: [
      { name: '/RST (Pin 4)', active: 'Active LOW', role: 'Hold LOW to halt timer (OUT=0)' },
      { name: 'TRIG/THR Bridge', active: 'Pin 2 ↔ Pin 6', role: 'Selects Astable oscillation mode' },
    ],
    interactiveControls: [
      { key: 'rstN', label: '/RST (1=Run)', type: 'toggle' },
      { key: 'tick', label: 'Astable Cycle', type: 'pulse' },
    ],
    initialSimState: { rstN: 1, out: 0, bcd: 0 },
    evaluateInteractive: (s, pulsed) => {
      let out = s.out ?? 0;
      let bcd = s.bcd ?? 0;
      if (s.rstN === 0) {
        out = 0;
      } else if (pulsed === 'tick') {
        const nextOut = out === 0 ? 1 : 0;
        if (out === 1 && nextOut === 0) bcd = (bcd + 1) % 10; // 7490 counts on falling edge!
        out = nextOut;
      }
      return {
        outputs: [
          { label: '555 OUT', value: String(out), active: out === 1 },
          { label: '7490 BCD', value: `${bcd} (${fmtBin4(bcd)})`, active: bcd > 0 },
        ],
        internalSummary: s.rstN === 0 ? 'Timer held in Reset (/RST=0)' : 'Astable oscillator running',
        nextState: { ...s, out, bcd },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('ca-ne555', [
        { id: 'u555', kind: 'IC', icId: 'ne555', label: 'U1: NE555', col: 10, row: 'E' },
        { id: 'u90', kind: 'IC', icId: '7490', label: 'U2: 74LS90', col: 26, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'u555', '/RST', '#EF4444');
      b.pinToPin('u555', 'TRIG', 'u555', 'THR', '#7C5CFF', 'TRIG<->THR');
      b.pinToPin('u555', 'OUT', 'u90', 'CKA', '#3B82F6', '555->CKA');
      b.toLed('u555', 'OUT', 4, '#F59E0B');
      b.tieLow('u90', ['R0(1)', 'R0(2)', 'R9(1)', 'R9(2)']);
      b.pinToPin('u90', 'QA', 'u90', 'CKB', '#7C5CFF', 'QA->CKB');
      b.toLed('u90', 'QA', 0);
      b.toLed('u90', 'QB', 1);
      b.toLed('u90', 'QC', 2);
      b.toLed('u90', 'QD', 3);
      b.toSevenSeg('u90', ['QA', 'QB', 'QC', 'QD']);
      return b.build(
        'ca-ne555',
        'NE555 Clock + 74LS90 Counter',
        'S0=/RST(1=Oscillate), NE555 OUT -> L4 & 74LS90 CKA -> BCD L0..L3 + 7-Seg.',
        { 0: '1' }
      );
    },
  },

  {
    id: 'mem-74189',
    title: '16×4 Scratchpad RAM w/ Inverted Readback (74LS189 + 74LS04)',
    category: 'Memory & Clock Generation',
    difficulty: 'Intermediate',
    ics: ['74189', '7404'],
    objective: 'Write 4-bit words into a 16-location static RAM and read back true non-inverted values using a 74LS04 inverter.',
    explanation: 'The classic 74LS189 64-bit TTL RAM drives inverted outputs (/O1../O4) when reading (/CS=0, /WE=1) and enters High-Z when writing (/WE=0) or deselected (/CS=1). Adding a 74LS04 restores true polarity on L0..L3.',
    workingPrinciple: 'Set Address A0..A3 (S2..S5) and Data D1..D4 (S6..S9). Pulse /WE (S1) LOW→HIGH while /CS=0 (S0=0) to latch the word; with /WE=1, L0..L3 display the stored nibble.',
    pinRolesSummary: [
      'Pins 1,15,14,13 (A0..A3): 4-bit word address (0..15)',
      'Pin 2 (/CS): Chip Select (0=Active) · Pin 3 (/WE): 0=Write, 1=Read',
      'Pins 4,6,10,12 (D1..D4): Data inputs',
      'Pins 5,7,9,11 (/O1../O4): Inverted RAM outputs → 74LS04 → L0..L3',
    ],
    wiringGuidance: [
      'Power 74LS189 (col 12) and 74LS04 (col 28).',
      'Wire S0=/CS, S1=/WE, S2..S5=A0..A3, S6..S9=D1..D4.',
      'Route /O1../O4 into 74LS04 1A..4A, and 1Y..4Y to L0..L3.',
    ],
    controlSignals: [
      { name: '/CS', active: 'Active LOW', role: 'Enables RAM (1 = Hi-Z)' },
      { name: '/WE', active: '0=Write / 1=Read', role: 'Writes D1..D4 at Mem[Addr]' },
    ],
    interactiveControls: [
      { key: 'csN', label: '/CS (0=En)', type: 'toggle' },
      { key: 'weN', label: '/WE (0=Wr)', type: 'toggle' },
      { key: 'a0', label: 'A0', type: 'toggle' },
      { key: 'a1', label: 'A1', type: 'toggle' },
      { key: 'd0', label: 'D1', type: 'toggle' },
      { key: 'd1', label: 'D2', type: 'toggle' },
      { key: 'd2', label: 'D3', type: 'toggle' },
      { key: 'd3', label: 'D4', type: 'toggle' },
    ],
    initialSimState: { csN: 0, weN: 1, a0: 0, a1: 0, d0: 1, d1: 0, d2: 1, d3: 0, m0: 0b0101, m1: 0, m2: 0, m3: 0 },
    evaluateInteractive: (s) => {
      const addr = (s.a0 ? 1 : 0) | (s.a1 ? 2 : 0);
      const d = (s.d0 ? 1 : 0) | (s.d1 ? 2 : 0) | (s.d2 ? 4 : 0) | (s.d3 ? 8 : 0);
      const next = { ...s };
      if (s.csN === 0 && s.weN === 0) next[`m${addr}`] = d;
      const memVal = next[`m${addr}`] ?? 0;
      const modeStr = s.csN === 1 ? 'Hi-Z (Standby)' : s.weN === 0 ? `Write Mem[${addr}]=${fmtBin4(d)}` : `Read Mem[${addr}]=${fmtBin4(memVal)}`;
      return {
        outputs: [
          { label: 'Operation', value: modeStr, active: s.csN === 0 },
          { label: 'LEDs (True Out)', value: s.csN === 0 && s.weN === 1 ? fmtBin4(memVal) : 'Hi-Z', active: s.csN === 0 && s.weN === 1 && memVal > 0 },
        ],
        internalSummary: `Mem[0..3]=[${next.m0},${next.m1},${next.m2},${next.m3}]`,
        nextState: next,
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('ca-74189', [
        { id: 'u1', kind: 'IC', icId: '74189', label: 'U1: 74LS189', col: 10, row: 'E' },
        { id: 'u2', kind: 'IC', icId: '7404', label: 'U2: 74LS04', col: 26, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'u1', '/CS', '#EF4444');
      b.swTo(1, 'u1', '/WE', '#F59E0B');
      b.swTo(2, 'u1', 'A0', '#7C5CFF');
      b.swTo(3, 'u1', 'A1', '#7C5CFF');
      b.swTo(4, 'u1', 'A2', '#7C5CFF');
      b.swTo(5, 'u1', 'A3', '#7C5CFF');
      b.swTo(6, 'u1', 'D1', '#00D9FF');
      b.swTo(7, 'u1', 'D2', '#00D9FF');
      b.swTo(8, 'u1', 'D3', '#00D9FF');
      b.swTo(9, 'u1', 'D4', '#00D9FF');
      b.pinToPin('u1', '/O1', 'u2', '1A', '#00E5A0');
      b.pinToPin('u1', '/O2', 'u2', '2A', '#00E5A0');
      b.pinToPin('u1', '/O3', 'u2', '3A', '#00E5A0');
      b.pinToPin('u1', '/O4', 'u2', '4A', '#00E5A0');
      b.toLed('u2', '1Y', 0);
      b.toLed('u2', '2Y', 1);
      b.toLed('u2', '3Y', 2);
      b.toLed('u2', '4Y', 3);
      return b.build(
        'ca-74189',
        '16×4 RAM + Inverters (74LS189)',
        'S0=/CS(0), S1=/WE(0=Write,1=Read), S2..S5=Addr, S6..S9=Data -> L0..L3 (non-inverted via 74LS04).',
        { 0: '0', 1: '1', 2: '0', 3: '0', 4: '0', 5: '0', 6: '1', 7: '0', 8: '1', 9: '0' }
      );
    },
  },

  {
    id: 'mem-28c16-rom',
    title: '2K×8 Non-Volatile EEPROM Lookup Table (28C16)',
    category: 'Memory & Clock Generation',
    difficulty: 'Intermediate',
    ics: ['28c16'],
    objective: 'Read pre-programmed non-volatile ROM bytes from a 24-pin JEDEC 28C16 EEPROM and confirm data survives power off/on.',
    explanation: 'EEPROMs store microcode tables, bootloaders, and 7-segment LUTs without losing contents when bench power turns OFF. Here Addr 0..3 hold a 4-bit pattern/squares table (0x00, 0x01, 0x04, 0x09...).',
    workingPrinciple: 'With /CE=0, /OE=0, /WE=1, setting A0..A2 selects the pre-programmed byte onto I/O0..I/O7. Turning trainer power OFF and ON again preserves EEPROM contents.',
    pinRolesSummary: [
      'Pins 8,7,6..1,23,22,19 (A0..A10): 11-bit ROM address',
      'Pin 18 (/CE), Pin 20 (/OE): Active-LOW read enables',
      'Pin 21 (/WE): Keep HIGH for Read-Only safety',
      'Pins 9..11,13..17 (I/O0..I/O7): 8-bit data bus → L0..L7',
    ],
    wiringGuidance: [
      'Wire Pin 24 (+5V) and Pin 12 (GND). Tie unused A3..A10 to GND rail (no floating CMOS pins).',
      'Connect S0=/CE, S1=/OE, S2..S4=A0..A2, tie /WE HIGH.',
      'Wire I/O0..I/O7 to L0..L7.',
    ],
    controlSignals: [
      { name: '/CE, /OE', active: 'Active LOW', role: 'Enables stored ROM byte onto bus' },
      { name: '/WE', active: 'Keep HIGH (1)', role: 'Write-protect ROM during reads' },
    ],
    interactiveControls: [
      { key: 'ceN', label: '/CE (0=En)', type: 'toggle' },
      { key: 'oeN', label: '/OE (0=En)', type: 'toggle' },
      { key: 'a0', label: 'A0', type: 'toggle' },
      { key: 'a1', label: 'A1', type: 'toggle' },
      { key: 'a2', label: 'A2', type: 'toggle' },
    ],
    initialSimState: { ceN: 0, oeN: 0, a0: 1, a1: 1, a2: 0 },
    evaluateInteractive: (s) => {
      const table = [0, 1, 4, 9, 16, 25, 36, 49]; // n^2 lookup table
      const addr = (s.a0 ? 1 : 0) | (s.a1 ? 2 : 0) | (s.a2 ? 4 : 0);
      const val = table[addr];
      const active = s.ceN === 0 && s.oeN === 0;
      return {
        outputs: [
          { label: `EEPROM[${addr}]`, value: active ? `${val} (${fmtHex(val)})` : 'Hi-Z (Z)', active },
          { label: 'Binary (I/O7..0)', value: active ? fmtBin8(val) : 'ZZZZZZZZ', active },
        ],
        internalSummary: 'Non-volatile squares LUT (n²) stored in 28C16',
        nextState: s,
      };
    },
    buildPreset: () => {
      // Pre-seeded Squares LUT in LSB-first 8-char format: m[i] bit k = I/Ok
      const romSeed: Record<string, string> = {};
      for (let i = 0; i < 8; i++) {
        const sq = i * i;
        romSeed[`m${i}`] = Array.from({ length: 8 }, (_, k) => (((sq >> k) & 1) === 1 ? '1' : '0')).join('');
      }
      const b = new PresetWiringBuilder('ca-28c16', [
        {
          id: 'u1',
          kind: 'IC',
          icId: '28c16',
          label: 'U1: 28C16 EEPROM',
          col: 16,
          row: 'E',
          internalState: romSeed,
        },
      ]);
      b.powerAll();
      b.tieHigh('u1', ['/WE']);
      b.tieLow('u1', ['A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10']);
      b.swTo(0, 'u1', '/CE', '#EF4444');
      b.swTo(1, 'u1', '/OE', '#F59E0B');
      b.swTo(2, 'u1', 'A0', '#7C5CFF');
      b.swTo(3, 'u1', 'A1', '#7C5CFF');
      b.swTo(4, 'u1', 'A2', '#7C5CFF');
      for (let i = 0; i < 8; i++) b.toLed('u1', `I/O${i}`, i);
      return b.build(
        'ca-28c16',
        '28C16 Non-Volatile EEPROM LUT',
        'Pre-loaded n² LUT: S0=/CE(0), S1=/OE(0), S2..S4=Addr(0..7) -> L0..L7 shows Addr².',
        { 0: '0', 1: '0', 2: '1', 3: '1', 4: '0' } // Addr = 3 -> 3² = 9 (0b00001001)
      );
    },
  },

  // ==========================================================================
  // 5. ALL 10 REQUIRED COMPUTER ARCHITECTURE DEMONSTRATIONS
  // ==========================================================================
  {
    id: 'arch-4bit-accumulator',
    title: '1. 4-Bit Accumulator (ALU + Register Feedback)',
    category: 'CPU Architecture Demos',
    difficulty: 'Intermediate',
    isCpuDemo: true,
    ics: ['7483', '74173'],
    objective: 'Build a CPU Accumulator loop where a 74LS83 Adder feeds a 74LS173 Register whose output feeds back into Operand A.',
    explanation: 'An Accumulator (Reg A) stores the running result of ALU operations. By wiring Register Q back to 74LS83 A1..A4 and Adder Sums S1..S4 into Register 1D..4D, every clock pulse performs Acc <= Acc + B!',
    workingPrinciple: 'S0..S3 set Operand B. With S4 (CLR)=0 and S5 (/IE1)=0, each rising CLK↑ edge latches (Acc + B) mod 16 into 74LS173, shown on L0..L3 (and Carry-out on L4).',
    pinRolesSummary: [
      '74LS83 (Core col 8): A1..A4 <= 74LS173 1Q..4Q, B1..B4 <= S0..S3, C0=GND',
      '74LS173 (Core col 28): 1D..4D <= 74LS83 S1..S4, 1Q..4Q -> L0..L3',
    ],
    wiringGuidance: [
      'Place 74LS83 (U1) and 74LS173 (U2) on Core breadboard.',
      'Connect U1 S1..S4 → U2 1D..4D, and U2 1Q..4Q → U1 A1..A4.',
      'Drive B1..B4 with S0..S3, U2 CLR with S4, U2 CLK with CLK_OUT.',
    ],
    controlSignals: [
      { name: 'CLK↑', active: 'Rising Edge', role: 'Executes Acc <= Acc + B' },
      { name: 'CLR (S4)', active: 'Active HIGH', role: 'Resets Accumulator to 0' },
    ],
    interactiveControls: [
      { key: 'clr', label: 'CLR (1=0)', type: 'toggle' },
      { key: 'b0', label: 'B0', type: 'toggle' },
      { key: 'b1', label: 'B1', type: 'toggle' },
      { key: 'b2', label: 'B2', type: 'toggle' },
      { key: 'b3', label: 'B3', type: 'toggle' },
      { key: 'clk', label: 'Step Acc <= Acc + B', type: 'pulse' },
    ],
    initialSimState: { clr: 0, b0: 1, b1: 1, b2: 0, b3: 0, acc: 3, cout: 0 },
    evaluateInteractive: (s, pulsed) => {
      const b = (s.b0 ? 1 : 0) | (s.b1 ? 2 : 0) | (s.b2 ? 4 : 0) | (s.b3 ? 8 : 0);
      let acc = s.acc ?? 0;
      let cout = (acc + b) >> 4;
      if (s.clr === 1) {
        acc = 0;
        cout = b >> 4;
      } else if (pulsed === 'clk') {
        const sum = acc + b;
        acc = sum & 15;
        cout = (sum >> 4) & 1;
      }
      return {
        outputs: [
          { label: 'Acc (Q)', value: `${acc} (${fmtBin4(acc)})`, active: acc > 0 },
          { label: 'Next Acc+B', value: `${(acc + b) & 15} (C=${(acc + b) >> 4})`, active: true },
          { label: 'Carry C4', value: String(cout), active: cout === 1 },
        ],
        internalSummary: `Feedback Loop: Acc=${acc} + B=${b} = ${acc + b}`,
        nextState: { ...s, acc, cout },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('arch-acc', [
        { id: 'alu', kind: 'IC', icId: '7483', label: 'U1: 74LS83 ALU', col: 8, row: 'E' },
        { id: 'acc', kind: 'IC', icId: '74173', label: 'U2: 74LS173 Acc', col: 28, row: 'E' },
      ]);
      b.powerAll();
      b.tieLow('alu', ['C0']);
      b.tieLow('acc', ['/IE1', '/IE2', '/OE1', '/OE2']);
      b.swTo(0, 'alu', 'B1', '#00D9FF');
      b.swTo(1, 'alu', 'B2', '#00D9FF');
      b.swTo(2, 'alu', 'B3', '#00D9FF');
      b.swTo(3, 'alu', 'B4', '#00D9FF');
      b.swTo(4, 'acc', 'CLR', '#EF4444');
      b.clkTo('acc', 'CLK');
      // ALU S1..S4 -> Acc 1D..4D
      b.pinToPin('alu', 'S1', 'acc', '1D', '#7C5CFF');
      b.pinToPin('alu', 'S2', 'acc', '2D', '#7C5CFF');
      b.pinToPin('alu', 'S3', 'acc', '3D', '#7C5CFF');
      b.pinToPin('alu', 'S4', 'acc', '4D', '#7C5CFF');
      // Feedback Acc 1Q..4Q -> ALU A1..A4 + LEDs
      b.pinToPin('acc', '1Q', 'alu', 'A1', '#00E5A0');
      b.pinToPin('acc', '2Q', 'alu', 'A2', '#00E5A0');
      b.pinToPin('acc', '3Q', 'alu', 'A3', '#00E5A0');
      b.pinToPin('acc', '4Q', 'alu', 'A4', '#00E5A0');
      b.toLed('acc', '1Q', 0);
      b.toLed('acc', '2Q', 1);
      b.toLed('acc', '3Q', 2);
      b.toLed('acc', '4Q', 3);
      b.toLed('alu', 'C4', 4, '#F59E0B');
      return b.build(
        'arch-4bit-accumulator',
        'CPU Demo 1: 4-Bit Accumulator',
        '74LS83 ALU + 74LS173 Accumulator feedback loop. S0..S3=Operand B, S4=CLR, pulse CLK/STEP!',
        { 0: '1', 1: '1', 2: '0', 3: '0', 4: '0' }
      );
    },
  },

  {
    id: 'arch-8bit-register',
    title: '2. 8-Bit CPU Register Stage (74LS374 + 74LS273)',
    category: 'CPU Architecture Demos',
    difficulty: 'Beginner',
    isCpuDemo: true,
    ics: ['74374', '74273'],
    objective: 'Combine a 3-state bus-driving 8-bit register (74LS374) with an always-active 8-bit display/hold register (74LS273).',
    explanation: 'Real 8-bit CPUs pair 3-state internal registers (like 74LS374) to place bytes onto a shared bus with dedicated output/status latches (74LS273) that hold their last displayed byte even when the bus moves on.',
    workingPrinciple: 'S0..S7 feed 74LS374 (Core) inputs; when S8 (/OE)=0, 74LS374 drives the 8-bit bus on Breadboard 2 into 74LS273 (BB2) -> L0..L7.',
    pinRolesSummary: [
      'U1 74LS374 (Core): Input Register w/ /OE (S8) onto 8-bit bus',
      'U2 74LS273 (BB2): Output Register latching bus on S9 (/CLR=1) + CLK↑',
    ],
    wiringGuidance: [
      'Place U1 74LS374 on Core and U2 74LS273 on Breadboard 2.',
      'Enable U1 /OE=0 (S8=0) to drive the bus, pulse CLK_OUT to capture.',
    ],
    controlSignals: [
      { name: '/OE (S8)', active: 'Active LOW', role: 'Drives U1 onto 8-bit bus' },
      { name: '/CLR (S9)', active: 'Active LOW', role: 'Clears U2 output register' },
    ],
    interactiveControls: [
      { key: 'oeN', label: 'U1 /OE (0=Out)', type: 'toggle' },
      { key: 'clrN', label: 'U2 /CLR (1=Run)', type: 'toggle' },
      { key: 'val', label: 'Toggle 0xA5/0x3C', type: 'toggle' },
      { key: 'clk', label: 'Pulse CLK↑', type: 'pulse' },
    ],
    initialSimState: { oeN: 0, clrN: 1, val: 1, r1: 0xa5, r2: 0xa5 },
    evaluateInteractive: (s, pulsed) => {
      let r1 = s.r1 ?? 0xa5;
      let r2 = s.r2 ?? 0;
      const din = s.val === 1 ? 0xa5 : 0x3c;
      if (pulsed === 'clk') r1 = din;
      if (s.clrN === 0) r2 = 0;
      else if (pulsed === 'clk' && s.oeN === 0) r2 = r1;
      return {
        outputs: [
          { label: 'U1 (74374)', value: fmtHex(r1), active: true },
          { label: 'Bus', value: s.oeN === 0 ? fmtHex(r1) : 'Hi-Z', active: s.oeN === 0 },
          { label: 'U2 (74273)', value: fmtHex(r2), active: r2 > 0 },
        ],
        internalSummary: 'Dual-stage 8-bit CPU register pipeline across Core → BB2',
        nextState: { ...s, r1, r2 },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('arch-8reg', [
        { id: 'u1', kind: 'IC', icId: '74374', label: 'U1: 74LS374 Bus Reg', col: 18, row: 'E' },
        { id: 'u2', kind: 'IC', icId: '74273', label: 'U2: 74LS273 Out Reg', boardId: 'bb2', col: 18, row: 'E' },
      ]);
      b.powerAll();
      for (let i = 0; i < 8; i++) b.swTo(i, 'u1', `${i + 1}D`, '#00D9FF');
      b.swTo(8, 'u1', '/OE', '#F59E0B');
      b.swTo(9, 'u2', '/CLR', '#EF4444');
      b.clkTo('u1', 'CLK');
      b.clkTo('u2', 'CLK');
      for (let i = 0; i < 8; i++) {
        b.pinToPin('u1', `${i + 1}Q`, 'u2', `${i + 1}D`, '#7C5CFF');
        b.toLed('u2', `${i + 1}Q`, i);
      }
      return b.build(
        'arch-8bit-register',
        'CPU Demo 2: 8-Bit Register Stage',
        '74LS374 (Core) drives 8-bit bus to 74LS273 (BB2) -> L0..L7. S8=/OE(0), S9=/CLR(1).',
        { 0: '1', 1: '0', 2: '1', 3: '0', 4: '0', 5: '1', 6: '0', 7: '1', 8: '0', 9: '1' }
      );
    },
  },

  {
    id: 'arch-instruction-register',
    title: '3. Instruction Register (IR) + Opcode Decoder',
    category: 'CPU Architecture Demos',
    difficulty: 'Intermediate',
    isCpuDemo: true,
    ics: ['74273', '74138'],
    objective: 'Latch an 8-bit instruction [Opcode(4):Operand(4)] in a 74LS273 IR and decode the opcode into active control lines via a 74LS138.',
    explanation: 'During Fetch, the Instruction Register captures an opcode + operand byte from memory. The upper bits drive the Instruction Decoder (74LS138) so only one instruction line (NOP, LDA, ADD, SUB, OUT, HLT...) asserts LOW.',
    workingPrinciple: 'S0..S3 supply the 4-bit Operand (shown on L0..L3); S4..S6 supply the 3-bit Opcode decoded by 74LS138 into /Y0../Y3 -> L4..L7.',
    pinRolesSummary: [
      '74LS273 (Core): Captures [Opcode:Operand] on CLK↑ when S7 (/CLR)=1',
      '74LS138 (BB2): Decodes 5Q..7Q into active-LOW opcode strobes /Y0../Y3 → L4..L7',
    ],
    wiringGuidance: [
      '74LS273 on Core captures S0..S6 (S7=/CLR=1, tied 8D=0).',
      '5Q..7Q cross to 74LS138 A,B,C on Breadboard 2; /Y0../Y3 light L4..L7.',
    ],
    controlSignals: [
      { name: 'CLK↑', active: 'Fetch Edge', role: 'Latches instruction into IR' },
      { name: '/Y0../Y3', active: 'Active LOW', role: 'Decoded Opcode strobes' },
    ],
    interactiveControls: [
      { key: 'op0', label: 'Opcode Bit 0', type: 'toggle' },
      { key: 'op1', label: 'Opcode Bit 1', type: 'toggle' },
      { key: 'op2', label: 'Opcode Bit 2', type: 'toggle' },
      { key: 'clk', label: 'Fetch Instruction (CLK↑)', type: 'pulse' },
    ],
    initialSimState: { op0: 0, op1: 1, op2: 0, irOp: 2 },
    evaluateInteractive: (s, pulsed) => {
      let irOp = s.irOp ?? 0;
      if (pulsed === 'clk') irOp = (s.op0 ? 1 : 0) | (s.op1 ? 2 : 0) | (s.op2 ? 4 : 0);
      const opNames = ['NOP', 'LDA', 'ADD', 'SUB', 'STA', 'JMP', 'OUT', 'HLT'];
      return {
        outputs: [
          { label: 'Latched Opcode', value: `${opNames[irOp]} (${irOp})`, active: true },
          { label: '74138 Active Pin', value: `/Y${irOp} = 0`, active: true },
        ],
        internalSummary: `IR latched ${opNames[irOp]} opcode -> asserting /Y${irOp}`,
        nextState: { ...s, irOp },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('arch-ir', [
        { id: 'ir', kind: 'IC', icId: '74273', label: 'U1: 74LS273 IR', col: 18, row: 'E' },
        { id: 'dec', kind: 'IC', icId: '74138', label: 'U2: 74LS138 Decoder', boardId: 'bb2', col: 18, row: 'E' },
      ]);
      b.powerAll();
      for (let i = 0; i < 7; i++) b.swTo(i, 'ir', `${i + 1}D`, i < 4 ? '#00D9FF' : '#F59E0B');
      b.tieLow('ir', ['8D']);
      b.swTo(7, 'ir', '/CLR', '#EF4444');
      b.clkTo('ir', 'CLK');
      b.toLed('ir', '1Q', 0);
      b.toLed('ir', '2Q', 1);
      b.toLed('ir', '3Q', 2);
      b.toLed('ir', '4Q', 3);
      b.tieHigh('dec', ['G1']);
      b.tieLow('dec', ['/G2A', '/G2B']);
      b.pinToPin('ir', '5Q', 'dec', 'A', '#F59E0B');
      b.pinToPin('ir', '6Q', 'dec', 'B', '#F59E0B');
      b.pinToPin('ir', '7Q', 'dec', 'C', '#F59E0B');
      b.toLed('dec', '/Y0', 4, '#7C5CFF');
      b.toLed('dec', '/Y1', 5, '#7C5CFF');
      b.toLed('dec', '/Y2', 6, '#7C5CFF');
      b.toLed('dec', '/Y3', 7, '#7C5CFF');
      return b.build(
        'arch-instruction-register',
        'CPU Demo 3: Instruction Register & Decoder',
        'S0..S3=Operand (L0..L3), S4..S6=Opcode -> 74LS138 (/Y0../Y3 on L4..L7), S7=/CLR(1).',
        { 0: '1', 1: '1', 2: '0', 3: '0', 4: '0', 5: '1', 6: '0', 7: '1' }
      );
    },
  },

  {
    id: 'arch-mar',
    title: '4. Memory Address Register (MAR) + RAM',
    category: 'CPU Architecture Demos',
    difficulty: 'Intermediate',
    isCpuDemo: true,
    ics: ['74173', '74189', '7404'],
    objective: 'Latch a 4-bit address into a 74LS173 MAR so the addressed 74LS189 RAM word remains stable even when switches change.',
    explanation: 'RAM chips are combinational on their address pins. Inserting a Memory Address Register (74LS173) between the CPU bus and RAM address inputs freezes the target address across read/write cycles.',
    workingPrinciple: 'Set target address on S0..S3 and pulse CLK↑ to load MAR. Use S4 (/WE) and S5..S8 (D1..D4) to write RAM at that latched address; L0..L3 read back RAM data via 74LS04.',
    pinRolesSummary: [
      'U1 74LS173 (Core): 4-bit MAR holding A0..A3',
      'U2 74LS189 (BB2): 16×4 RAM addressed by MAR',
      'U3 74LS04 (BB2): Polarity inverter driving L0..L3',
    ],
    wiringGuidance: [
      '74LS173 (Core) latches S0..S3 on CLK↑ and drives 74LS189 A0..A3 on BB2.',
      'S4 controls /WE (0=Write, 1=Read), S5..S8 drive D1..D4.',
    ],
    controlSignals: [
      { name: 'CLK↑ (MAR)', active: 'Rising Edge', role: 'Freezes A0..A3 inside MAR' },
      { name: '/WE (S4)', active: '0=Write / 1=Read', role: 'Programs/Reads Mem[MAR]' },
    ],
    interactiveControls: [
      { key: 'a0', label: 'Bus A0', type: 'toggle' },
      { key: 'a1', label: 'Bus A1', type: 'toggle' },
      { key: 'weN', label: '/WE (0=Write)', type: 'toggle' },
      { key: 'loadMar', label: 'Latch MAR (CLK↑)', type: 'pulse' },
    ],
    initialSimState: { a0: 1, a1: 0, weN: 1, mar: 0 },
    evaluateInteractive: (s, pulsed) => {
      let mar = s.mar ?? 0;
      if (pulsed === 'loadMar') mar = (s.a0 ? 1 : 0) | (s.a1 ? 2 : 0);
      return {
        outputs: [
          { label: 'Latched MAR', value: `Addr ${mar} (${fmtBin4(mar)})`, active: true },
          { label: 'RAM Mode', value: s.weN === 0 ? 'Write' : 'Read', active: true },
        ],
        internalSummary: `MAR isolates RAM address (${mar}) from bus switches`,
        nextState: { ...s, mar },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('arch-mar', [
        { id: 'mar', kind: 'IC', icId: '74173', label: 'U1: 74LS173 MAR', col: 18, row: 'E' },
        { id: 'ram', kind: 'IC', icId: '74189', label: 'U2: 74LS189 RAM', boardId: 'bb2', col: 10, row: 'E' },
        { id: 'inv', kind: 'IC', icId: '7404', label: 'U3: 74LS04 Inv', boardId: 'bb2', col: 30, row: 'E' },
      ]);
      b.powerAll();
      b.tieLow('mar', ['/IE1', '/IE2', '/OE1', '/OE2', 'CLR']);
      b.swTo(0, 'mar', '1D', '#7C5CFF');
      b.swTo(1, 'mar', '2D', '#7C5CFF');
      b.swTo(2, 'mar', '3D', '#7C5CFF');
      b.swTo(3, 'mar', '4D', '#7C5CFF');
      b.clkTo('mar', 'CLK');
      b.pinToPin('mar', '1Q', 'ram', 'A0', '#7C5CFF');
      b.pinToPin('mar', '2Q', 'ram', 'A1', '#7C5CFF');
      b.pinToPin('mar', '3Q', 'ram', 'A2', '#7C5CFF');
      b.pinToPin('mar', '4Q', 'ram', 'A3', '#7C5CFF');
      b.tieLow('ram', ['/CS']);
      b.swTo(4, 'ram', '/WE', '#F59E0B');
      b.swTo(5, 'ram', 'D1', '#00D9FF');
      b.swTo(6, 'ram', 'D2', '#00D9FF');
      b.swTo(7, 'ram', 'D3', '#00D9FF');
      b.swTo(8, 'ram', 'D4', '#00D9FF');
      b.pinToPin('ram', '/O1', 'inv', '1A', '#00E5A0');
      b.pinToPin('ram', '/O2', 'inv', '2A', '#00E5A0');
      b.pinToPin('ram', '/O3', 'inv', '3A', '#00E5A0');
      b.pinToPin('ram', '/O4', 'inv', '4A', '#00E5A0');
      b.toLed('inv', '1Y', 0);
      b.toLed('inv', '2Y', 1);
      b.toLed('inv', '3Y', 2);
      b.toLed('inv', '4Y', 3);
      b.toLed('mar', '1Q', 4, '#7C5CFF');
      b.toLed('mar', '2Q', 5, '#7C5CFF');
      return b.build(
        'arch-mar',
        'CPU Demo 4: Memory Address Register (MAR)',
        '74LS173 MAR (Core) latches S0..S3 onto 74LS189 RAM (BB2). S4=/WE, S5..S8=Data -> L0..L3.',
        { 0: '0', 1: '0', 2: '0', 3: '0', 4: '1', 5: '1', 6: '0', 7: '1', 8: '0' }
      );
    },
  },

  {
    id: 'arch-program-counter',
    title: '5. 8-Bit Cascaded Program Counter w/ Jump & Bus Out',
    category: 'CPU Architecture Demos',
    difficulty: 'Intermediate',
    isCpuDemo: true,
    ics: ['74161', '74244'],
    objective: 'Cascade two 4-bit 74LS161 counters into an 8-bit Program Counter (0..255) with synchronous Jump Load and 3-state bus buffering.',
    explanation: 'The Program Counter increments sequentially through memory addresses on every Fetch cycle and supports synchronous Jump/Branch loading. Connecting Low-stage RCO (Pin 15) to High-stage ENP/ENT cascades into an 8-bit counter.',
    workingPrinciple: 'U1 counts low nibble 0..15; at 15 its RCO enables U2 on BB2 to increment the high nibble on the exact same rising CLK edge. U3 (74LS244 on BB2) gates the 8-bit PC onto L0..L7.',
    pinRolesSummary: [
      'U1 74LS161 (Core): Low PC bits 0..3; RCO → U2 ENP & ENT',
      'U2 74LS161 (BB2): High PC bits 4..7',
      'U3 74LS244 (BB2): Octal 3-state Bus Output buffer (S3 = /OE)',
    ],
    wiringGuidance: [
      'S0=/CLR (keep 1), S1=/LOAD (keep 1 to count, 0 to jump to S4..S7), S2=Count Enable, S3=/PC_OUT.',
      'Common CLK_OUT clocks both U1 and U2 synchronously.',
    ],
    controlSignals: [
      { name: 'RCO → ENP/ENT', active: 'Active HIGH', role: 'Synchronous 8-bit carry cascade' },
      { name: '/PC_OUT (S3)', active: 'Active LOW', role: '74LS244 3-state PC bus gate' },
    ],
    interactiveControls: [
      { key: 'clrN', label: '/CLR (1=Run)', type: 'toggle' },
      { key: 'loadN', label: '/JUMP (0=0x0E)', type: 'toggle' },
      { key: 'en', label: 'PC_INC (EN)', type: 'toggle' },
      { key: 'clk', label: 'Pulse PC CLK↑', type: 'pulse' },
    ],
    initialSimState: { clrN: 1, loadN: 1, en: 1, pc: 14 },
    evaluateInteractive: (s, pulsed) => {
      let pc = s.pc ?? 0;
      if (s.clrN === 0) pc = 0;
      else if (pulsed === 'clk') {
        if (s.loadN === 0) pc = 14;
        else if (s.en === 1) pc = (pc + 1) & 0xff;
      }
      return {
        outputs: [
          { label: '8-Bit PC', value: `${fmtHex(pc)} (${pc})`, active: pc > 0 },
          { label: 'Low RCO', value: (pc & 15) === 15 ? '1 (Carry Ready)' : '0', active: (pc & 15) === 15 },
        ],
        internalSummary: `PC High=${(pc >> 4) & 15} · Low=${pc & 15}`,
        nextState: { ...s, pc },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('arch-pc', [
        { id: 'pcLo', kind: 'IC', icId: '74161', label: 'U1: 74LS161 PC Lo', col: 16, row: 'E' },
        { id: 'pcHi', kind: 'IC', icId: '74161', label: 'U2: 74LS161 PC Hi', boardId: 'bb2', col: 10, row: 'E' },
        { id: 'buf', kind: 'IC', icId: '74244', label: 'U3: 74LS244 PC Out', boardId: 'bb2', col: 32, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'pcLo', '/CLR', '#EF4444');
      b.pinToPin('pcLo', '/CLR', 'pcHi', '/CLR', '#EF4444');
      b.swTo(1, 'pcLo', '/LOAD', '#F59E0B');
      b.pinToPin('pcLo', '/LOAD', 'pcHi', '/LOAD', '#F59E0B');
      b.swTo(2, 'pcLo', 'ENP', '#7C5CFF');
      b.pinToPin('pcLo', 'ENP', 'pcLo', 'ENT', '#7C5CFF');
      // Cascade RCO -> high nibble ENP & ENT
      b.pinToPin('pcLo', 'RCO', 'pcHi', 'ENP', '#F59E0B');
      b.pinToPin('pcLo', 'RCO', 'pcHi', 'ENT', '#F59E0B');
      b.swTo(4, 'pcLo', 'A', '#00D9FF');
      b.swTo(5, 'pcLo', 'B', '#00D9FF');
      b.swTo(6, 'pcLo', 'C', '#00D9FF');
      b.swTo(7, 'pcLo', 'D', '#00D9FF');
      b.tieLow('pcHi', ['A', 'B', 'C', 'D']);
      b.clkTo('pcLo', 'CLK');
      b.clkTo('pcHi', 'CLK');
      // Buffer onto L0..L7
      b.swTo(3, 'buf', '1/G', '#7C5CFF');
      b.pinToPin('buf', '1/G', 'buf', '2/G', '#7C5CFF');
      b.pinToPin('pcLo', 'QA', 'buf', '1A1', '#00E5A0');
      b.pinToPin('pcLo', 'QB', 'buf', '1A2', '#00E5A0');
      b.pinToPin('pcLo', 'QC', 'buf', '1A3', '#00E5A0');
      b.pinToPin('pcLo', 'QD', 'buf', '1A4', '#00E5A0');
      b.pinToPin('pcHi', 'QA', 'buf', '2A1', '#00E5A0');
      b.pinToPin('pcHi', 'QB', 'buf', '2A2', '#00E5A0');
      b.pinToPin('pcHi', 'QC', 'buf', '2A3', '#00E5A0');
      b.pinToPin('pcHi', 'QD', 'buf', '2A4', '#00E5A0');
      b.toLed('buf', '1Y1', 0);
      b.toLed('buf', '1Y2', 1);
      b.toLed('buf', '1Y3', 2);
      b.toLed('buf', '1Y4', 3);
      b.toLed('buf', '2Y1', 4);
      b.toLed('buf', '2Y2', 5);
      b.toLed('buf', '2Y3', 6);
      b.toLed('buf', '2Y4', 7);
      return b.build(
        'arch-program-counter',
        'CPU Demo 5: 8-Bit Program Counter',
        'Cascaded 74LS161s + 74LS244 bus gate. S0=/CLR(1), S1=/LOAD(1), S2=EN(1), S3=/OE(0), pulse CLK.',
        { 0: '1', 1: '1', 2: '1', 3: '0', 4: '0', 5: '1', 6: '1', 7: '1' }
      );
    },
  },

  {
    id: 'arch-shared-bus',
    title: '6. Shared 4-Bit Tri-State Data Bus',
    category: 'CPU Architecture Demos',
    difficulty: 'Intermediate',
    isCpuDemo: true,
    ics: ['74173', '74244'],
    objective: 'Multiplex multiple registers and a switch-input buffer onto a single 4-wire shared bus using mutually exclusive Output Enables.',
    explanation: 'A CPU data bus uses shared copper lines instead of point-to-point muxes. Tri-state outputs ensure ONLY ONE unit drives the bus at any instant while all others stay in High-Z (enable two at once to observe real bus contention!).',
    workingPrinciple: 'Reg A (74LS173, /OE=S8) and Reg B (74LS173 on BB2, /OE=S9) and Switch Buffer (74LS244 on BB2, /G=S10) share 4 bus wires connected to L0..L3.',
    pinRolesSummary: [
      'U1 74LS173 (Core): Reg A → Bus when S8=0',
      'U2 74LS173 (BB2): Reg B → Bus when S9=0',
      'U3 74LS244 (BB2): Switches S0..S3 → Bus when S10=0',
    ],
    wiringGuidance: [
      'Keep only ONE of S8 (/AO), S9 (/BO), S10 (/SW_EN) LOW at a time!',
      'Bus lines connect directly to L0..L3.',
    ],
    controlSignals: [
      { name: '/AO, /BO, /IN', active: 'Mutually Exclusive LOW', role: 'Selects single active bus driver' },
    ],
    interactiveControls: [
      { key: 'driver', label: 'Bus Master (0=A,1=B,2=SW)', type: 'pulse' },
    ],
    initialSimState: { master: 0 },
    evaluateInteractive: (s, pulsed) => {
      const m = pulsed === 'driver' ? ((s.master ?? 0) + 1) % 3 : (s.master ?? 0);
      const labels = ['Reg A (0x5)', 'Reg B (0xA)', 'Input Buffer (0x3)'];
      const vals = ['0101', '1010', '0011'];
      return {
        outputs: [
          { label: 'Active Driver', value: labels[m], active: true },
          { label: 'Shared Bus', value: vals[m], active: true },
        ],
        internalSummary: 'Only 1 tri-state driver active; other two are Hi-Z',
        nextState: { master: m },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('arch-bus', [
        { id: 'regA', kind: 'IC', icId: '74173', label: 'U1: 74LS173 Reg A', col: 16, row: 'E' },
        { id: 'regB', kind: 'IC', icId: '74173', label: 'U2: 74LS173 Reg B', boardId: 'bb2', col: 10, row: 'E' },
        { id: 'inBuf', kind: 'IC', icId: '74244', label: 'U3: 74LS244 In Buf', boardId: 'bb2', col: 28, row: 'E' },
      ]);
      b.powerAll();
      // Bus lines on BB2: link cols 44..47 (top) <-> cols 48..51 (top) for 8 sockets per bus bit
      for (let i = 0; i < 4; i++) {
        const busA = 44 + i;
        const busB = 48 + i;
        b.wire(`BB2-T:${busA}:E` as HoleId, `BB2-T:${busB}:E` as HoleId, '#64748B', `BUS${i} link`);
        b.wire(`BB2-T:${busA}:A` as HoleId, `P:LED_${i}` as HoleId, '#00E5A0', `BUS${i}->L${i}`);
        b.wire(b.pinHole('inBuf', `1Y${i + 1}`), `BB2-T:${busA}:B` as HoleId, '#00D9FF');
      }
      // Wire InBuf Bank 1 from S0..S3 onto bus (enabled initially by S10=0!)
      b.swTo(0, 'inBuf', '1A1', '#00D9FF');
      b.swTo(1, 'inBuf', '1A2', '#00D9FF');
      b.swTo(2, 'inBuf', '1A3', '#00D9FF');
      b.swTo(3, 'inBuf', '1A4', '#00D9FF');
      b.swTo(10, 'inBuf', '1/G', '#F59E0B');
      b.tieHigh('inBuf', ['2/G']);
      b.tieLow('inBuf', ['2A1', '2A2', '2A3', '2A4']);
      // Wire RegA & RegB inputs from bus + outputs to bus
      b.swTo(8, 'regA', '/OE1', '#7C5CFF');
      b.tieLow('regA', ['/OE2', 'CLR', '/IE2']);
      b.swTo(4, 'regA', '/IE1', '#7C5CFF');
      b.swTo(9, 'regB', '/OE1', '#EC4899');
      b.tieLow('regB', ['/OE2', 'CLR', '/IE2']);
      b.swTo(5, 'regB', '/IE1', '#EC4899');
      b.clkTo('regA', 'CLK');
      b.clkTo('regB', 'CLK');
      for (let i = 0; i < 4; i++) {
        const busA = 44 + i;
        const busB = 48 + i;
        b.wire(`BB2-T:${busA}:C` as HoleId, b.pinHole('regA', `${i + 1}D`), '#7C5CFF');
        b.wire(`BB2-T:${busA}:D` as HoleId, b.pinHole('regA', `${i + 1}Q`), '#7C5CFF');
        b.wire(`BB2-T:${busB}:A` as HoleId, b.pinHole('regB', `${i + 1}D`), '#EC4899');
        b.wire(b.pinHole('regB', `${i + 1}Q`), `BB2-T:${busB}:B` as HoleId, '#EC4899');
      }
      return b.build(
        'arch-shared-bus',
        'CPU Demo 6: Shared Tri-State Bus',
        'S0..S3->InBuf(/G=S10), RegA(/OE=S8,/IE=S4), RegB(/OE=S9,/IE=S5). Keep only ONE output LOW!',
        { 0: '1', 1: '0', 2: '1', 3: '1', 4: '1', 5: '1', 8: '1', 9: '1', 10: '0' }
      );
    },
  },

  {
    id: 'arch-reg-transfer',
    title: '7. Register-to-Register Transfer (Reg A → Bus → Reg B)',
    category: 'CPU Architecture Demos',
    difficulty: 'Intermediate',
    isCpuDemo: true,
    ics: ['74173', '74244'],
    objective: 'Transfer a stored 4-bit value from Reg A across a shared bus into Reg B in a single clock cycle.',
    explanation: 'Register-to-register MOVE (MOV B, A) asserts A_OUT (/OE_A=0) and B_IN (/IE_B=0) simultaneously: Reg A puts its nibble onto the bus, and on CLK↑ Reg B latches that exact bus value.',
    workingPrinciple: 'Load Reg A from S0..S3 via S4 (/IE_A=0) while S5 (/OE_A)=1; then set S4=1, S5 (/OE_A)=0, S6 (/IE_B)=0 and pulse CLK↑ to copy A → B!',
    pinRolesSummary: [
      'U1 74LS173 (Core): Source Reg A (outputs on L0..L3)',
      'U2 74LS173 (BB2): Destination Reg B (outputs on L4..L7)',
      'U3 74LS244 (BB2): Optional input switch buffer to Bus',
    ],
    wiringGuidance: [
      'Both U1 and U2 read their D inputs from the shared 4-bit bus.',
      'Enable S4=1, S5=0 (/OE_A), S6=0 (/IE_B) and pulse CLK↑ to execute MOV B, A.',
    ],
    controlSignals: [
      { name: '/OE_A (S5)', active: 'Active LOW', role: 'Drives Reg A onto bus' },
      { name: '/IE_B (S6)', active: 'Active LOW', role: 'Reg B captures bus on CLK↑' },
    ],
    interactiveControls: [
      { key: 'aoN', label: '/OE_A (0=Out)', type: 'toggle' },
      { key: 'biN', label: '/IE_B (0=Load)', type: 'toggle' },
      { key: 'clk', label: 'Execute Transfer (CLK↑)', type: 'pulse' },
    ],
    initialSimState: { aoN: 0, biN: 0, regA: 0b1101, regB: 0b0000 },
    evaluateInteractive: (s, pulsed) => {
      const regA = s.regA ?? 0b1101;
      let regB = s.regB ?? 0;
      if (pulsed === 'clk' && s.aoN === 0 && s.biN === 0) regB = regA;
      return {
        outputs: [
          { label: 'Reg A', value: fmtBin4(regA), active: true },
          { label: 'Reg B', value: fmtBin4(regB), active: regB > 0 },
        ],
        internalSummary: regA === regB ? 'Transfer Complete: B == A' : 'Ready for MOV B, A on CLK↑',
        nextState: { ...s, regB },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('arch-r2r', [
        { id: 'regA', kind: 'IC', icId: '74173', label: 'U1: 74LS173 Reg A', col: 16, row: 'E' },
        { id: 'regB', kind: 'IC', icId: '74173', label: 'U2: 74LS173 Reg B', boardId: 'bb2', col: 14, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'regA', '1D', '#00D9FF');
      b.swTo(1, 'regA', '2D', '#00D9FF');
      b.swTo(2, 'regA', '3D', '#00D9FF');
      b.swTo(3, 'regA', '4D', '#00D9FF');
      b.swTo(4, 'regA', '/IE1', '#F59E0B');
      b.swTo(5, 'regA', '/OE1', '#7C5CFF');
      b.swTo(6, 'regB', '/IE1', '#EC4899');
      b.swTo(7, 'regB', '/OE1', '#14B8A6');
      b.tieLow('regA', ['/IE2', '/OE2', 'CLR']);
      b.tieLow('regB', ['/IE2', '/OE2', 'CLR']);
      b.clkTo('regA', 'CLK');
      b.clkTo('regB', 'CLK');
      for (let i = 1; i <= 4; i++) {
        b.pinToPin('regA', `${i}Q`, 'regB', `${i}D`, '#7C5CFF');
        b.toLed('regA', `${i}Q`, i - 1);
        b.toLed('regB', `${i}Q`, i + 3, '#7C5CFF');
      }
      return b.build(
        'arch-reg-transfer',
        'CPU Demo 7: Register-to-Register Transfer',
        'S0..S3->RegA (/IE_A=S4, /OE_A=S5)->L0..L3 & RegB (/IE_B=S6, /OE_B=S7)->L4..L7.',
        { 0: '1', 1: '0', 2: '1', 3: '1', 4: '0', 5: '0', 6: '0', 7: '0' }
      );
    },
  },

  {
    id: 'arch-ram-cycle',
    title: '8. Complete RAM Read / Write Cycle',
    category: 'CPU Architecture Demos',
    difficulty: 'Intermediate',
    isCpuDemo: true,
    ics: ['74173', '74189', '7404', '74245'],
    objective: 'Drive a 74LS189 SRAM from a MAR (74LS173) and bidirectional data transceiver (74LS245) to demonstrate real Read/Write bus timing.',
    explanation: 'A full memory cycle coordinates Address Latching (MAR), Bus Direction (74LS245 DIR), Write Strobe (/WE), and Output Readback without ever allowing two drivers onto the RAM data lines simultaneously.',
    workingPrinciple: 'S0..S3 hold address (or data); 74LS173 MAR latches address on CLK↑, 74LS245 gates write data during /WE=0, and 74LS04 drives true readback onto L0..L3 when /WE=1.',
    pinRolesSummary: [
      'U1 74LS173 (Core): MAR driving 74LS189 A0..A3',
      'U2 74LS245 (BB2): Write Data bus driver (gated by /G=S4, DIR=1)',
      'U3 74LS189 + U4 74LS04 (BB2/BB3): 16×4 RAM + true readback to L0..L3',
    ],
    wiringGuidance: [
      'To Write: set S4=0 (/G=0, /WE=0) to write S5..S8 into Mem[MAR].',
      'To Read: set S4=1 (/G=1, /WE=1) and observe stored word on L0..L3.',
    ],
    controlSignals: [
      { name: 'WR_EN (S4)', active: '0=Write / 1=Read', role: 'Coordinates 74245 & 74189 /WE' },
    ],
    interactiveControls: [
      { key: 'addr', label: 'Addr++', type: 'pulse' },
      { key: 'weN', label: 'Cycle Mode (0=Write,1=Read)', type: 'toggle' },
    ],
    initialSimState: { addr: 0, weN: 1, val: 0b1001 },
    evaluateInteractive: (s, pulsed) => {
      const addr = pulsed === 'addr' ? ((s.addr ?? 0) + 1) & 15 : (s.addr ?? 0);
      return {
        outputs: [
          { label: 'MAR Addr', value: String(addr), active: true },
          { label: 'Bus Phase', value: s.weN === 0 ? 'WRITE: 74245→RAM' : 'READ: RAM→7404→LEDs', active: true },
        ],
        internalSummary: 'Non-contending Read/Write bus cycle',
        nextState: { ...s, addr },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('arch-ram', [
        { id: 'mar', kind: 'IC', icId: '74173', label: 'U1: 74LS173 MAR', col: 14, row: 'E' },
        { id: 'xvr', kind: 'IC', icId: '74245', label: 'U2: 74LS245 Data Drv', boardId: 'bb2', col: 10, row: 'E' },
        { id: 'ram', kind: 'IC', icId: '74189', label: 'U3: 74LS189 RAM', boardId: 'bb2', col: 36, row: 'E' },
        { id: 'inv', kind: 'IC', icId: '7404', label: 'U4: 74LS04 Inv', boardId: 'bb3', col: 16, row: 'E' },
      ]);
      b.powerAll();
      b.tieLow('mar', ['/IE1', '/IE2', '/OE1', '/OE2', 'CLR']);
      b.swTo(0, 'mar', '1D', '#7C5CFF');
      b.swTo(1, 'mar', '2D', '#7C5CFF');
      b.swTo(2, 'mar', '3D', '#7C5CFF');
      b.swTo(3, 'mar', '4D', '#7C5CFF');
      b.clkTo('mar', 'CLK');
      b.pinToPin('mar', '1Q', 'ram', 'A0', '#7C5CFF');
      b.pinToPin('mar', '2Q', 'ram', 'A1', '#7C5CFF');
      b.pinToPin('mar', '3Q', 'ram', 'A2', '#7C5CFF');
      b.pinToPin('mar', '4Q', 'ram', 'A3', '#7C5CFF');
      // 74245 feeds RAM D1..D4 (A->B when /G=0), S4 drives both 74245 /G and RAM /WE
      b.tieHigh('xvr', ['DIR']);
      b.tieLow('xvr', ['A5', 'A6', 'A7', 'A8']);
      b.swTo(4, 'ram', '/WE', '#F59E0B');
      b.pinToPin('ram', '/WE', 'xvr', '/G', '#F59E0B');
      b.tieLow('ram', ['/CS']);
      b.swTo(5, 'xvr', 'A1', '#00D9FF');
      b.swTo(6, 'xvr', 'A2', '#00D9FF');
      b.swTo(7, 'xvr', 'A3', '#00D9FF');
      b.swTo(8, 'xvr', 'A4', '#00D9FF');
      b.pinToPin('xvr', 'B1', 'ram', 'D1', '#00D9FF');
      b.pinToPin('xvr', 'B2', 'ram', 'D2', '#00D9FF');
      b.pinToPin('xvr', 'B3', 'ram', 'D3', '#00D9FF');
      b.pinToPin('xvr', 'B4', 'ram', 'D4', '#00D9FF');
      b.pinToPin('ram', '/O1', 'inv', '1A', '#00E5A0');
      b.pinToPin('ram', '/O2', 'inv', '2A', '#00E5A0');
      b.pinToPin('ram', '/O3', 'inv', '3A', '#00E5A0');
      b.pinToPin('ram', '/O4', 'inv', '4A', '#00E5A0');
      b.toLed('inv', '1Y', 0);
      b.toLed('inv', '2Y', 1);
      b.toLed('inv', '3Y', 2);
      b.toLed('inv', '4Y', 3);
      return b.build(
        'arch-ram-cycle',
        'CPU Demo 8: RAM Read/Write Cycle',
        'S0..S3=Addr->MAR (CLK↑), S4=/WE & 74245 /G (0=Write S5..S8, 1=Read->L0..L3).',
        { 0: '0', 1: '0', 2: '0', 3: '0', 4: '1', 5: '1', 6: '0', 7: '1', 8: '0' }
      );
    },
  },

  {
    id: 'arch-cpu-datapath',
    title: '9. Basic CPU Datapath (PC → MAR → RAM → ALU → Acc)',
    category: 'CPU Architecture Demos',
    difficulty: 'Advanced',
    isCpuDemo: true,
    ics: ['74161', '74173', '74189', '7404', '7483'],
    objective: 'Chain a complete Fetch-Execute datapath spanning Core, Breadboard 2, and Breadboard 3.',
    explanation: 'This multi-board architecture combines the Program Counter (74LS161), Memory Address Register (74LS173), Program RAM (74LS189 + 74LS04), and ALU+Accumulator (74LS83 + 74LS173) into one live fetch-and-accumulate pipeline.',
    workingPrinciple: 'PC steps through addresses 0..15, MAR latches PC, RAM outputs operand byte, and the Accumulator adds the fetched RAM operand onto L0..L3 (with PC shown on L4..L7)!',
    pinRolesSummary: [
      'Core: U1 74LS161 (PC) → U2 74LS173 (MAR) & L4..L7',
      'BB2: U3 74LS189 (RAM) → U4 74LS04 (True Data)',
      'BB3: U5 74LS83 (ALU) ↔ U6 74LS173 (Accumulator) → L0..L3',
    ],
    wiringGuidance: [
      'Toggle S0 (/CLR=1) and S1 (/WE=1) for Fetch+Execute mode.',
      'Pulse CLK_OUT to step PC → MAR → RAM → Acc.',
    ],
    controlSignals: [
      { name: 'CLK↑', active: 'System Clock', role: 'Advances PC, latches MAR & Accumulator' },
      { name: '/WE (S1)', active: '0=Program RAM / 1=Run', role: 'Write S2..S5 into RAM[MAR] or Read' },
    ],
    interactiveControls: [
      { key: 'clrN', label: 'RESET (/CLR=0)', type: 'toggle' },
      { key: 'step', label: 'Fetch & Execute (CLK↑)', type: 'pulse' },
    ],
    initialSimState: { clrN: 1, pc: 0, acc: 0 },
    evaluateInteractive: (s, pulsed) => {
      let pc = s.pc ?? 0;
      let acc = s.acc ?? 0;
      if (s.clrN === 0) {
        pc = 0;
        acc = 0;
      } else if (pulsed === 'step') {
        const fetched = (pc & 3) + 1;
        acc = (acc + fetched) & 15;
        pc = (pc + 1) & 15;
      }
      return {
        outputs: [
          { label: 'PC', value: fmtBin4(pc), active: true },
          { label: 'Accumulator', value: `${acc} (${fmtBin4(acc)})`, active: acc > 0 },
        ],
        internalSummary: '4-stage datapath: PC → MAR → RAM → ALU/Acc',
        nextState: { ...s, pc, acc },
      };
    },
    buildPreset: () => {
      const b = new PresetWiringBuilder('arch-dp', [
        { id: 'pc', kind: 'IC', icId: '74161', label: 'U1: 74LS161 PC', col: 10, row: 'E' },
        { id: 'mar', kind: 'IC', icId: '74173', label: 'U2: 74LS173 MAR', col: 30, row: 'E' },
        { id: 'ram', kind: 'IC', icId: '74189', label: 'U3: 74LS189 RAM', boardId: 'bb2', col: 10, row: 'E' },
        { id: 'inv', kind: 'IC', icId: '7404', label: 'U4: 74LS04 Inv', boardId: 'bb2', col: 30, row: 'E' },
        { id: 'alu', kind: 'IC', icId: '7483', label: 'U5: 74LS83 ALU', boardId: 'bb3', col: 10, row: 'E' },
        { id: 'acc', kind: 'IC', icId: '74173', label: 'U6: 74LS173 Acc', boardId: 'bb3', col: 30, row: 'E' },
      ]);
      b.powerAll();
      b.swTo(0, 'pc', '/CLR', '#EF4444');
      b.tieHigh('pc', ['/LOAD', 'ENP', 'ENT']);
      b.tieLow('pc', ['A', 'B', 'C', 'D']);
      b.clkTo('pc', 'CLK');
      b.tieLow('mar', ['/IE1', '/IE2', '/OE1', '/OE2', 'CLR']);
      b.clkTo('mar', 'CLK');
      b.pinToPin('pc', 'QA', 'mar', '1D', '#7C5CFF');
      b.pinToPin('pc', 'QB', 'mar', '2D', '#7C5CFF');
      b.pinToPin('pc', 'QC', 'mar', '3D', '#7C5CFF');
      b.pinToPin('pc', 'QD', 'mar', '4D', '#7C5CFF');
      b.toLed('pc', 'QA', 4, '#7C5CFF');
      b.toLed('pc', 'QB', 5, '#7C5CFF');
      b.toLed('pc', 'QC', 6, '#7C5CFF');
      b.toLed('pc', 'QD', 7, '#7C5CFF');
      b.pinToPin('mar', '1Q', 'ram', 'A0', '#7C5CFF');
      b.pinToPin('mar', '2Q', 'ram', 'A1', '#7C5CFF');
      b.pinToPin('mar', '3Q', 'ram', 'A2', '#7C5CFF');
      b.pinToPin('mar', '4Q', 'ram', 'A3', '#7C5CFF');
      b.tieLow('ram', ['/CS']);
      b.swTo(1, 'ram', '/WE', '#F59E0B');
      b.swTo(2, 'ram', 'D1', '#00D9FF');
      b.swTo(3, 'ram', 'D2', '#00D9FF');
      b.swTo(4, 'ram', 'D3', '#00D9FF');
      b.swTo(5, 'ram', 'D4', '#00D9FF');
      b.pinToPin('ram', '/O1', 'inv', '1A', '#00E5A0');
      b.pinToPin('ram', '/O2', 'inv', '2A', '#00E5A0');
      b.pinToPin('ram', '/O3', 'inv', '3A', '#00E5A0');
      b.pinToPin('ram', '/O4', 'inv', '4A', '#00E5A0');
      b.pinToPin('inv', '1Y', 'alu', 'B1', '#00E5A0');
      b.pinToPin('inv', '2Y', 'alu', 'B2', '#00E5A0');
      b.pinToPin('inv', '3Y', 'alu', 'B3', '#00E5A0');
      b.pinToPin('inv', '4Y', 'alu', 'B4', '#00E5A0');
      b.tieLow('alu', ['C0']);
      b.tieLow('acc', ['/IE1', '/IE2', '/OE1', '/OE2', 'CLR']);
      b.clkTo('acc', 'CLK');
      b.pinToPin('alu', 'S1', 'acc', '1D', '#00E5A0');
      b.pinToPin('alu', 'S2', 'acc', '2D', '#00E5A0');
      b.pinToPin('alu', 'S3', 'acc', '3D', '#00E5A0');
      b.pinToPin('alu', 'S4', 'acc', '4D', '#00E5A0');
      b.pinToPin('acc', '1Q', 'alu', 'A1', '#00D9FF');
      b.pinToPin('acc', '2Q', 'alu', 'A2', '#00D9FF');
      b.pinToPin('acc', '3Q', 'alu', 'A3', '#00D9FF');
      b.pinToPin('acc', '4Q', 'alu', 'A4', '#00D9FF');
      b.toLed('acc', '1Q', 0);
      b.toLed('acc', '2Q', 1);
      b.toLed('acc', '3Q', 2);
      b.toLed('acc', '4Q', 3);
      return b.build(
        'arch-cpu-datapath',
        'CPU Demo 9: Basic CPU Datapath',
        'PC (74161) -> MAR (74173) -> RAM (74189) -> ALU (7483) + Acc (74173). L0..L3=Acc, L4..L7=PC.',
        { 0: '1', 1: '1', 2: '1', 3: '0', 4: '0', 5: '0' }
      );
    },
  },

  {
    id: 'arch-mini-computer',
    title: '10. Mini 8-Bit Computer (NE555 + PC + EEPROM + IR + Control + ALU)',
    category: 'CPU Architecture Demos',
    difficulty: 'Advanced',
    isCpuDemo: true,
    ics: ['ne555', '74161', '28c16', '74273', '74138', '7483', '74173'],
    objective: 'Integrate Clock Generation, Program Counter, Non-Volatile Program EEPROM, Instruction Register, Opcode Decoder, and ALU+Accumulator across all 3 boards.',
    explanation: 'The flagship Computer Architecture Kit demonstration! A 28C16 EEPROM stores an executable 8-bit program ([Opcode:Operand] words). The NE555 clock steps the 74LS161 Program Counter, fetching instructions into the 74LS273 IR where the 74LS138 decodes opcodes while the 74LS83 + 74LS173 execute arithmetic operands!',
    workingPrinciple: 'NE555 (Core) pulses CLK → 74LS161 PC → 28C16 ROM (BB2, pre-loaded with ADD/SUB/OUT sequence) → 74LS273 IR (BB2) → 74LS138 Decoder & 74LS83/74LS173 Acc (BB3) → L0..L3 (Acc) & L4..L7 (PC / Opcode).',
    pinRolesSummary: [
      'Core: NE555 Astable System Clock + 74LS161 4-bit Program Counter',
      'BB2: 28C16 2K×8 Program ROM + 74LS273 8-bit Instruction Register',
      'BB3: 74LS138 Opcode Control Decoder + 74LS83 ALU + 74LS173 Accumulator',
    ],
    wiringGuidance: [
      'Flip S0=1 (Run) to start the NE555 astable clock, or set S0=0 to halt the computer.',
      'Observe L0..L3 Accumulator and L4..L7 Program Counter / Decoded Control live across Core, BB2, and BB3!',
    ],
    controlSignals: [
      { name: 'RUN / HLT (S0)', active: '1=Run / 0=Halt', role: 'Gates NE555 system clock' },
      { name: '28C16 ROM', active: 'Non-Volatile', role: 'Holds pre-programmed machine code' },
    ],
    interactiveControls: [
      { key: 'run', label: 'CLK RUN (S0)', type: 'toggle' },
      { key: 'step', label: 'Execute 1 Instruction', type: 'pulse' },
    ],
    initialSimState: { run: 1, pc: 0, acc: 0 },
    evaluateInteractive: (s, pulsed) => {
      const prog = [
        { op: 'ADD 2', val: 2 },
        { op: 'ADD 3', val: 3 },
        { op: 'ADD 4', val: 4 },
        { op: 'OUT 1', val: 1 },
      ];
      let pc = s.pc ?? 0;
      let acc = s.acc ?? 0;
      const instr = prog[pc % prog.length];
      if (pulsed === 'step' && s.run === 1) {
        acc = (acc + instr.val) & 15;
        pc = (pc + 1) & 3;
      }
      return {
        outputs: [
          { label: 'PC', value: String(pc), active: true },
          { label: 'ROM Instr', value: instr.op, active: true },
          { label: 'Accumulator', value: `${acc} (${fmtBin4(acc)})`, active: acc > 0 },
        ],
        internalSummary: `NE555 → PC → 28C16 → IR → 74138 + ALU/Acc`,
        nextState: { ...s, pc, acc },
      };
    },
    buildPreset: () => {
      // Pre-seeded 8-bit machine instructions [upper nibble = opcode (0..3), lower nibble = operand]
      // byte = (opcode << 4) | operand
      const machineProgram = [
        0x12, // PC=0: Opcode 1 (ADD), Operand 2
        0x13, // PC=1: Opcode 1 (ADD), Operand 3
        0x24, // PC=2: Opcode 2 (ADD), Operand 4
        0x31, // PC=3: Opcode 3 (OUT), Operand 1
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      ];
      const romSeed: Record<string, string> = {};
      machineProgram.forEach((byte, addr) => {
        romSeed[`m${addr}`] = Array.from({ length: 8 }, (_, b) => (((byte >> b) & 1) === 1 ? '1' : '0')).join('');
      });

      const b = new PresetWiringBuilder('arch-mini8', [
        { id: 'clk555', kind: 'IC', icId: 'ne555', label: 'U1: NE555 Clock', col: 8, row: 'E' },
        { id: 'pc', kind: 'IC', icId: '74161', label: 'U2: 74LS161 PC', col: 22, row: 'E' },
        { id: 'rom', kind: 'IC', icId: '28c16', label: 'U3: 28C16 ROM', boardId: 'bb2', col: 6, row: 'E', internalState: romSeed },
        { id: 'ir', kind: 'IC', icId: '74273', label: 'U4: 74LS273 IR', boardId: 'bb2', col: 28, row: 'E' },
        { id: 'dec', kind: 'IC', icId: '74138', label: 'U5: 74LS138 Ctrl', boardId: 'bb3', col: 6, row: 'E' },
        { id: 'alu', kind: 'IC', icId: '7483', label: 'U6: 74LS83 ALU', boardId: 'bb3', col: 20, row: 'E' },
        { id: 'acc', kind: 'IC', icId: '74173', label: 'U7: 74LS173 Acc', boardId: 'bb3', col: 36, row: 'E' },
      ]);
      b.powerAll();
      // NE555 astable system clock
      b.swTo(0, 'clk555', '/RST', '#EF4444');
      b.pinToPin('clk555', 'TRIG', 'clk555', 'THR', '#7C5CFF');
      b.pinToPin('clk555', 'OUT', 'pc', 'CLK', '#3B82F6');
      b.pinToPin('clk555', 'OUT', 'ir', 'CLK', '#3B82F6');
      b.pinToPin('clk555', 'OUT', 'acc', 'CLK', '#3B82F6');
      b.toLed('clk555', 'OUT', 7, '#F59E0B');
      // Program Counter
      b.swTo(1, 'pc', '/CLR', '#EF4444');
      b.tieHigh('pc', ['/LOAD', 'ENP', 'ENT']);
      b.tieLow('pc', ['A', 'B', 'C', 'D']);
      // 28C16 ROM (non-volatile program store)
      b.tieLow('rom', ['/CE', '/OE', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10']);
      b.tieHigh('rom', ['/WE']);
      b.pinToPin('pc', 'QA', 'rom', 'A0', '#7C5CFF');
      b.pinToPin('pc', 'QB', 'rom', 'A1', '#7C5CFF');
      b.pinToPin('pc', 'QC', 'rom', 'A2', '#7C5CFF');
      b.pinToPin('pc', 'QD', 'rom', 'A3', '#7C5CFF');
      // ROM -> Instruction Register (74LS273)
      b.pinToPin('pc', '/CLR', 'ir', '/CLR', '#EF4444', 'CLR->IR');
      for (let i = 0; i < 8; i++) {
        b.pinToPin('rom', `I/O${i}`, 'ir', `${i + 1}D`, '#00D9FF');
      }
      // Control Decoder (74LS138) decodes IR Opcode bits 5Q..7Q
      b.tieHigh('dec', ['G1']);
      b.tieLow('dec', ['/G2A', '/G2B']);
      b.pinToPin('ir', '5Q', 'dec', 'A', '#F59E0B');
      b.pinToPin('ir', '6Q', 'dec', 'B', '#F59E0B');
      b.pinToPin('ir', '7Q', 'dec', 'C', '#F59E0B');
      b.toLed('dec', '/Y0', 4, '#7C5CFF');
      b.toLed('dec', '/Y1', 5, '#7C5CFF');
      b.toLed('dec', '/Y2', 6, '#7C5CFF');
      // ALU (74LS83) + Accumulator (74LS173)
      b.tieLow('alu', ['C0']);
      b.pinToPin('ir', '1Q', 'alu', 'B1', '#00D9FF');
      b.pinToPin('ir', '2Q', 'alu', 'B2', '#00D9FF');
      b.pinToPin('ir', '3Q', 'alu', 'B3', '#00D9FF');
      b.pinToPin('ir', '4Q', 'alu', 'B4', '#00D9FF');
      b.tieLow('acc', ['/IE1', '/IE2', '/OE1', '/OE2', 'CLR']);
      b.pinToPin('alu', 'S1', 'acc', '1D', '#00E5A0');
      b.pinToPin('alu', 'S2', 'acc', '2D', '#00E5A0');
      b.pinToPin('alu', 'S3', 'acc', '3D', '#00E5A0');
      b.pinToPin('alu', 'S4', 'acc', '4D', '#00E5A0');
      b.pinToPin('acc', '1Q', 'alu', 'A1', '#00E5A0');
      b.pinToPin('acc', '2Q', 'alu', 'A2', '#00E5A0');
      b.pinToPin('acc', '3Q', 'alu', 'A3', '#00E5A0');
      b.pinToPin('acc', '4Q', 'alu', 'A4', '#00E5A0');
      b.toLed('acc', '1Q', 0);
      b.toLed('acc', '2Q', 1);
      b.toLed('acc', '3Q', 2);
      b.toLed('acc', '4Q', 3);
      return b.build(
        'arch-mini-computer',
        'CPU Demo 10: Mini 8-Bit Computer',
        'NE555 (S0=Run) -> 74LS161 PC -> 28C16 ROM -> 74LS273 IR -> 74LS138 + 74LS83 ALU + 74LS173 Acc.',
        { 0: '1', 1: '1' }
      );
    },
  },
];

export function getComputerArchBreadboardPreset(id: string): BreadboardPreset {
  const found = COMPUTER_ARCH_CIRCUITS.find((c) => c.id === id);
  if (found) return found.buildPreset();
  return COMPUTER_ARCH_CIRCUITS[0].buildPreset();
}
