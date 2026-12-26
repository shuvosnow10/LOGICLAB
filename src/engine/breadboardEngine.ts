import {
  BoardId,
  BreadboardComponent,
  BreadboardRow,
  BreadboardSimMemory,
  BreadboardSimulationResult,
  BreadboardWire,
  HoleId,
  ICDefinition,
  KitType,
  LogicState,
  PanelTerminalId,
  PowerStripPolarity,
  RailId,
  SimulationDiagnostic,
  TrainerPanelState,
} from '../types/electronics';
import { getICById } from './icLibraryData';
import { POWER_STRIP_HOLES, getHoleBoardId } from './sceneModules';
import {
  CompArchEvalMeta,
  CompArchSimUnit,
  ComputerArchSimUnitKind,
  buildComputerArchICUnits,
  evaluateComputerArchSimUnit,
  findFloatingInputsForCompArchIC,
  isComputerArchSimUnitKind,
  isNonVolatileUnitKind,
} from './computerArchSimulator';

export const BREADBOARD_COLS = 63;
export const RAIL_HOLES = 50;
export const TOP_ROWS: BreadboardRow[] = ['E', 'D', 'C', 'B', 'A']; // E closest to gap, A at top
export const BOT_ROWS: BreadboardRow[] = ['F', 'G', 'H', 'I', 'J']; // F closest to gap, J at bottom

export const ALL_PANEL_TERMINALS: PanelTerminalId[] = [
  'P:VCC_POST',
  'P:GND_POST',
  'P:HIGH_SOCK',
  'P:LOW_SOCK',
  'P:CLK_OUT',
  'P:PULSE_A_Q',
  'P:PULSE_A_QB',
  'P:PULSE_B_Q',
  'P:PULSE_B_QB',
  ...Array.from({ length: 16 }, (_, i) => `P:SW_${i}` as PanelTerminalId),
  ...Array.from({ length: 16 }, (_, i) => `P:LED_${i}` as PanelTerminalId),
  'P:SEG_A',
  'P:SEG_B',
  'P:SEG_C',
  'P:SEG_D',
  'P:SEG_DP',
];

const ALL_ROWS: readonly BreadboardRow[] = [...TOP_ROWS, ...BOT_ROWS];
const RAIL_LIST: readonly RailId[] = ['TOP_POS', 'TOP_NEG', 'BOT_POS', 'BOT_NEG'];

interface BoardStripCache {
  pwrVccStrip?: string;
  pwrGndStrip?: string;
  pwrVccHoles?: readonly HoleId[];
  pwrGndHoles?: readonly HoleId[];
  rails: readonly { rail: RailId; stripKey: string; holes: readonly HoleId[] }[];
  cols: readonly {
    col: number;
    topStrip: string;
    botStrip: string;
    topHoles: readonly HoleId[];
    botHoles: readonly HoleId[];
  }[];
}

function buildBoardStripCache(boardId: BoardId): BoardStripCache {
  const prefix = boardId === 'bb2' ? 'BB2:' : boardId === 'bb3' ? 'BB3:' : '';
  const fmtRail = (rail: RailId, idx: number): HoleId =>
    boardId === 'bb2'
      ? `BB2-R:${rail}:${idx}`
      : boardId === 'bb3'
        ? `BB3-R:${rail}:${idx}`
        : `R:${rail}:${idx}`;
  const fmtTerm = (c: number, r: BreadboardRow): HoleId =>
    boardId === 'bb2'
      ? `BB2-T:${c}:${r}`
      : boardId === 'bb3'
        ? `BB3-T:${c}:${r}`
        : `T:${c}:${r}`;

  const rails = RAIL_LIST.map((rail) => ({
    rail,
    stripKey: `${prefix}RAIL:${rail}`,
    holes: Array.from({ length: RAIL_HOLES }, (_, i) => fmtRail(rail, i + 1)),
  }));

  const cols = Array.from({ length: BREADBOARD_COLS }, (_, idx) => {
    const col = idx + 1;
    return {
      col,
      topStrip: `${prefix}STRIP_TOP:${col}`,
      botStrip: `${prefix}STRIP_BOT:${col}`,
      topHoles: TOP_ROWS.map((r) => fmtTerm(col, r)),
      botHoles: BOT_ROWS.map((r) => fmtTerm(col, r)),
    };
  });

  if (boardId === 'core') {
    return { rails, cols };
  }
  return {
    pwrVccStrip: `${prefix}PWR:VCC`,
    pwrGndStrip: `${prefix}PWR:GND`,
    pwrVccHoles: Array.from({ length: POWER_STRIP_HOLES }, (_, i) =>
      boardId === 'bb2' ? (`BB2-PWR:VCC:${i + 1}` as HoleId) : (`BB3-PWR:VCC:${i + 1}` as HoleId)
    ),
    pwrGndHoles: Array.from({ length: POWER_STRIP_HOLES }, (_, i) =>
      boardId === 'bb2' ? (`BB2-PWR:GND:${i + 1}` as HoleId) : (`BB3-PWR:GND:${i + 1}` as HoleId)
    ),
    rails,
    cols,
  };
}

const CORE_BOARD_CACHE = buildBoardStripCache('core');
const BB2_BOARD_CACHE = buildBoardStripCache('bb2');
const BB3_BOARD_CACHE = buildBoardStripCache('bb3');
const PANEL_TERMINAL_STRIPS = ALL_PANEL_TERMINALS.map((term) => ({
  term,
  stripKey: `PANEL:${term}`,
}));

export function createDefaultTrainerState(): TrainerPanelState {
  return {
    switches: Array.from({ length: 16 }, () => '0' as const),
    clockState: '0',
    clockMode: 'RUN',
    clockHz: 1,
    clockRunning: false,
    pulseA: '0',
    pulseB: '0',
  };
}

export function getPanelTerminalLabel(id: PanelTerminalId): string {
  if (id === 'P:VCC_POST') return '+5V Supply Post';
  if (id === 'P:GND_POST') return 'GND Binding Post';
  if (id === 'P:HIGH_SOCK') return 'HIGH (+5V) Socket';
  if (id === 'P:LOW_SOCK') return 'LOW (GND) Socket';
  if (id === 'P:CLK_OUT') return 'Clock Output';
  if (id === 'P:PULSE_A_Q') return 'Pulse A Q';
  if (id === 'P:PULSE_A_QB') return "Pulse A Q'";
  if (id === 'P:PULSE_B_Q') return 'Pulse B Q';
  if (id === 'P:PULSE_B_QB') return "Pulse B Q'";
  if (id === 'P:SEG_A') return '7-Seg BCD A (1)';
  if (id === 'P:SEG_B') return '7-Seg BCD B (2)';
  if (id === 'P:SEG_C') return '7-Seg BCD C (4)';
  if (id === 'P:SEG_D') return '7-Seg BCD D (8)';
  if (id === 'P:SEG_DP') return '7-Seg DP';
  if (id.startsWith('P:SW_')) return `S${id.slice(5)} output`;
  if (id.startsWith('P:LED_')) return `L${id.slice(6)} input`;
  return id;
}

export type ParsedHoleId =
  | { boardId: 'core'; kind: 'PANEL'; terminalId: PanelTerminalId }
  | { boardId: BoardId; kind: 'TERMINAL'; col: number; row: BreadboardRow }
  | { boardId: BoardId; kind: 'RAIL'; railId: RailId; index: number }
  | { boardId: 'bb2' | 'bb3'; kind: 'PWR'; polarity: PowerStripPolarity; index: number };

export function parseHoleId(hole: string): ParsedHoleId | null {
  if (hole.startsWith('P:')) {
    return { boardId: 'core', kind: 'PANEL', terminalId: hole as PanelTerminalId };
  }
  if (hole.startsWith('BB2-PWR:') || hole.startsWith('BB3-PWR:')) {
    const boardId: 'bb2' | 'bb3' = hole.startsWith('BB2-') ? 'bb2' : 'bb3';
    const [, polarity, idxStr] = hole.split(':');
    return {
      boardId,
      kind: 'PWR',
      polarity: polarity === 'GND' ? 'GND' : 'VCC',
      index: Number(idxStr),
    };
  }
  if (hole.startsWith('BB2-R:') || hole.startsWith('BB3-R:') || hole.startsWith('R:')) {
    const boardId: BoardId = hole.startsWith('BB2-')
      ? 'bb2'
      : hole.startsWith('BB3-')
        ? 'bb3'
        : 'core';
    const [, railId, idxStr] = hole.split(':');
    return { boardId, kind: 'RAIL', railId: railId as RailId, index: Number(idxStr) };
  }
  if (hole.startsWith('BB2-T:') || hole.startsWith('BB3-T:') || hole.startsWith('T:')) {
    const boardId: BoardId = hole.startsWith('BB2-')
      ? 'bb2'
      : hole.startsWith('BB3-')
        ? 'bb3'
        : 'core';
    const [, colStr, row] = hole.split(':');
    return { boardId, kind: 'TERMINAL', col: Number(colStr), row: row as BreadboardRow };
  }
  return null;
}

export function makeTerminalHoleId(
  boardId: BoardId,
  col: number,
  row: BreadboardRow
): HoleId {
  if (boardId === 'bb2') return `BB2-T:${col}:${row}`;
  if (boardId === 'bb3') return `BB3-T:${col}:${row}`;
  return `T:${col}:${row}`;
}

export function makeRailHoleId(
  boardId: BoardId,
  railId: RailId,
  idx: number
): HoleId {
  if (boardId === 'bb2') return `BB2-R:${railId}:${idx}`;
  if (boardId === 'bb3') return `BB3-R:${railId}:${idx}`;
  return `R:${railId}:${idx}`;
}

export function makePowerStripHoleId(
  boardId: 'bb2' | 'bb3',
  polarity: PowerStripPolarity,
  idx: number
): HoleId {
  return boardId === 'bb2'
    ? `BB2-PWR:${polarity}:${idx}`
    : `BB3-PWR:${polarity}:${idx}`;
}

export function formatReadableHoleName(hole: HoleId): string {
  if (hole.startsWith('P:')) {
    return getPanelTerminalLabel(hole as PanelTerminalId);
  }
  const parsed = parseHoleId(hole);
  if (!parsed) return hole;
  const boardPrefix =
    parsed.boardId === 'bb2' ? 'BB2-' : parsed.boardId === 'bb3' ? 'BB3-' : '';
  if (parsed.kind === 'PWR') {
    const label = parsed.polarity === 'VCC' ? '+5V' : 'GND';
    return `${parsed.boardId === 'bb2' ? 'BB2' : 'BB3'} ${label} #${parsed.index}`;
  }
  if (parsed.kind === 'RAIL') {
    const labels: Record<RailId, string> = {
      TOP_POS: 'TOP +5V',
      TOP_NEG: 'TOP GND',
      BOT_POS: 'BOT +5V',
      BOT_NEG: 'BOT GND',
    };
    const bLabel =
      parsed.boardId === 'bb2' ? 'BB2 ' : parsed.boardId === 'bb3' ? 'BB3 ' : '';
    return `${bLabel}${labels[parsed.railId] ?? parsed.railId} #${parsed.index}`;
  }
  if (parsed.kind === 'TERMINAL') {
    return `${boardPrefix}${parsed.row}${parsed.col}`;
  }
  return hole;
}

export function formatComponentDisplayName(comp: BreadboardComponent): string {
  const boardId = comp.boardId ?? 'core';
  if (boardId === 'core') return comp.label;
  return `${boardId.toUpperCase()} ${comp.label}`;
}

/** Map rail hole index 1..50 to visual column alignment */
export function getAllTerminalStripGroups(): string[] {
  const groups: string[] = [];
  for (let c = 1; c <= BREADBOARD_COLS; c++) {
    groups.push(`TOP:${c}`);
    groups.push(`BOT:${c}`);
  }
  return groups;
}

/**
 * Returns the electrical strip key for any breadboard HoleId or Trainer Panel terminal.
 * Holes with the same strip key are internally connected by copper clips.
 * Standard Kit core IDs preserve exact legacy keys for backward compatibility.
 */
export function getHoleStripKey(hole: HoleId): string {
  if (hole.startsWith('P:')) {
    return `PANEL:${hole}`;
  }
  const parsed = parseHoleId(hole);
  if (!parsed) return hole;
  const prefix =
    parsed.boardId === 'bb2' ? 'BB2:' : parsed.boardId === 'bb3' ? 'BB3:' : '';
  if (parsed.kind === 'PWR') {
    return `${prefix}PWR:${parsed.polarity}`;
  }
  if (parsed.kind === 'RAIL') {
    return `${prefix}RAIL:${parsed.railId}`;
  }
  if (parsed.kind === 'TERMINAL') {
    const isTop = ['A', 'B', 'C', 'D', 'E'].includes(parsed.row);
    return isTop
      ? `${prefix}STRIP_TOP:${parsed.col}`
      : `${prefix}STRIP_BOT:${parsed.col}`;
  }
  return hole;
}

export interface ComponentPinPlacement {
  pinNumber: number;
  pinName: string;
  holeId: HoleId;
  direction: 'INPUT' | 'OUTPUT' | 'BIDIR' | 'ANALOG' | 'VCC' | 'GND' | 'CLOCK' | 'NC' | 'PASSIVE';
}

/**
 * Compute exact physical breadboard holes occupied by a component's pins.
 */
export function getComponentPinPlacements(
  comp: BreadboardComponent
): ComponentPinPlacement[] {
  const boardId: BoardId = comp.boardId ?? 'core';

  if (comp.kind === 'IC') {
    const ic = getICById(comp.icId);
    if (!ic) return [];
    const half = ic.pinCount / 2;
    const startCol = Math.max(1, Math.min(BREADBOARD_COLS - half + 1, comp.col));
    const placements: ComponentPinPlacement[] = [];

    for (const pin of ic.pins) {
      let col: number;
      let row: BreadboardRow;
      if (pin.number <= half) {
        col = startCol + (pin.number - 1);
        row = 'F';
      } else {
        col = startCol + (ic.pinCount - pin.number);
        row = 'E';
      }
      placements.push({
        pinNumber: pin.number,
        pinName: pin.name,
        holeId: makeTerminalHoleId(boardId, col, row),
        direction: pin.direction,
      });
    }
    return placements;
  }

  const makeHole = (c: number, r: BreadboardRow | RailId): HoleId => {
    if (r === 'TOP_POS' || r === 'TOP_NEG' || r === 'BOT_POS' || r === 'BOT_NEG') {
      return makeRailHoleId(boardId, r, Math.max(1, Math.min(RAIL_HOLES, c)));
    }
    return makeTerminalHoleId(boardId, Math.max(1, Math.min(BREADBOARD_COLS, c)), r);
  };

  if (
    comp.kind === 'SWITCH' ||
    comp.kind === 'PUSHBUTTON' ||
    comp.kind === 'CLOCK' ||
    comp.kind === 'VCC_SUPPLY' ||
    comp.kind === 'GND_SUPPLY'
  ) {
    return [
      {
        pinNumber: 1,
        pinName: 'OUT',
        holeId: makeHole(comp.col, comp.row),
        direction: 'OUTPUT',
      },
    ];
  }

  if (comp.kind === 'LOGIC_PROBE') {
    return [
      {
        pinNumber: 1,
        pinName: 'IN',
        holeId: makeHole(comp.col, comp.row),
        direction: 'INPUT',
      },
    ];
  }

  if (
    comp.kind === 'LED_RED' ||
    comp.kind === 'LED_GREEN' ||
    comp.kind === 'LED_BLUE' ||
    comp.kind === 'LED_YELLOW' ||
    comp.kind === 'LED_CYAN'
  ) {
    const c2 = comp.col2 ?? Math.min(BREADBOARD_COLS, comp.col + 1);
    const r2 = comp.row2 ?? comp.row;
    return [
      {
        pinNumber: 1,
        pinName: 'Anode (A +)',
        holeId: makeHole(comp.col, comp.row),
        direction: 'INPUT',
      },
      {
        pinNumber: 2,
        pinName: 'Cathode (K -)',
        holeId: makeHole(c2, r2),
        direction: 'INPUT',
      },
    ];
  }

  if (comp.kind === 'SPST_SWITCH') {
    const c2 = comp.col2 ?? Math.min(BREADBOARD_COLS, comp.col + 2);
    const r2 = comp.row2 ?? comp.row;
    return [
      {
        pinNumber: 1,
        pinName: 'Terminal A',
        holeId: makeHole(comp.col, comp.row),
        direction: 'PASSIVE',
      },
      {
        pinNumber: 2,
        pinName: 'Terminal B',
        holeId: makeHole(c2, r2),
        direction: 'PASSIVE',
      },
    ];
  }

  if (comp.kind === 'SPDT_SWITCH') {
    const startCol = Math.max(1, Math.min(BREADBOARD_COLS - 2, comp.col));
    return [
      {
        pinNumber: 1,
        pinName: 'Throw A (OFF)',
        holeId: makeHole(startCol, comp.row),
        direction: 'PASSIVE',
      },
      {
        pinNumber: 2,
        pinName: 'Common (OUT)',
        holeId: makeHole(startCol + 1, comp.row),
        direction: 'PASSIVE',
      },
      {
        pinNumber: 3,
        pinName: 'Throw B (ON)',
        holeId: makeHole(startCol + 2, comp.row),
        direction: 'PASSIVE',
      },
    ];
  }

  if (comp.kind === 'DIP_SWITCH') {
    const startCol = Math.max(1, Math.min(BREADBOARD_COLS - 7, comp.col));
    const pins: ComponentPinPlacement[] = [];
    for (let i = 0; i < 8; i++) {
      pins.push({
        pinNumber: i + 1,
        pinName: `SW${i + 1} IN`,
        holeId: `T:${startCol + i}:E`,
        direction: 'PASSIVE',
      });
    }
    for (let i = 0; i < 8; i++) {
      pins.push({
        pinNumber: i + 9,
        pinName: `SW${i + 1} OUT`,
        holeId: `T:${startCol + i}:F`,
        direction: 'PASSIVE',
      });
    }
    return pins;
  }

  if (comp.kind === 'RESISTOR_330' || comp.kind === 'CAPACITOR_100N') {
    const c2 = comp.col2 ?? Math.min(BREADBOARD_COLS, comp.col + 2);
    const r2 = comp.row2 ?? comp.row;
    return [
      {
        pinNumber: 1,
        pinName: comp.kind === 'CAPACITOR_100N' ? 'Lead (+)' : 'Lead 1',
        holeId: makeHole(comp.col, comp.row),
        direction: 'PASSIVE',
      },
      {
        pinNumber: 2,
        pinName: comp.kind === 'CAPACITOR_100N' ? 'Lead (-)' : 'Lead 2',
        holeId: makeHole(c2, r2),
        direction: 'PASSIVE',
      },
    ];
  }

  if (comp.kind === 'SEVEN_SEG') {
    const segNames = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'COM'];
    const startCol = Math.max(1, Math.min(BREADBOARD_COLS - 7, comp.col));
    const r = comp.row;
    return segNames.map((name, idx) => ({
      pinNumber: idx + 1,
      pinName: name,
      holeId: makeHole(startCol + idx, r),
      direction: 'INPUT' as const,
    }));
  }

  return [];
}

export interface ICPlacementValidation {
  valid: boolean;
  reason?: string;
  snappedCol: number;
  snappedRow: BreadboardRow;
  boardId: BoardId;
}

/**
 * Validate whether a DIP IC can be seated at `col` on `boardId` without straddling errors,
 * out-of-bounds overhangs, or overlapping existing ICs on that board.
 */
export function validateICPlacement(
  col: number,
  icId: string | undefined,
  components: BreadboardComponent[],
  ignoreCompId?: string,
  targetHole?: HoleId,
  targetBoardId?: BoardId
): ICPlacementValidation {
  const ic = getICById(icId);
  const half = ic ? ic.pinCount / 2 : 7;
  const maxCol = BREADBOARD_COLS - half + 1;
  const boardId: BoardId =
    targetBoardId ?? (targetHole ? getHoleBoardId(targetHole) : 'core');

  if (targetHole !== undefined) {
    const parsed = parseHoleId(targetHole);
    if (!parsed || parsed.kind !== 'TERMINAL') {
      return {
        valid: false,
        reason: 'Place ICs across the center breadboard rows (E–F)',
        snappedCol: Math.max(1, Math.min(maxCol, Math.round(col))),
        snappedRow: 'E',
        boardId,
      };
    }
    if (parsed.row !== 'E' && parsed.row !== 'F') {
      return {
        valid: false,
        reason: 'Click a center breadboard row (E–F) so the IC straddles the center trench.',
        snappedCol: Math.max(1, Math.min(maxCol, Math.round(col))),
        snappedRow: 'E',
        boardId: parsed.boardId,
      };
    }
  }

  if (!Number.isInteger(col) || col < 1 || col > maxCol) {
    return {
      valid: false,
      reason: `IC needs ${half} columns (place between columns 1 and ${maxCol}).`,
      snappedCol: Math.max(1, Math.min(maxCol, Math.round(col))),
      snappedRow: 'E',
      boardId,
    };
  }

  for (const existing of components) {
    if (existing.id === ignoreCompId || existing.kind !== 'IC') continue;
    if ((existing.boardId ?? 'core') !== boardId) continue;
    const exIc = getICById(existing.icId);
    const exHalf = exIc ? exIc.pinCount / 2 : 7;
    const a1 = col;
    const a2 = col + half - 1;
    const b1 = existing.col;
    const b2 = existing.col + exHalf - 1;
    if (a1 <= b2 && a2 >= b1) {
      return {
        valid: false,
        reason: `Cannot place here: overlaps ${formatComponentDisplayName(existing)} (Cols ${b1}–${b2}).`,
        snappedCol: col,
        snappedRow: 'E',
        boardId,
      };
    }
  }

  return { valid: true, snappedCol: col, snappedRow: 'E', boardId };
}

class UnionFind {
  private parent: Map<string, string> = new Map();

  find(x: string): string {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      return x;
    }
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let curr = x;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }

  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }
}

function logicNot(a: LogicState): LogicState {
  if (a === '0') return '1';
  if (a === '1') return '0';
  return 'X';
}

function logicAnd(a: LogicState, b: LogicState): LogicState {
  if (a === '0' || b === '0') return '0';
  if (a === '1' && b === '1') return '1';
  return 'X';
}

function logicOr(a: LogicState, b: LogicState): LogicState {
  if (a === '1' || b === '1') return '1';
  if (a === '0' && b === '0') return '0';
  return 'X';
}

function logicXor(a: LogicState, b: LogicState): LogicState {
  if ((a !== '0' && a !== '1') || (b !== '0' && b !== '1')) return 'X';
  return a !== b ? '1' : '0';
}

type SimUnitKind =
  | 'NAND2'
  | 'NOR2'
  | 'NOT'
  | 'AND2'
  | 'OR2'
  | 'XOR2'
  | 'XNOR2'
  | '7473_FF'
  | '7474_FF'
  | '7476_FF'
  | '74112_FF'
  | '7490_MOD2'
  | '7490_MOD5'
  | '7493_MOD2'
  | '7493_MOD8'
  | '7483'
  | '74138'
  | '74139_HALF'
  | '74147'
  | '74148'
  | '74151'
  | '74153_HALF'
  | '74157'
  | '4017'
  | ComputerArchSimUnitKind;

interface SimUnit {
  unitId: string;
  compId: string;
  compLabel: string;
  icId: string;
  isCmos: boolean;
  kind: SimUnitKind;
  isSequential: boolean;
  inputPins: number[];
  outputPins: number[];
  pinAliases: Record<string, number>;
  pinNames: Record<number, string>;
  pinRoots: Record<number, string>;
  pinNoResRoots: Record<number, string>;
}

function buildICUnits(
  comp: BreadboardComponent,
  icDef: ICDefinition,
  placements: ComponentPinPlacement[],
  uf: UnionFind,
  ufNoRes: UnionFind
): SimUnit[] {
  const isCmos = icDef.family.includes('CMOS');
  const pinRoots: Record<number, string> = {};
  const pinNoResRoots: Record<number, string> = {};
  const pinNames: Record<number, string> = {};

  for (const pl of placements) {
    const key = getHoleStripKey(pl.holeId);
    pinRoots[pl.pinNumber] = uf.find(key);
    pinNoResRoots[pl.pinNumber] = ufNoRes.find(key);
    pinNames[pl.pinNumber] = pl.pinName;
  }

  const mkUnit = (
    subKey: string,
    kind: SimUnitKind,
    isSequential: boolean,
    inputPins: number[],
    outputPins: number[],
    pinAliases: Record<string, number> = {}
  ): SimUnit => ({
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

  const id = icDef.id;

  // Standard 74xx Quad 2-input gates
  if (id === '7400' || id === '7408' || id === '7432' || id === '7486') {
    const kindMap: Record<string, SimUnitKind> = {
      '7400': 'NAND2',
      '7408': 'AND2',
      '7432': 'OR2',
      '7486': 'XOR2',
    };
    const pairs: [number, number, number][] = [
      [1, 2, 3],
      [4, 5, 6],
      [9, 10, 8],
      [12, 13, 11],
    ];
    return pairs.map(([a, b, y], i) =>
      mkUnit(`g${i + 1}`, kindMap[id], false, [a, b], [y], { a, b, y })
    );
  }

  // 74LS266 Quad 2-input XNOR (TI SN74LS266 pinout: 4=2Y, 5=2A, 6=2B, 8=3A, 9=3B, 10=3Y)
  if (id === '74266') {
    const pairs: [number, number, number][] = [
      [1, 2, 3],
      [5, 6, 4],
      [8, 9, 10],
      [12, 13, 11],
    ];
    return pairs.map(([a, b, y], i) =>
      mkUnit(`g${i + 1}`, 'XNOR2', false, [a, b], [y], { a, b, y })
    );
  }

  // 7402 Quad NOR (reversed pins)
  if (id === '7402') {
    const pairs: [number, number, number][] = [
      [2, 3, 1],
      [5, 6, 4],
      [8, 9, 10],
      [11, 12, 13],
    ];
    return pairs.map(([a, b, y], i) =>
      mkUnit(`g${i + 1}`, 'NOR2', false, [a, b], [y], { a, b, y })
    );
  }

  // CMOS Quad 2-input gates (4011, 4070, 4071, 4081)
  if (id === '4011' || id === '4070' || id === '4071' || id === '4081') {
    const kindMap: Record<string, SimUnitKind> = {
      '4011': 'NAND2',
      '4070': 'XOR2',
      '4071': 'OR2',
      '4081': 'AND2',
    };
    const pairs: [number, number, number][] = [
      [1, 2, 3],
      [5, 6, 4],
      [8, 9, 10],
      [12, 13, 11],
    ];
    return pairs.map(([a, b, y], i) =>
      mkUnit(`g${i + 1}`, kindMap[id], false, [a, b], [y], { a, b, y })
    );
  }

  // Hex Inverters (7404, 4069)
  if (id === '7404' || id === '4069') {
    const pairs: [number, number][] = [
      [1, 2],
      [3, 4],
      [5, 6],
      [9, 8],
      [11, 10],
      [13, 12],
    ];
    return pairs.map(([a, y], i) =>
      mkUnit(`inv${i + 1}`, 'NOT', false, [a], [y], { a, y })
    );
  }

  // 74LS74 Dual Positive-Edge D Flip-Flop
  if (id === '7474') {
    return [
      mkUnit('ff1', '7474_FF', true, [1, 2, 3, 4], [5, 6], {
        clr: 1,
        d: 2,
        clk: 3,
        pre: 4,
        q: 5,
        qn: 6,
      }),
      mkUnit('ff2', '7474_FF', true, [13, 12, 11, 10], [9, 8], {
        clr: 13,
        d: 12,
        clk: 11,
        pre: 10,
        q: 9,
        qn: 8,
      }),
    ];
  }

  // 74LS73A Dual Negative-Edge JK Flip-Flop with Clear
  if (id === '7473') {
    return [
      mkUnit('ff1', '7473_FF', true, [1, 2, 3, 14], [12, 13], {
        clk: 1,
        clr: 2,
        k: 3,
        j: 14,
        q: 12,
        qn: 13,
      }),
      mkUnit('ff2', '7473_FF', true, [5, 6, 7, 10], [9, 8], {
        clk: 5,
        clr: 6,
        j: 7,
        k: 10,
        q: 9,
        qn: 8,
      }),
    ];
  }

  // 74LS76 & 74LS112 Dual Negative-Edge JK Flip-Flop
  if (id === '7476' || id === '74112') {
    const defs =
      id === '7476'
        ? [
            { sub: 'ff1', clk: 1, pre: 2, clr: 3, j: 4, k: 16, q: 15, qn: 14 },
            { sub: 'ff2', clk: 6, pre: 7, clr: 8, j: 9, k: 12, q: 11, qn: 10 },
          ]
        : [
            { sub: 'ff1', clk: 1, k: 2, j: 3, pre: 4, q: 5, qn: 6, clr: 15 },
            { sub: 'ff2', clk: 13, k: 12, j: 11, pre: 10, q: 9, qn: 7, clr: 14 },
          ];
    return defs.map(({ sub, ...aliases }) =>
      mkUnit(
        sub,
        id === '7476' ? '7476_FF' : '74112_FF',
        true,
        [aliases.clk, aliases.pre, aliases.clr, aliases.j, aliases.k],
        [aliases.q, aliases.qn],
        aliases
      )
    );
  }

  // 74LS90 BCD Counter split into Mod-2 (CKA -> QA) and Mod-5 (CKB -> QB, QC, QD)
  if (id === '7490') {
    return [
      mkUnit('mod2', '7490_MOD2', true, [14, 2, 3, 6, 7], [12]),
      mkUnit('mod5', '7490_MOD5', true, [1, 2, 3, 6, 7], [9, 8, 11]),
    ];
  }

  // 74LS93 4-Bit Binary Counter split into Mod-2 (CKA -> QA) and Mod-8 (CKB -> QB, QC, QD)
  if (id === '7493') {
    return [
      mkUnit('mod2', '7493_MOD2', true, [14, 2, 3], [12]),
      mkUnit('mod8', '7493_MOD8', true, [1, 2, 3], [9, 8, 11]),
    ];
  }

  // 74LS139 Dual 2-to-4 Decoder
  if (id === '74139') {
    return [
      mkUnit('dec1', '74139_HALF', false, [1, 2, 3], [4, 5, 6, 7], {
        g: 1,
        a: 2,
        b: 3,
        y0: 4,
        y1: 5,
        y2: 6,
        y3: 7,
      }),
      mkUnit('dec2', '74139_HALF', false, [15, 14, 13], [12, 11, 10, 9], {
        g: 15,
        a: 14,
        b: 13,
        y0: 12,
        y1: 11,
        y2: 10,
        y3: 9,
      }),
    ];
  }

  // 74LS153 Dual 4-to-1 MUX
  if (id === '74153') {
    return [
      mkUnit('mux1', '74153_HALF', false, [1, 14, 2, 6, 5, 4, 3], [7], {
        g: 1,
        a: 14,
        b: 2,
        c0: 6,
        c1: 5,
        c2: 4,
        c3: 3,
        y: 7,
      }),
      mkUnit('mux2', '74153_HALF', false, [15, 14, 2, 10, 11, 12, 13], [9], {
        g: 15,
        a: 14,
        b: 2,
        c0: 10,
        c1: 11,
        c2: 12,
        c3: 13,
        y: 9,
      }),
    ];
  }

  // Single-unit MSI & Counter ICs
  if (id === '7483') {
    return [mkUnit('adder', '7483', false, [10, 8, 3, 1, 11, 7, 4, 16, 13], [9, 6, 2, 15, 14])];
  }
  if (id === '74138') {
    return [mkUnit('dec', '74138', false, [1, 2, 3, 4, 5, 6], [15, 14, 13, 12, 11, 10, 9, 7])];
  }
  if (id === '74147') {
    return [mkUnit('enc', '74147', false, [1, 2, 3, 4, 5, 10, 11, 12, 13], [9, 7, 6, 14])];
  }
  if (id === '74148') {
    return [mkUnit('enc', '74148', false, [1, 2, 3, 4, 5, 10, 11, 12, 13], [9, 7, 6, 14, 15])];
  }
  if (id === '74151') {
    return [mkUnit('mux', '74151', false, [1, 2, 3, 4, 7, 9, 10, 11, 12, 13, 14, 15], [5, 6])];
  }
  if (id === '74157') {
    return [mkUnit('mux', '74157', false, [1, 2, 3, 5, 6, 11, 10, 14, 13, 15], [4, 7, 9, 12])];
  }
  if (id === '4017') {
    return [mkUnit('cnt', '4017', true, [13, 14, 15], [3, 2, 4, 7, 10, 1, 5, 6, 9, 11, 12])];
  }

  return buildComputerArchICUnits(comp, icDef, isCmos, pinNames, pinRoots, pinNoResRoots);
}

function readNormalizedInput(raw: LogicState | undefined, isCmos: boolean): LogicState {
  if (raw === undefined || raw === 'Z') {
    return isCmos ? 'X' : '1';
  }
  return raw;
}

function evaluateSimUnit(
  unit: SimUnit,
  currInputs: Record<number, LogicState>,
  prevInputs: Record<number, LogicState>,
  prevInternal: Record<string, number | string>,
  meta?: CompArchEvalMeta
): {
  outputs: Record<number, LogicState>;
  nextInternal: Record<string, number | string>;
  asyncRace?: boolean;
} {
  const p = (n: number): LogicState => readNormalizedInput(currInputs[n], unit.isCmos);
  const prevP = (n: number): LogicState =>
    readNormalizedInput(prevInputs[n] ?? currInputs[n], unit.isCmos);
  const outputs: Record<number, LogicState> = {};
  const nextInternal: Record<string, number | string> = { ...prevInternal };
  const aMap = unit.pinAliases;

  switch (unit.kind) {
    case 'NAND2':
      outputs[aMap.y] = logicNot(logicAnd(p(aMap.a), p(aMap.b)));
      return { outputs, nextInternal };
    case 'NOR2':
      outputs[aMap.y] = logicNot(logicOr(p(aMap.a), p(aMap.b)));
      return { outputs, nextInternal };
    case 'NOT':
      outputs[aMap.y] = logicNot(p(aMap.a));
      return { outputs, nextInternal };
    case 'AND2':
      outputs[aMap.y] = logicAnd(p(aMap.a), p(aMap.b));
      return { outputs, nextInternal };
    case 'OR2':
      outputs[aMap.y] = logicOr(p(aMap.a), p(aMap.b));
      return { outputs, nextInternal };
    case 'XOR2':
      outputs[aMap.y] = logicXor(p(aMap.a), p(aMap.b));
      return { outputs, nextInternal };
    case 'XNOR2':
      outputs[aMap.y] = logicNot(logicXor(p(aMap.a), p(aMap.b)));
      return { outputs, nextInternal };

    case '74138': {
      const outPins = [15, 14, 13, 12, 11, 10, 9, 7];
      const g1 = p(6);
      const g2a = p(4);
      const g2b = p(5);
      if (g1 === '0' || g2a === '1' || g2b === '1') {
        for (const op of outPins) outputs[op] = '1';
        return { outputs, nextInternal };
      }
      if (g1 !== '1' || g2a !== '0' || g2b !== '0') {
        for (const op of outPins) outputs[op] = 'X';
        return { outputs, nextInternal };
      }
      const a = p(1);
      const b = p(2);
      const c = p(3);
      if (a === 'X' || b === 'X' || c === 'X') {
        for (const op of outPins) outputs[op] = 'X';
        return { outputs, nextInternal };
      }
      const idx = (c === '1' ? 4 : 0) + (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      outPins.forEach((op, i) => {
        outputs[op] = i === idx ? '0' : '1';
      });
      return { outputs, nextInternal };
    }

    case '74139_HALF': {
      const outPins = [aMap.y0, aMap.y1, aMap.y2, aMap.y3];
      const g = p(aMap.g);
      if (g === '1') {
        for (const op of outPins) outputs[op] = '1';
        return { outputs, nextInternal };
      }
      if (g !== '0') {
        for (const op of outPins) outputs[op] = 'X';
        return { outputs, nextInternal };
      }
      const a = p(aMap.a);
      const b = p(aMap.b);
      if (a === 'X' || b === 'X') {
        for (const op of outPins) outputs[op] = 'X';
        return { outputs, nextInternal };
      }
      const idx = (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      outPins.forEach((op, i) => {
        outputs[op] = i === idx ? '0' : '1';
      });
      return { outputs, nextInternal };
    }

    case '74147': {
      // Exact pinout: 10=I1, 11=I2, 12=I3, 1=I4, 2=I5, 3=I6, 4=I7, 5=I8, 13=I9
      const inputMap: [number, number][] = [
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
      let val = 0;
      let indeterminate = false;
      for (const [digit, pinNum] of inputMap) {
        const v = p(pinNum);
        if (v === '0') {
          val = digit;
          break;
        }
        if (v === 'X') {
          indeterminate = true;
          break;
        }
      }
      if (indeterminate) {
        outputs[9] = 'X';
        outputs[7] = 'X';
        outputs[6] = 'X';
        outputs[14] = 'X';
        return { outputs, nextInternal };
      }
      outputs[9] = (val & 1) === 1 ? '0' : '1';
      outputs[7] = (val & 2) === 2 ? '0' : '1';
      outputs[6] = (val & 4) === 4 ? '0' : '1';
      outputs[14] = (val & 8) === 8 ? '0' : '1';
      return { outputs, nextInternal };
    }

    case '74148': {
      // Exact pinout: 5=/EI, 1=I4..4=I7, 10=I0..13=I3, Outputs: 9=/A0, 7=/A1, 6=/A2, 14=/GS, 15=/EO
      const ei = p(5);
      if (ei === '1') {
        outputs[6] = '1';
        outputs[7] = '1';
        outputs[9] = '1';
        outputs[14] = '1';
        outputs[15] = '1';
        return { outputs, nextInternal };
      }
      if (ei !== '0') {
        outputs[6] = 'X';
        outputs[7] = 'X';
        outputs[9] = 'X';
        outputs[14] = 'X';
        outputs[15] = 'X';
        return { outputs, nextInternal };
      }
      const inputMap: [number, number][] = [
        [7, 4],
        [6, 3],
        [5, 2],
        [4, 1],
        [3, 13],
        [2, 12],
        [1, 11],
        [0, 10],
      ];
      let activeDigit: number | null = null;
      let indeterminate = false;
      for (const [digit, pinNum] of inputMap) {
        const v = p(pinNum);
        if (v === '0') {
          activeDigit = digit;
          break;
        }
        if (v === 'X') {
          indeterminate = true;
          break;
        }
      }
      if (indeterminate) {
        outputs[6] = 'X';
        outputs[7] = 'X';
        outputs[9] = 'X';
        outputs[14] = 'X';
        outputs[15] = 'X';
        return { outputs, nextInternal };
      }
      if (activeDigit === null) {
        outputs[6] = '1';
        outputs[7] = '1';
        outputs[9] = '1';
        outputs[14] = '1';
        outputs[15] = '0';
        return { outputs, nextInternal };
      }
      outputs[9] = (activeDigit & 1) === 1 ? '0' : '1';
      outputs[7] = (activeDigit & 2) === 2 ? '0' : '1';
      outputs[6] = (activeDigit & 4) === 4 ? '0' : '1';
      outputs[14] = '0';
      outputs[15] = '1';
      return { outputs, nextInternal };
    }

    case '74151': {
      const g = p(7);
      if (g === '1') {
        outputs[5] = '0';
        outputs[6] = '1';
        return { outputs, nextInternal };
      }
      const a = p(11);
      const b = p(10);
      const c = p(9);
      if (g !== '0' || a === 'X' || b === 'X' || c === 'X') {
        outputs[5] = 'X';
        outputs[6] = 'X';
        return { outputs, nextInternal };
      }
      const idx = (c === '1' ? 4 : 0) + (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      const dataPins = [4, 3, 2, 1, 15, 14, 13, 12];
      const selected = p(dataPins[idx]);
      outputs[5] = selected;
      outputs[6] = logicNot(selected);
      return { outputs, nextInternal };
    }

    case '74153_HALF': {
      const g = p(aMap.g);
      if (g === '1') {
        outputs[aMap.y] = '0';
        return { outputs, nextInternal };
      }
      const a = p(aMap.a);
      const b = p(aMap.b);
      if (g !== '0' || a === 'X' || b === 'X') {
        outputs[aMap.y] = 'X';
        return { outputs, nextInternal };
      }
      const idx = (b === '1' ? 2 : 0) + (a === '1' ? 1 : 0);
      const dataPins = [aMap.c0, aMap.c1, aMap.c2, aMap.c3];
      outputs[aMap.y] = p(dataPins[idx]);
      return { outputs, nextInternal };
    }

    case '74157': {
      const g = p(15);
      const sel = p(1);
      const quads: [number, number, number][] = [
        [2, 3, 4],
        [5, 6, 7],
        [11, 10, 9],
        [14, 13, 12],
      ];
      for (const [inA, inB, outY] of quads) {
        if (g === '1') outputs[outY] = '0';
        else if (g === '0' && sel === '0') outputs[outY] = p(inA);
        else if (g === '0' && sel === '1') outputs[outY] = p(inB);
        else outputs[outY] = 'X';
      }
      return { outputs, nextInternal };
    }

    case '7483': {
      const aBits = [p(10), p(8), p(3), p(1)];
      const bBits = [p(11), p(7), p(4), p(16)];
      const c0 = p(13);
      if ([...aBits, ...bBits, c0].includes('X')) {
        outputs[9] = 'X';
        outputs[6] = 'X';
        outputs[2] = 'X';
        outputs[15] = 'X';
        outputs[14] = 'X';
        return { outputs, nextInternal };
      }
      let carry = c0 === '1' ? 1 : 0;
      const sumPins = [9, 6, 2, 15];
      for (let i = 0; i < 4; i++) {
        const av = aBits[i] === '1' ? 1 : 0;
        const bv = bBits[i] === '1' ? 1 : 0;
        const total = av + bv + carry;
        outputs[sumPins[i]] = (total & 1) === 1 ? '1' : '0';
        carry = total >> 1;
      }
      outputs[14] = carry === 1 ? '1' : '0';
      return { outputs, nextInternal };
    }

    case '7473_FF': {
      // Power-up rule: uninitialized flip-flop output starts at 'X' until /CLR or clocked from/to a known state
      let qVal = (prevInternal.q as LogicState) ?? 'X';
      const clr = p(aMap.clr);
      const clk = p(aMap.clk);
      const prevClk = prevP(aMap.clk);

      if (clr === '0') {
        qVal = '0';
        outputs[aMap.q] = '0';
        outputs[aMap.qn] = '1';
      } else if (clr !== '1') {
        qVal = 'X';
        outputs[aMap.q] = 'X';
        outputs[aMap.qn] = 'X';
      } else {
        if (prevClk === '1' && clk === '0') {
          const j = p(aMap.j);
          const k = p(aMap.k);
          if (j === '1' && k === '0') qVal = '1';
          else if (j === '0' && k === '1') qVal = '0';
          else if (j === '1' && k === '1') qVal = logicNot(qVal);
          else if (j === '0' && k === '0') {
            // hold qVal
          } else {
            qVal = 'X';
          }
        }
        outputs[aMap.q] = qVal;
        outputs[aMap.qn] = logicNot(qVal);
      }
      nextInternal.q = qVal;
      return { outputs, nextInternal };
    }

    case '7474_FF': {
      // Power-up rule: uninitialized flip-flop output starts at 'X' until /PRE, /CLR, or rising CLK resolves it
      let qVal = (prevInternal.q as LogicState) ?? 'X';
      const pre = p(aMap.pre);
      const clr = p(aMap.clr);
      const clk = p(aMap.clk);
      const prevClk = prevP(aMap.clk);

      if (pre === '0' && clr === '0') {
        outputs[aMap.q] = '1';
        outputs[aMap.qn] = '1';
        nextInternal.q = 'X';
        nextInternal.wasBothAsyncLow = 1;
        return { outputs, nextInternal };
      } else if (pre === '1' && clr === '1' && prevInternal.wasBothAsyncLow === 1) {
        outputs[aMap.q] = 'X';
        outputs[aMap.qn] = 'X';
        nextInternal.q = 'X';
        nextInternal.wasBothAsyncLow = 0;
        return { outputs, nextInternal, asyncRace: true };
      } else if (pre === '0') {
        qVal = '1';
        outputs[aMap.q] = '1';
        outputs[aMap.qn] = '0';
      } else if (clr === '0') {
        qVal = '0';
        outputs[aMap.q] = '0';
        outputs[aMap.qn] = '1';
      } else if (pre !== '1' || clr !== '1') {
        qVal = 'X';
        outputs[aMap.q] = 'X';
        outputs[aMap.qn] = 'X';
      } else {
        if (prevClk === '0' && clk === '1') {
          const dVal = p(aMap.d);
          qVal = dVal === '0' || dVal === '1' ? dVal : 'X';
        }
        outputs[aMap.q] = qVal;
        outputs[aMap.qn] = logicNot(qVal);
      }
      nextInternal.wasBothAsyncLow = 0;
      nextInternal.q = qVal;
      return { outputs, nextInternal };
    }

    case '7476_FF':
    case '74112_FF': {
      let qVal = (prevInternal.q as LogicState) ?? 'X';
      const pre = p(aMap.pre);
      const clr = p(aMap.clr);
      const clk = p(aMap.clk);
      const prevClk = prevP(aMap.clk);

      if (pre === '0' && clr === '0') {
        outputs[aMap.q] = '1';
        outputs[aMap.qn] = '1';
        nextInternal.q = 'X';
        nextInternal.wasBothAsyncLow = 1;
        return { outputs, nextInternal };
      } else if (pre === '1' && clr === '1' && prevInternal.wasBothAsyncLow === 1) {
        outputs[aMap.q] = 'X';
        outputs[aMap.qn] = 'X';
        nextInternal.q = 'X';
        nextInternal.wasBothAsyncLow = 0;
        return { outputs, nextInternal, asyncRace: true };
      } else if (pre === '0') {
        qVal = '1';
        outputs[aMap.q] = '1';
        outputs[aMap.qn] = '0';
      } else if (clr === '0') {
        qVal = '0';
        outputs[aMap.q] = '0';
        outputs[aMap.qn] = '1';
      } else if (pre !== '1' || clr !== '1') {
        qVal = 'X';
        outputs[aMap.q] = 'X';
        outputs[aMap.qn] = 'X';
      } else {
        if (prevClk === '1' && clk === '0') {
          const j = p(aMap.j);
          const k = p(aMap.k);
          if (j === '1' && k === '0') qVal = '1';
          else if (j === '0' && k === '1') qVal = '0';
          else if (j === '1' && k === '1') qVal = logicNot(qVal);
          else if (j === '0' && k === '0') {
            // hold qVal
          } else {
            qVal = 'X';
          }
        }
        outputs[aMap.q] = qVal;
        outputs[aMap.qn] = logicNot(qVal);
      }
      nextInternal.wasBothAsyncLow = 0;
      nextInternal.q = qVal;
      return { outputs, nextInternal };
    }

    case '7490_MOD2': {
      let count = Number(prevInternal.count ?? 0);
      const cka = p(14);
      const prevCka = prevP(14);
      const r0 = p(2) === '1' && p(3) === '1';
      const r9 = p(6) === '1' && p(7) === '1';

      if (r9) {
        count = 1;
      } else if (r0) {
        count = 0;
      } else if (prevCka === '1' && cka === '0') {
        count = (count + 1) % 2;
      }
      nextInternal.count = count;
      outputs[12] = (count & 1) === 1 ? '1' : '0';
      return { outputs, nextInternal };
    }

    case '7490_MOD5':
    case '7493_MOD8': {
      const mod = unit.kind === '7490_MOD5' ? 5 : 8;
      let count = Number(prevInternal.count ?? 0);
      const ckb = p(1);
      const prevCkb = prevP(1);
      const r0 = p(2) === '1' && p(3) === '1';
      const r9 = unit.kind === '7490_MOD5' && p(6) === '1' && p(7) === '1';

      if (r9) {
        count = 4;
      } else if (r0) {
        count = 0;
      } else if (prevCkb === '1' && ckb === '0') {
        count = (count + 1) % mod;
      }
      nextInternal.count = count;
      outputs[9] = (count & 1) === 1 ? '1' : '0';
      outputs[8] = (count & 2) === 2 ? '1' : '0';
      outputs[11] = (count & 4) === 4 ? '1' : '0';
      return { outputs, nextInternal };
    }

    case '7493_MOD2': {
      let count = Number(prevInternal.count ?? 0);
      const cka = p(14);
      const prevCka = prevP(14);
      const r0 = p(2) === '1' && p(3) === '1';

      if (r0) {
        count = 0;
      } else if (prevCka === '1' && cka === '0') {
        count = (count + 1) % 2;
      }
      nextInternal.count = count;
      outputs[12] = (count & 1) === 1 ? '1' : '0';
      return { outputs, nextInternal };
    }

    case '4017': {
      let count = Number(prevInternal.count ?? 0);
      const mr = p(15);
      const clken = p(13);
      const clk = p(14);
      const prevClk = prevP(14);

      if (mr === '1') {
        count = 0;
      } else if (clken === '0' && prevClk === '0' && clk === '1') {
        count = (count + 1) % 10;
      }
      nextInternal.count = count;

      const qPinMap: Record<number, number> = {
        0: 3,
        1: 2,
        2: 4,
        3: 7,
        4: 10,
        5: 1,
        6: 5,
        7: 6,
        8: 9,
        9: 11,
      };
      for (let i = 0; i < 10; i++) {
        outputs[qPinMap[i]] = count === i ? '1' : '0';
      }
      outputs[12] = count < 5 ? '1' : '0';
      return { outputs, nextInternal };
    }

    default: {
      if (isComputerArchSimUnitKind(unit.kind)) {
        return evaluateComputerArchSimUnit(
          unit as unknown as CompArchSimUnit,
          currInputs,
          prevInputs,
          prevInternal,
          meta
        );
      }
      return { outputs, nextInternal };
    }
  }
}

/**
 * Determine which input pins on a powered IC belong to an active/wired gate
 * and are currently unconnected ('Z').
 */
function findFloatingInputsForIC(
  ic: ICDefinition,
  placements: ComponentPinPlacement[],
  rawHoleStates: Record<number, LogicState>
): ComponentPinPlacement[] {
  const customFloating = findFloatingInputsForCompArchIC(ic, placements, rawHoleStates);
  if (customFloating !== null) {
    return customFloating as ComponentPinPlacement[];
  }
  const wiredNonPower = placements.filter(
    (p) =>
      p.direction !== 'VCC' &&
      p.direction !== 'GND' &&
      p.direction !== 'NC' &&
      rawHoleStates[p.pinNumber] !== 'Z'
  );
  if (wiredNonPower.length === 0) return [];

  const gateGroups: Record<string, number[][]> = {
    '7400': [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]],
    '7408': [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]],
    '7432': [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]],
    '7486': [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]],
    '74266': [[1, 2, 3], [5, 6, 4], [8, 9, 10], [12, 13, 11]],
    '7402': [[2, 3, 1], [5, 6, 4], [8, 9, 10], [11, 12, 13]],
    '4011': [[1, 2, 3], [5, 6, 4], [8, 9, 10], [12, 13, 11]],
    '4070': [[1, 2, 3], [5, 6, 4], [8, 9, 10], [12, 13, 11]],
    '4071': [[1, 2, 3], [5, 6, 4], [8, 9, 10], [12, 13, 11]],
    '4081': [[1, 2, 3], [5, 6, 4], [8, 9, 10], [12, 13, 11]],
    '7404': [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]],
    '4069': [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]],
    '7473': [[1, 2, 3, 14, 12, 13], [5, 6, 7, 10, 9, 8]],
    '7474': [[1, 2, 3, 4, 5, 6], [13, 12, 11, 10, 9, 8]],
    '7476': [[1, 2, 3, 4, 16, 15, 14], [6, 7, 8, 9, 12, 11, 10]],
    '74112': [[1, 2, 3, 4, 15, 5, 6], [13, 12, 11, 10, 14, 9, 7]],
    '74139': [[1, 2, 3, 4, 5, 6, 7], [15, 14, 13, 12, 11, 10, 9]],
    '74153': [[1, 14, 2, 6, 5, 4, 3, 7], [15, 14, 2, 10, 11, 12, 13, 9]],
  };

  const groups = gateGroups[ic.id];
  if (groups) {
    const floating: ComponentPinPlacement[] = [];
    const seenPins = new Set<number>();
    for (const g of groups) {
      const anyPinWired = g.some((pn) => rawHoleStates[pn] !== 'Z');
      if (!anyPinWired) continue;
      for (const pn of g) {
        if (seenPins.has(pn)) continue;
        const pl = placements.find((p) => p.pinNumber === pn);
        if (
          pl &&
          (pl.direction === 'INPUT' || pl.direction === 'CLOCK') &&
          rawHoleStates[pn] === 'Z'
        ) {
          seenPins.add(pn);
          floating.push(pl);
        }
      }
    }
    return floating;
  }

  return placements.filter(
    (p) =>
      (p.direction === 'INPUT' || p.direction === 'CLOCK') &&
      rawHoleStates[p.pinNumber] === 'Z'
  );
}

const BCD_PATTERNS: Record<number, Record<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g', boolean>> = {
  0: { a: true, b: true, c: true, d: true, e: true, f: true, g: false },
  1: { a: false, b: true, c: true, d: false, e: false, f: false, g: false },
  2: { a: true, b: true, c: false, d: true, e: true, f: false, g: true },
  3: { a: true, b: true, c: true, d: true, e: false, f: false, g: true },
  4: { a: false, b: true, c: true, d: false, e: false, f: true, g: true },
  5: { a: true, b: false, c: true, d: true, e: false, f: true, g: true },
  6: { a: true, b: false, c: true, d: true, e: true, f: true, g: true },
  7: { a: true, b: true, c: true, d: false, e: false, f: false, g: false },
  8: { a: true, b: true, c: true, d: true, e: true, f: true, g: true },
  9: { a: true, b: true, c: true, d: true, e: false, f: true, g: true },
};

function serializeRecordSorted<T extends string | number>(rec: Record<string, T>): string {
  const keys = Object.keys(rec).sort();
  return keys.map((k) => `${k}=${rec[k]}`).join('|');
}

function serializeInternalsSorted(rec: Record<string, Record<string, number | string>>): string {
  const keys = Object.keys(rec).sort();
  return keys
    .map((k) => {
      const inner = rec[k];
      const ik = Object.keys(inner).sort();
      return `${k}:{${ik.map((p) => `${p}=${inner[p]}`).join(',')}}`;
    })
    .join(';');
}

/**
 * Full Breadboard + Trainer Panel Electrical Connectivity + Event-Driven Unit-Delay 4-State Simulation Engine
 */
export function simulateBreadboard(
  components: BreadboardComponent[],
  wires: BreadboardWire[],
  powerOn: boolean,
  railPowerEnabled = true,
  trainerState: TrainerPanelState = createDefaultTrainerState(),
  prevMemory?: BreadboardSimMemory,
  kit?: KitType
): BreadboardSimulationResult {
  const uf = new UnionFind();
  const ufNoRes = new UnionFind();
  const diagnostics: SimulationDiagnostic[] = [];

  const includeBB2 =
    kit === 'extended' ||
    components.some((c) => (c.boardId ?? 'core') === 'bb2') ||
    wires.some((w) => getHoleBoardId(w.from) === 'bb2' || getHoleBoardId(w.to) === 'bb2');
  const includeBB3 =
    kit === 'extended' ||
    components.some((c) => (c.boardId ?? 'core') === 'bb3') ||
    wires.some((w) => getHoleBoardId(w.from) === 'bb3' || getHoleBoardId(w.to) === 'bb3');
  const activeExpBoards: ('bb2' | 'bb3')[] = [];
  if (includeBB2) activeExpBoards.push('bb2');
  if (includeBB3) activeExpBoards.push('bb3');

  for (const term of ALL_PANEL_TERMINALS) {
    const key = getHoleStripKey(term);
    uf.find(key);
    ufNoRes.find(key);
  }

  // 1. Register component pin strip keys and union active switch/resistor bridges
  const componentPlacements = new Map<string, ComponentPinPlacement[]>();
  for (const comp of components) {
    const placements = getComponentPinPlacements(comp);
    componentPlacements.set(comp.id, placements);
    for (const p of placements) {
      const key = getHoleStripKey(p.holeId);
      uf.find(key);
      ufNoRes.find(key);
    }
    if (comp.kind === 'RESISTOR_330' && placements.length === 2) {
      uf.union(
        getHoleStripKey(placements[0].holeId),
        getHoleStripKey(placements[1].holeId)
      );
    } else if (comp.kind === 'SPST_SWITCH' && placements.length === 2 && comp.state === '1') {
      const k1 = getHoleStripKey(placements[0].holeId);
      const k2 = getHoleStripKey(placements[1].holeId);
      uf.union(k1, k2);
      ufNoRes.union(k1, k2);
    } else if (comp.kind === 'SPDT_SWITCH' && placements.length === 3) {
      const targetIdx = comp.state === '1' ? 2 : 0;
      const k1 = getHoleStripKey(placements[1].holeId);
      const k2 = getHoleStripKey(placements[targetIdx].holeId);
      uf.union(k1, k2);
      ufNoRes.union(k1, k2);
    } else if (comp.kind === 'DIP_SWITCH' && placements.length === 16) {
      const states = comp.dipStates ?? [];
      for (let i = 0; i < 8; i++) {
        if (states[i] === '1') {
          const k1 = getHoleStripKey(placements[i].holeId);
          const k2 = getHoleStripKey(placements[i + 8].holeId);
          uf.union(k1, k2);
          ufNoRes.union(k1, k2);
        }
      }
    }
  }

  // 2. Union wires
  for (const w of wires) {
    const k1 = getHoleStripKey(w.from);
    const k2 = getHoleStripKey(w.to);
    uf.union(k1, k2);
    ufNoRes.union(k1, k2);
  }

  // Deterministic Net names ("Net 1", "Net 2", ...) — register core FIRST so Standard Kit nets never shift
  const rootToNet = new Map<string, string>();
  const stripToRoot = new Map<string, string>();
  const stripToNet = new Map<string, string>();
  let netCounter = 1;
  const getNetName = (stripKey: string): string => {
    let root = stripToRoot.get(stripKey);
    if (!root) {
      root = uf.find(stripKey);
      stripToRoot.set(stripKey, root);
    }
    let label = rootToNet.get(root);
    if (!label) {
      label = `Net ${netCounter++}`;
      rootToNet.set(root, label);
    }
    stripToNet.set(stripKey, label);
    return label;
  };

  for (const { stripKey } of PANEL_TERMINAL_STRIPS) {
    getNetName(stripKey);
  }
  for (const r of CORE_BOARD_CACHE.rails) {
    getNetName(r.stripKey);
  }
  for (const col of CORE_BOARD_CACHE.cols) {
    getNetName(col.topStrip);
    getNetName(col.botStrip);
  }

  for (const bId of activeExpBoards) {
    const cache = bId === 'bb2' ? BB2_BOARD_CACHE : BB3_BOARD_CACHE;
    getNetName(cache.pwrVccStrip!);
    getNetName(cache.pwrGndStrip!);
    for (const r of cache.rails) {
      getNetName(r.stripKey);
    }
    for (const col of cache.cols) {
      getNetName(col.topStrip);
      getNetName(col.botStrip);
    }
  }

  const holeNets: Record<string, string> = {};
  const netHoles: Record<string, HoleId[]> = {};
  const registerHoleWithNet = (holeId: HoleId, netName: string) => {
    holeNets[holeId] = netName;
    let list = netHoles[netName];
    if (!list) {
      list = [];
      netHoles[netName] = list;
    }
    list.push(holeId);
  };

  for (const { term, stripKey } of PANEL_TERMINAL_STRIPS) {
    registerHoleWithNet(term, stripToNet.get(stripKey)!);
  }
  for (const r of CORE_BOARD_CACHE.rails) {
    const netName = stripToNet.get(r.stripKey)!;
    for (const h of r.holes) registerHoleWithNet(h, netName);
  }
  for (const col of CORE_BOARD_CACHE.cols) {
    const topNet = stripToNet.get(col.topStrip)!;
    const botNet = stripToNet.get(col.botStrip)!;
    for (const h of col.topHoles) registerHoleWithNet(h, topNet);
    for (const h of col.botHoles) registerHoleWithNet(h, botNet);
  }
  for (const bId of activeExpBoards) {
    const cache = bId === 'bb2' ? BB2_BOARD_CACHE : BB3_BOARD_CACHE;
    const vccNet = stripToNet.get(cache.pwrVccStrip!)!;
    const gndNet = stripToNet.get(cache.pwrGndStrip!)!;
    for (let i = 0; i < POWER_STRIP_HOLES; i++) {
      registerHoleWithNet(cache.pwrVccHoles![i], vccNet);
      registerHoleWithNet(cache.pwrGndHoles![i], gndNet);
    }
    for (const r of cache.rails) {
      const netName = stripToNet.get(r.stripKey)!;
      for (const h of r.holes) registerHoleWithNet(h, netName);
    }
    for (const col of cache.cols) {
      const topNet = stripToNet.get(col.topStrip)!;
      const botNet = stripToNet.get(col.botStrip)!;
      for (const h of col.topHoles) registerHoleWithNet(h, topNet);
      for (const h of col.botHoles) registerHoleWithNet(h, botNet);
    }
  }

  interface DriverRecord {
    pinKey: string;
    label: string;
    state: LogicState;
    noResRoot: string;
  }

  const computeNetDrivers = (icDrivenOutputs: Map<string, DriverRecord[]>) => {
    const rootDriverList = new Map<string, DriverRecord[]>();
    const noResDirectStates = new Map<string, Set<LogicState>>();

    const addDriver = (root: string, rec: DriverRecord) => {
      if (rec.state === 'Z') return;
      if (!rootDriverList.has(root)) rootDriverList.set(root, []);
      rootDriverList.get(root)!.push(rec);

      if (!noResDirectStates.has(rec.noResRoot)) {
        noResDirectStates.set(rec.noResRoot, new Set());
      }
      noResDirectStates.get(rec.noResRoot)!.add(rec.state);
    };

    if (powerOn) {
      const addPanelDriver = (term: PanelTerminalId, label: string, state: LogicState) => {
        const key = getHoleStripKey(term);
        addDriver(uf.find(key), {
          pinKey: term,
          label,
          state,
          noResRoot: ufNoRes.find(key),
        });
      };

      addPanelDriver('P:VCC_POST', '+5V Supply Post', '1');
      addPanelDriver('P:HIGH_SOCK', 'HIGH (+5V) Socket', '1');
      addPanelDriver('P:GND_POST', 'GND Binding Post', '0');
      addPanelDriver('P:LOW_SOCK', 'LOW (GND) Socket', '0');

      const effectiveClockState: LogicState =
        trainerState.clockMode === 'HIGH'
          ? '1'
          : trainerState.clockMode === 'LOW'
            ? '0'
            : trainerState.clockState === '1'
              ? '1'
              : '0';
      addPanelDriver('P:CLK_OUT', 'Clock Output', effectiveClockState);
      addPanelDriver('P:PULSE_A_Q', 'Pulse A Q', trainerState.pulseA === '1' ? '1' : '0');
      addPanelDriver('P:PULSE_A_QB', "Pulse A Q'", trainerState.pulseA === '1' ? '0' : '1');
      addPanelDriver('P:PULSE_B_Q', 'Pulse B Q', trainerState.pulseB === '1' ? '1' : '0');
      addPanelDriver('P:PULSE_B_QB', "Pulse B Q'", trainerState.pulseB === '1' ? '0' : '1');

      for (let i = 0; i < 16; i++) {
        const swState: LogicState = trainerState.switches[i] === '1' ? '1' : '0';
        addPanelDriver(`P:SW_${i}` as PanelTerminalId, `Switch S${i}`, swState);
      }

      if (railPowerEnabled) {
        addDriver(uf.find('RAIL:TOP_POS'), {
          pinKey: 'RAIL:TOP_POS',
          label: 'TOP +5V Rail',
          state: '1',
          noResRoot: ufNoRes.find('RAIL:TOP_POS'),
        });
        addDriver(uf.find('RAIL:TOP_NEG'), {
          pinKey: 'RAIL:TOP_NEG',
          label: 'TOP GND Rail',
          state: '0',
          noResRoot: ufNoRes.find('RAIL:TOP_NEG'),
        });
        addDriver(uf.find('RAIL:BOT_POS'), {
          pinKey: 'RAIL:BOT_POS',
          label: 'BOT +5V Rail',
          state: '1',
          noResRoot: ufNoRes.find('RAIL:BOT_POS'),
        });
        addDriver(uf.find('RAIL:BOT_NEG'), {
          pinKey: 'RAIL:BOT_NEG',
          label: 'BOT GND Rail',
          state: '0',
          noResRoot: ufNoRes.find('RAIL:BOT_NEG'),
        });
      }

      for (const bId of activeExpBoards) {
        const prefix = bId === 'bb2' ? 'BB2:' : 'BB3:';
        const tag = bId === 'bb2' ? 'BB2' : 'BB3';
        addDriver(uf.find(`${prefix}PWR:VCC`), {
          pinKey: `${prefix}PWR:VCC`,
          label: `${tag} +5V Strip`,
          state: '1',
          noResRoot: ufNoRes.find(`${prefix}PWR:VCC`),
        });
        addDriver(uf.find(`${prefix}PWR:GND`), {
          pinKey: `${prefix}PWR:GND`,
          label: `${tag} GND Strip`,
          state: '0',
          noResRoot: ufNoRes.find(`${prefix}PWR:GND`),
        });

        if (railPowerEnabled) {
          addDriver(uf.find(`${prefix}RAIL:TOP_POS`), {
            pinKey: `${prefix}RAIL:TOP_POS`,
            label: `${tag} TOP +5V Rail`,
            state: '1',
            noResRoot: ufNoRes.find(`${prefix}RAIL:TOP_POS`),
          });
          addDriver(uf.find(`${prefix}RAIL:TOP_NEG`), {
            pinKey: `${prefix}RAIL:TOP_NEG`,
            label: `${tag} TOP GND Rail`,
            state: '0',
            noResRoot: ufNoRes.find(`${prefix}RAIL:TOP_NEG`),
          });
          addDriver(uf.find(`${prefix}RAIL:BOT_POS`), {
            pinKey: `${prefix}RAIL:BOT_POS`,
            label: `${tag} BOT +5V Rail`,
            state: '1',
            noResRoot: ufNoRes.find(`${prefix}RAIL:BOT_POS`),
          });
          addDriver(uf.find(`${prefix}RAIL:BOT_NEG`), {
            pinKey: `${prefix}RAIL:BOT_NEG`,
            label: `${tag} BOT GND Rail`,
            state: '0',
            noResRoot: ufNoRes.find(`${prefix}RAIL:BOT_NEG`),
          });
        }
      }

      for (const comp of components) {
        const placements = componentPlacements.get(comp.id) ?? [];
        if (placements.length === 0) continue;
        const stripKey = getHoleStripKey(placements[0].holeId);
        const root = uf.find(stripKey);
        const noResRoot = ufNoRes.find(stripKey);

        if (comp.kind === 'VCC_SUPPLY') {
          addDriver(root, {
            pinKey: `${comp.id}:1`,
            label: `${comp.label} (+5V)`,
            state: '1',
            noResRoot,
          });
        } else if (comp.kind === 'GND_SUPPLY') {
          addDriver(root, {
            pinKey: `${comp.id}:1`,
            label: `${comp.label} (GND)`,
            state: '0',
            noResRoot,
          });
        } else if (
          comp.kind === 'SWITCH' ||
          comp.kind === 'PUSHBUTTON' ||
          comp.kind === 'CLOCK'
        ) {
          addDriver(root, {
            pinKey: `${comp.id}:1`,
            label: `${comp.label} Pin 1 (${placements[0].pinName})`,
            state: comp.state === '1' ? '1' : '0',
            noResRoot,
          });
        }
      }
    }

    for (const [root, list] of icDrivenOutputs.entries()) {
      for (const item of list) {
        addDriver(root, item);
      }
    }

    const rootState = new Map<string, LogicState>();
    const conflicts: {
      root: string;
      highLabels: string[];
      lowLabels: string[];
    }[] = [];

    for (const [root, recs] of rootDriverList.entries()) {
      const highRecs = recs.filter((r) => r.state === '1');
      const lowRecs = recs.filter((r) => r.state === '0');
      const xRecs = recs.filter((r) => r.state === 'X');

      if (highRecs.length > 0 && lowRecs.length > 0) {
        rootState.set(root, 'X');
        conflicts.push({
          root,
          highLabels: Array.from(new Set(highRecs.map((r) => r.label))),
          lowLabels: Array.from(new Set(lowRecs.map((r) => r.label))),
        });
      } else if (xRecs.length > 0) {
        rootState.set(root, 'X');
      } else if (highRecs.length > 0) {
        rootState.set(root, '1');
      } else if (lowRecs.length > 0) {
        rootState.set(root, '0');
      }
    }

    return {
      rootState,
      noResDirectStates,
      conflicts,
      shortCircuit: conflicts.length > 0,
    };
  };

  // 3. Check IC power pins (VCC & GND) against bench/external net drivers
  const poweredICs: Record<string, { hasVcc: boolean; hasGnd: boolean }> = {};
  const initialNet = computeNetDrivers(new Map());

  if (!powerOn) {
    diagnostics.push({
      id: 'bench-power-off',
      severity: 'error',
      title: 'Trainer Power is OFF (No Power)',
      message:
        'Turn ON the POWER rocker switch on the Trainer Panel to drive +5V, GND, switches, and clock.',
    });
  } else if (!railPowerEnabled && components.length > 0) {
    diagnostics.push({
      id: 'bench-rails-off',
      severity: 'info',
      title: 'Breadboard Bus Rails Unlinked',
      message:
        'Supply rails are isolated; wire +5V and GND from the Trainer binding posts to your ICs or link rails.',
    });
  }

  for (const comp of components) {
    if (comp.kind !== 'IC') continue;
    const placements = componentPlacements.get(comp.id) ?? [];
    const icDef = getICById(comp.icId);
    const vccPin = icDef?.pins.find((p) => p.direction === 'VCC')?.number;
    const gndPin = icDef?.pins.find((p) => p.direction === 'GND')?.number;
    let hasVcc = false;
    let hasGnd = false;
    for (const p of placements) {
      const state = initialNet.rootState.get(uf.find(getHoleStripKey(p.holeId))) ?? 'Z';
      if (p.direction === 'VCC' && state === '1') hasVcc = true;
      if (p.direction === 'GND' && state === '0') hasGnd = true;
    }
    poweredICs[comp.id] = { hasVcc, hasGnd };
    const dispName = formatComponentDisplayName(comp);
    if (!powerOn) {
      diagnostics.push({
        id: `pwr-${comp.id}`,
        severity: 'error',
        componentId: comp.id,
        title: `${dispName}: No Power`,
        message: 'Trainer POWER switch is OFF. Outputs are Unknown (X).',
      });
    } else if (!hasVcc || !hasGnd) {
      const missing: string[] = [];
      if (!hasVcc) missing.push(`Pin ${vccPin ?? 'VCC'} (+5V)`);
      if (!hasGnd) missing.push(`Pin ${gndPin ?? 'GND'} (0V)`);
      diagnostics.push({
        id: `pwr-${comp.id}`,
        severity: 'error',
        componentId: comp.id,
        title: `${dispName} Missing Power`,
        message: `Connect ${missing.join(' and ')} to valid supply rails before simulating.`,
      });
    }
  }

  // 4. Event-Driven Unit-Delay Delta-Cycle Engine
  const poweredUnitsList: SimUnit[] = [];
  const unpoweredOutputs = new Map<string, DriverRecord[]>();

  for (const comp of components) {
    if (comp.kind !== 'IC' || !comp.icId) continue;
    const icDef = getICById(comp.icId);
    const placements = componentPlacements.get(comp.id) ?? [];
    const pwr = poweredICs[comp.id];

    if (!powerOn || !pwr?.hasVcc || !pwr?.hasGnd || !icDef) {
      for (const p of placements) {
        if (p.direction === 'OUTPUT' || p.direction === 'BIDIR') {
          const stripKey = getHoleStripKey(p.holeId);
          const root = uf.find(stripKey);
          if (!unpoweredOutputs.has(root)) unpoweredOutputs.set(root, []);
          unpoweredOutputs.get(root)!.push({
            pinKey: `${comp.id}:${p.pinNumber}`,
            label: `${comp.label} Pin ${p.pinNumber} (${p.pinName})`,
            state: 'X',
            noResRoot: ufNoRes.find(stripKey),
          });
        }
      }
      continue;
    }

    poweredUnitsList.push(...buildICUnits(comp, icDef, placements, uf, ufNoRes));
  }

  // Initialize unit outputs, internals, and previous inputs from prevMemory (or 'X' on power-up)
  let unitOutputs: Record<string, LogicState> = {};
  let unitInternals: Record<string, Record<string, number | string>> = {};
  let lastUnitInputs: Record<string, LogicState> = {};
  const nextPoweredUnits: Record<string, boolean> = {};

  for (const u of poweredUnitsList) {
    const wasPowered = Boolean(prevMemory?.poweredUnits[u.unitId]);
    nextPoweredUnits[u.unitId] = true;

    for (const outPin of u.outputPins) {
      const pk = `${u.compId}:${outPin}`;
      unitOutputs[pk] = wasPowered ? prevMemory?.unitOutputs[pk] ?? 'X' : 'X';
    }

    if (u.isSequential) {
      if (wasPowered && prevMemory?.unitInternals[u.unitId]) {
        unitInternals[u.unitId] = { ...prevMemory.unitInternals[u.unitId] };
      } else if (isNonVolatileUnitKind(u.kind)) {
        const persisted =
          prevMemory?.nonVolatileMemory?.[u.compId] ??
          components.find((c) => c.id === u.compId)?.internalState;
        unitInternals[u.unitId] = persisted ? { ...persisted } : {};
      } else if (!prevMemory && components.find((c) => c.id === u.compId)?.internalState) {
        // Legacy fallback when caller passes comp.internalState without prevMemory
        const legacyState = components.find((c) => c.id === u.compId)!.internalState!;
        if (
          u.kind === '7473_FF' ||
          u.kind === '7474_FF' ||
          u.kind === '7476_FF' ||
          u.kind === '74112_FF'
        ) {
          const ffKey = u.unitId.endsWith(':ff2') ? 'ff2' : 'ff1';
          unitInternals[u.unitId] = {
            q: (legacyState[ffKey] as LogicState) ?? 'X',
          };
        } else if (u.kind === '7490_MOD2' || u.kind === '7493_MOD2') {
          unitInternals[u.unitId] = { count: Number(legacyState.mod2 ?? 0) };
        } else if (u.kind === '7490_MOD5' || u.kind === '7493_MOD8') {
          unitInternals[u.unitId] = { count: Number(legacyState.modHigh ?? 0) };
        } else if (u.kind === '4017') {
          unitInternals[u.unitId] = { count: Number(legacyState.count ?? 0) };
        } else {
          unitInternals[u.unitId] = {};
        }
      } else {
        unitInternals[u.unitId] = {};
      }
    }

    for (const inPin of u.inputPins) {
      const ik = `${u.unitId}:${inPin}`;
      if (wasPowered && prevMemory?.lastUnitInputs[ik] !== undefined) {
        lastUnitInputs[ik] = prevMemory.lastUnitInputs[ik];
      } else if (!prevMemory && u.isSequential) {
        const legacyState = components.find((c) => c.id === u.compId)?.internalState;
        const ffKey = u.unitId.endsWith(':ff2') ? 'ff2' : 'ff1';
        if (legacyState && `${ffKey}_clk` in legacyState && inPin === u.pinAliases.clk) {
          lastUnitInputs[ik] = legacyState[`${ffKey}_clk`] as LogicState;
        }
      }
    }
  }

  const buildOutputDriverMap = (outputsObj: Record<string, LogicState>) => {
    const map = new Map<string, DriverRecord[]>();
    for (const [root, recs] of unpoweredOutputs.entries()) {
      map.set(root, [...recs]);
    }
    for (const u of poweredUnitsList) {
      for (const outPin of u.outputPins) {
        const st = outputsObj[`${u.compId}:${outPin}`] ?? 'X';
        const root = u.pinRoots[outPin];
        const noResRoot = u.pinNoResRoots[outPin];
        if (!map.has(root)) map.set(root, []);
        map.get(root)!.push({
          pinKey: `${u.compId}:${outPin}`,
          label: `${u.compLabel} Pin ${outPin} (${u.pinNames[outPin] ?? ''})`,
          state: st,
          noResRoot,
        });
      }
    }
    return map;
  };

  // Capture initial powered unit outputs to detect SR forbidden-release race across calls
  const initialPoweredOutputs: Record<string, LogicState> = { ...unitOutputs };

  const MAX_WAVES = 64;
  let deltaCyclesUsed = 0;
  let unstableOscillation = false;
  let raceDetected = false;
  const oscillatingOutputPins = new Set<string>();
  const asyncRaceUnits = new Map<string, SimUnit>();

  const snapshotHistory: {
    key: string;
    outputs: Record<string, LogicState>;
    internals: Record<string, Record<string, number | string>>;
  }[] = [];
  const seenSnapshots = new Map<string, number>();

  let finalNet = computeNetDrivers(buildOutputDriverMap(unitOutputs));

  for (let wave = 0; wave < MAX_WAVES; wave++) {
    finalNet = computeNetDrivers(buildOutputDriverMap(unitOutputs));
    const snapKey = `${serializeRecordSorted(unitOutputs)}##${serializeInternalsSorted(unitInternals)}`;

    if (seenSnapshots.has(snapKey)) {
      // A state cycle occurred across unit-delay waves!
      const cycleStart = seenSnapshots.get(snapKey)!;
      const cycleSlices = snapshotHistory.slice(cycleStart);
      const varyingUnitIds = new Set<string>();

      for (const u of poweredUnitsList) {
        let varied = false;
        for (const outPin of u.outputPins) {
          const pk = `${u.compId}:${outPin}`;
          const firstVal = cycleSlices[0].outputs[pk];
          if (cycleSlices.some((s) => s.outputs[pk] !== firstVal)) {
            varied = true;
            oscillatingOutputPins.add(pk);
          }
        }
        if (varied) varyingUnitIds.add(u.unitId);
      }

      // Check for Cross-Coupled NAND or NOR SR Latch simultaneous forbidden-input release race
      const racePairs: [SimUnit, SimUnit][] = [];
      const varyingList = poweredUnitsList.filter((u) => varyingUnitIds.has(u.unitId));

      for (let i = 0; i < varyingList.length; i++) {
        for (let j = i + 1; j < varyingList.length; j++) {
          const uA = varyingList[i];
          const uB = varyingList[j];
          if (
            !(
              (uA.kind === 'NAND2' && uB.kind === 'NAND2') ||
              (uA.kind === 'NOR2' && uB.kind === 'NOR2')
            )
          ) {
            continue;
          }
          const outRootA = uA.pinRoots[uA.pinAliases.y];
          const outRootB = uB.pinRoots[uB.pinAliases.y];
          if (outRootA === outRootB) continue;

          const aIn1Root = uA.pinRoots[uA.pinAliases.a];
          const aIn2Root = uA.pinRoots[uA.pinAliases.b];
          const bIn1Root = uB.pinRoots[uB.pinAliases.a];
          const bIn2Root = uB.pinRoots[uB.pinAliases.b];

          const aFedByB = aIn1Root === outRootB || aIn2Root === outRootB;
          const bFedByA = bIn1Root === outRootA || bIn2Root === outRootA;
          if (!aFedByB || !bFedByA) continue;

          const extPinA = aIn1Root === outRootB ? uA.pinAliases.b : uA.pinAliases.a;
          const extPinB = bIn1Root === outRootA ? uB.pinAliases.b : uB.pinAliases.a;
          const extValA = readNormalizedInput(
            finalNet.rootState.get(uA.pinRoots[extPinA]) ?? 'Z',
            uA.isCmos
          );
          const extValB = readNormalizedInput(
            finalNet.rootState.get(uB.pinRoots[extPinB]) ?? 'Z',
            uB.isCmos
          );

          const forbiddenLevel: LogicState = uA.kind === 'NAND2' ? '1' : '0';
          const releaseInputLevel: LogicState = uA.kind === 'NAND2' ? '1' : '0';

          const prevOutA = initialPoweredOutputs[`${uA.compId}:${uA.pinAliases.y}`];
          const prevOutB = initialPoweredOutputs[`${uB.compId}:${uB.pinAliases.y}`];
          const hadForbiddenBefore =
            (prevOutA === forbiddenLevel && prevOutB === forbiddenLevel) ||
            cycleSlices.some(
              (s) =>
                s.outputs[`${uA.compId}:${uA.pinAliases.y}`] === forbiddenLevel &&
                s.outputs[`${uB.compId}:${uB.pinAliases.y}`] === forbiddenLevel
            );

          if (
            hadForbiddenBefore &&
            extValA === releaseInputLevel &&
            extValB === releaseInputLevel
          ) {
            racePairs.push([uA, uB]);
          }
        }
      }

      const racePins = new Set<string>();
      if (racePairs.length > 0) {
        raceDetected = true;
        for (const [uA, uB] of racePairs) {
          racePins.add(`${uA.compId}:${uA.pinAliases.y}`);
          racePins.add(`${uB.compId}:${uB.pinAliases.y}`);
          unitOutputs[`${uA.compId}:${uA.pinAliases.y}`] = 'X';
          unitOutputs[`${uB.compId}:${uB.pinAliases.y}`] = 'X';
        }
        diagnostics.push({
          id: 'sr-latch-race',
          severity: 'warning',
          title: 'SR Latch Race Condition',
          message: 'Race: forbidden input released',
        });
      }

      for (const pk of oscillatingOutputPins) {
        unitOutputs[pk] = 'X';
        if (!racePins.has(pk)) {
          unstableOscillation = true;
        }
      }
      if (!unstableOscillation) {
        for (const pk of racePins) {
          oscillatingOutputPins.delete(pk);
        }
      }

      // Recompute nets after marking cycle/race outputs to 'X' and propagate downstream once
      finalNet = computeNetDrivers(buildOutputDriverMap(unitOutputs));
      break;
    }

    seenSnapshots.set(snapKey, snapshotHistory.length);
    snapshotHistory.push({
      key: snapKey,
      outputs: { ...unitOutputs },
      internals: Object.fromEntries(
        Object.entries(unitInternals).map(([k, v]) => [k, { ...v }])
      ),
    });

    const nextUnitOutputs: Record<string, LogicState> = { ...unitOutputs };
    const nextUnitInternals: Record<string, Record<string, number | string>> = {};
    const nextLastUnitInputs: Record<string, LogicState> = { ...lastUnitInputs };
    let changed = false;

    for (const u of poweredUnitsList) {
      const currInputs: Record<number, LogicState> = {};
      const prevInputs: Record<number, LogicState> = {};
      for (const inPin of u.inputPins) {
        const netVal = finalNet.rootState.get(u.pinRoots[inPin]) ?? 'Z';
        currInputs[inPin] = netVal;
        const ik = `${u.unitId}:${inPin}`;
        prevInputs[inPin] =
          lastUnitInputs[ik] !== undefined ? lastUnitInputs[ik] : netVal;
        nextLastUnitInputs[ik] = netVal;
      }

      const { outputs, nextInternal, asyncRace } = evaluateSimUnit(
        u,
        currInputs,
        prevInputs,
        unitInternals[u.unitId] ?? {},
        { ne555Phase: trainerState.ne555Phase }
      );
      if (asyncRace) {
        asyncRaceUnits.set(u.unitId, u);
      }
      nextUnitInternals[u.unitId] = nextInternal;

      for (const outPin of u.outputPins) {
        const pk = `${u.compId}:${outPin}`;
        const val = outputs[outPin] ?? 'Z';
        if (val !== unitOutputs[pk]) {
          changed = true;
        }
        nextUnitOutputs[pk] = val;
      }
    }

    if (
      !changed &&
      serializeInternalsSorted(nextUnitInternals) === serializeInternalsSorted(unitInternals)
    ) {
      lastUnitInputs = nextLastUnitInputs;
      unitInternals = nextUnitInternals;
      break;
    }

    unitOutputs = nextUnitOutputs;
    unitInternals = nextUnitInternals;
    lastUnitInputs = nextLastUnitInputs;
    deltaCyclesUsed++;

    if (wave === MAX_WAVES - 1) {
      unstableOscillation = true;
      for (const u of poweredUnitsList) {
        for (const outPin of u.outputPins) {
          const pk = `${u.compId}:${outPin}`;
          if (unitOutputs[pk] !== snapshotHistory[snapshotHistory.length - 1]?.outputs[pk]) {
            oscillatingOutputPins.add(pk);
            unitOutputs[pk] = 'X';
          }
        }
      }
      finalNet = computeNetDrivers(buildOutputDriverMap(unitOutputs));
    }
  }

  for (const u of asyncRaceUnits.values()) {
    const preVal = readNormalizedInput(
      finalNet.rootState.get(u.pinRoots[u.pinAliases.pre]) ?? 'Z',
      u.isCmos
    );
    const clrVal = readNormalizedInput(
      finalNet.rootState.get(u.pinRoots[u.pinAliases.clr]) ?? 'Z',
      u.isCmos
    );
    if (preVal === '1' && clrVal === '1') {
      raceDetected = true;
      diagnostics.push({
        id: `ff-async-race-${u.unitId}`,
        severity: 'warning',
        componentId: u.compId,
        title: `${u.compLabel} Preset/Clear Race`,
        message: 'Race: preset and clear released together',
      });
    }
  }

  // Phase 2: Post-settle autonomous 'X' feedback probe
  // Detects odd-inversion self-oscillating rings stuck at 'X' (e.g., 74LS04 Pin 2 -> Pin 1)
  // WITHOUT misclassifying bistable power-up 'X' latches (e.g., 74LS00 SR latch with S=1, R=1).
  if (!unstableOscillation && !raceDetected && powerOn) {
    const combUnits = poweredUnitsList.filter((u) => !u.isSequential && u.outputPins.length === 1);
    const combByOutputRoot = new Map<string, SimUnit[]>();
    for (const u of combUnits) {
      const r = u.pinRoots[u.outputPins[0]];
      if (!combByOutputRoot.has(r)) combByOutputRoot.set(r, []);
      combByOutputRoot.get(r)!.push(u);
    }

    const xUnits = combUnits.filter(
      (u) => unitOutputs[`${u.compId}:${u.outputPins[0]}`] === 'X'
    );
    if (xUnits.length > 0) {
      const xUnitById = new Map(xUnits.map((u) => [u.unitId, u]));
      const getInputDeps = (u: SimUnit): SimUnit[] => {
        const deps: SimUnit[] = [];
        for (const inPin of u.inputPins) {
          const drivers = combByOutputRoot.get(u.pinRoots[inPin]) ?? [];
          for (const d of drivers) {
            if (xUnitById.has(d.unitId)) deps.push(d);
          }
        }
        return deps;
      };

      const reverseDeps = new Map<string, SimUnit[]>();
      for (const u of xUnits) reverseDeps.set(u.unitId, []);
      for (const u of xUnits) {
        for (const dep of getInputDeps(u)) {
          reverseDeps.get(dep.unitId)!.push(u);
        }
      }

      const bfsReach = (startId: string, nextFn: (u: SimUnit) => SimUnit[]): Set<string> => {
        const reached = new Set<string>();
        const queue: SimUnit[] = [...nextFn(xUnitById.get(startId)!)];
        while (queue.length > 0) {
          const cur = queue.shift()!;
          if (reached.has(cur.unitId)) continue;
          reached.add(cur.unitId);
          for (const nxt of nextFn(cur)) {
            if (!reached.has(nxt.unitId)) queue.push(nxt);
          }
        }
        return reached;
      };

      const visitedScc = new Set<string>();
      for (const seedUnit of xUnits) {
        if (visitedScc.has(seedUnit.unitId)) continue;
        const canReachSeed = bfsReach(seedUnit.unitId, getInputDeps);
        if (!canReachSeed.has(seedUnit.unitId)) continue;
        const seedCanReach = bfsReach(seedUnit.unitId, (u) => reverseDeps.get(u.unitId) ?? []);
        const sccUnits = xUnits.filter(
          (u) => canReachSeed.has(u.unitId) && seedCanReach.has(u.unitId)
        );
        sccUnits.forEach((u) => visitedScc.add(u.unitId));

        // Seed the SCC asynchronously in BFS order starting from seedUnit='0'
        const trialOutputs: Record<string, LogicState> = { ...unitOutputs };
        const seedPk = `${seedUnit.compId}:${seedUnit.outputPins[0]}`;
        trialOutputs[seedPk] = '0';

        const bfsOrder: SimUnit[] = [seedUnit];
        const queued = new Set<string>([seedUnit.unitId]);
        for (let idx = 0; idx < bfsOrder.length; idx++) {
          const cur = bfsOrder[idx];
          for (const nxt of reverseDeps.get(cur.unitId) ?? []) {
            if (!queued.has(nxt.unitId) && sccUnits.some((s) => s.unitId === nxt.unitId)) {
              queued.add(nxt.unitId);
              bfsOrder.push(nxt);
            }
          }
        }
        for (const cu of bfsOrder.slice(1)) {
          const trialNet = computeNetDrivers(buildOutputDriverMap(trialOutputs));
          const curIn: Record<number, LogicState> = {};
          for (const ip of cu.inputPins) {
            curIn[ip] = trialNet.rootState.get(cu.pinRoots[ip]) ?? 'Z';
          }
          const { outputs } = evaluateSimUnit(cu, curIn, curIn, {});
          const op = cu.outputPins[0];
          const v = outputs[op] ?? 'Z';
          trialOutputs[`${cu.compId}:${op}`] = v === '0' || v === '1' ? v : '1';
        }

        // Now synchronously step the SCC to verify whether a stable fixed point exists or it oscillates
        const trialSeen = new Set<string>();
        let settledBistable = false;
        let oscillated = false;

        for (let tw = 0; tw < 24; tw++) {
          const trialNet = computeNetDrivers(buildOutputDriverMap(trialOutputs));
          const nextTrial: Record<string, LogicState> = { ...trialOutputs };
          let tChanged = false;
          for (const cu of sccUnits) {
            const curIn: Record<number, LogicState> = {};
            for (const ip of cu.inputPins) {
              curIn[ip] = trialNet.rootState.get(cu.pinRoots[ip]) ?? 'Z';
            }
            const { outputs } = evaluateSimUnit(cu, curIn, curIn, {});
            for (const op of cu.outputPins) {
              const pk = `${cu.compId}:${op}`;
              const v = outputs[op] ?? 'Z';
              if (v !== trialOutputs[pk]) tChanged = true;
              nextTrial[pk] = v;
            }
          }
          if (!tChanged) {
            settledBistable = true;
            break;
          }
          const tKey = sccUnits
            .map((cu) => `${cu.compId}:${cu.outputPins[0]}=${nextTrial[`${cu.compId}:${cu.outputPins[0]}`]}`)
            .join('|');
          if (trialSeen.has(tKey)) {
            oscillated = true;
            break;
          }
          trialSeen.add(tKey);
          Object.assign(trialOutputs, nextTrial);
        }

        if (oscillated && !settledBistable) {
          unstableOscillation = true;
          for (const cu of sccUnits) {
            oscillatingOutputPins.add(`${cu.compId}:${cu.outputPins[0]}`);
          }
        }
      }
    }
  }

  // Downstream combinational propagation after any 'X' latch/oscillation updates
  if (raceDetected || unstableOscillation) {
    for (let settle = 0; settle < 12; settle++) {
      finalNet = computeNetDrivers(buildOutputDriverMap(unitOutputs));
      let extraChanged = false;
      for (const u of poweredUnitsList) {
        if (u.isSequential) continue;
        const anyOsc = u.outputPins.some((op) => oscillatingOutputPins.has(`${u.compId}:${op}`));
        if (anyOsc) continue;
        const curIn: Record<number, LogicState> = {};
        for (const ip of u.inputPins) {
          curIn[ip] = finalNet.rootState.get(u.pinRoots[ip]) ?? 'Z';
        }
        const { outputs } = evaluateSimUnit(u, curIn, curIn, {});
        for (const op of u.outputPins) {
          const pk = `${u.compId}:${op}`;
          const v = outputs[op] ?? 'Z';
          if (v !== unitOutputs[pk]) {
            unitOutputs[pk] = v;
            extraChanged = true;
          }
        }
      }
      if (!extraChanged) break;
    }
    finalNet = computeNetDrivers(buildOutputDriverMap(unitOutputs));
  }

  // Collect oscillating net names and emit explicit diagnostics
  const oscillatingNetSet = new Set<string>();
  if (unstableOscillation) {
    for (const pk of oscillatingOutputPins) {
      const [cid, pStr] = pk.split(':');
      const pinNum = Number(pStr);
      const pl = (componentPlacements.get(cid) ?? []).find((p) => p.pinNumber === pinNum);
      if (pl) {
        const netName = holeNets[pl.holeId];
        if (netName) oscillatingNetSet.add(netName);
      }
    }
    if (oscillatingNetSet.size === 0) {
      diagnostics.push({
        id: 'oscillation-general',
        severity: 'warning',
        title: 'Oscillation Detected',
        message: 'Oscillation detected on net feedback loop (resolved to X).',
      });
    } else {
      Array.from(oscillatingNetSet).forEach((netName, idx) => {
        diagnostics.push({
          id: `oscillation-${idx}`,
          severity: 'warning',
          title: `Oscillation on ${netName}`,
          message: `Oscillation detected on net ${netName}`,
        });
      });
    }
  }

  if (finalNet.conflicts.length > 0) {
    finalNet.conflicts.forEach((c, idx) => {
      const netLabel = rootToNet.get(c.root) ?? 'Net';
      const leftPin = c.highLabels[0] ?? 'HIGH Driver';
      const rightPin = c.lowLabels[0] ?? 'LOW Driver';
      diagnostics.push({
        id: `short-circuit-${idx}`,
        severity: 'error',
        title: `Output Conflict on ${netLabel}`,
        message: `Contention between ${leftPin} (HIGH) and ${rightPin} (LOW). Two outputs cannot drive the same node to opposite levels (state = X).`,
      });
    });
  }

  // Build updatedInternalStates for backward compatibility with existing UI/preset callers
  const updatedInternalStates: Record<string, Record<string, number | string>> = {};
  for (const comp of components) {
    if (comp.kind !== 'IC') continue;
    const compUnits = poweredUnitsList.filter((u) => u.compId === comp.id);
    if (compUnits.length === 0) {
      updatedInternalStates[comp.id] = comp.internalState ?? {};
      continue;
    }
    const merged: Record<string, number | string> = {};
    for (const u of compUnits) {
      const st = unitInternals[u.unitId] ?? {};
      if (
        u.kind === '7473_FF' ||
        u.kind === '7474_FF' ||
        u.kind === '7476_FF' ||
        u.kind === '74112_FF'
      ) {
        const ffKey = u.unitId.endsWith(':ff2') ? 'ff2' : 'ff1';
        if (st.q !== undefined) merged[ffKey] = st.q;
        if (u.pinAliases.clk !== undefined) {
          const clkVal = lastUnitInputs[`${u.unitId}:${u.pinAliases.clk}`];
          if (clkVal !== undefined) merged[`${ffKey}_clk`] = clkVal;
        }
      } else if (u.kind === '7490_MOD2' || u.kind === '7493_MOD2') {
        merged.mod2 = st.count ?? 0;
        const ckaVal = lastUnitInputs[`${u.unitId}:14`];
        if (ckaVal !== undefined) merged.prevCka = ckaVal;
      } else if (u.kind === '7490_MOD5' || u.kind === '7493_MOD8') {
        merged.modHigh = st.count ?? 0;
        const ckbVal = lastUnitInputs[`${u.unitId}:1`];
        if (ckbVal !== undefined) merged.prevCkb = ckbVal;
      } else if (u.kind === '4017') {
        merged.count = st.count ?? 0;
        const clkVal = lastUnitInputs[`${u.unitId}:14`];
        if (clkVal !== undefined) merged.prevClk = clkVal;
      }
    }
    updatedInternalStates[comp.id] = merged;
  }

  // 5. Build holeStates, netStates, pinStates, floating input warnings, and LED/7-seg outputs
  const holeStates: Record<string, LogicState> = {};
  const getStripState = (stripKey: string): LogicState => {
    const root = stripToRoot.get(stripKey) ?? uf.find(stripKey);
    return finalNet.rootState.get(root) ?? 'Z';
  };

  for (const { term, stripKey } of PANEL_TERMINAL_STRIPS) {
    const st = getStripState(stripKey);
    if (st !== 'Z') holeStates[term] = st;
  }
  for (const col of CORE_BOARD_CACHE.cols) {
    const topSt = getStripState(col.topStrip);
    if (topSt !== 'Z') {
      for (const h of col.topHoles) holeStates[h] = topSt;
    }
    const botSt = getStripState(col.botStrip);
    if (botSt !== 'Z') {
      for (const h of col.botHoles) holeStates[h] = botSt;
    }
  }
  for (const r of CORE_BOARD_CACHE.rails) {
    const st = getStripState(r.stripKey);
    if (st !== 'Z') {
      for (const h of r.holes) holeStates[h] = st;
    }
  }
  for (const bId of activeExpBoards) {
    const cache = bId === 'bb2' ? BB2_BOARD_CACHE : BB3_BOARD_CACHE;
    const vccSt = getStripState(cache.pwrVccStrip!);
    if (vccSt !== 'Z') {
      for (const h of cache.pwrVccHoles!) holeStates[h] = vccSt;
    }
    const gndSt = getStripState(cache.pwrGndStrip!);
    if (gndSt !== 'Z') {
      for (const h of cache.pwrGndHoles!) holeStates[h] = gndSt;
    }
    for (const col of cache.cols) {
      const topSt = getStripState(col.topStrip);
      if (topSt !== 'Z') {
        for (const h of col.topHoles) holeStates[h] = topSt;
      }
      const botSt = getStripState(col.botStrip);
      if (botSt !== 'Z') {
        for (const h of col.botHoles) holeStates[h] = botSt;
      }
    }
    for (const r of cache.rails) {
      const st = getStripState(r.stripKey);
      if (st !== 'Z') {
        for (const h of r.holes) holeStates[h] = st;
      }
    }
  }

  const netStates: Record<string, LogicState> = {};
  for (const [root, netName] of rootToNet.entries()) {
    netStates[netName] = finalNet.rootState.get(root) ?? 'Z';
  }

  const pinStates: Record<string, LogicState> = {};
  const componentOutputs: BreadboardSimulationResult['componentOutputs'] = {};
  const resistors = components.filter((c) => c.kind === 'RESISTOR_330');

  for (const comp of components) {
    const placements = componentPlacements.get(comp.id) ?? [];
    const rawHolePinStates: Record<number, LogicState> = {};
    for (const p of placements) {
      const st = finalNet.rootState.get(uf.find(getHoleStripKey(p.holeId))) ?? 'Z';
      rawHolePinStates[p.pinNumber] = st;
      pinStates[`${comp.id}:${p.pinNumber}`] = st;
    }

    if (
      comp.kind === 'IC' &&
      powerOn &&
      poweredICs[comp.id]?.hasVcc &&
      poweredICs[comp.id]?.hasGnd
    ) {
      const ic = getICById(comp.icId);
      if (ic) {
        const isCmos = ic.family.includes('CMOS');
        const floatingPins = findFloatingInputsForIC(ic, placements, rawHolePinStates);
        if (floatingPins.length > 0) {
          const dispName = formatComponentDisplayName(comp);
          diagnostics.push({
            id: `float-${comp.id}`,
            severity: 'warning',
            componentId: comp.id,
            title: isCmos
              ? `${dispName} Floating CMOS Input`
              : `${dispName} Floating TTL Input`,
            message: isCmos
              ? `Unconnected CMOS input(s): ${floatingPins
                  .map((f) => `Pin ${f.pinNumber} (${f.pinName})`)
                  .join(', ')} read Unknown (X). Wire them to +5V, GND, or a signal.`
              : `Unconnected 74LS input(s): ${floatingPins
                  .map((f) => `Pin ${f.pinNumber} (${f.pinName})`)
                  .join(', ')} float HIGH (1). Wire all unused inputs on active gates.`,
          });
        }
      }
    }

    if (
      comp.kind === 'LED_RED' ||
      comp.kind === 'LED_GREEN' ||
      comp.kind === 'LED_BLUE' ||
      comp.kind === 'LED_YELLOW' ||
      comp.kind === 'LED_CYAN'
    ) {
      const anode = pinStates[`${comp.id}:1`] ?? 'Z';
      const cathode = pinStates[`${comp.id}:2`] ?? 'Z';
      const sameStrip =
        placements.length === 2 &&
        getHoleStripKey(placements[0].holeId) === getHoleStripKey(placements[1].holeId);

      let hasSeriesResistor = false;
      if (placements.length === 2 && !sameStrip) {
        const noResAnode = ufNoRes.find(getHoleStripKey(placements[0].holeId));
        const noResCathode = ufNoRes.find(getHoleStripKey(placements[1].holeId));
        const directAnodeDriven =
          (finalNet.noResDirectStates.get(noResAnode)?.size ?? 0) > 0;
        const directCathodeDriven =
          (finalNet.noResDirectStates.get(noResCathode)?.size ?? 0) > 0;

        for (const res of resistors) {
          const rPins = componentPlacements.get(res.id) ?? [];
          if (rPins.length !== 2) continue;
          const r0 = ufNoRes.find(getHoleStripKey(rPins[0].holeId));
          const r1 = ufNoRes.find(getHoleStripKey(rPins[1].holeId));
          const s0 = finalNet.rootState.get(uf.find(getHoleStripKey(rPins[0].holeId))) ?? 'Z';
          const s1 = finalNet.rootState.get(uf.find(getHoleStripKey(rPins[1].holeId))) ?? 'Z';
          const onAnode =
            !directAnodeDriven &&
            ((r0 === noResAnode && (s1 === '1' || s1 === '0')) ||
              (r1 === noResAnode && (s0 === '1' || s0 === '0')));
          const onCathode =
            !directCathodeDriven &&
            ((r0 === noResCathode && s1 === '0') || (r1 === noResCathode && s0 === '0'));

          if (onAnode || onCathode) {
            hasSeriesResistor = true;
            break;
          }
        }
      }

      let reason: string | undefined;
      if (!powerOn) {
        reason = 'Bench +5V supply is OFF';
      } else if (sameStrip) {
        reason = 'Anode (A) and Cathode (K) are shorted on the same column';
        diagnostics.push({
          id: `led-short-${comp.id}`,
          severity: 'warning',
          componentId: comp.id,
          title: `${comp.label} Leads Shorted`,
          message:
            'Anode and Cathode share the same breadboard column. Move one lead to a separate column.',
        });
      } else if (anode === 'Z' || cathode === 'Z') {
        reason =
          anode === 'Z' && cathode === 'Z'
            ? 'Anode (A) and Cathode (K) are unconnected'
            : anode === 'Z'
              ? 'Anode (A +) is floating / unconnected'
              : 'Cathode (K -) is floating / not wired to GND';
      } else if (anode === '0' && cathode === '1') {
        reason = 'Reverse-biased: Anode (A) is 0V and Cathode (K) is +5V';
        diagnostics.push({
          id: `led-rev-${comp.id}`,
          severity: 'info',
          componentId: comp.id,
          title: `${comp.label} Reverse Biased`,
          message: 'Anode (+) is 0V and Cathode (-) is +5V. LED will remain OFF.',
        });
      } else if (anode === 'X' || cathode === 'X') {
        reason = 'Input net is Unknown (X) — check IC power or bus conflicts';
      } else if (anode === '0' && cathode === '0') {
        reason = 'Logic LOW (0V) on Anode (A)';
      } else if (anode === '1' && cathode === '1') {
        reason = 'Both Anode (A) and Cathode (K) are HIGH (+5V) — no voltage drop';
      } else if (anode === '1' && cathode === '0' && !hasSeriesResistor) {
        reason = 'No current-limiting resistor in series (add a 330Ω resistor)';
        diagnostics.push({
          id: `led-no-res-${comp.id}`,
          severity: 'warning',
          componentId: comp.id,
          title: `${comp.label}: No current-limiting resistor`,
          message:
            'Forward-biased LED without a series 330Ω resistor. Place a 330Ω resistor in series with Anode or Cathode.',
        });
      }

      const active =
        powerOn && !sameStrip && anode === '1' && cathode === '0' && hasSeriesResistor;
      componentOutputs[comp.id] = {
        active,
        state: anode,
        hasSeriesResistor,
        reason,
      };
    } else if (comp.kind === 'LOGIC_PROBE') {
      const probeState = pinStates[`${comp.id}:1`] ?? 'Z';
      componentOutputs[comp.id] = {
        active: probeState === '1',
        state: probeState,
      };
    } else if (comp.kind === 'SEVEN_SEG') {
      const com = pinStates[`${comp.id}:8`] ?? 'Z';
      const segNames = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
      const segments: Record<string, boolean> = {};
      segNames.forEach((s, idx) => {
        const val = pinStates[`${comp.id}:${idx + 1}`] ?? 'Z';
        segments[s] = powerOn && com === '0' && val === '1';
      });
      componentOutputs[comp.id] = {
        active: Object.values(segments).some(Boolean),
        state: com === '0' ? '1' : 'Z',
        segments,
      };
    }
  }

  // 6. Compute Trainer Panel Outputs (16 LEDs L0..L15 + BCD 7-Segment)
  const trainerLeds = Array.from({ length: 16 }, (_, index) => {
    const terminalId = `P:LED_${index}` as PanelTerminalId;
    const state = holeStates[terminalId] ?? 'Z';
    return {
      index,
      terminalId,
      state,
      lit: powerOn && state === '1',
      unknown: state === 'Z' || state === 'X',
    };
  });

  const segA = holeStates['P:SEG_A'] ?? 'Z';
  const segB = holeStates['P:SEG_B'] ?? 'Z';
  const segC = holeStates['P:SEG_C'] ?? 'Z';
  const segD = holeStates['P:SEG_D'] ?? 'Z';
  const segDp = holeStates['P:SEG_DP'] ?? 'Z';
  const bcdValidBits =
    powerOn &&
    [segA, segB, segC, segD].every((bit) => bit === '0' || bit === '1');
  const bcdVal = bcdValidBits
    ? (segD === '1' ? 8 : 0) +
      (segC === '1' ? 4 : 0) +
      (segB === '1' ? 2 : 0) +
      (segA === '1' ? 1 : 0)
    : -1;
  const blankSevenSeg = !bcdValidBits || bcdVal < 0 || bcdVal > 9;
  const segPattern =
    !blankSevenSeg && BCD_PATTERNS[bcdVal]
      ? BCD_PATTERNS[bcdVal]
      : { a: false, b: false, c: false, d: false, e: false, f: false, g: false };

  const signature = [
    powerOn ? '1' : '0',
    serializeRecordSorted(unitOutputs),
    serializeRecordSorted(lastUnitInputs),
    serializeInternalsSorted(unitInternals),
    serializeRecordSorted(netStates),
    Object.keys(nextPoweredUnits).sort().join(','),
  ].join('@@');

  const baseTime = prevMemory?.time ?? 0;
  const nextTime =
    !prevMemory
      ? Math.max(0, deltaCyclesUsed)
      : signature !== prevMemory.signature
        ? baseTime + Math.max(1, deltaCyclesUsed)
        : baseTime;

  const nextNonVolatileMemory: Record<string, Record<string, number | string>> = {
    ...(prevMemory?.nonVolatileMemory ?? {}),
  };
  for (const comp of components) {
    if (comp.kind === 'IC' && (comp.icId === '28c16' || comp.icId === '28c64')) {
      if (!nextNonVolatileMemory[comp.id] && comp.internalState) {
        nextNonVolatileMemory[comp.id] = { ...comp.internalState };
      }
    }
  }
  if (powerOn) {
    for (const u of poweredUnitsList) {
      if (isNonVolatileUnitKind(u.kind) && unitInternals[u.unitId]) {
        nextNonVolatileMemory[u.compId] = { ...unitInternals[u.unitId] };
      }
    }
  }

  const nextMemory: BreadboardSimMemory = {
    time: nextTime,
    unitOutputs: powerOn ? unitOutputs : {},
    lastUnitInputs: powerOn ? lastUnitInputs : {},
    unitInternals: powerOn ? unitInternals : {},
    netStates,
    poweredUnits: powerOn ? nextPoweredUnits : {},
    ...(Object.keys(nextNonVolatileMemory).length > 0
      ? { nonVolatileMemory: nextNonVolatileMemory }
      : {}),
    signature,
  };

  return {
    holeStates,
    holeNets,
    netHoles,
    netStates,
    pinStates,
    componentOutputs,
    trainerOutputs: {
      leds: trainerLeds,
      sevenSeg: {
        blank: blankSevenSeg,
        value: blankSevenSeg ? null : String(bcdVal),
        segments: segPattern,
        dp: powerOn && segDp === '1',
        inputs: { a: segA, b: segB, c: segC, d: segD, dp: segDp },
      },
      voltageText: powerOn ? '5.0V' : '0.0V',
    },
    diagnostics,
    poweredICs,
    shortCircuitDetected: finalNet.shortCircuit,
    unstableOscillation,
    oscillatingNets: Array.from(oscillatingNetSet),
    raceDetected,
    deltaCyclesUsed,
    simTime: nextTime,
    nextMemory,
    updatedInternalStates,
  };
}

/**
 * Migrates legacy saved breadboard circuits onto the Trainer Panel so the breadboard
 * holds only ICs and wires. Never mutates inputs or crashes on malformed records.
 */
export function migrateLegacyBreadboardCircuit(
  components: BreadboardComponent[],
  wires: BreadboardWire[],
  baseTrainerState?: TrainerPanelState
): {
  components: BreadboardComponent[];
  wires: BreadboardWire[];
  trainerState: TrainerPanelState;
  migratedCount: number;
  warnings: string[];
} {
  const trainerState: TrainerPanelState = baseTrainerState
    ? {
        ...baseTrainerState,
        clockMode: baseTrainerState.clockMode ?? 'RUN',
        switches: [...baseTrainerState.switches].slice(0, 16),
      }
    : createDefaultTrainerState();
  while (trainerState.switches.length < 16) {
    trainerState.switches.push('0');
  }

  const icOnly: BreadboardComponent[] = [];
  const legacyParts: BreadboardComponent[] = [];
  for (const c of components) {
    if (c && c.kind === 'IC') {
      icOnly.push(c);
    } else if (c) {
      legacyParts.push(c);
    }
  }

  if (legacyParts.length === 0) {
    return {
      components: icOnly,
      wires,
      trainerState,
      migratedCount: 0,
      warnings: [],
    };
  }

  const stripRemap = new Map<string, HoleId>();
  const dropStrips = new Set<string>();
  const resistorBridges: [string, string][] = [];
  const warnings: string[] = [];
  let nextSw = 0;
  let nextLed = 0;
  let migratedCount = 0;

  for (const part of legacyParts) {
    const placements = getComponentPinPlacements(part);
    if (part.kind === 'RESISTOR_330' && placements.length === 2) {
      resistorBridges.push([
        getHoleStripKey(placements[0].holeId),
        getHoleStripKey(placements[1].holeId),
      ]);
      migratedCount++;
      continue;
    }
    if (part.kind === 'CAPACITOR_100N') {
      migratedCount++;
      continue;
    }
    if (
      part.kind === 'SWITCH' ||
      part.kind === 'PUSHBUTTON' ||
      part.kind === 'SPST_SWITCH' ||
      part.kind === 'SPDT_SWITCH'
    ) {
      if (nextSw < 16 && placements.length > 0) {
        const term: PanelTerminalId = `P:SW_${nextSw}`;
        trainerState.switches[nextSw] = part.state === '1' ? '1' : '0';
        stripRemap.set(getHoleStripKey(placements[0].holeId), term);
        nextSw++;
        migratedCount++;
      } else {
        warnings.push(
          `Could not migrate ${part.label}: all 16 panel switches S0–S15 are occupied.`
        );
      }
      continue;
    }
    if (part.kind === 'CLOCK') {
      if (placements.length > 0) {
        stripRemap.set(getHoleStripKey(placements[0].holeId), 'P:CLK_OUT');
        trainerState.clockHz = part.frequencyHz ?? 1;
        trainerState.clockRunning = true;
        migratedCount++;
      }
      continue;
    }
    if (part.kind === 'VCC_SUPPLY' && placements.length > 0) {
      stripRemap.set(getHoleStripKey(placements[0].holeId), 'P:HIGH_SOCK');
      migratedCount++;
      continue;
    }
    if (part.kind === 'GND_SUPPLY' && placements.length > 0) {
      stripRemap.set(getHoleStripKey(placements[0].holeId), 'P:LOW_SOCK');
      migratedCount++;
      continue;
    }
    if (
      (part.kind.startsWith('LED_') || part.kind === 'LOGIC_PROBE') &&
      placements.length > 0
    ) {
      if (nextLed < 16) {
        const term: PanelTerminalId = `P:LED_${nextLed}`;
        stripRemap.set(getHoleStripKey(placements[0].holeId), term);
        if (placements[1]) {
          dropStrips.add(getHoleStripKey(placements[1].holeId));
        }
        nextLed++;
        migratedCount++;
      } else {
        warnings.push(
          `Could not migrate ${part.label}: all 16 panel LEDs L0–L15 are occupied.`
        );
      }
      continue;
    }
    if (part.kind === 'DIP_SWITCH') {
      warnings.push(
        `Removed legacy DIP switch "${part.label}"; use panel switches S0–S15 instead.`
      );
      migratedCount++;
      continue;
    }
    if (part.kind === 'SEVEN_SEG') {
      const segTerms: PanelTerminalId[] = ['P:SEG_A', 'P:SEG_B', 'P:SEG_C', 'P:SEG_D'];
      placements.slice(0, 4).forEach((pl, idx) => {
        stripRemap.set(getHoleStripKey(pl.holeId), segTerms[idx]);
      });
      migratedCount++;
    }
  }

  const resistorStrips = new Set<string>();
  for (const [kA, kB] of resistorBridges) {
    resistorStrips.add(kA);
    resistorStrips.add(kB);
  }
  for (let pass = 0; pass <= resistorBridges.length + 1; pass++) {
    for (const [kA, kB] of resistorBridges) {
      if (stripRemap.has(kB) && !stripRemap.has(kA)) {
        stripRemap.set(kA, stripRemap.get(kB)!);
      } else if (stripRemap.has(kA) && !stripRemap.has(kB)) {
        stripRemap.set(kB, stripRemap.get(kA)!);
      }
    }
    for (const w of wires) {
      const k1 = getHoleStripKey(w.from);
      const k2 = getHoleStripKey(w.to);
      if (resistorStrips.has(k1) && stripRemap.has(k2) && !stripRemap.has(k1)) {
        stripRemap.set(k1, stripRemap.get(k2)!);
      } else if (resistorStrips.has(k2) && stripRemap.has(k1) && !stripRemap.has(k2)) {
        stripRemap.set(k2, stripRemap.get(k1)!);
      }
    }
  }

  const migratedWires: BreadboardWire[] = [];
  for (const w of wires) {
    const kFrom = getHoleStripKey(w.from);
    const kTo = getHoleStripKey(w.to);
    if (dropStrips.has(kFrom) && w.to.startsWith('R:')) continue;
    if (dropStrips.has(kTo) && w.from.startsWith('R:')) continue;

    const nextFrom = stripRemap.get(kFrom) ?? w.from;
    const nextTo = stripRemap.get(kTo) ?? w.to;
    if (nextFrom === nextTo) continue;
    migratedWires.push({ ...w, from: nextFrom, to: nextTo });
  }

  if (migratedCount > 0) {
    warnings.unshift(
      `Migrated ${migratedCount} legacy breadboard component(s) to Trainer Panel switches/LEDs.`
    );
  }

  return {
    components: icOnly,
    wires: migratedWires,
    trainerState,
    migratedCount,
    warnings,
  };
}
