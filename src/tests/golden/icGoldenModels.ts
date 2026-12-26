/**
 * Pure reference (golden) models for every catalog IC, written strictly from
 * component function descriptions. Zero imports from src/engine or src/types.
 */

export type GoldenBit = '0' | '1' | 'X';

export interface GoldenFFState {
  q: GoldenBit;
  prevClk: GoldenBit;
  bothAsyncLow: boolean;
}

export interface GoldenDualFFState {
  ff1: GoldenFFState;
  ff2: GoldenFFState;
}

export interface GoldenDualCounterState {
  mod2Count: number;
  prevCka: GoldenBit;
  modHighCount: number;
  prevCkb: GoldenBit;
}

export interface Golden4017State {
  count: number;
  prevClk: GoldenBit;
}

export type GoldenSeqState =
  | GoldenDualFFState
  | GoldenDualCounterState
  | Golden4017State;

export type GoldenPinValues = Record<number, GoldenBit>;

export interface GoldenCombinationalModel {
  kind: 'combinational';
  icId: string;
  inputPins: number[];
  outputPins: number[];
  eval: (inputs: GoldenPinValues) => GoldenPinValues;
}

export interface GoldenSequentialModel<S = GoldenSeqState> {
  kind: 'sequential';
  icId: string;
  inputPins: number[];
  outputPins: number[];
  initState: () => S;
  step: (
    state: S,
    inputs: GoldenPinValues
  ) => { nextState: S; outputs: GoldenPinValues };
}

export type GoldenICModel =
  | GoldenCombinationalModel
  | GoldenSequentialModel<any>;

const bNot = (a: GoldenBit): GoldenBit => (a === '0' ? '1' : a === '1' ? '0' : 'X');
const bAnd = (a: GoldenBit, b: GoldenBit): GoldenBit =>
  a === '0' || b === '0' ? '0' : a === '1' && b === '1' ? '1' : 'X';
const bOr = (a: GoldenBit, b: GoldenBit): GoldenBit =>
  a === '1' || b === '1' ? '1' : a === '0' && b === '0' ? '0' : 'X';
const bXor = (a: GoldenBit, b: GoldenBit): GoldenBit =>
  a === 'X' || b === 'X' ? 'X' : a !== b ? '1' : '0';
const bNand = (a: GoldenBit, b: GoldenBit): GoldenBit => bNot(bAnd(a, b));
const bNor = (a: GoldenBit, b: GoldenBit): GoldenBit => bNot(bOr(a, b));
const bXnor = (a: GoldenBit, b: GoldenBit): GoldenBit => bNot(bXor(a, b));

function makeQuadModel(
  icId: string,
  groups: [number, number, number][],
  fn: (a: GoldenBit, b: GoldenBit) => GoldenBit
): GoldenCombinationalModel {
  const inputPins = groups.flatMap(([a, b]) => [a, b]);
  const outputPins = groups.map(([, , y]) => y);
  return {
    kind: 'combinational',
    icId,
    inputPins,
    outputPins,
    eval: (inputs) => {
      const out: GoldenPinValues = {};
      for (const [a, b, y] of groups) {
        out[y] = fn(inputs[a] ?? 'X', inputs[b] ?? 'X');
      }
      return out;
    },
  };
}

function makeHexInverterModel(icId: string): GoldenCombinationalModel {
  const pairs: [number, number][] = [
    [1, 2],
    [3, 4],
    [5, 6],
    [9, 8],
    [11, 10],
    [13, 12],
  ];
  return {
    kind: 'combinational',
    icId,
    inputPins: pairs.map(([a]) => a),
    outputPins: pairs.map(([, y]) => y),
    eval: (inputs) => {
      const out: GoldenPinValues = {};
      for (const [a, y] of pairs) {
        out[y] = bNot(inputs[a] ?? 'X');
      }
      return out;
    },
  };
}

const TTL_QUAD_GROUPS: [number, number, number][] = [
  [1, 2, 3],
  [4, 5, 6],
  [9, 10, 8],
  [12, 13, 11],
];

const TTL_7402_GROUPS: [number, number, number][] = [
  [2, 3, 1],
  [5, 6, 4],
  [8, 9, 10],
  [11, 12, 13],
];

// Real SN74LS266 datasheet: G1=(1,2->3), G2=(5,6->4), G3=(8,9->10), G4=(12,13->11)
const TTL_74266_GROUPS: [number, number, number][] = [
  [1, 2, 3],
  [5, 6, 4],
  [8, 9, 10],
  [12, 13, 11],
];

const CMOS_QUAD_GROUPS: [number, number, number][] = [
  [1, 2, 3],
  [5, 6, 4],
  [8, 9, 10],
  [12, 13, 11],
];

function stepDff(
  state: GoldenFFState,
  d: GoldenBit,
  clk: GoldenBit,
  pre: GoldenBit,
  clr: GoldenBit
): { nextState: GoldenFFState; q: GoldenBit; qn: GoldenBit } {
  if (pre === '0' && clr === '0') {
    return {
      nextState: { q: 'X', prevClk: clk, bothAsyncLow: true },
      q: '1',
      qn: '1',
    };
  }
  if (pre === '1' && clr === '1' && state.bothAsyncLow) {
    return {
      nextState: { q: 'X', prevClk: clk, bothAsyncLow: false },
      q: 'X',
      qn: 'X',
    };
  }
  if (pre === '0') {
    return {
      nextState: { q: '1', prevClk: clk, bothAsyncLow: false },
      q: '1',
      qn: '0',
    };
  }
  if (clr === '0') {
    return {
      nextState: { q: '0', prevClk: clk, bothAsyncLow: false },
      q: '0',
      qn: '1',
    };
  }
  if (pre !== '1' || clr !== '1') {
    return {
      nextState: { q: 'X', prevClk: clk, bothAsyncLow: false },
      q: 'X',
      qn: 'X',
    };
  }
  let q = state.q;
  if (state.prevClk === '0' && clk === '1') {
    q = d === '0' || d === '1' ? d : 'X';
  }
  return {
    nextState: { q, prevClk: clk, bothAsyncLow: false },
    q,
    qn: bNot(q),
  };
}

function stepJkNeg(
  state: GoldenFFState,
  j: GoldenBit,
  k: GoldenBit,
  clk: GoldenBit,
  pre: GoldenBit,
  clr: GoldenBit
): { nextState: GoldenFFState; q: GoldenBit; qn: GoldenBit } {
  if (pre === '0' && clr === '0') {
    return {
      nextState: { q: 'X', prevClk: clk, bothAsyncLow: true },
      q: '1',
      qn: '1',
    };
  }
  if (pre === '1' && clr === '1' && state.bothAsyncLow) {
    return {
      nextState: { q: 'X', prevClk: clk, bothAsyncLow: false },
      q: 'X',
      qn: 'X',
    };
  }
  if (pre === '0') {
    return {
      nextState: { q: '1', prevClk: clk, bothAsyncLow: false },
      q: '1',
      qn: '0',
    };
  }
  if (clr === '0') {
    return {
      nextState: { q: '0', prevClk: clk, bothAsyncLow: false },
      q: '0',
      qn: '1',
    };
  }
  if (pre !== '1' || clr !== '1') {
    return {
      nextState: { q: 'X', prevClk: clk, bothAsyncLow: false },
      q: 'X',
      qn: 'X',
    };
  }
  let q = state.q;
  if (state.prevClk === '1' && clk === '0') {
    if (j === '1' && k === '0') q = '1';
    else if (j === '0' && k === '1') q = '0';
    else if (j === '1' && k === '1') q = bNot(q);
    else if (j === '0' && k === '0') {
      // hold
    } else {
      q = 'X';
    }
  }
  return {
    nextState: { q, prevClk: clk, bothAsyncLow: false },
    q,
    qn: bNot(q),
  };
}

const initFF = (): GoldenFFState => ({ q: 'X', prevClk: 'X', bothAsyncLow: false });

export const GOLDEN_MODELS: Record<string, GoldenICModel> = {
  '7400': makeQuadModel('7400', TTL_QUAD_GROUPS, bNand),
  '7402': makeQuadModel('7402', TTL_7402_GROUPS, bNor),
  '7404': makeHexInverterModel('7404'),
  '7408': makeQuadModel('7408', TTL_QUAD_GROUPS, bAnd),
  '7432': makeQuadModel('7432', TTL_QUAD_GROUPS, bOr),
  '7486': makeQuadModel('7486', TTL_QUAD_GROUPS, bXor),
  '74266': makeQuadModel('74266', TTL_74266_GROUPS, bXnor),

  '4011': makeQuadModel('4011', CMOS_QUAD_GROUPS, bNand),
  '4069': makeHexInverterModel('4069'),
  '4070': makeQuadModel('4070', CMOS_QUAD_GROUPS, bXor),
  '4071': makeQuadModel('4071', CMOS_QUAD_GROUPS, bOr),
  '4081': makeQuadModel('4081', CMOS_QUAD_GROUPS, bAnd),

  // 74LS83A: A=[10,8,3,1], B=[11,7,4,16], C0=13 -> S=[9,6,2,15], C4=14
  '7483': {
    kind: 'combinational',
    icId: '7483',
    inputPins: [10, 8, 3, 1, 11, 7, 4, 16, 13],
    outputPins: [9, 6, 2, 15, 14],
    eval: (inputs) => {
      const ins = [10, 8, 3, 1, 11, 7, 4, 16, 13].map((p) => inputs[p] ?? 'X');
      if (ins.includes('X')) {
        return { 9: 'X', 6: 'X', 2: 'X', 15: 'X', 14: 'X' };
      }
      const a =
        (inputs[10] === '1' ? 1 : 0) +
        (inputs[8] === '1' ? 2 : 0) +
        (inputs[3] === '1' ? 4 : 0) +
        (inputs[1] === '1' ? 8 : 0);
      const b =
        (inputs[11] === '1' ? 1 : 0) +
        (inputs[7] === '1' ? 2 : 0) +
        (inputs[4] === '1' ? 4 : 0) +
        (inputs[16] === '1' ? 8 : 0);
      const c0 = inputs[13] === '1' ? 1 : 0;
      const sum = a + b + c0;
      return {
        9: (sum & 1) ? '1' : '0',
        6: (sum & 2) ? '1' : '0',
        2: (sum & 4) ? '1' : '0',
        15: (sum & 8) ? '1' : '0',
        14: (sum & 16) ? '1' : '0',
      };
    },
  },

  // 74LS138: A=1, B=2, C=3, /G2A=4, /G2B=5, G1=6 -> /Y0..7 = [15,14,13,12,11,10,9,7]
  '74138': {
    kind: 'combinational',
    icId: '74138',
    inputPins: [1, 2, 3, 4, 5, 6],
    outputPins: [15, 14, 13, 12, 11, 10, 9, 7],
    eval: (inputs) => {
      const outs = [15, 14, 13, 12, 11, 10, 9, 7];
      const res: GoldenPinValues = {};
      const g1 = inputs[6] ?? 'X';
      const g2a = inputs[4] ?? 'X';
      const g2b = inputs[5] ?? 'X';
      if (g1 === '0' || g2a === '1' || g2b === '1') {
        outs.forEach((p) => (res[p] = '1'));
        return res;
      }
      if (g1 !== '1' || g2a !== '0' || g2b !== '0') {
        outs.forEach((p) => (res[p] = 'X'));
        return res;
      }
      const a = inputs[1] ?? 'X';
      const b = inputs[2] ?? 'X';
      const c = inputs[3] ?? 'X';
      if (a === 'X' || b === 'X' || c === 'X') {
        outs.forEach((p) => (res[p] = 'X'));
        return res;
      }
      const idx = (c === '1' ? 4 : 0) + (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      outs.forEach((p, i) => (res[p] = i === idx ? '0' : '1'));
      return res;
    },
  },

  // 74LS139: Dec1 (1/G=1, 1A=2, 1B=3 -> 4,5,6,7), Dec2 (2/G=15, 2A=14, 2B=13 -> 12,11,10,9)
  '74139': {
    kind: 'combinational',
    icId: '74139',
    inputPins: [1, 2, 3, 15, 14, 13],
    outputPins: [4, 5, 6, 7, 12, 11, 10, 9],
    eval: (inputs) => {
      const res: GoldenPinValues = {};
      const evalHalf = (gPin: number, aPin: number, bPin: number, yPins: number[]) => {
        const g = inputs[gPin] ?? 'X';
        if (g === '1') {
          yPins.forEach((p) => (res[p] = '1'));
          return;
        }
        const a = inputs[aPin] ?? 'X';
        const b = inputs[bPin] ?? 'X';
        if (g !== '0' || a === 'X' || b === 'X') {
          yPins.forEach((p) => (res[p] = 'X'));
          return;
        }
        const idx = (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
        yPins.forEach((p, i) => (res[p] = i === idx ? '0' : '1'));
      };
      evalHalf(1, 2, 3, [4, 5, 6, 7]);
      evalHalf(15, 14, 13, [12, 11, 10, 9]);
      return res;
    },
  },

  // 74LS147: I1..I9 = [10,11,12,1,2,3,4,5,13] -> /A=9, /B=7, /C=6, /D=14
  '74147': {
    kind: 'combinational',
    icId: '74147',
    inputPins: [1, 2, 3, 4, 5, 10, 11, 12, 13],
    outputPins: [9, 7, 6, 14],
    eval: (inputs) => {
      const order: [number, number][] = [
        [9, 13],
        [8, 5],
        [7, 4],
        [6, 3],
        [5, 2],
        [4, 1],
        [3, 12],
        [2, 11],
        [1, 10],
      ];
      for (const [digit, pin] of order) {
        const v = inputs[pin] ?? 'X';
        if (v === 'X') return { 9: 'X', 7: 'X', 6: 'X', 14: 'X' };
        if (v === '0') {
          return {
            9: (digit & 1) ? '0' : '1',
            7: (digit & 2) ? '0' : '1',
            6: (digit & 4) ? '0' : '1',
            14: (digit & 8) ? '0' : '1',
          };
        }
      }
      return { 9: '1', 7: '1', 6: '1', 14: '1' };
    },
  },

  // 74LS148: I0..I7=[10,11,12,13,1,2,3,4], /EI=5 -> /A0=9, /A1=7, /A2=6, /GS=14, /EO=15
  '74148': {
    kind: 'combinational',
    icId: '74148',
    inputPins: [1, 2, 3, 4, 5, 10, 11, 12, 13],
    outputPins: [9, 7, 6, 14, 15],
    eval: (inputs) => {
      const ei = inputs[5] ?? 'X';
      if (ei === '1') return { 9: '1', 7: '1', 6: '1', 14: '1', 15: '1' };
      if (ei !== '0') return { 9: 'X', 7: 'X', 6: 'X', 14: 'X', 15: 'X' };
      const order: [number, number][] = [
        [7, 4],
        [6, 3],
        [5, 2],
        [4, 1],
        [3, 13],
        [2, 12],
        [1, 11],
        [0, 10],
      ];
      for (const [digit, pin] of order) {
        const v = inputs[pin] ?? 'X';
        if (v === 'X') return { 9: 'X', 7: 'X', 6: 'X', 14: 'X', 15: 'X' };
        if (v === '0') {
          return {
            9: (digit & 1) ? '0' : '1',
            7: (digit & 2) ? '0' : '1',
            6: (digit & 4) ? '0' : '1',
            14: '0',
            15: '1',
          };
        }
      }
      return { 9: '1', 7: '1', 6: '1', 14: '1', 15: '0' };
    },
  },

  // 74LS151: D0..D7=[4,3,2,1,15,14,13,12], A=11, B=10, C=9, /G=7 -> Y=5, /Y=6
  '74151': {
    kind: 'combinational',
    icId: '74151',
    inputPins: [1, 2, 3, 4, 7, 9, 10, 11, 12, 13, 14, 15],
    outputPins: [5, 6],
    eval: (inputs) => {
      const g = inputs[7] ?? 'X';
      if (g === '1') return { 5: '0', 6: '1' };
      const a = inputs[11] ?? 'X';
      const b = inputs[10] ?? 'X';
      const c = inputs[9] ?? 'X';
      if (g !== '0' || a === 'X' || b === 'X' || c === 'X') return { 5: 'X', 6: 'X' };
      const idx = (c === '1' ? 4 : 0) + (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      const dataPins = [4, 3, 2, 1, 15, 14, 13, 12];
      const y = inputs[dataPins[idx]] ?? 'X';
      return { 5: y, 6: bNot(y) };
    },
  },

  // 74LS153: Shared A=14, B=2; Mux1 (1/G=1, C0..3=[6,5,4,3] -> 1Y=7), Mux2 (2/G=15, C0..3=[10,11,12,13] -> 2Y=9)
  '74153': {
    kind: 'combinational',
    icId: '74153',
    inputPins: [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15],
    outputPins: [7, 9],
    eval: (inputs) => {
      const a = inputs[14] ?? 'X';
      const b = inputs[2] ?? 'X';
      const evalHalf = (gPin: number, dataPins: number[]): GoldenBit => {
        const g = inputs[gPin] ?? 'X';
        if (g === '1') return '0';
        if (g !== '0' || a === 'X' || b === 'X') return 'X';
        const idx = (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
        return inputs[dataPins[idx]] ?? 'X';
      };
      return {
        7: evalHalf(1, [6, 5, 4, 3]),
        9: evalHalf(15, [10, 11, 12, 13]),
      };
    },
  },

  // 74LS157: SEL=1, /G=15, A=[2,5,11,14], B=[3,6,10,13] -> Y=[4,7,9,12]
  '74157': {
    kind: 'combinational',
    icId: '74157',
    inputPins: [1, 2, 3, 5, 6, 10, 11, 13, 14, 15],
    outputPins: [4, 7, 9, 12],
    eval: (inputs) => {
      const g = inputs[15] ?? 'X';
      const sel = inputs[1] ?? 'X';
      const channels: [number, number, number][] = [
        [2, 3, 4],
        [5, 6, 7],
        [11, 10, 9],
        [14, 13, 12],
      ];
      const out: GoldenPinValues = {};
      for (const [aPin, bPin, yPin] of channels) {
        if (g === '1') out[yPin] = '0';
        else if (g === '0' && sel === '0') out[yPin] = inputs[aPin] ?? 'X';
        else if (g === '0' && sel === '1') out[yPin] = inputs[bPin] ?? 'X';
        else out[yPin] = 'X';
      }
      return out;
    },
  },

  // 74LS73A: FF1 (clk=1, clr=2, k=3, j=14 -> q=12, qn=13), FF2 (clk=5, clr=6, j=7, k=10 -> q=9, qn=8)
  '7473': {
    kind: 'sequential',
    icId: '7473',
    inputPins: [1, 2, 3, 5, 6, 7, 10, 14],
    outputPins: [8, 9, 12, 13],
    initState: (): GoldenDualFFState => ({ ff1: initFF(), ff2: initFF() }),
    step: (state: GoldenDualFFState, inputs) => {
      const s1 = stepJkNeg(
        state.ff1,
        inputs[14] ?? 'X',
        inputs[3] ?? 'X',
        inputs[1] ?? 'X',
        '1',
        inputs[2] ?? 'X'
      );
      const s2 = stepJkNeg(
        state.ff2,
        inputs[7] ?? 'X',
        inputs[10] ?? 'X',
        inputs[5] ?? 'X',
        '1',
        inputs[6] ?? 'X'
      );
      return {
        nextState: { ff1: s1.nextState, ff2: s2.nextState },
        outputs: { 12: s1.q, 13: s1.qn, 9: s2.q, 8: s2.qn },
      };
    },
  },

  // 74LS74: FF1 (clr=1, d=2, clk=3, pre=4 -> q=5, qn=6), FF2 (clr=13, d=12, clk=11, pre=10 -> q=9, qn=8)
  '7474': {
    kind: 'sequential',
    icId: '7474',
    inputPins: [1, 2, 3, 4, 10, 11, 12, 13],
    outputPins: [5, 6, 8, 9],
    initState: (): GoldenDualFFState => ({ ff1: initFF(), ff2: initFF() }),
    step: (state: GoldenDualFFState, inputs) => {
      const s1 = stepDff(
        state.ff1,
        inputs[2] ?? 'X',
        inputs[3] ?? 'X',
        inputs[4] ?? 'X',
        inputs[1] ?? 'X'
      );
      const s2 = stepDff(
        state.ff2,
        inputs[12] ?? 'X',
        inputs[11] ?? 'X',
        inputs[10] ?? 'X',
        inputs[13] ?? 'X'
      );
      return {
        nextState: { ff1: s1.nextState, ff2: s2.nextState },
        outputs: { 5: s1.q, 6: s1.qn, 9: s2.q, 8: s2.qn },
      };
    },
  },

  // 74LS76A: FF1 (clk=1, pre=2, clr=3, j=4, k=16 -> q=15, qn=14), FF2 (clk=6, pre=7, clr=8, j=9, k=12 -> q=11, qn=10)
  '7476': {
    kind: 'sequential',
    icId: '7476',
    inputPins: [1, 2, 3, 4, 6, 7, 8, 9, 12, 16],
    outputPins: [10, 11, 14, 15],
    initState: (): GoldenDualFFState => ({ ff1: initFF(), ff2: initFF() }),
    step: (state: GoldenDualFFState, inputs) => {
      const s1 = stepJkNeg(
        state.ff1,
        inputs[4] ?? 'X',
        inputs[16] ?? 'X',
        inputs[1] ?? 'X',
        inputs[2] ?? 'X',
        inputs[3] ?? 'X'
      );
      const s2 = stepJkNeg(
        state.ff2,
        inputs[9] ?? 'X',
        inputs[12] ?? 'X',
        inputs[6] ?? 'X',
        inputs[7] ?? 'X',
        inputs[8] ?? 'X'
      );
      return {
        nextState: { ff1: s1.nextState, ff2: s2.nextState },
        outputs: { 15: s1.q, 14: s1.qn, 11: s2.q, 10: s2.qn },
      };
    },
  },

  // 74LS112: FF1 (clk=1, k=2, j=3, pre=4, clr=15 -> q=5, qn=6), FF2 (clk=13, k=12, j=11, pre=10, clr=14 -> q=9, qn=7)
  '74112': {
    kind: 'sequential',
    icId: '74112',
    inputPins: [1, 2, 3, 4, 10, 11, 12, 13, 14, 15],
    outputPins: [5, 6, 7, 9],
    initState: (): GoldenDualFFState => ({ ff1: initFF(), ff2: initFF() }),
    step: (state: GoldenDualFFState, inputs) => {
      const s1 = stepJkNeg(
        state.ff1,
        inputs[3] ?? 'X',
        inputs[2] ?? 'X',
        inputs[1] ?? 'X',
        inputs[4] ?? 'X',
        inputs[15] ?? 'X'
      );
      const s2 = stepJkNeg(
        state.ff2,
        inputs[11] ?? 'X',
        inputs[12] ?? 'X',
        inputs[13] ?? 'X',
        inputs[10] ?? 'X',
        inputs[14] ?? 'X'
      );
      return {
        nextState: { ff1: s1.nextState, ff2: s2.nextState },
        outputs: { 5: s1.q, 6: s1.qn, 9: s2.q, 7: s2.qn },
      };
    },
  },

  // 74LS90: CKA=14->QA=12 (mod-2), CKB=1->QB=9,QC=8,QD=11 (mod-5); R0(1)=2,R0(2)=3; R9(1)=6,R9(2)=7
  '7490': {
    kind: 'sequential',
    icId: '7490',
    inputPins: [1, 2, 3, 6, 7, 14],
    outputPins: [8, 9, 11, 12],
    initState: (): GoldenDualCounterState => ({
      mod2Count: 0,
      prevCka: 'X',
      modHighCount: 0,
      prevCkb: 'X',
    }),
    step: (state: GoldenDualCounterState, inputs) => {
      const r0 = inputs[2] === '1' && inputs[3] === '1';
      const r9 = inputs[6] === '1' && inputs[7] === '1';
      const cka = inputs[14] ?? 'X';
      const ckb = inputs[1] ?? 'X';
      let m2 = state.mod2Count;
      let m5 = state.modHighCount;
      if (r9) {
        m2 = 1;
        m5 = 4; // QD=1, QC=0, QB=0 -> decimal 9 when QA=1
      } else if (r0) {
        m2 = 0;
        m5 = 0;
      } else {
        if (state.prevCka === '1' && cka === '0') m2 = (m2 + 1) % 2;
        if (state.prevCkb === '1' && ckb === '0') m5 = (m5 + 1) % 5;
      }
      return {
        nextState: { mod2Count: m2, prevCka: cka, modHighCount: m5, prevCkb: ckb },
        outputs: {
          12: (m2 & 1) ? '1' : '0',
          9: (m5 & 1) ? '1' : '0',
          8: (m5 & 2) ? '1' : '0',
          11: (m5 & 4) ? '1' : '0',
        },
      };
    },
  },

  // 74LS93: CKA=14->QA=12 (mod-2), CKB=1->QB=9,QC=8,QD=11 (mod-8); R0(1)=2,R0(2)=3
  '7493': {
    kind: 'sequential',
    icId: '7493',
    inputPins: [1, 2, 3, 14],
    outputPins: [8, 9, 11, 12],
    initState: (): GoldenDualCounterState => ({
      mod2Count: 0,
      prevCka: 'X',
      modHighCount: 0,
      prevCkb: 'X',
    }),
    step: (state: GoldenDualCounterState, inputs) => {
      const r0 = inputs[2] === '1' && inputs[3] === '1';
      const cka = inputs[14] ?? 'X';
      const ckb = inputs[1] ?? 'X';
      let m2 = state.mod2Count;
      let m8 = state.modHighCount;
      if (r0) {
        m2 = 0;
        m8 = 0;
      } else {
        if (state.prevCka === '1' && cka === '0') m2 = (m2 + 1) % 2;
        if (state.prevCkb === '1' && ckb === '0') m8 = (m8 + 1) % 8;
      }
      return {
        nextState: { mod2Count: m2, prevCka: cka, modHighCount: m8, prevCkb: ckb },
        outputs: {
          12: (m2 & 1) ? '1' : '0',
          9: (m8 & 1) ? '1' : '0',
          8: (m8 & 2) ? '1' : '0',
          11: (m8 & 4) ? '1' : '0',
        },
      };
    },
  },

  // CD4017: MR=15, /CLKEN=13, CLK=14 -> Q0..9=[3,2,4,7,10,1,5,6,9,11], /CO=12
  '4017': {
    kind: 'sequential',
    icId: '4017',
    inputPins: [13, 14, 15],
    outputPins: [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12],
    initState: (): Golden4017State => ({ count: 0, prevClk: 'X' }),
    step: (state: Golden4017State, inputs) => {
      const mr = inputs[15] ?? 'X';
      const clken = inputs[13] ?? 'X';
      const clk = inputs[14] ?? 'X';
      let count = state.count;
      if (mr === '1') {
        count = 0;
      } else if (clken === '0' && state.prevClk === '0' && clk === '1') {
        count = (count + 1) % 10;
      }
      const qPins = [3, 2, 4, 7, 10, 1, 5, 6, 9, 11];
      const outputs: GoldenPinValues = { 12: count < 5 ? '1' : '0' };
      qPins.forEach((p, idx) => {
        outputs[p] = idx === count ? '1' : '0';
      });
      return {
        nextState: { count, prevClk: clk },
        outputs,
      };
    },
  },
};

export function goldenTriStateBuffer(a: GoldenBit | 'Z', en: GoldenBit | 'Z'): GoldenBit | 'Z' {
  if (en === '0') return 'Z';
  if (en === '1') return a === 'Z' ? 'X' : a;
  return 'X';
}
