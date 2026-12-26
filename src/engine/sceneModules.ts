import {
  BoardId,
  BreadboardComponent,
  BreadboardRow,
  BreadboardWire,
  KitType,
} from '../types/electronics';

export const CORE_SCENE_W = 1860;
export const CORE_SCENE_H = 820;

export const CORE_BB_OFFSET_X = 40;
export const CORE_BB_OFFSET_Y = 218;

export const BB_COL_PITCH = 20;
export const BB_LEFT_PAD = 56;
export const BB_TOP_RAIL_Y1 = 28;
export const BB_TOP_RAIL_Y2 = 48;
export const BB_BOT_RAIL_Y1 = 320;
export const BB_BOT_RAIL_Y2 = 340;
export const BB_BOARD_W = 1352;
export const BB_BOARD_H = 376;

export const BB_ROW_Y: Record<BreadboardRow, number> = {
  A: 82,
  B: 102,
  C: 122,
  D: 142,
  E: 162,
  F: 206,
  G: 226,
  H: 246,
  I: 266,
  J: 286,
};

export const EXP_MODULE_W = 1600;
export const EXP_MODULE_H = 440;
export const EXP_MODULE_GAP = 40;
export const POWER_STRIP_HOLES = 8;

export type SceneModuleType = 'trainer_core' | 'expansion_breadboard';

export interface SceneModule {
  id: BoardId;
  type: SceneModuleType;
  title: string;
  shortTitle: string;
  x: number;
  y: number;
  width: number;
  height: number;
  breadboardOrigin: { x: number; y: number };
  powerStripOrigin?: { x: number; y: number; width: number; height: number };
}

const CORE_MODULE: SceneModule = {
  id: 'core',
  type: 'trainer_core',
  title: 'Trainer Core',
  shortTitle: 'Trainer',
  x: 0,
  y: 0,
  width: CORE_SCENE_W,
  height: CORE_SCENE_H,
  breadboardOrigin: { x: CORE_BB_OFFSET_X, y: CORE_BB_OFFSET_Y },
};

const BB2_MODULE: SceneModule = {
  id: 'bb2',
  type: 'expansion_breadboard',
  title: 'BREADBOARD 2',
  shortTitle: 'Breadboard 2',
  x: CORE_SCENE_W + EXP_MODULE_GAP, // 1900 — cleanly outside core (0..1860)
  y: 0,
  width: EXP_MODULE_W,
  height: EXP_MODULE_H,
  breadboardOrigin: {
    x: CORE_SCENE_W + EXP_MODULE_GAP + 24, // 1924
    y: 40,
  },
  powerStripOrigin: {
    x: CORE_SCENE_W + EXP_MODULE_GAP + 24 + BB_BOARD_W + 20, // 3296
    y: 40,
    width: 180,
    height: BB_BOARD_H,
  },
};

const BB3_MODULE: SceneModule = {
  id: 'bb3',
  type: 'expansion_breadboard',
  title: 'BREADBOARD 3',
  shortTitle: 'Breadboard 3',
  x: 0,
  y: CORE_SCENE_H + EXP_MODULE_GAP, // 860 — cleanly outside core (0..820)
  width: EXP_MODULE_W,
  height: EXP_MODULE_H,
  breadboardOrigin: {
    x: 24,
    y: CORE_SCENE_H + EXP_MODULE_GAP + 40, // 900
  },
  powerStripOrigin: {
    x: 24 + BB_BOARD_W + 20, // 1396
    y: CORE_SCENE_H + EXP_MODULE_GAP + 40, // 900
    width: 180,
    height: BB_BOARD_H,
  },
};

export const EXPANSION_BOARD_IDS: ('bb2' | 'bb3')[] = ['bb2', 'bb3'];

export function getSceneModules(kit: KitType = 'standard'): SceneModule[] {
  return kit === 'extended' ? [CORE_MODULE, BB2_MODULE, BB3_MODULE] : [CORE_MODULE];
}

export function getSceneModule(id: BoardId): SceneModule {
  if (id === 'bb2') return BB2_MODULE;
  if (id === 'bb3') return BB3_MODULE;
  return CORE_MODULE;
}

export function getSceneBounds(kit: KitType = 'standard'): { width: number; height: number } {
  const mods = getSceneModules(kit);
  let width = 0;
  let height = 0;
  for (const m of mods) {
    width = Math.max(width, m.x + m.width);
    height = Math.max(height, m.y + m.height);
  }
  return { width, height };
}

export function getBoardOrigin(boardId: BoardId = 'core'): { x: number; y: number } {
  return getSceneModule(boardId).breadboardOrigin;
}

export function getPowerStripOrigin(
  boardId: 'bb2' | 'bb3'
): { x: number; y: number; width: number; height: number } {
  const origin = getSceneModule(boardId).powerStripOrigin;
  if (!origin) {
    throw new Error(`Module "${boardId}" does not have a power strip.`);
  }
  return origin;
}

export function getPowerStripSocketCoords(
  boardId: 'bb2' | 'bb3',
  polarity: 'VCC' | 'GND',
  idx: number
): { x: number; y: number } {
  const strip = getPowerStripOrigin(boardId);
  const clampedIdx = Math.max(1, Math.min(POWER_STRIP_HOLES, idx));
  return {
    x: strip.x + (polarity === 'VCC' ? 54 : 126),
    y: strip.y + 72 + (clampedIdx - 1) * 40,
  };
}

export function getHoleBoardId(holeId: string): BoardId {
  if (holeId.startsWith('BB2-')) return 'bb2';
  if (holeId.startsWith('BB3-')) return 'bb3';
  return 'core';
}

export function getBoardDisplayName(boardId: BoardId = 'core'): string {
  if (boardId === 'bb2') return 'BB2';
  if (boardId === 'bb3') return 'BB3';
  return 'Core';
}

export function canSwitchKit(
  targetKit: KitType,
  components: BreadboardComponent[],
  wires: BreadboardWire[]
): {
  allowed: boolean;
  reason?: string;
  expansionComponents: number;
  expansionWires: number;
} {
  if (targetKit === 'extended') {
    return { allowed: true, expansionComponents: 0, expansionWires: 0 };
  }

  let expansionComponents = 0;
  for (const c of components) {
    if ((c.boardId ?? 'core') !== 'core') {
      expansionComponents++;
    }
  }

  let expansionWires = 0;
  for (const w of wires) {
    if (getHoleBoardId(w.from) !== 'core' || getHoleBoardId(w.to) !== 'core') {
      expansionWires++;
    }
  }

  if (expansionComponents > 0 || expansionWires > 0) {
    const parts: string[] = [];
    if (expansionComponents > 0) parts.push(`${expansionComponents} IC(s)`);
    if (expansionWires > 0) parts.push(`${expansionWires} wire(s)`);
    return {
      allowed: false,
      reason: `Cannot switch to Standard Kit while ${parts.join(' and ')} remain on Breadboard 2/3. Remove expansion items first.`,
      expansionComponents,
      expansionWires,
    };
  }

  return { allowed: true, expansionComponents: 0, expansionWires: 0 };
}
