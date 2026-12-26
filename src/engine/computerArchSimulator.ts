import {
  BreadboardComponent,
  ICDefinition,
  LogicState,
} from '../types/electronics';

export type ComputerArchSimUnitKind =
  | '7495_REG'
  | '74164_REG'
  | '74165_REG'
  | '74173_REG'
  | '74194_REG'
  | '74244_HALF'
  | '74245_TRANSCEIVER'
  | '74273_REG'
  | '74374_REG'
  | '7492_MOD2'
  | '7492_MOD6'
  | '74161_CNT'
  | '74163_CNT'
  | '74190_CNT'
  | '74191_CNT'
  | '74192_CNT'
  | '74193_CNT'
  | 'NE555_TIMER'
  | '74189_RAM'
  | '6116_SRAM'
  | '6264_SRAM'
  | '28C16_EEPROM'
  | '28C64_EEPROM';

export interface CompArchSimUnit {
  unitId: string;
  compId: string;
  compLabel: string;
  icId: string;
  isCmos: boolean;
  kind: ComputerArchSimUnitKind;
  isSequential: boolean;
  inputPins: number[];
  outputPins: number[];
  pinAliases: Record<string, number>;
  pinNames: Record<number, string>;
  pinRoots: Record<number, string>;
  pinNoResRoots: Record<number, string>;
}

export interface CompArchEvalMeta {
  ne555Phase?: '0' | '1';
}

export interface PinPlacementLike {
  pinNumber: number;
  pinName: string;
  direction: string;
}

const COMP_ARCH_KIND_SET = new Set<string>([
  '7495_REG',
  '74164_REG',
  '74165_REG',
  '74173_REG',
  '74194_REG',
  '74244_HALF',
  '74245_TRANSCEIVER',
  '74273_REG',
  '74374_REG',
  '7492_MOD2',
  '7492_MOD6',
  '74161_CNT',
  '74163_CNT',
  '74190_CNT',
  '74191_CNT',
  '74192_CNT',
  '74193_CNT',
  'NE555_TIMER',
  '74189_RAM',
  '6116_SRAM',
  '6264_SRAM',
  '28C16_EEPROM',
  '28C64_EEPROM',
]);

export function isComputerArchSimUnitKind(kind: string): kind is ComputerArchSimUnitKind {
  return COMP_ARCH_KIND_SET.has(kind);
}

export function isNonVolatileUnitKind(kind: string): boolean {
  return kind === '28C16_EEPROM' || kind === '28C64_EEPROM';
}

function normalizeInput(raw: LogicState | undefined, isCmos: boolean): LogicState {
  if (raw === undefined || raw === 'Z') {
    return isCmos ? 'X' : '1';
  }
  return raw;
}

function logicNotBit(a: LogicState): LogicState {
  if (a === '0') return '1';
  if (a === '1') return '0';
  return 'X';
}

function bitAt(val: number, bit: number): LogicState {
  return ((val >> bit) & 1) === 1 ? '1' : '0';
}

function readAddress(
  pins: number[],
  readFn: (pin: number) => LogicState
): number | null {
  let addr = 0;
  for (let i = 0; i < pins.length; i++) {
    const v = readFn(pins[i]);
    if (v !== '0' && v !== '1') return null;
    if (v === '1') addr |= 1 << i;
  }
  return addr;
}

function read4BitWord(
  pinsLsbToMsb: number[],
  readFn: (pin: number) => LogicState
): number | null {
  let val = 0;
  for (let i = 0; i < pinsLsbToMsb.length; i++) {
    const v = readFn(pinsLsbToMsb[i]);
    if (v !== '0' && v !== '1') return null;
    if (v === '1') val |= 1 << i;
  }
  return val;
}

// TI SN74LS92 Mod-6 sequence (QD, QC, QB) -> decimal value (QB=bit0, QC=bit1, QD=bit2):
// Step 0 -> 000 (0), Step 1 -> 001 (1), Step 2 -> 010 (2), Step 3 -> 100 (4), Step 4 -> 101 (5), Step 5 -> 110 (6)
const MOD6_7492_SEQ = [0, 1, 2, 4, 5, 6] as const;

const JEDEC_24_ADDR_PINS = [8, 7, 6, 5, 4, 3, 2, 1, 23, 22, 19]; // A0..A10
const JEDEC_24_IO_PINS = [9, 10, 11, 13, 14, 15, 16, 17]; // I/O0..I/O7

const JEDEC_28_ADDR_PINS = [10, 9, 8, 7, 6, 5, 4, 3, 25, 24, 21, 23, 2]; // A0..A12
const JEDEC_28_IO_PINS = [11, 12, 13, 15, 16, 17, 18, 19]; // I/O0..I/O7

export function buildComputerArchICUnits(
  comp: BreadboardComponent,
  icDef: ICDefinition,
  isCmos: boolean,
  pinNames: Record<number, string>,
  pinRoots: Record<number, string>,
  pinNoResRoots: Record<number, string>
): CompArchSimUnit[] {
  const mkUnit = (
    subKey: string,
    kind: ComputerArchSimUnitKind,
    isSequential: boolean,
    inputPins: number[],
    outputPins: number[],
    pinAliases: Record<string, number> = {}
  ): CompArchSimUnit => ({
    unitId: `${comp.id}:${subKey}`,
    compId: comp.id,
    compLabel: comp.label,
    icId: icDef.id,
    isCmos,
    kind,
    isSequential,
    inputPins,
    outputPins,
    pinAliases,
    pinNames,
    pinRoots,
    pinNoResRoots,
  });

  switch (icDef.id) {
    case '7495':
      return [
        mkUnit('reg', '7495_REG', true, [1, 2, 3, 4, 5, 6, 8, 9], [13, 12, 11, 10]),
      ];

    case '74164':
      return [
        mkUnit('reg', '74164_REG', true, [1, 2, 8, 9], [3, 4, 5, 6, 10, 11, 12, 13]),
      ];

    case '74165':
      return [
        mkUnit('reg', '74165_REG', true, [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15], [9, 7]),
      ];

    case '74173':
      return [
        mkUnit('reg', '74173_REG', true, [1, 2, 7, 9, 10, 11, 12, 13, 14, 15], [3, 4, 5, 6]),
      ];

    case '74194':
      return [
        mkUnit('reg', '74194_REG', true, [1, 2, 3, 4, 5, 6, 7, 9, 10, 11], [15, 14, 13, 12]),
      ];

    case '74244':
      return [
        mkUnit('bank1', '74244_HALF', false, [1, 2, 4, 6, 8], [18, 16, 14, 12], {
          g: 1,
          a1: 2,
          a2: 4,
          a3: 6,
          a4: 8,
          y1: 18,
          y2: 16,
          y3: 14,
          y4: 12,
        }),
        mkUnit('bank2', '74244_HALF', false, [19, 11, 13, 15, 17], [9, 7, 5, 3], {
          g: 19,
          a1: 11,
          a2: 13,
          a3: 15,
          a4: 17,
          y1: 9,
          y2: 7,
          y3: 5,
          y4: 3,
        }),
      ];

    case '74245':
      return [
        mkUnit(
          'bus',
          '74245_TRANSCEIVER',
          false,
          [1, 19, 2, 3, 4, 5, 6, 7, 8, 9, 18, 17, 16, 15, 14, 13, 12, 11],
          [2, 3, 4, 5, 6, 7, 8, 9, 18, 17, 16, 15, 14, 13, 12, 11]
        ),
      ];

    case '74273':
      return [
        mkUnit(
          'reg',
          '74273_REG',
          true,
          [1, 11, 3, 4, 7, 8, 13, 14, 17, 18],
          [2, 5, 6, 9, 12, 15, 16, 19]
        ),
      ];

    case '74374':
      return [
        mkUnit(
          'reg',
          '74374_REG',
          true,
          [1, 11, 3, 4, 7, 8, 13, 14, 17, 18],
          [2, 5, 6, 9, 12, 15, 16, 19]
        ),
      ];

    case '7492':
      return [
        mkUnit('mod2', '7492_MOD2', true, [14, 6, 7], [12]),
        mkUnit('mod6', '7492_MOD6', true, [1, 6, 7], [11, 9, 8]),
      ];

    case '74161':
      return [
        mkUnit('cnt', '74161_CNT', true, [1, 2, 3, 4, 5, 6, 7, 9, 10], [14, 13, 12, 11, 15]),
      ];

    case '74163':
      return [
        mkUnit('cnt', '74163_CNT', true, [1, 2, 3, 4, 5, 6, 7, 9, 10], [14, 13, 12, 11, 15]),
      ];

    case '74190':
      return [
        mkUnit('cnt', '74190_CNT', true, [1, 4, 5, 9, 10, 11, 14, 15], [3, 2, 6, 7, 12, 13]),
      ];

    case '74191':
      return [
        mkUnit('cnt', '74191_CNT', true, [1, 4, 5, 9, 10, 11, 14, 15], [3, 2, 6, 7, 12, 13]),
      ];

    case '74192':
      return [
        mkUnit('cnt', '74192_CNT', true, [1, 4, 5, 9, 10, 11, 14, 15], [3, 2, 6, 7, 12, 13]),
      ];

    case '74193':
      return [
        mkUnit('cnt', '74193_CNT', true, [1, 4, 5, 9, 10, 11, 14, 15], [3, 2, 6, 7, 12, 13]),
      ];

    case 'ne555':
      return [mkUnit('timer', 'NE555_TIMER', true, [2, 4, 6], [3, 7])];

    case '74189':
      return [
        mkUnit('ram', '74189_RAM', true, [1, 15, 14, 13, 2, 3, 4, 6, 10, 12], [5, 7, 9, 11]),
      ];

    case '6116':
      return [
        mkUnit(
          'ram',
          '6116_SRAM',
          true,
          [...JEDEC_24_ADDR_PINS, 18, 20, 21, ...JEDEC_24_IO_PINS],
          JEDEC_24_IO_PINS
        ),
      ];

    case '6264':
      return [
        mkUnit(
          'ram',
          '6264_SRAM',
          true,
          [...JEDEC_28_ADDR_PINS, 20, 26, 22, 27, ...JEDEC_28_IO_PINS],
          JEDEC_28_IO_PINS
        ),
      ];

    case '28c16':
      return [
        mkUnit(
          'rom',
          '28C16_EEPROM',
          true,
          [...JEDEC_24_ADDR_PINS, 18, 20, 21, ...JEDEC_24_IO_PINS],
          JEDEC_24_IO_PINS
        ),
      ];

    case '28c64':
      return [
        mkUnit(
          'rom',
          '28C64_EEPROM',
          true,
          [...JEDEC_28_ADDR_PINS, 20, 22, 27, ...JEDEC_28_IO_PINS],
          JEDEC_28_IO_PINS
        ),
      ];

    default:
      return [];
  }
}

function getBits(prevInternal: Record<string, number | string>, count: number, prefix = 'q'): LogicState[] {
  return Array.from({ length: count }, (_, i) => {
    const v = prevInternal[`${prefix}${i}`];
    if (v === '0' || v === '1' || v === 'X') return v;
    return '0';
  });
}

function setBits(
  nextInternal: Record<string, number | string>,
  bits: LogicState[],
  prefix = 'q'
) {
  bits.forEach((b, i) => {
    nextInternal[`${prefix}${i}`] = b;
  });
}

export function evaluateComputerArchSimUnit(
  unit: CompArchSimUnit,
  currInputs: Record<number, LogicState>,
  prevInputs: Record<number, LogicState>,
  prevInternal: Record<string, number | string>,
  meta: CompArchEvalMeta = {}
): {
  outputs: Record<number, LogicState>;
  nextInternal: Record<string, number | string>;
  asyncRace?: boolean;
} {
  const p = (n: number): LogicState => normalizeInput(currInputs[n], unit.isCmos);
  const prevP = (n: number): LogicState =>
    normalizeInput(prevInputs[n] ?? currInputs[n], unit.isCmos);

  const outputs: Record<number, LogicState> = {};
  const nextInternal: Record<string, number | string> = { ...prevInternal };

  switch (unit.kind) {
    // ---------------- 74LS95 ----------------
    case '7495_REG': {
      const bits = getBits(prevInternal, 4);
      const mode = p(6);
      const clk1 = p(9);
      const prevClk1 = prevP(9);
      const clk2 = p(8);
      const prevClk2 = prevP(8);

      if (mode === '0' && prevClk1 === '1' && clk1 === '0') {
        const ser = p(1);
        bits[3] = bits[2];
        bits[2] = bits[1];
        bits[1] = bits[0];
        bits[0] = ser;
      } else if (mode === '1' && prevClk2 === '1' && clk2 === '0') {
        bits[0] = p(2);
        bits[1] = p(3);
        bits[2] = p(4);
        bits[3] = p(5);
      } else if (mode === 'X') {
        if ((prevClk1 === '1' && clk1 === '0') || (prevClk2 === '1' && clk2 === '0')) {
          bits[0] = 'X';
          bits[1] = 'X';
          bits[2] = 'X';
          bits[3] = 'X';
        }
      }

      setBits(nextInternal, bits);
      outputs[13] = bits[0];
      outputs[12] = bits[1];
      outputs[11] = bits[2];
      outputs[10] = bits[3];
      return { outputs, nextInternal };
    }

    // ---------------- 74LS164 ----------------
    case '74164_REG': {
      let bits = getBits(prevInternal, 8);
      const clr = p(9);
      const clk = p(8);
      const prevClk = prevP(8);
      const outPins = [3, 4, 5, 6, 10, 11, 12, 13];

      if (clr === '0') {
        bits = ['0', '0', '0', '0', '0', '0', '0', '0'];
      } else if (clr === 'X') {
        bits = ['X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'];
      } else if (prevClk === '0' && clk === '1') {
        const a = p(1);
        const b = p(2);
        const serIn: LogicState =
          a === '0' || b === '0' ? '0' : a === '1' && b === '1' ? '1' : 'X';
        for (let i = 7; i >= 1; i--) {
          bits[i] = bits[i - 1];
        }
        bits[0] = serIn;
      }

      setBits(nextInternal, bits);
      outPins.forEach((pin, i) => {
        outputs[pin] = bits[i];
      });
      return { outputs, nextInternal };
    }

    // ---------------- 74LS165 ----------------
    case '74165_REG': {
      let bits = getBits(prevInternal, 8);
      const shLd = p(1);
      const clkInh = p(15);
      const clk = p(2);
      const prevClk = prevP(2);
      const dataPins = [11, 12, 13, 14, 3, 4, 5, 6]; // A..H

      if (shLd === '0') {
        bits = dataPins.map((dp) => p(dp));
      } else if (shLd === 'X') {
        bits = ['X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'];
      } else if (clkInh === '0' && prevClk === '0' && clk === '1') {
        for (let i = 7; i >= 1; i--) {
          bits[i] = bits[i - 1];
        }
        bits[0] = p(10);
      }

      setBits(nextInternal, bits);
      outputs[9] = bits[7];
      outputs[7] = logicNotBit(bits[7]);
      return { outputs, nextInternal };
    }

    // ---------------- 74LS173 ----------------
    case '74173_REG': {
      let bits = getBits(prevInternal, 4);
      const clr = p(15);
      const ie1 = p(9);
      const ie2 = p(10);
      const oe1 = p(1);
      const oe2 = p(2);
      const clk = p(7);
      const prevClk = prevP(7);
      const dPins = [14, 13, 12, 11];
      const qPins = [3, 4, 5, 6];

      if (clr === '1') {
        bits = ['0', '0', '0', '0'];
      } else if (clr === 'X') {
        bits = ['X', 'X', 'X', 'X'];
      } else if (prevClk === '0' && clk === '1') {
        if (ie1 === '0' && ie2 === '0') {
          bits = dPins.map((dp) => p(dp));
        } else if ((ie1 === 'X' && ie2 !== '1') || (ie2 === 'X' && ie1 !== '1')) {
          bits = ['X', 'X', 'X', 'X'];
        }
      }

      setBits(nextInternal, bits);
      const outEnabled = oe1 === '0' && oe2 === '0';
      const outDisabled = oe1 === '1' || oe2 === '1';
      qPins.forEach((qp, i) => {
        if (outDisabled) outputs[qp] = 'Z';
        else if (outEnabled) outputs[qp] = bits[i];
        else outputs[qp] = 'X';
      });
      return { outputs, nextInternal };
    }

    // ---------------- 74LS194 ----------------
    case '74194_REG': {
      let bits = getBits(prevInternal, 4);
      const clr = p(1);
      const s0 = p(9);
      const s1 = p(10);
      const clk = p(11);
      const prevClk = prevP(11);
      const qPins = [15, 14, 13, 12]; // QA..QD

      if (clr === '0') {
        bits = ['0', '0', '0', '0'];
      } else if (clr === 'X') {
        bits = ['X', 'X', 'X', 'X'];
      } else if (prevClk === '0' && clk === '1') {
        if (s1 === '1' && s0 === '1') {
          bits = [p(3), p(4), p(5), p(6)];
        } else if (s1 === '0' && s0 === '1') {
          // Shift Right: SR -> QA -> QB -> QC -> QD
          bits = [p(2), bits[0], bits[1], bits[2]];
        } else if (s1 === '1' && s0 === '0') {
          // Shift Left: QD <- QC <- QB <- QA, SL -> QD
          bits = [bits[1], bits[2], bits[3], p(7)];
        } else if (s1 === '0' && s0 === '0') {
          // Hold
        } else {
          bits = ['X', 'X', 'X', 'X'];
        }
      }

      setBits(nextInternal, bits);
      qPins.forEach((qp, i) => {
        outputs[qp] = bits[i];
      });
      return { outputs, nextInternal };
    }

    // ---------------- 74LS244 ----------------
    case '74244_HALF': {
      const m = unit.pinAliases;
      const g = p(m.g);
      const aPins = [m.a1, m.a2, m.a3, m.a4];
      const yPins = [m.y1, m.y2, m.y3, m.y4];
      yPins.forEach((yp, idx) => {
        if (g === '1') outputs[yp] = 'Z';
        else if (g === '0') outputs[yp] = p(aPins[idx]);
        else outputs[yp] = 'X';
      });
      return { outputs, nextInternal };
    }

    // ---------------- 74LS245 ----------------
    case '74245_TRANSCEIVER': {
      const g = p(19);
      const dir = p(1);
      const aPins = [2, 3, 4, 5, 6, 7, 8, 9];
      const bPins = [18, 17, 16, 15, 14, 13, 12, 11];

      if (g === '1') {
        for (const ap of aPins) outputs[ap] = 'Z';
        for (const bp of bPins) outputs[bp] = 'Z';
        return { outputs, nextInternal };
      }

      if (g !== '0' || (dir !== '0' && dir !== '1')) {
        for (const ap of aPins) outputs[ap] = 'X';
        for (const bp of bPins) outputs[bp] = 'X';
        return { outputs, nextInternal };
      }

      if (dir === '1') {
        // A -> B
        for (let i = 0; i < 8; i++) {
          outputs[aPins[i]] = 'Z';
          outputs[bPins[i]] = p(aPins[i]);
        }
      } else {
        // B -> A
        for (let i = 0; i < 8; i++) {
          outputs[bPins[i]] = 'Z';
          outputs[aPins[i]] = p(bPins[i]);
        }
      }
      return { outputs, nextInternal };
    }

    // ---------------- 74LS273 ----------------
    case '74273_REG': {
      let bits = getBits(prevInternal, 8);
      const clr = p(1);
      const clk = p(11);
      const prevClk = prevP(11);
      const dPins = [3, 4, 7, 8, 13, 14, 17, 18];
      const qPins = [2, 5, 6, 9, 12, 15, 16, 19];

      if (clr === '0') {
        bits = ['0', '0', '0', '0', '0', '0', '0', '0'];
      } else if (clr === 'X') {
        bits = ['X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'];
      } else if (prevClk === '0' && clk === '1') {
        bits = dPins.map((dp) => p(dp));
      }

      setBits(nextInternal, bits);
      qPins.forEach((qp, i) => {
        outputs[qp] = bits[i];
      });
      return { outputs, nextInternal };
    }

    // ---------------- 74LS374 ----------------
    case '74374_REG': {
      let bits = getBits(prevInternal, 8);
      const oe = p(1);
      const clk = p(11);
      const prevClk = prevP(11);
      const dPins = [3, 4, 7, 8, 13, 14, 17, 18];
      const qPins = [2, 5, 6, 9, 12, 15, 16, 19];

      if (prevClk === '0' && clk === '1') {
        bits = dPins.map((dp) => p(dp));
      }

      setBits(nextInternal, bits);
      qPins.forEach((qp, i) => {
        if (oe === '1') outputs[qp] = 'Z';
        else if (oe === '0') outputs[qp] = bits[i];
        else outputs[qp] = 'X';
      });
      return { outputs, nextInternal };
    }

    // ---------------- 74LS92 ----------------
    case '7492_MOD2': {
      let count = Number(prevInternal.count ?? 0);
      const cka = p(14);
      const prevCka = prevP(14);
      const r0 = p(6) === '1' && p(7) === '1';

      if (r0) {
        count = 0;
      } else if (prevCka === '1' && cka === '0') {
        count = (count + 1) % 2;
      }
      nextInternal.count = count;
      outputs[12] = (count & 1) === 1 ? '1' : '0';
      return { outputs, nextInternal };
    }

    case '7492_MOD6': {
      let idx = Number(prevInternal.idx ?? 0);
      const ckb = p(1);
      const prevCkb = prevP(1);
      const r0 = p(6) === '1' && p(7) === '1';

      if (r0) {
        idx = 0;
      } else if (prevCkb === '1' && ckb === '0') {
        idx = (idx + 1) % 6;
      }
      nextInternal.idx = idx;
      const val = MOD6_7492_SEQ[idx] ?? 0;
      outputs[11] = bitAt(val, 0); // QB
      outputs[9] = bitAt(val, 1); // QC
      outputs[8] = bitAt(val, 2); // QD
      return { outputs, nextInternal };
    }

    // ---------------- 74LS161 & 74LS163 ----------------
    case '74161_CNT':
    case '74163_CNT': {
      const isAsyncClear = unit.kind === '74161_CNT';
      let count = Number(prevInternal.count ?? 0);
      const clr = p(1);
      const clk = p(2);
      const prevClk = prevP(2);
      const load = p(9);
      const enp = p(7);
      const ent = p(10);
      const rising = prevClk === '0' && clk === '1';

      if (isAsyncClear && clr === '0') {
        count = 0;
      } else if (isAsyncClear && clr === 'X') {
        nextInternal.invalid = 1;
      } else if (rising) {
        delete nextInternal.invalid;
        if (!isAsyncClear && clr === '0') {
          count = 0;
        } else if (load === '0') {
          const loaded = read4BitWord([3, 4, 5, 6], p);
          if (loaded === null) nextInternal.invalid = 1;
          else count = loaded;
        } else if (load === '1' && enp === '1' && ent === '1') {
          count = (count + 1) & 15;
        } else if (load === 'X' || enp === 'X' || ent === 'X' || (!isAsyncClear && clr === 'X')) {
          nextInternal.invalid = 1;
        }
      }

      nextInternal.count = count;
      if (nextInternal.invalid === 1) {
        outputs[14] = 'X';
        outputs[13] = 'X';
        outputs[12] = 'X';
        outputs[11] = 'X';
        outputs[15] = 'X';
      } else {
        outputs[14] = bitAt(count, 0);
        outputs[13] = bitAt(count, 1);
        outputs[12] = bitAt(count, 2);
        outputs[11] = bitAt(count, 3);
        outputs[15] = ent === '1' && count === 15 ? '1' : ent === 'X' ? 'X' : '0';
      }
      return { outputs, nextInternal };
    }

    // ---------------- 74LS190 & 74LS191 ----------------
    case '74190_CNT':
    case '74191_CNT': {
      const isBcd = unit.kind === '74190_CNT';
      const maxVal = isBcd ? 9 : 15;
      let count = Number(prevInternal.count ?? 0);
      const load = p(11);
      const cten = p(4);
      const du = p(5); // 0 = Up, 1 = Down
      const clk = p(14);
      const prevClk = prevP(14);
      const rising = prevClk === '0' && clk === '1';

      if (load === '0') {
        const loaded = read4BitWord([15, 1, 10, 9], p);
        if (loaded === null) nextInternal.invalid = 1;
        else {
          delete nextInternal.invalid;
          count = loaded;
        }
      } else if (load === 'X') {
        nextInternal.invalid = 1;
      } else if (cten === '0' && rising) {
        delete nextInternal.invalid;
        if (du === '0') {
          count = isBcd ? (count >= 9 ? 0 : count + 1) : (count + 1) & 15;
        } else if (du === '1') {
          count = isBcd ? (count <= 0 || count > 9 ? 9 : count - 1) : (count - 1 + 16) & 15;
        } else {
          nextInternal.invalid = 1;
        }
      }

      nextInternal.count = count;
      if (nextInternal.invalid === 1) {
        outputs[3] = 'X';
        outputs[2] = 'X';
        outputs[6] = 'X';
        outputs[7] = 'X';
        outputs[12] = 'X';
        outputs[13] = 'X';
      } else {
        outputs[3] = bitAt(count, 0);
        outputs[2] = bitAt(count, 1);
        outputs[6] = bitAt(count, 2);
        outputs[7] = bitAt(count, 3);
        const maxMin: LogicState =
          du === '0'
            ? count === maxVal
              ? '1'
              : '0'
            : du === '1'
              ? count === 0
                ? '1'
                : '0'
              : 'X';
        outputs[12] = maxMin;
        outputs[13] =
          maxMin === 'X' || cten === 'X' || clk === 'X'
            ? 'X'
            : maxMin === '1' && cten === '0' && clk === '0'
              ? '0'
              : '1';
      }
      return { outputs, nextInternal };
    }

    // ---------------- 74LS192 & 74LS193 ----------------
    case '74192_CNT':
    case '74193_CNT': {
      const isBcd = unit.kind === '74192_CNT';
      const maxVal = isBcd ? 9 : 15;
      let count = Number(prevInternal.count ?? 0);
      const clr = p(14);
      const load = p(11);
      const up = p(5);
      const prevUp = prevP(5);
      const down = p(4);
      const prevDown = prevP(4);

      if (clr === '1') {
        delete nextInternal.invalid;
        count = 0;
      } else if (clr === 'X') {
        nextInternal.invalid = 1;
      } else if (load === '0') {
        const loaded = read4BitWord([15, 1, 10, 9], p);
        if (loaded === null) nextInternal.invalid = 1;
        else {
          delete nextInternal.invalid;
          count = loaded;
        }
      } else if (load === 'X') {
        nextInternal.invalid = 1;
      } else {
        if (prevUp === '0' && up === '1' && down === '1') {
          delete nextInternal.invalid;
          count = isBcd ? (count >= 9 ? 0 : count + 1) : (count + 1) & 15;
        } else if (prevDown === '0' && down === '1' && up === '1') {
          delete nextInternal.invalid;
          count = isBcd ? (count <= 0 || count > 9 ? 9 : count - 1) : (count - 1 + 16) & 15;
        }
      }

      nextInternal.count = count;
      if (nextInternal.invalid === 1) {
        outputs[3] = 'X';
        outputs[2] = 'X';
        outputs[6] = 'X';
        outputs[7] = 'X';
        outputs[12] = 'X';
        outputs[13] = 'X';
      } else {
        outputs[3] = bitAt(count, 0);
        outputs[2] = bitAt(count, 1);
        outputs[6] = bitAt(count, 2);
        outputs[7] = bitAt(count, 3);
        outputs[12] = up === 'X' ? 'X' : count === maxVal && up === '0' ? '0' : '1';
        outputs[13] = down === 'X' ? 'X' : count === 0 && down === '0' ? '0' : '1';
      }
      return { outputs, nextInternal };
    }

    // ---------------- NE555 ----------------
    case 'NE555_TIMER': {
      // Pin 4 (/RST) floats HIGH if left unconnected; comparator inputs Pin 2 (TRIG) / Pin 6 (THR) hold if unconnected
      const rawRst = currInputs[4];
      const rst: LogicState = rawRst === undefined || rawRst === 'Z' ? '1' : rawRst;
      const rawTrig = currInputs[2];
      const rawThr = currInputs[6];
      const astableBridged =
        unit.pinRoots[2] !== undefined &&
        unit.pinRoots[2] === unit.pinRoots[6] &&
        (rawTrig === undefined || rawTrig === 'Z') &&
        (rawThr === undefined || rawThr === 'Z');

      let q: LogicState =
        prevInternal.q === '0' || prevInternal.q === '1' || prevInternal.q === 'X'
          ? prevInternal.q
          : '0';

      if (rst === '0') {
        q = '0';
      } else if (rst === 'X') {
        q = 'X';
      } else if (astableBridged) {
        q = meta.ne555Phase === '1' ? '1' : '0';
      } else {
        const trig: LogicState = rawTrig === undefined || rawTrig === 'Z' ? '1' : rawTrig;
        const thr: LogicState = rawThr === undefined || rawThr === 'Z' ? '0' : rawThr;
        if (trig === 'X' || thr === 'X') {
          q = 'X';
        } else if (trig === '0') {
          // 555 datasheet: /TR < 1/3 VCC dominates latch Set while active
          q = '1';
        } else if (thr === '1') {
          q = '0';
        }
      }

      nextInternal.q = q;
      outputs[3] = q;
      outputs[7] = q === '1' ? 'Z' : q === '0' ? '0' : 'X';
      return { outputs, nextInternal };
    }

    // ---------------- 74LS189 (16 x 4 RAM, inverted 3-state outputs) ----------------
    case '74189_RAM': {
      const cs = p(2);
      const we = p(3);
      const addr = readAddress([1, 15, 14, 13], p);
      const outPins = [5, 7, 9, 11];
      const dataPins = [4, 6, 10, 12];

      if (cs === '1') {
        outPins.forEach((op) => {
          outputs[op] = 'Z';
        });
        return { outputs, nextInternal };
      }

      if (cs === 'X' || we === 'X' || addr === null) {
        outPins.forEach((op) => {
          outputs[op] = 'X';
        });
        return { outputs, nextInternal };
      }

      const key = `m${addr}`;
      if (we === '0') {
        const wordStr = dataPins.map((dp) => {
          const v = p(dp);
          return v === '0' || v === '1' ? v : 'X';
        }).join('');
        nextInternal[key] = wordStr;
        outPins.forEach((op) => {
          outputs[op] = 'Z';
        });
      } else {
        // Read: inverted outputs (/O1../O4)
        const stored = String(nextInternal[key] ?? '0000').padEnd(4, '0');
        outPins.forEach((op, idx) => {
          const ch = stored[idx] as LogicState;
          outputs[op] = ch === '0' ? '1' : ch === '1' ? '0' : 'X';
        });
      }
      return { outputs, nextInternal };
    }

    // ---------------- 6116 / 6264 / 28C16 / 28C64 Bytewide Memory ----------------
    case '6116_SRAM':
    case '28C16_EEPROM':
    case '6264_SRAM':
    case '28C64_EEPROM': {
      const is28Pin = unit.kind === '6264_SRAM' || unit.kind === '28C64_EEPROM';
      const hasDualCs = unit.kind === '6264_SRAM';
      const addrPins = is28Pin ? JEDEC_28_ADDR_PINS : JEDEC_24_ADDR_PINS;
      const ioPins = is28Pin ? JEDEC_28_IO_PINS : JEDEC_24_IO_PINS;

      const ceLow = is28Pin ? p(20) : p(18);
      const cs2High = hasDualCs ? p(26) : '1';
      const oeLow = is28Pin ? p(22) : p(20);
      const weLow = is28Pin ? p(27) : p(21);

      // Deselected -> Standby (Hi-Z)
      if (ceLow === '1' || cs2High === '0') {
        ioPins.forEach((pin) => {
          outputs[pin] = 'Z';
        });
        return { outputs, nextInternal };
      }

      if (ceLow !== '0' || cs2High !== '1' || weLow === 'X') {
        ioPins.forEach((pin) => {
          outputs[pin] = 'X';
        });
        return { outputs, nextInternal };
      }

      const addr = readAddress(addrPins, p);

      if (weLow === '0') {
        // Write cycle: tri-state bidirectional I/O drivers so external bus sets the byte cleanly
        ioPins.forEach((pin) => {
          outputs[pin] = 'Z';
        });
        if (addr !== null) {
          const byteStr = ioPins
            .map((pin) => {
              const raw = currInputs[pin];
              return raw === '0' || raw === '1' ? raw : 'X';
            })
            .join('');
          nextInternal[`m${addr}`] = byteStr;
        }
        return { outputs, nextInternal };
      }

      // Read cycle (weLow === '1')
      if (oeLow === '1') {
        ioPins.forEach((pin) => {
          outputs[pin] = 'Z';
        });
        return { outputs, nextInternal };
      }

      if (oeLow !== '0' || addr === null) {
        ioPins.forEach((pin) => {
          outputs[pin] = 'X';
        });
        return { outputs, nextInternal };
      }

      const stored = String(nextInternal[`m${addr}`] ?? '00000000').padEnd(8, '0');
      ioPins.forEach((pin, idx) => {
        const ch = stored[idx];
        outputs[pin] = ch === '0' || ch === '1' ? ch : 'X';
      });
      return { outputs, nextInternal };
    }
  }
}

export function findFloatingInputsForCompArchIC(
  ic: ICDefinition,
  placements: PinPlacementLike[],
  rawHoleStates: Record<number, LogicState>
): PinPlacementLike[] | null {
  const wiredNonPower = placements.filter(
    (p) =>
      p.direction !== 'VCC' &&
      p.direction !== 'GND' &&
      p.direction !== 'NC' &&
      rawHoleStates[p.pinNumber] !== 'Z'
  );
  if (wiredNonPower.length === 0) return [];

  // Bank-aware floating detection for dual-bank 74LS244
  if (ic.id === '74244') {
    const groups = [
      [1, 2, 4, 6, 8, 18, 16, 14, 12],
      [19, 11, 13, 15, 17, 9, 7, 5, 3],
    ];
    const floating: PinPlacementLike[] = [];
    const seen = new Set<number>();
    for (const g of groups) {
      if (!g.some((pn) => rawHoleStates[pn] !== 'Z')) continue;
      for (const pn of g) {
        if (seen.has(pn)) continue;
        const pl = placements.find((p) => p.pinNumber === pn);
        if (pl && (pl.direction === 'INPUT' || pl.direction === 'CLOCK') && rawHoleStates[pn] === 'Z') {
          seen.add(pn);
          floating.push(pl);
        }
      }
    }
    return floating;
  }

  // Dual-section 74LS92 (Mod-2 & Mod-6)
  if (ic.id === '7492') {
    const groups = [
      [14, 12, 6, 7],
      [1, 11, 9, 8, 6, 7],
    ];
    const floating: PinPlacementLike[] = [];
    const seen = new Set<number>();
    for (const g of groups) {
      if (!g.some((pn) => rawHoleStates[pn] !== 'Z')) continue;
      for (const pn of g) {
        if (seen.has(pn)) continue;
        const pl = placements.find((p) => p.pinNumber === pn);
        if (pl && (pl.direction === 'INPUT' || pl.direction === 'CLOCK') && rawHoleStates[pn] === 'Z') {
          seen.add(pn);
          floating.push(pl);
        }
      }
    }
    return floating;
  }

  // NE555: in astable RC mode (TRIG/THR bridged or /RST wired), Pin 5 CTRL is optional analog
  if (ic.id === 'ne555') {
    return placements.filter(
      (p) =>
        p.direction === 'INPUT' &&
        p.pinNumber === 4 && // only flag /RST if totally disconnected? Wait: if OUT is wired and /RST is unwired, don't spuriously warn on Pin 2/6 if bridged astable
        false
    );
  }

  return null;
}
