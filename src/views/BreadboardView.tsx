import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  Download,
  FlaskConical,
  Hand,
  HelpCircle,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  MousePointer2,
  Move,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Power,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Square,
  Trash2,
  Undo2,
  Waypoints,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ALL_PANEL_TERMINALS,
  BOT_ROWS,
  BREADBOARD_COLS,
  RAIL_HOLES,
  TOP_ROWS,
  createDefaultTrainerState,
  formatComponentDisplayName,
  formatReadableHoleName,
  getComponentPinPlacements,
  getHoleStripKey,
  getPanelTerminalLabel,
  makePowerStripHoleId,
  makeRailHoleId,
  makeTerminalHoleId,
  migrateLegacyBreadboardCircuit,
  parseHoleId,
  simulateBreadboard,
  validateICPlacement as validateICPlacementEngine,
} from '../engine/breadboardEngine';
import {
  EXTENDED_MIN_ZOOM,
  FIT_PADDING,
  MAX_ZOOM,
  MIN_ZOOM,
  PanOffset,
  clamp,
  clampPan,
  computeFitView,
  computeModuleFocusView,
  computeScrollbarMetrics,
  getZoomAdaptiveMetrics,
  panBy,
  pinchZoomAndPan,
  resizeViewTransform,
  zoomAtPoint,
} from '../engine/breadboardViewport';
import {
  POWER_STRIP_HOLES,
  canSwitchKit,
  getBoardOrigin,
  getPowerStripSocketCoords,
  getSceneBounds,
  getSceneModule,
} from '../engine/sceneModules';
import {
  FullscreenDisplayMode,
  enterWorkspaceFullscreen,
  exitWorkspaceFullscreen,
  isTextInputTarget,
  shouldToggleFullscreenHotkey,
  syncFullscreenChange,
} from '../engine/fullscreenController';
import {
  COMPUTER_ARCH_CATEGORIES,
  COMPUTER_ARCH_IC_LIBRARY,
  ComputerArchCategoryFilter,
  IC_LIBRARY,
  UNVERIFIED_ICS,
  filterExtendedICCatalog,
  filterICCatalog,
  getICById,
} from '../engine/icLibraryData';
import {
  BREADBOARD_PRESETS,
  loadCustomWireColors,
  loadExperimentProgress,
  saveCustomWireColors,
  saveExperimentProgress,
} from '../engine/presetsAndStorage';
import {
  WIRE_COLOR_PALETTE,
  pushRecentCustomWireColor,
} from '../engine/wireColors';
import {
  EXPERIMENT_GROUPS,
  evaluateExperimentChecklist,
  getExperimentById,
  placeExperimentRequiredICs,
  runExperimentCheck,
} from '../engine/experimentChecker';
import { ExperimentCheckResult, ExperimentDomain } from '../engine/experimentTypes';
import {
  SelfTestReport,
  getSelfTestCapability,
  runTrainerSelfTest,
} from '../engine/selfTestRunner';
import {
  BoardId,
  BreadboardComponent,
  BreadboardRow,
  BreadboardSimMemory,
  BreadboardWire,
  ClockMode,
  ExperimentAttemptStats,
  ExperimentTier,
  HoleId,
  ICDefinition,
  KitType,
  LabNotebookEntry,
  LogicState,
  PanelTerminalId,
  RailId,
  TrainerPanelState,
  WaveformChannel,
  WaveformSample,
  WaveformSnapshotSummary,
  WireColor,
} from '../types/electronics';
import { LogicStateBadge } from '../components/LogicSymbols';
import { WaveformDrawer } from '../components/WaveformDrawer';
import { ClockModeSelector, WireCableGraphic } from '../components/TrainerSvgOverlays';
import { ExpansionModulesLayer } from '../components/ExpansionModulesLayer';
import { WireColorPopover } from '../components/ExperimentVisuals';
import { ExperimentLabPanel } from '../components/ExperimentLabPanel';
import { AssistantPanel } from '../assistant/AssistantPanel';
import {
  BuildCircuitContextInput,
  buildCircuitContext,
} from '../assistant/buildContext';
import { isAssistantPanelTarget } from '../assistant/chatStorage';

interface BreadboardViewProps {
  initialComponents?: BreadboardComponent[];
  initialWires?: BreadboardWire[];
  initialPower?: boolean;
  initialTrainerState?: TrainerPanelState;
  initialKit?: KitType;
  initialExperimentId?: string | null;
  notebook?: Record<string, LabNotebookEntry>;
  onSaveNotebookEntry?: (entry: LabNotebookEntry) => void;
  projectName: string;
  onFullscreenChange?: (active: boolean) => void;
  onSaveProject: (
    name: string,
    components: BreadboardComponent[],
    wires: BreadboardWire[],
    powerOn: boolean,
    trainerState?: TrainerPanelState,
    kit?: KitType
  ) => void;
}

const WIRE_COLORS: { color: WireColor; name: string }[] = [
  { color: '#EF4444', name: '+5V (Red)' },
  { color: '#334155', name: 'GND (Black)' },
  { color: '#00D9FF', name: 'Signal (Cyan)' },
  { color: '#00E5A0', name: 'Output (Green)' },
  { color: '#3B82F6', name: 'Clock (Blue)' },
  { color: '#7C5CFF', name: 'Bus (Violet)' },
  { color: '#F8FAFC', name: 'Aux (White)' },
];

// Unified Trainer Panel + Breadboard SVG Scene Dimensions
const SCENE_W = 1860;
const SCENE_H = 820;

// Center Breadboard Sub-Region inside the Trainer Panel
const BB_OFFSET_X = 40;
const BB_OFFSET_Y = 218;
const COL_PITCH = 20;
const LEFT_PAD = 56;
const TOP_RAIL_Y1 = 28;
const TOP_RAIL_Y2 = 48;
const TOP_ROW_Y: Record<BreadboardRow, number> = {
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
const BOT_RAIL_Y1 = 320;
const BOT_RAIL_Y2 = 340;
const BOARD_W = LEFT_PAD * 2 + (BREADBOARD_COLS - 1) * COL_PITCH; // 1352
const BOARD_H = 376;

// Panel Terminal Coordinates in Unified Scene Space
const PANEL_TERMINAL_COORDS: Record<PanelTerminalId, { x: number; y: number }> = (() => {
  const map: Record<string, { x: number; y: number }> = {
    'P:VCC_POST': { x: 306, y: 100 },
    'P:GND_POST': { x: 382, y: 100 },
    'P:HIGH_SOCK': { x: 306, y: 164 },
    'P:LOW_SOCK': { x: 382, y: 164 },
    'P:CLK_OUT': { x: 804, y: 122 },
    'P:PULSE_A_Q': { x: 1054, y: 92 },
    'P:PULSE_A_QB': { x: 1054, y: 150 },
    'P:PULSE_B_Q': { x: 1326, y: 92 },
    'P:PULSE_B_QB': { x: 1326, y: 150 },
    'P:SEG_A': { x: 1476, y: 744 },
    'P:SEG_B': { x: 1546, y: 744 },
    'P:SEG_C': { x: 1616, y: 744 },
    'P:SEG_D': { x: 1686, y: 744 },
    'P:SEG_DP': { x: 1756, y: 744 },
  };
  for (let i = 0; i < 16; i++) {
    // 16 logic input switches S0..S15 across bottom (84px pitch)
    map[`P:SW_${i}`] = { x: 84 + i * 84, y: 648 };
  }
  for (let i = 0; i < 16; i++) {
    // 16 output LEDs L0..L15 in a 4x4 grid on the right
    const col = i % 4;
    const row = Math.floor(i / 4);
    map[`P:LED_${i}`] = {
      x: 1468 + col * 98,
      y: 130 + row * 102,
    };
  }
  return map as Record<PanelTerminalId, { x: number; y: number }>;
})();

export function formatHoleCoordinate(hole: HoleId): string {
  if (hole.startsWith('P:')) {
    return getPanelTerminalLabel(hole as PanelTerminalId);
  }
  if (hole.startsWith('BB2-') || hole.startsWith('BB3-')) {
    return formatReadableHoleName(hole);
  }
  if (hole.startsWith('R:')) {
    const [, railId, idxStr] = hole.split(':');
    const labels: Record<RailId, string> = {
      TOP_POS: 'TOP +5V',
      TOP_NEG: 'TOP GND',
      BOT_POS: 'BOT +5V',
      BOT_NEG: 'BOT GND',
    };
    return `${labels[railId as RailId] ?? railId} #${idxStr}`;
  }
  const [, colStr, row] = hole.split(':');
  return `${row}${colStr}`;
}

export function getHoleCoords(hole: HoleId): { x: number; y: number } {
  if (hole.startsWith('P:')) {
    return PANEL_TERMINAL_COORDS[hole as PanelTerminalId] ?? { x: 100, y: 100 };
  }
  const parsed = parseHoleId(hole);
  if (parsed && parsed.boardId !== 'core') {
    if (parsed.kind === 'PWR') {
      return getPowerStripSocketCoords(parsed.boardId, parsed.polarity, parsed.index);
    }
    const origin = getBoardOrigin(parsed.boardId);
    if (parsed.kind === 'RAIL') {
      const group = Math.floor((parsed.index - 1) / 5);
      const inGroup = (parsed.index - 1) % 5;
      const visualCol = 2 + group * 6 + inGroup;
      const x = origin.x + LEFT_PAD + (visualCol - 1) * COL_PITCH;
      const yMap: Record<RailId, number> = {
        TOP_POS: origin.y + TOP_RAIL_Y1,
        TOP_NEG: origin.y + TOP_RAIL_Y2,
        BOT_POS: origin.y + BOT_RAIL_Y1,
        BOT_NEG: origin.y + BOT_RAIL_Y2,
      };
      return { x, y: yMap[parsed.railId] ?? origin.y + TOP_RAIL_Y1 };
    }
    if (parsed.kind === 'TERMINAL') {
      return {
        x: origin.x + LEFT_PAD + (parsed.col - 1) * COL_PITCH,
        y: origin.y + (TOP_ROW_Y[parsed.row] ?? 162),
      };
    }
  }
  if (hole.startsWith('R:')) {
    const [, railId, idxStr] = hole.split(':');
    const idx = Number(idxStr);
    const group = Math.floor((idx - 1) / 5);
    const inGroup = (idx - 1) % 5;
    const visualCol = 2 + group * 6 + inGroup;
    const x = BB_OFFSET_X + LEFT_PAD + (visualCol - 1) * COL_PITCH;
    const yMap: Record<RailId, number> = {
      TOP_POS: BB_OFFSET_Y + TOP_RAIL_Y1,
      TOP_NEG: BB_OFFSET_Y + TOP_RAIL_Y2,
      BOT_POS: BB_OFFSET_Y + BOT_RAIL_Y1,
      BOT_NEG: BB_OFFSET_Y + BOT_RAIL_Y2,
    };
    return { x, y: yMap[railId as RailId] ?? BB_OFFSET_Y + TOP_RAIL_Y1 };
  }
  const [, colStr, row] = hole.split(':');
  const col = Number(colStr);
  return {
    x: BB_OFFSET_X + LEFT_PAD + (col - 1) * COL_PITCH,
    y: BB_OFFSET_Y + (TOP_ROW_Y[row as BreadboardRow] ?? 162),
  };
}

// Precompute all 876 core endpoints (830 breadboard holes + 46 trainer terminals)
const ALL_ENDPOINT_COORDS: { id: HoleId; x: number; y: number }[] = (() => {
  const list: { id: HoleId; x: number; y: number }[] = [];
  for (const term of ALL_PANEL_TERMINALS) {
    list.push({ id: term, ...getHoleCoords(term) });
  }
  (['TOP_POS', 'TOP_NEG', 'BOT_POS', 'BOT_NEG'] as RailId[]).forEach((rail) => {
    for (let i = 1; i <= RAIL_HOLES; i++) {
      const id: HoleId = `R:${rail}:${i}`;
      list.push({ id, ...getHoleCoords(id) });
    }
  });
  for (let c = 1; c <= BREADBOARD_COLS; c++) {
    for (const r of [...TOP_ROWS, ...BOT_ROWS]) {
      const id: HoleId = `T:${c}:${r}`;
      list.push({ id, ...getHoleCoords(id) });
    }
  }
  return list;
})();

const EXTENDED_ENDPOINT_COORDS: { id: HoleId; x: number; y: number }[] = (() => {
  const list = [...ALL_ENDPOINT_COORDS];
  (['bb2', 'bb3'] as const).forEach((boardId) => {
    (['TOP_POS', 'TOP_NEG', 'BOT_POS', 'BOT_NEG'] as RailId[]).forEach((rail) => {
      for (let i = 1; i <= RAIL_HOLES; i++) {
        const id = makeRailHoleId(boardId, rail, i);
        list.push({ id, ...getHoleCoords(id) });
      }
    });
    for (let c = 1; c <= BREADBOARD_COLS; c++) {
      for (const r of [...TOP_ROWS, ...BOT_ROWS]) {
        const id = makeTerminalHoleId(boardId, c, r);
        list.push({ id, ...getHoleCoords(id) });
      }
    }
    for (let idx = 1; idx <= POWER_STRIP_HOLES; idx++) {
      for (const pol of ['VCC', 'GND'] as const) {
        const id = makePowerStripHoleId(boardId, pol, idx);
        list.push({ id, ...getHoleCoords(id) });
      }
    }
  });
  return list;
})();

function findClosestEndpoint(
  x: number,
  y: number,
  maxDist = 20,
  kit: KitType = 'standard'
): HoleId | null {
  let best: HoleId | null = null;
  let bestD2 = maxDist * maxDist;
  const coords = kit === 'extended' ? EXTENDED_ENDPOINT_COORDS : ALL_ENDPOINT_COORDS;
  for (const h of coords) {
    const dx = h.x - x;
    const dy = h.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = h.id;
    }
  }
  return best;
}

function buildRoundedPolylinePath(pts: { x: number; y: number }[], maxRadius = 8): string {
  if (pts.length < 2) return '';
  if (pts.length === 2) {
    return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
  }
  const cmds: string[] = [`M ${pts[0].x} ${pts[0].y}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(maxRadius, d1 / 2, d2 / 2);
    if (r < 0.5) {
      cmds.push(`L ${curr.x} ${curr.y}`);
      continue;
    }
    const ux1 = (curr.x - prev.x) / d1;
    const uy1 = (curr.y - prev.y) / d1;
    const ux2 = (next.x - curr.x) / d2;
    const uy2 = (next.y - curr.y) / d2;
    const bx = curr.x - ux1 * r;
    const by = curr.y - uy1 * r;
    const ax = curr.x + ux2 * r;
    const ay = curr.y + uy2 * r;
    cmds.push(`L ${bx} ${by} Q ${curr.x} ${curr.y} ${ax} ${ay}`);
  }
  const last = pts[pts.length - 1];
  cmds.push(`L ${last.x} ${last.y}`);
  return cmds.join(' ');
}

function buildOrthogonalWirePath(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  laneIdx = 0
): string {
  const lane = ((laneIdx % 5) - 2) * 4;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;

  if (Math.abs(dy) < 4) {
    const offset = (p1.y < BB_OFFSET_Y + 184 ? -18 : 18) + lane;
    const yMid = p1.y + offset;
    return buildRoundedPolylinePath([
      p1,
      { x: p1.x, y: yMid },
      { x: p2.x, y: yMid },
      p2,
    ]);
  }

  if (Math.abs(dx) < 4) {
    const offset = (laneIdx % 2 === 0 ? 14 : -14) + lane * 0.5;
    const xMid = p1.x + offset;
    return buildRoundedPolylinePath([
      p1,
      { x: xMid, y: p1.y },
      { x: xMid, y: p2.y },
      p2,
    ]);
  }

  const midY = (p1.y + p2.y) / 2 + lane;
  return buildRoundedPolylinePath([
    p1,
    { x: p1.x, y: midY },
    { x: p2.x, y: midY },
    p2,
  ]);
}

const RAIL_HOLE_IDS: HoleId[] = (() => {
  const ids: HoleId[] = [];
  (['TOP_POS', 'TOP_NEG', 'BOT_POS', 'BOT_NEG'] as RailId[]).forEach((railId) => {
    for (let idx = 1; idx <= RAIL_HOLES; idx++) {
      ids.push(`R:${railId}:${idx}`);
    }
  });
  return ids;
})();

const TERMINAL_HOLE_IDS: HoleId[] = (() => {
  const ids: HoleId[] = [];
  for (let col = 1; col <= BREADBOARD_COLS; col++) {
    for (const row of [...TOP_ROWS, ...BOT_ROWS]) {
      ids.push(`T:${col}:${row}`);
    }
  }
  return ids;
})();

const EMPTY_HOLE_SET: ReadonlySet<HoleId> = new Set();
const CORE_ALL_COLS = [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 63];
const CORE_MAJOR_COLS = [1, 30, 63];

interface BreadboardHolesLayerProps {
  holeStates: Record<string, LogicState>;
  hoverHole: HoleId | null;
  hoverNetHoles: ReadonlySet<HoleId>;
  wireStartHole: HoleId | null;
  onHoleSelect: (holeId: HoleId) => void;
}

export const BreadboardHolesLayer = React.memo(function BreadboardHolesLayer({
  holeStates,
  hoverHole,
  hoverNetHoles,
  wireStartHole,
  onHoleSelect,
}: BreadboardHolesLayerProps) {
  return (
    <g>
      {RAIL_HOLE_IDS.map((holeId) => {
        const { x, y } = getHoleCoords(holeId);
        const sameNet = hoverNetHoles.has(holeId);
        const st = holeStates[holeId];
        const isHovered = hoverHole === holeId;
        const isStart = wireStartHole === holeId;
        return (
          <g
            key={holeId}
            onClick={(e) => {
              e.stopPropagation();
              onHoleSelect(holeId);
            }}
            className="cursor-crosshair"
          >
            <rect x={x - 9} y={y - 9} width="18" height="18" fill="transparent" />
            <rect
              x={x - 5}
              y={y - 5}
              width="10"
              height="10"
              rx="2"
              fill={
                isStart
                  ? '#F59E0B'
                  : isHovered
                    ? '#F59E0B'
                    : sameNet
                      ? '#FDE68A'
                      : st === '1'
                        ? '#059669'
                        : '#1E293B'
              }
              stroke={isStart || sameNet || isHovered ? '#D97706' : '#94A3B8'}
              strokeWidth={isHovered || isStart ? '2.2' : sameNet ? '1.6' : '0.8'}
            />
          </g>
        );
      })}

      {TERMINAL_HOLE_IDS.map((holeId) => {
        const { x, y } = getHoleCoords(holeId);
        const sameNet = hoverNetHoles.has(holeId);
        const st = holeStates[holeId];
        const isHovered = hoverHole === holeId;
        const isStart = wireStartHole === holeId;
        return (
          <g
            key={holeId}
            onClick={(e) => {
              e.stopPropagation();
              onHoleSelect(holeId);
            }}
            className="cursor-crosshair"
          >
            <rect x={x - 9} y={y - 9} width="18" height="18" fill="transparent" />
            <rect
              x={x - 5}
              y={y - 5}
              width="10"
              height="10"
              rx="2"
              fill={
                isStart
                  ? '#F59E0B'
                  : isHovered
                    ? '#F59E0B'
                    : sameNet
                      ? '#FDE68A'
                      : st === '1'
                        ? '#059669'
                        : st === 'X'
                          ? '#E11D48'
                          : '#1E293B'
              }
              stroke={isStart || sameNet || isHovered ? '#D97706' : '#94A3B8'}
              strokeWidth={isHovered || isStart ? '2.2' : sameNet ? '1.6' : '0.8'}
            />
          </g>
        );
      })}
    </g>
  );
});

interface PanelTerminalSocketProps {
  id: PanelTerminalId;
  x: number;
  y: number;
  ringColor?: string;
  radius?: number;
  state: LogicState;
  isHovered: boolean;
  sameNet: boolean;
  isStart: boolean;
  onSelect: (id: PanelTerminalId) => void;
  onHoverChange?: (id: PanelTerminalId | null) => void;
}

const PanelTerminalSocket = React.memo(function PanelTerminalSocket({
  id,
  x,
  y,
  ringColor = '#94A3B8',
  radius = 10,
  state,
  isHovered,
  sameNet,
  isStart,
  onSelect,
  onHoverChange,
}: PanelTerminalSocketProps) {
  const stroke = isStart || isHovered || sameNet ? '#F59E0B' : ringColor;
  const strokeWidth = isStart || isHovered ? 3.2 : sameNet ? 2.6 : 2;
  return (
    <g
      onPointerEnter={() => onHoverChange?.(id)}
      onPointerLeave={() => onHoverChange?.(null)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(id);
      }}
      className="cursor-crosshair"
    >
      <circle cx={x} cy={y} r={Math.max(18, radius + 8)} fill="transparent" />
      <circle
        cx={x}
        cy={y}
        r={radius}
        fill={sameNet && !isHovered && !isStart ? 'rgba(253, 230, 138, 0.28)' : '#0F172A'}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      <circle
        cx={x}
        cy={y}
        r={Math.max(4.5, radius * 0.48)}
        fill={
          isStart || isHovered
            ? '#F59E0B'
            : sameNet
              ? '#FDE68A'
              : state === '1'
                ? '#00E5A0'
                : state === 'X'
                  ? '#FF5277'
                  : '#1E293B'
        }
        stroke="#475569"
        strokeWidth="1"
      />
    </g>
  );
});

const SEG_GEOM: Record<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g', string> = {
  a: 'M 20 8 L 62 8 L 56 16 L 26 16 Z',
  b: 'M 64 10 L 72 18 L 68 54 L 60 58 L 56 50 L 60 18 Z',
  c: 'M 60 64 L 68 68 L 64 104 L 56 112 L 52 102 L 56 70 Z',
  d: 'M 14 114 L 56 114 L 50 106 L 20 106 Z',
  e: 'M 12 68 L 20 64 L 24 70 L 20 102 L 10 110 Z',
  f: 'M 16 14 L 24 18 L 20 50 L 12 58 L 8 52 Z',
  g: 'M 16 61 L 24 56 L 54 56 L 62 61 L 54 66 L 24 66 Z',
};

function formatFreqLabel(hz: number): string {
  if (hz >= 1000) return `${(hz / 1000).toFixed(1)} kHz`;
  if (hz >= 100) return `${Math.round(hz)} Hz`;
  if (hz >= 10) return `${Math.round(hz)} Hz`;
  return `${hz.toFixed(hz < 10 && hz % 1 !== 0 ? 1 : 0)} Hz`;
}

function hzToNorm(hz: number): number {
  return clamp(Math.log10(clamp(hz, 1, 1000)) / 3, 0, 1);
}

function normToHz(t: number): number {
  const raw = Math.pow(10, clamp(t, 0, 1) * 3);
  if (raw < 10) return Math.max(1, Math.round(raw * 2) / 2);
  if (raw < 100) return Math.round(raw);
  return Math.round(raw / 10) * 10;
}

export function BreadboardView({
  initialComponents,
  initialWires,
  initialPower = true,
  initialTrainerState,
  initialKit = 'standard',
  initialExperimentId,
  notebook = {},
  onSaveNotebookEntry,
  projectName,
  onFullscreenChange,
  onSaveProject,
}: BreadboardViewProps) {
  const initialMigrated = useMemo(
    () =>
      migrateLegacyBreadboardCircuit(
        initialComponents ?? BREADBOARD_PRESETS[0].components,
        initialWires ?? BREADBOARD_PRESETS[0].wires,
        initialTrainerState ?? BREADBOARD_PRESETS[0].trainerState
      ),
    [initialComponents, initialWires, initialTrainerState]
  );

  const [name, setName] = useState(projectName);
  const [kit, setKit] = useState<KitType>(initialKit);
  const [components, setComponents] = useState<BreadboardComponent[]>(
    initialMigrated.components
  );
  const [wires, setWires] = useState<BreadboardWire[]>(initialMigrated.wires);
  const [powerOn, setPowerOn] = useState<boolean>(initialPower);
  const [trainerState, setTrainerState] = useState<TrainerPanelState>(
    initialMigrated.trainerState
  );
  const [migrationWarnings, setMigrationWarnings] = useState<string[]>(
    initialMigrated.warnings
  );
  const [railPowerEnabled, setRailPowerEnabled] = useState<boolean>(true);

  useEffect(() => {
    setComponents(initialMigrated.components);
    setWires(initialMigrated.wires);
    setTrainerState(initialMigrated.trainerState);
    setMigrationWarnings(initialMigrated.warnings);
    setPowerOn(initialPower);
    setName(projectName);
    setKit(initialKit);
  }, [initialMigrated, initialPower, projectName, initialKit]);

  // Collapsible sidebars (start collapsed under 1400px wide) & fullscreen
  const [leftOpen, setLeftOpen] = useState(() =>
    Boolean(initialExperimentId) || (typeof window !== 'undefined' ? window.innerWidth >= 1400 : false)
  );
  const [rightOpen, setRightOpen] = useState(() =>
    Boolean(initialExperimentId) || (typeof window !== 'undefined' ? window.innerWidth >= 1400 : false)
  );
  const [leftTab, setLeftTab] = useState<'ics' | 'experiments'>(
    initialExperimentId ? 'experiments' : 'ics'
  );
  const [rightTab, setRightTab] = useState<'inspector' | 'experiment' | 'assistant'>(
    initialExperimentId ? 'experiment' : 'inspector'
  );
  const [inExperimentSession, setInExperimentSession] = useState<boolean>(
    Boolean(initialExperimentId)
  );
  const [expDomainFilter, setExpDomainFilter] = useState<'ALL' | ExperimentDomain>('ALL');
  const [expTierFilter, setExpTierFilter] = useState<'ALL' | ExperimentTier>('ALL');
  const [activeExpId, setActiveExpId] = useState<string>(
    () =>
      (initialExperimentId && getExperimentById(initialExperimentId)?.id) ||
      EXPERIMENT_GROUPS[0].variants.gates?.id ||
      EXPERIMENT_GROUPS[0].variants.ic!.id
  );
  const [expCheckResult, setExpCheckResult] = useState<ExperimentCheckResult | null>(null);
  const [expProgress, setExpProgress] = useState<Record<string, ExperimentAttemptStats>>(() =>
    loadExperimentProgress()
  );

  useEffect(() => {
    if (initialExperimentId && getExperimentById(initialExperimentId)) {
      setActiveExpId(initialExperimentId);
      setLeftTab('experiments');
      setRightTab('experiment');
      setInExperimentSession(true);
      setLeftOpen(true);
      setRightOpen(true);
      setExpCheckResult(null);
    }
  }, [initialExperimentId]);

  const [fullscreenMode, setFullscreenMode] = useState<FullscreenDisplayMode>('normal');
  const fullscreenModeRef = useRef<FullscreenDisplayMode>('normal');
  fullscreenModeRef.current = fullscreenMode;
  const isFullscreen = fullscreenMode !== 'normal';
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [fullscreenToast, setFullscreenToast] = useState<string | null>(null);
  const fullscreenToastTimerRef = useRef<number | null>(null);
  const preFullscreenUiRef = useRef<{
    leftOpen: boolean;
    rightOpen: boolean;
    showGuide: boolean;
  } | null>(null);
  const [showGuide, setShowGuide] = useState(() => {
    try {
      return localStorage.getItem('logiclab_bb_guide_dismissed') !== '1';
    } catch {
      return true;
    }
  });

  const showFullscreenToast = useCallback((msg: string) => {
    setFullscreenToast(msg);
    if (fullscreenToastTimerRef.current) {
      window.clearTimeout(fullscreenToastTimerRef.current);
    }
    fullscreenToastTimerRef.current = window.setTimeout(() => {
      setFullscreenToast(null);
    }, 3200);
  }, []);

  const restorePreFullscreenUi = useCallback(() => {
    const saved = preFullscreenUiRef.current;
    if (saved) {
      setLeftOpen(saved.leftOpen);
      setRightOpen(saved.rightOpen);
      setShowGuide(saved.showGuide);
      preFullscreenUiRef.current = null;
    }
  }, []);

  const enterFullscreen = useCallback(async () => {
    if (fullscreenModeRef.current === 'normal') {
      preFullscreenUiRef.current = { leftOpen, rightOpen, showGuide };
      setLeftOpen(false);
      setRightOpen(false);
      setShowGuide(false);
    }
    const res = await enterWorkspaceFullscreen(workspaceRef.current, document);
    setFullscreenMode(res.mode);
    showFullscreenToast(res.toast);
  }, [leftOpen, rightOpen, showGuide, showFullscreenToast]);

  const exitFullscreen = useCallback(async () => {
    await exitWorkspaceFullscreen(document);
    setFullscreenMode('normal');
    restorePreFullscreenUi();
  }, [restorePreFullscreenUi]);

  const toggleFullscreen = useCallback(() => {
    if (fullscreenModeRef.current === 'normal') {
      void enterFullscreen();
    } else {
      void exitFullscreen();
    }
  }, [enterFullscreen, exitFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      const nextMode = syncFullscreenChange(
        fullscreenModeRef.current,
        workspaceRef.current,
        document
      );
      if (nextMode !== fullscreenModeRef.current) {
        setFullscreenMode(nextMode);
        if (nextMode === 'normal') {
          restorePreFullscreenUi();
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, [restorePreFullscreenUi]);

  useEffect(() => {
    onFullscreenChange?.(isFullscreen);
  }, [isFullscreen, onFullscreenChange]);

  useEffect(() => {
    return () => {
      if (fullscreenToastTimerRef.current) {
        window.clearTimeout(fullscreenToastTimerRef.current);
      }
      onFullscreenChange?.(false);
      void exitWorkspaceFullscreen(document);
    };
  }, [onFullscreenChange]);

  // Undo / Redo stacks (preserve kit switches alongside circuit state)
  const [history, setHistory] = useState<
    {
      components: BreadboardComponent[];
      wires: BreadboardWire[];
      trainerState: TrainerPanelState;
      kit: KitType;
    }[]
  >([]);
  const [future, setFuture] = useState<
    {
      components: BreadboardComponent[];
      wires: BreadboardWire[];
      trainerState: TrainerPanelState;
      kit: KitType;
    }[]
  >([]);

  const commitState = useCallback(
    (
      nextComps: BreadboardComponent[],
      nextWires: BreadboardWire[],
      nextTrainer: TrainerPanelState = trainerState,
      nextKit: KitType = kit
    ) => {
      setHistory((h) => [...h.slice(-30), { components, wires, trainerState, kit }]);
      setFuture([]);
      setComponents(nextComps);
      setWires(nextWires);
      setTrainerState(nextTrainer);
      setKit(nextKit);
    },
    [components, wires, trainerState, kit]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setFuture((f) => [{ components, wires, trainerState, kit }, ...f]);
    setHistory((h) => h.slice(0, -1));
    setComponents(prev.components);
    setWires(prev.wires);
    setTrainerState(prev.trainerState);
    setKit(prev.kit);
  }, [history, components, wires, trainerState, kit]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setHistory((h) => [...h, { components, wires, trainerState, kit }]);
    setFuture((f) => f.slice(1));
    setComponents(next.components);
    setWires(next.wires);
    setTrainerState(next.trainerState);
    setKit(next.kit);
  }, [future, components, wires, trainerState, kit]);

  // Tool, Wire, Placement & Pan/Zoom state
  const [tool, setTool] = useState<'select' | 'wire' | 'move' | 'hand'>('wire');
  const [wireColor, setWireColor] = useState<WireColor>('#00D9FF');
  const [recentCustomColors, setRecentCustomColors] = useState<WireColor[]>(() =>
    loadCustomWireColors()
  );
  const [wireStartHole, setWireStartHole] = useState<HoleId | null>(null);
  const [wireNotice, setWireNotice] = useState<string | null>(null);
  const wireNoticeTimerRef = useRef<number | null>(null);
  const [draggingWireEnd, setDraggingWireEnd] = useState<{
    wireId: string;
    end: 'from' | 'to';
  } | null>(null);
  const [hoverHole, setHoverHole] = useState<HoleId | null>(null);
  const [hoverPinTooltip, setHoverPinTooltip] = useState<string | null>(null);
  const [cursorBoardPos, setCursorBoardPos] = useState<{ x: number; y: number } | null>(
    null
  );
  const [selectedCompId, setSelectedCompId] = useState<string | null>(
    initialMigrated.components[0]?.id ?? null
  );
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [pendingPlacement, setPendingPlacement] = useState<{
    icId: string;
    label: string;
  } | null>(null);
  const [selfTestResults, setSelfTestResults] = useState<SelfTestReport | null>(null);

  // Event-driven simulation memory & Waveform Viewer state (drawer closed by default)
  const [simMemory, setSimMemory] = useState<BreadboardSimMemory | undefined>(undefined);
  const [waveformOpen, setWaveformOpen] = useState(false);
  const [waveformPaused, setWaveformPaused] = useState(false);
  const [waveformPickMode, setWaveformPickMode] = useState(false);
  const [waveformChannels, setWaveformChannels] = useState<WaveformChannel[]>([]);
  const [waveformSamples, setWaveformSamples] = useState<WaveformSample[]>([]);
  const lastSampleSigRef = useRef<string>('');

  // Viewport Zoom & Pan (single transform origin 0,0)
  const [view, setView] = useState<{ zoom: number; pan: PanOffset }>({
    zoom: 0.65,
    pan: { x: 16, y: 16 },
  });
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({
    w: 1200,
    h: 640,
  });
  const viewRef = useRef(view);
  viewRef.current = view;
  const hasInitialFitRef = useRef(false);
  const isFittedRef = useRef(true);
  const prevViewportRef = useRef<{ w: number; h: number } | null>(null);

  const [spacePressed, setSpacePressed] = useState(false);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchPrevRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const knobDragRef = useRef<{
    startY: number;
    startX: number;
    startNorm: number;
  } | null>(null);
  const scrollDragRef = useRef<{
    axis: 'x' | 'y';
    startClient: number;
    origPan: number;
    trackSpanPx: number;
    panSpan: number;
  } | null>(null);
  const compDragRef = useRef<{
    compId: string;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    origCol: number;
    origRow: BreadboardRow | RailId;
    origBoardId: BoardId;
  } | null>(null);
  const switchDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const wasPanningRef = useRef(false);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const sceneBounds = useMemo(() => getSceneBounds(kit), [kit]);
  const activeSceneW = sceneBounds.width;
  const activeSceneH = sceneBounds.height;
  const activeMinZoom = kit === 'extended' ? EXTENDED_MIN_ZOOM : MIN_ZOOM;
  const sceneDimsRef = useRef({
    w: activeSceneW,
    h: activeSceneH,
    minZoom: activeMinZoom,
    kit,
  });
  sceneDimsRef.current = {
    w: activeSceneW,
    h: activeSceneH,
    minZoom: activeMinZoom,
    kit,
  };

  // Sidebar filtering & confirmations
  const [searchTerm, setSearchTerm] = useState('');
  const [seriesFilter, setSeriesFilter] = useState<'ALL' | 'TTL' | 'CMOS'>('ALL');
  const [compArchCategoryFilter, setCompArchCategoryFilter] =
    useState<ComputerArchCategoryFilter>('ALL');
  const [saveNotice, setSaveNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const flashWireNotice = useCallback((msg: string) => {
    setWireNotice(msg);
    if (wireNoticeTimerRef.current) {
      window.clearTimeout(wireNoticeTimerRef.current);
    }
    wireNoticeTimerRef.current = window.setTimeout(() => {
      setWireNotice(null);
    }, 2200);
  }, []);

  // Run event-driven electrical connectivity + digital logic simulation
  const simResult = useMemo(
    () =>
      simulateBreadboard(
        components,
        wires,
        powerOn,
        railPowerEnabled,
        trainerState,
        simMemory,
        kit
      ),
    [components, wires, powerOn, railPowerEnabled, trainerState, simMemory, kit]
  );

  // Commit settled engine memory & record waveform samples strictly from engine outputs
  useEffect(() => {
    if (simResult.nextMemory.signature !== simMemory?.signature) {
      setSimMemory(simResult.nextMemory);
    }
    if (
      !waveformPaused &&
      (waveformSamples.length === 0 ||
        simResult.nextMemory.signature !== lastSampleSigRef.current)
    ) {
      lastSampleSigRef.current = simResult.nextMemory.signature;
      setWaveformSamples((prev) => [
        ...prev.slice(-299),
        {
          time: simResult.simTime,
          holeStates: { ...simResult.holeStates },
          netStates: { ...simResult.netStates },
        },
      ]);
    }
  }, [simResult, simMemory?.signature, waveformPaused, waveformSamples.length]);

  const addWaveformChannelForHole = useCallback(
    (holeId: HoleId, customLabel?: string) => {
      const netName = simResult.holeNets[holeId] ?? 'Net';
      let label = customLabel ?? formatHoleCoordinate(holeId);
      if (!customLabel) {
        for (const comp of components) {
          const pl = getComponentPinPlacements(comp).find((p) => p.holeId === holeId);
          if (pl) {
            label = `${formatComponentDisplayName(comp)} · ${pl.pinNumber}:${pl.pinName}`;
            break;
          }
        }
      }
      setWaveformChannels((prev) => {
        if (prev.some((ch) => ch.holeId === holeId || ch.netName === netName)) {
          flashWireNotice(`Already tracing ${netName}`);
          return prev;
        }
        if (prev.length >= 8) {
          flashWireNotice('Maximum 8 waveform channels reached');
          setWaveformPickMode(false);
          return prev;
        }
        flashWireNotice(`Tracing ${label}`);
        return [...prev, { id: holeId, label, holeId, netName }];
      });
      setWaveformOpen(true);
    },
    [simResult.holeNets, components, flashWireNotice]
  );

  // Trainer Clock auto-oscillation (1 Hz to 1 kHz; active strictly when clockMode === 'RUN')
  const clockMode: ClockMode = trainerState.clockMode ?? 'RUN';
  const isClockRunMode = clockMode === 'RUN';

  useEffect(() => {
    if (!powerOn || clockMode !== 'RUN' || !trainerState.clockRunning) return;
    const halfPeriodMs = Math.max(40, Math.round(500 / Math.max(1, trainerState.clockHz)));
    const timer = window.setInterval(() => {
      setTrainerState((prev) => ({
        ...prev,
        clockState: prev.clockState === '1' ? '0' : '1',
      }));
    }, halfPeriodMs);
    return () => window.clearInterval(timer);
  }, [powerOn, clockMode, trainerState.clockRunning, trainerState.clockHz]);

  // NE555 Astable Oscillator bridge (active strictly when a powered NE555 has Pin 2 TRIG bridged to Pin 6 THR without static clamping)
  const hasActiveAstable555 = useMemo(() => {
    if (!powerOn) return false;
    return components.some((comp) => {
      if (comp.kind !== 'IC' || comp.icId !== 'ne555') return false;
      const pwr = simResult.poweredICs[comp.id];
      if (!pwr?.hasVcc || !pwr?.hasGnd) return false;
      const placements = getComponentPinPlacements(comp);
      const trigHole = placements.find((p) => p.pinNumber === 2)?.holeId;
      const thrHole = placements.find((p) => p.pinNumber === 6)?.holeId;
      const rstHole = placements.find((p) => p.pinNumber === 4)?.holeId;
      if (!trigHole || !thrHole) return false;
      if (rstHole && simResult.holeStates[rstHole] === '0') return false;
      return (
        simResult.holeNets[trigHole] !== undefined &&
        simResult.holeNets[trigHole] === simResult.holeNets[thrHole] &&
        simResult.holeStates[trigHole] === 'Z'
      );
    });
  }, [powerOn, components, simResult]);

  useEffect(() => {
    if (!hasActiveAstable555) return;
    const timer = window.setInterval(() => {
      setTrainerState((prev) => ({
        ...prev,
        ne555Phase: prev.ne555Phase === '1' ? '0' : '1',
      }));
    }, 500);
    return () => window.clearInterval(timer);
  }, [hasActiveAstable555]);

  const selectWirePaletteColor = useCallback(
    (color: WireColor) => {
      setWireColor(color);
      if (selectedWireId) {
        commitState(
          components,
          wires.map((w) => (w.id === selectedWireId ? { ...w, color } : w))
        );
      }
    },
    [selectedWireId, components, wires, commitState]
  );

  const handleApplyCustomWireHex = useCallback(
    (hexInput: string) => {
      const res = pushRecentCustomWireColor(recentCustomColors, hexInput);
      if (!res.color) {
        return { valid: false, error: res.error };
      }
      setRecentCustomColors(res.list);
      saveCustomWireColors(res.list);
      selectWirePaletteColor(res.color);
      return { valid: true };
    },
    [recentCustomColors, selectWirePaletteColor]
  );

  const activeExperiment = useMemo(
    () =>
      getExperimentById(activeExpId) ??
      EXPERIMENT_GROUPS[0].variants.gates ??
      EXPERIMENT_GROUPS[0].variants.ic!,
    [activeExpId]
  );

  const activeExperimentGroup = useMemo(
    () =>
      EXPERIMENT_GROUPS.find((g) => g.groupId === activeExperiment.groupId) ??
      EXPERIMENT_GROUPS[0],
    [activeExperiment]
  );

  const isExperimentMode =
    inExperimentSession || leftTab === 'experiments' || rightTab === 'experiment';

  const assistantContextInputRef = useRef<BuildCircuitContextInput>({
    mode: { kind: 'free' },
    kit,
    powerOn,
    railPowerEnabled,
    trainerState,
    components,
    wires,
    simResult,
    selectedComponentId: selectedCompId,
    lastCheckResult: expCheckResult,
  });
  assistantContextInputRef.current = {
    mode: isExperimentMode
      ? {
          kind: 'experiment',
          experimentId: activeExperiment.id,
          title: activeExperiment.groupTitle,
        }
      : { kind: 'free' },
    kit,
    powerOn,
    railPowerEnabled,
    trainerState,
    components,
    wires,
    simResult,
    selectedComponentId: selectedCompId,
    lastCheckResult: expCheckResult,
  };

  const getAssistantCircuitContext = useCallback(
    () => buildCircuitContext(assistantContextInputRef.current),
    []
  );

  const experimentChecklist = useMemo(
    () =>
      evaluateExperimentChecklist(
        activeExperiment,
        components,
        wires,
        simResult,
        powerOn
      ),
    [activeExperiment, components, wires, simResult, powerOn]
  );

  const handlePlaceExperimentICs = useCallback(() => {
    const { nextComponents, addedCount } = placeExperimentRequiredICs(
      activeExperiment,
      components,
      kit
    );
    if (addedCount === 0) {
      flashWireNotice('All required ICs for this experiment are already placed');
      return;
    }
    commitState(nextComponents, wires);
    setSelectedCompId(nextComponents[nextComponents.length - 1]?.id ?? null);
    flashWireNotice(`Placed ${addedCount} required IC(s) — wire power & signals manually`);
  }, [activeExperiment, components, wires, kit, commitState, flashWireNotice]);

  const handleCaptureWaveformSnapshot = useCallback((): WaveformSnapshotSummary | null => {
    const channelLabels = waveformChannels.map((c) => c.label);
    const tailSamples = waveformSamples.slice(-16);
    const previewLines = waveformChannels.map((ch) => ({
      label: ch.label,
      states: tailSamples.map((s) => s.holeStates[ch.holeId] ?? s.netStates[ch.netName] ?? 'Z'),
    }));
    const snapshot: WaveformSnapshotSummary = {
      capturedAt: new Date().toISOString(),
      channelLabels,
      sampleCount: waveformSamples.length,
      previewLines,
    };
    const prev = notebook[activeExperiment.id];
    onSaveNotebookEntry?.({
      experimentId: activeExperiment.id,
      completed: prev?.completed ?? false,
      observations: prev?.observations ?? '',
      recordedTable: prev?.recordedTable ?? {},
      conclusion: prev?.conclusion ?? '',
      updatedAt: new Date().toISOString(),
      lastCheckResult: prev?.lastCheckResult,
      waveformSnapshot: snapshot,
    });
    return snapshot;
  }, [waveformChannels, waveformSamples, notebook, activeExperiment.id, onSaveNotebookEntry]);

  const handleRunExperimentCheck = useCallback(() => {
    const res = runExperimentCheck(
      activeExperiment,
      components,
      wires,
      powerOn,
      railPowerEnabled,
      trainerState
    );
    setExpCheckResult(res);

    const checkSummary = {
      passed: res.passed,
      passedCases: res.passedCases,
      totalCases: res.totalCases,
      checkedAt: new Date().toISOString(),
      diagnostics: res.diagnostics,
      summary: res.summary,
    };

    setExpProgress((prev) => {
      const cur = prev[activeExperiment.id] ?? {
        experimentId: activeExperiment.id,
        attempts: 0,
        hintsUsed: 0,
        score: 0,
        completed: false,
      };
      const nextEntry: ExperimentAttemptStats = {
        ...cur,
        attempts: cur.attempts + 1,
        score: Math.max(cur.score, res.scoreEarned),
        completed: cur.completed || res.passed,
        lastCheckResult: checkSummary,
      };
      const updated = { ...prev, [activeExperiment.id]: nextEntry };
      saveExperimentProgress(updated);
      return updated;
    });

    const prevNb = notebook[activeExperiment.id];
    onSaveNotebookEntry?.({
      experimentId: activeExperiment.id,
      completed: (prevNb?.completed ?? false) || res.passed,
      observations: prevNb?.observations ?? '',
      recordedTable: prevNb?.recordedTable ?? {},
      conclusion: prevNb?.conclusion ?? '',
      updatedAt: new Date().toISOString(),
      lastCheckResult: checkSummary,
      waveformSnapshot: prevNb?.waveformSnapshot,
    });
  }, [
    activeExperiment,
    components,
    wires,
    powerOn,
    railPowerEnabled,
    trainerState,
    notebook,
    onSaveNotebookEntry,
  ]);

  const handleTraceExperimentWaveform = useCallback(() => {
    const seeds = activeExperiment.waveformSeedTerminals ?? [];
    if (seeds.length === 0) return;
    setWaveformChannels((prev) => {
      const next = [...prev];
      for (const s of seeds) {
        if (next.length >= 8) break;
        if (!next.some((c) => c.holeId === s.terminalId)) {
          next.push({
            id: s.terminalId,
            label: s.label,
            holeId: s.terminalId,
            netName: simResult.holeNets[s.terminalId] ?? s.label,
          });
        }
      }
      return next;
    });
    setWaveformOpen(true);
    flashWireNotice(`Waveform armed for ${activeExperiment.groupTitle}`);
  }, [activeExperiment, simResult.holeNets, flashWireNotice]);

  const toggleTrainerSwitch = useCallback(
    (idx: number) => {
      const nextSwitches = [...trainerState.switches];
      nextSwitches[idx] = nextSwitches[idx] === '1' ? '0' : '1';
      commitState(components, wires, { ...trainerState, switches: nextSwitches });
    },
    [trainerState, components, wires, commitState]
  );

  // Physical Self-Test: configures and simulates ONLY the currently selected IC
  const runSelfTest = useCallback(() => {
    const selectedPlacedIC = components.find(
      (c) => c.id === selectedCompId && c.kind === 'IC'
    );
    const placedICs = components.filter((c) => c.kind === 'IC');
    const resolvedPendingId = pendingPlacement?.icId
      ? getICById(pendingPlacement.icId)?.id ?? pendingPlacement.icId
      : undefined;
    const targetIcId =
      pendingPlacement?.icId ??
      selectedPlacedIC?.icId ??
      (placedICs.length === 1 ? placedICs[0].icId : undefined);
    const targetCompId = pendingPlacement?.icId
      ? selectedPlacedIC && getICById(selectedPlacedIC.icId)?.id === resolvedPendingId
        ? selectedPlacedIC.id
        : components.find((c) => c.kind === 'IC' && getICById(c.icId)?.id === resolvedPendingId)?.id
      : selectedPlacedIC?.id ?? (placedICs.length === 1 ? placedICs[0].id : undefined);

    if (!targetIcId) {
      flashWireNotice('Select an IC on the breadboard or in the IC list to run Self-Test');
      return;
    }

    const capability = getSelfTestCapability(targetIcId);
    if (!capability.supported) {
      flashWireNotice(capability.reason);
      return;
    }

    let report: SelfTestReport;
    try {
      report = runTrainerSelfTest({
        kit,
        icId: targetIcId,
        componentId: targetCompId,
        components,
        wires,
      });
    } catch (err) {
      flashWireNotice(err instanceof Error ? err.message : 'Unable to run Self-Test');
      return;
    }

    setPowerOn(true);
    setRailPowerEnabled(true);
    setSimMemory(report.finalMemory);
    lastSampleSigRef.current = report.finalMemory?.signature ?? '';
    commitState(report.components, report.wires, report.trainerState, report.kit);
    setSelectedCompId(report.testedComponentId);
    setSelectedWireId(null);
    setPendingPlacement(null);
    setSelfTestResults(report);
    setRightTab('inspector');
    setRightOpen(true);
  }, [kit, components, wires, selectedCompId, pendingPlacement, commitState, flashWireNotice]);

  // Validate IC placement (prevents non-straddling rows, overlapping ICs, or out-of-bounds)
  const validateICPlacement = useCallback(
    (
      col: number,
      icId?: string,
      ignoreCompId?: string,
      targetHole?: HoleId,
      targetBoardId?: BoardId
    ) =>
      validateICPlacementEngine(col, icId, components, ignoreCompId, targetHole, targetBoardId),
    [components]
  );

  const placeICAtHole = useCallback(
    (spec: { icId: string; label: string }, hole: HoleId) => {
      const parsed = parseHoleId(hole);
      if (!parsed || parsed.kind !== 'TERMINAL') {
        flashWireNotice('Place ICs across the center breadboard rows (E–F)');
        return;
      }
      const check = validateICPlacement(
        parsed.col,
        spec.icId,
        undefined,
        hole,
        parsed.boardId
      );
      if (!check.valid) {
        flashWireNotice(check.reason ?? 'Invalid IC placement');
        return;
      }
      const newComp: BreadboardComponent = {
        id: `ic-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        kind: 'IC',
        icId: spec.icId,
        label: spec.label,
        ...(parsed.boardId !== 'core' ? { boardId: parsed.boardId } : {}),
        col: check.snappedCol,
        row: 'E',
      };
      commitState([...components, newComp], wires);
      setSelectedCompId(newComp.id);
      setSelectedWireId(null);
      setPendingPlacement(null);
    },
    [components, wires, commitState, validateICPlacement, flashWireNotice]
  );

  // Suggest Red for +5V rails/posts and Black for GND rails/posts
  const getSuggestedWireColorForHole = useCallback(
    (hole: HoleId, fallback: WireColor): WireColor => {
      if (hole === 'P:VCC_POST' || hole === 'P:HIGH_SOCK') {
        return '#EF4444';
      }
      if (hole === 'P:GND_POST' || hole === 'P:LOW_SOCK') {
        return '#334155';
      }
      const parsed = parseHoleId(hole);
      if (parsed?.kind === 'PWR') {
        return parsed.polarity === 'VCC' ? '#EF4444' : '#334155';
      }
      if (parsed?.kind === 'RAIL') {
        if (parsed.railId === 'TOP_POS' || parsed.railId === 'BOT_POS') return '#EF4444';
        if (parsed.railId === 'TOP_NEG' || parsed.railId === 'BOT_NEG') return '#334155';
      }
      for (const comp of components) {
        const pl = getComponentPinPlacements(comp).find((p) => p.holeId === hole);
        if (pl) {
          if (pl.direction === 'VCC') return '#EF4444';
          if (pl.direction === 'GND') return '#334155';
        }
      }
      return fallback;
    },
    [components]
  );

  const getWireTargetError = useCallback(
    (startHole: HoleId, targetHole: HoleId, ignoreWireId?: string): string | null => {
      if (targetHole === startHole) {
        return 'Cannot connect a terminal or hole to itself';
      }
      if (getHoleStripKey(targetHole) === getHoleStripKey(startHole)) {
        return 'Endpoints are already connected on the same strip';
      }
      const dup = wires.some(
        (w) =>
          w.id !== ignoreWireId &&
          ((w.from === startHole && w.to === targetHole) ||
            (w.from === targetHole && w.to === startHole))
      );
      if (dup) {
        return 'A wire already connects these two endpoints';
      }
      return null;
    },
    [wires]
  );

  const handleHoleClick = useCallback(
    (hole: HoleId) => {
      if (wasPanningRef.current || spacePressed || tool === 'hand') return;
      if (waveformPickMode) {
        addWaveformChannelForHole(hole);
        return;
      }
      setSelectedWireId(null);

      if (pendingPlacement) {
        placeICAtHole(pendingPlacement, hole);
        return;
      }

      if (tool === 'move' && selectedCompId) {
        const parsed = parseHoleId(hole);
        if (parsed && parsed.kind === 'TERMINAL') {
          const moving = components.find((c) => c.id === selectedCompId);
          if (!moving) return;
          const check = validateICPlacement(
            parsed.col,
            moving.icId,
            moving.id,
            undefined,
            parsed.boardId
          );
          if (!check.valid) return;

          const updated = components.map((c) =>
            c.id === selectedCompId
              ? {
                  ...c,
                  boardId: parsed.boardId === 'core' ? undefined : parsed.boardId,
                  col: check.snappedCol,
                  row: 'E' as const,
                }
              : c
          );
          commitState(updated, wires);
          setTool('select');
          return;
        }
      }

      if (tool === 'wire') {
        if (!wireStartHole) {
          setWireStartHole(hole);
          setWireColor((cur) => getSuggestedWireColorForHole(hole, cur));
          setWireNotice(null);
        } else {
          const err = getWireTargetError(wireStartHole, hole);
          if (err) {
            if (hole === wireStartHole) {
              setWireStartHole(null);
            } else {
              flashWireNotice(err);
            }
            return;
          }
          const newWire: BreadboardWire = {
            id: `w-${Date.now().toString(36)}`,
            from: wireStartHole,
            to: hole,
            color: wireColor,
            routing: 'orthogonal',
          };
          commitState(components, [...wires, newWire]);
          setWireStartHole(null);
          flashWireNotice('Wire placed');
        }
      }
    },
    [
      spacePressed,
      tool,
      waveformPickMode,
      addWaveformChannelForHole,
      pendingPlacement,
      placeICAtHole,
      selectedCompId,
      components,
      validateICPlacement,
      commitState,
      wires,
      wireStartHole,
      wireColor,
      getSuggestedWireColorForHole,
      getWireTargetError,
      flashWireNotice,
    ]
  );

  const duplicateSelected = useCallback(() => {
    if (!selectedCompId) return;
    const src = components.find((c) => c.id === selectedCompId);
    if (!src) return;
    const targetBoardId: BoardId = src.boardId ?? 'core';
    const nextCol = Math.min(BREADBOARD_COLS - 8, src.col + 10);
    const check = validateICPlacement(nextCol, src.icId, undefined, undefined, targetBoardId);
    if (!check.valid) {
      flashWireNotice(check.reason ?? 'No room to duplicate IC');
      return;
    }
    const copy: BreadboardComponent = {
      ...src,
      id: `ic-${Date.now().toString(36)}`,
      label: `${src.label} (2)`,
      ...(targetBoardId !== 'core' ? { boardId: targetBoardId } : {}),
      col: check.snappedCol,
      internalState: undefined,
    };
    commitState([...components, copy], wires);
    setSelectedCompId(copy.id);
  }, [selectedCompId, components, wires, commitState, validateICPlacement, flashWireNotice]);

  const deleteSelected = useCallback(() => {
    if (selectedWireId) {
      commitState(
        components,
        wires.filter((w) => w.id !== selectedWireId)
      );
      setSelectedWireId(null);
      return;
    }
    if (selectedCompId) {
      commitState(
        components.filter((c) => c.id !== selectedCompId),
        wires
      );
      setSelectedCompId(null);
    }
  }, [selectedWireId, selectedCompId, components, wires, commitState]);

  const fitToScreen = useCallback(() => {
    const el = canvasContainerRef.current;
    if (!el || el.clientWidth < 40 || el.clientHeight < 40) return;
    const dims = sceneDimsRef.current;
    isFittedRef.current = true;
    prevViewportRef.current = { w: el.clientWidth, h: el.clientHeight };
    setViewportSize({ w: el.clientWidth, h: el.clientHeight });
    setView(
      computeFitView(el.clientWidth, el.clientHeight, dims.w, dims.h, FIT_PADDING, dims.minZoom)
    );
  }, []);

  const focusOnModule = useCallback((modId: BoardId) => {
    const el = canvasContainerRef.current;
    if (!el || el.clientWidth < 40 || el.clientHeight < 40) return;
    const mod = getSceneModule(modId);
    const dims = sceneDimsRef.current;
    isFittedRef.current = false;
    setView(
      computeModuleFocusView({
        viewportW: el.clientWidth,
        viewportH: el.clientHeight,
        moduleX: mod.x,
        moduleY: mod.y,
        moduleW: mod.width,
        moduleH: mod.height,
        sceneW: dims.w,
        sceneH: dims.h,
        minZoom: dims.minZoom,
      })
    );
  }, []);

  const handleKitChange = useCallback(
    (nextKit: KitType) => {
      if (nextKit === kit) return;
      const guard = canSwitchKit(nextKit, components, wires);
      if (!guard.allowed) {
        flashWireNotice(
          guard.reason ?? 'Remove expansion ICs/wires before switching to Standard Kit'
        );
        return;
      }
      commitState(components, wires, trainerState, nextKit);
      const el = canvasContainerRef.current;
      if (el && el.clientWidth >= 40 && el.clientHeight >= 40) {
        const nextBounds = getSceneBounds(nextKit);
        const nextMinZoom = nextKit === 'extended' ? EXTENDED_MIN_ZOOM : MIN_ZOOM;
        isFittedRef.current = true;
        setView(
          computeFitView(
            el.clientWidth,
            el.clientHeight,
            nextBounds.width,
            nextBounds.height,
            FIT_PADDING,
            nextMinZoom
          )
        );
      }
    },
    [kit, components, wires, trainerState, commitState, flashWireNotice]
  );

  const handleSelectComp = useCallback((compId: string) => {
    setSelectedCompId(compId);
    setSelectedWireId(null);
  }, []);

  const handleStartDragComp = useCallback(
    (comp: BreadboardComponent, clientX: number, clientY: number) => {
      compDragRef.current = {
        compId: comp.id,
        startClientX: clientX,
        startClientY: clientY,
        moved: false,
        origCol: comp.col,
        origRow: comp.row,
        origBoardId: comp.boardId ?? 'core',
      };
    },
    []
  );

  const zoomByCenter = useCallback((factor: number) => {
    const el = canvasContainerRef.current;
    if (!el) return;
    const dims = sceneDimsRef.current;
    isFittedRef.current = false;
    const cur = viewRef.current;
    setView(
      zoomAtPoint({
        currentZoom: cur.zoom,
        currentPan: cur.pan,
        targetZoom: cur.zoom * factor,
        cursorX: el.clientWidth / 2,
        cursorY: el.clientHeight / 2,
        viewportW: el.clientWidth,
        viewportH: el.clientHeight,
        boardW: dims.w,
        boardH: dims.h,
        minZoom: dims.minZoom,
      })
    );
  }, []);

  // Auto-fit on initial measure; on resize/fullscreen toggle refit if in Fit state or keep center + manual zoom
  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 40 || rect.height < 40) return;
      const dims = sceneDimsRef.current;
      if (!hasInitialFitRef.current) {
        hasInitialFitRef.current = true;
        isFittedRef.current = true;
        prevViewportRef.current = { w: rect.width, h: rect.height };
        setViewportSize({ w: rect.width, h: rect.height });
        setView(
          computeFitView(rect.width, rect.height, dims.w, dims.h, FIT_PADDING, dims.minZoom)
        );
        return;
      }
      const prev = prevViewportRef.current;
      if (
        prev &&
        Math.abs(prev.w - rect.width) < 0.5 &&
        Math.abs(prev.h - rect.height) < 0.5
      ) {
        return;
      }
      const prevW = prev?.w ?? rect.width;
      const prevH = prev?.h ?? rect.height;
      prevViewportRef.current = { w: rect.width, h: rect.height };
      setViewportSize({ w: rect.width, h: rect.height });
      setView((cur) => {
        const next = resizeViewTransform({
          currentZoom: cur.zoom,
          currentPan: cur.pan,
          isFitted: isFittedRef.current,
          prevViewportW: prevW,
          prevViewportH: prevH,
          nextViewportW: rect.width,
          nextViewportH: rect.height,
          boardW: dims.w,
          boardH: dims.h,
          padding: FIT_PADDING,
          minZoom: dims.minZoom,
        });
        return { zoom: next.zoom, pan: next.pan };
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Non-passive wheel handler:
  // - Ctrl/Meta + wheel => cursor-centered zoom
  // - Shift + wheel => horizontal pan (left/right)
  // - Trackpad horizontal/2D scroll (|deltaX| > 0) => 2D pan
  // - Standard mouse wheel => cursor-centered zoom
  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      isFittedRef.current = false;
      const cur = viewRef.current;
      const dims = sceneDimsRef.current;

      if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        setView({
          zoom: cur.zoom,
          pan: panBy(
            cur.pan,
            -horiz,
            0,
            cur.zoom,
            el.clientWidth,
            el.clientHeight,
            dims.w,
            dims.h
          ),
        });
        return;
      }

      if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaX) > 0.5) {
        setView({
          zoom: cur.zoom,
          pan: panBy(
            cur.pan,
            -e.deltaX,
            -e.deltaY,
            cur.zoom,
            el.clientWidth,
            el.clientHeight,
            dims.w,
            dims.h
          ),
        });
        return;
      }

      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * 0.0015);
      setView(
        zoomAtPoint({
          currentZoom: cur.zoom,
          currentPan: cur.pan,
          targetZoom: cur.zoom * factor,
          cursorX,
          cursorY,
          viewportW: el.clientWidth,
          viewportH: el.clientHeight,
          boardW: dims.w,
          boardH: dims.h,
          minZoom: dims.minZoom,
        })
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Keyboard shortcuts: F full screen, V/W/M/H tools, Space pan, Arrow keys 4-way pan, Esc exit/cancel, Delete, Ctrl+Z/Y
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isAssistantPanelTarget(e.target)) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setRightOpen(false);
        }
        return;
      }
      if (isTextInputTarget(e.target)) {
        return;
      }
      if (shouldToggleFullscreenHotkey(e)) {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown'
      ) {
        const el = canvasContainerRef.current;
        if (!el) return;
        e.preventDefault();
        isFittedRef.current = false;
        const step = e.shiftKey ? 140 : 60;
        const dx = e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0;
        const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
        const cur = viewRef.current;
        const dims = sceneDimsRef.current;
        setView({
          zoom: cur.zoom,
          pan: panBy(
            cur.pan,
            dx,
            dy,
            cur.zoom,
            el.clientWidth,
            el.clientHeight,
            dims.w,
            dims.h
          ),
        });
      } else if (e.key === 'Escape') {
        if (fullscreenModeRef.current !== 'normal') {
          e.preventDefault();
          void exitFullscreen();
          return;
        }
        setWireStartHole(null);
        setDraggingWireEnd(null);
        setPendingPlacement(null);
        setConfirmClear(false);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelected();
      } else if (e.key.toLowerCase() === 'w' && !e.ctrlKey && !e.metaKey) {
        setTool('wire');
      } else if (e.key.toLowerCase() === 'v' && !e.ctrlKey && !e.metaKey) {
        setTool('select');
        setWireStartHole(null);
      } else if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey) {
        setTool('move');
        setWireStartHole(null);
      } else if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey) {
        setTool('hand');
        setWireStartHole(null);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleRedo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
        panDragRef.current = null;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [deleteSelected, handleUndo, handleRedo, toggleFullscreen, exitFullscreen]);

  const clientToSceneCoords = (clientX: number, clientY: number) => {
    if (!svgRef.current) return null;
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * activeSceneW;
    const y = ((clientY - rect.top) / rect.height) * activeSceneH;
    return { x, y };
  };

  const exportCircuitImage = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgRef.current);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = activeSceneW * 1.5;
      canvas.height = activeSceneH * 1.5;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0B0F1A';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const exportCircuitJSON = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          { version: 2, name, kit, powerOn, railPowerEnabled, trainerState, components, wires },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedComp = components.find((c) => c.id === selectedCompId);
  const selectedIC = selectedComp?.icId ? getICById(selectedComp.icId) : undefined;
  const selectedWire = wires.find((w) => w.id === selectedWireId);
  const hoverNetName = hoverHole ? simResult.holeNets[hoverHole] ?? null : null;
  const hoverNetHoles = useMemo<ReadonlySet<HoleId>>(() => {
    if (!hoverNetName) return EMPTY_HOLE_SET;
    return new Set(simResult.netHoles[hoverNetName] ?? []);
  }, [hoverNetName, simResult.netHoles]);

  const activeWireTargetError = useMemo(() => {
    if (wireStartHole && hoverHole) {
      return getWireTargetError(wireStartHole, hoverHole);
    }
    if (draggingWireEnd && hoverHole) {
      const w = wires.find((x) => x.id === draggingWireEnd.wireId);
      if (!w) return null;
      const anchorHole = draggingWireEnd.end === 'from' ? w.to : w.from;
      return getWireTargetError(anchorHole, hoverHole, w.id);
    }
    return null;
  }, [wireStartHole, draggingWireEnd, hoverHole, wires, getWireTargetError]);

  const snapRadiusScene = useMemo(
    () => 14 / Math.max(activeMinZoom, view.zoom),
    [activeMinZoom, view.zoom]
  );

  const placementPreview = useMemo(() => {
    if (!pendingPlacement || !hoverHole) return null;
    const parsed = parseHoleId(hoverHole);
    if (!parsed || parsed.kind !== 'TERMINAL') return null;
    const check = validateICPlacement(
      parsed.col,
      pendingPlacement.icId,
      undefined,
      hoverHole,
      parsed.boardId
    );
    return { ...check, icId: pendingPlacement.icId };
  }, [pendingPlacement, hoverHole, validateICPlacement]);

  const toolHint = useMemo(() => {
    if (wireNotice && wireNotice.includes('Self-Test')) {
      return {
        tone: 'error' as const,
        text: wireNotice,
      };
    }
    if (pendingPlacement) {
      return {
        tone: placementPreview && !placementPreview.valid ? ('error' as const) : ('info' as const),
        text:
          placementPreview && !placementPreview.valid
            ? placementPreview.reason ?? 'Invalid IC placement'
            : `Placing ${pendingPlacement.label}: Click a center breadboard row (E–F) to seat IC (Esc to cancel)`,
      };
    }
    if (draggingWireEnd) {
      if (activeWireTargetError) {
        return { tone: 'error' as const, text: `${activeWireTargetError} (Esc to cancel)` };
      }
      return {
        tone: 'amber' as const,
        text: hoverHole
          ? `Drop wire plug at ${formatHoleCoordinate(hoverHole)} (Esc to cancel)`
          : 'Drag wire plug to any socket or breadboard hole (Esc to cancel)',
      };
    }
    if (tool === 'wire') {
      if (wireStartHole) {
        if (activeWireTargetError) {
          return { tone: 'error' as const, text: `${activeWireTargetError} (Esc to cancel)` };
        }
        return {
          tone: 'amber' as const,
          text: hoverHole
            ? `Click ${formatHoleCoordinate(hoverHole)} to connect wire (Esc to cancel)`
            : 'Click a destination socket or breadboard hole (Esc to cancel)',
        };
      }
      if (wireNotice) {
        return {
          tone: wireNotice === 'Wire placed' ? ('success' as const) : ('error' as const),
          text: wireNotice,
        };
      }
      return {
        tone: 'neutral' as const,
        text: 'Click any panel socket or breadboard hole to wire · Click S0–S15 or POWER to toggle',
      };
    }
    if (tool === 'hand') {
      return {
        tone: 'neutral' as const,
        text: 'Hand mode: Drag anywhere to pan · Scroll/Pinch to zoom · Arrow keys pan',
      };
    }
    if (tool === 'move') {
      return {
        tone: 'neutral' as const,
        text: 'Move mode: Drag any IC (≥6px) along the center trench to reposition',
      };
    }
    return {
      tone: 'neutral' as const,
      text: 'Select mode: Toggle S0–S15 & POWER · Drag wire ends · Hand (H) or Space+Drag to pan',
    };
  }, [
    pendingPlacement,
    placementPreview,
    draggingWireEnd,
    activeWireTargetError,
    hoverHole,
    tool,
    wireStartHole,
    wireNotice,
  ]);

  // IC-only library filter
  const normalizedQuery = searchTerm.trim().toLowerCase();
  const filteredICs =
    kit === 'extended'
      ? filterExtendedICCatalog(searchTerm, seriesFilter, compArchCategoryFilter)
      : filterICCatalog(searchTerm, seriesFilter);

  // Intelligent connection checklist for selected IC
  const icChecklist = useMemo(() => {
    if (!selectedComp || selectedComp.kind !== 'IC' || !selectedIC) return [];
    const pwr = simResult.poweredICs[selectedComp.id];
    const vccPin = selectedIC.pins.find((p) => p.direction === 'VCC');
    const gndPin = selectedIC.pins.find((p) => p.direction === 'GND');
    const asyncControlPins = selectedIC.pins.filter(
      (p) => p.direction === 'INPUT' && p.activeLow && (p.name.includes('/CLR') || p.name.includes('/PRE'))
    );
    const inputPins = selectedIC.pins.filter(
      (p) =>
        (p.direction === 'INPUT' || p.direction === 'CLOCK') &&
        !asyncControlPins.some((ap) => ap.number === p.number)
    );
    const outputPins = selectedIC.pins.filter((p) => p.direction === 'OUTPUT');

    const firstInputs = inputPins.slice(0, 2);
    const firstOutput = outputPins[0];

    const list: { label: string; done: boolean; detail: string }[] = [];
    if (vccPin) {
      list.push({
        label: `Pin ${vccPin.number} (${vccPin.name}) connected to +5V`,
        done: Boolean(pwr?.hasVcc),
        detail: pwr?.hasVcc ? '+5.0V verified' : 'Wire from +5V post or red rail',
      });
    }
    if (gndPin) {
      list.push({
        label: `Pin ${gndPin.number} (${gndPin.name}) connected to GND`,
        done: Boolean(pwr?.hasGnd),
        detail: pwr?.hasGnd ? '0.0V verified' : 'Wire from GND post or blue rail',
      });
    }
    for (const ap of asyncControlPins) {
      const st = simResult.pinStates[`${selectedComp.id}:${ap.number}`] ?? 'Z';
      list.push({
        label: `Pin ${ap.number} (${ap.name}) tied HIGH (+5V) for normal operation`,
        done: st === '1',
        detail:
          st === '1'
            ? 'Tied HIGH (+5V)'
            : st === '0'
              ? 'Held LOW (async override active)'
              : 'Floating (tie HIGH; TTL floats HIGH with warning)',
      });
    }
    for (const inp of firstInputs) {
      const st = simResult.pinStates[`${selectedComp.id}:${inp.number}`] ?? 'Z';
      list.push({
        label: `Pin ${inp.number} (${inp.name}) connected to signal`,
        done: st === '0' || st === '1',
        detail: st === 'Z' ? 'Floating (wire S0–S15 or Clock)' : `Driven ${st}`,
      });
    }
    if (firstOutput) {
      const placements = getComponentPinPlacements(selectedComp);
      const outHole = placements.find((p) => p.pinNumber === firstOutput.number)?.holeId;
      const stripKey = outHole ? getHoleStripKey(outHole) : null;
      const hasExternalLoad =
        Boolean(stripKey) &&
        wires.some(
          (w) => getHoleStripKey(w.from) === stripKey || getHoleStripKey(w.to) === stripKey
        );
      list.push({
        label: `Pin ${firstOutput.number} (${firstOutput.name}) wired to L0–L15`,
        done: hasExternalLoad,
        detail: hasExternalLoad ? 'Output wired' : 'Wire to indicator LED L0–L15',
      });
    }
    return list;
  }, [selectedComp, selectedIC, simResult, wires]);

  const { labelFontSize, wireStrokeWidth, wireOutlineWidth, wireHitWidth } = useMemo(
    () => getZoomAdaptiveMetrics(view.zoom, activeMinZoom),
    [view.zoom, activeMinZoom]
  );
  const isLowDetail = view.zoom < 0.42;

  const scrollMetrics = useMemo(
    () =>
      computeScrollbarMetrics(
        view.pan,
        view.zoom,
        viewportSize.w,
        viewportSize.h,
        activeSceneW,
        activeSceneH
      ),
    [view.pan, view.zoom, viewportSize.w, viewportSize.h, activeSceneW, activeSceneH]
  );

  const isPanCursor = spacePressed || tool === 'hand';
  const freqNorm = hzToNorm(trainerState.clockHz);
  const knobAngleDeg = -135 + freqNorm * 270;

  return (
    <div
      ref={workspaceRef}
      data-testid="breadboard-workspace"
      data-fullscreen-mode={fullscreenMode}
      className={
        fullscreenMode === 'focus'
          ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-[#080B12] p-0 flex flex-col gap-1.5 overflow-hidden'
          : fullscreenMode === 'native'
            ? 'w-full h-full bg-slate-50 dark:bg-[#080B12] p-0 flex flex-col gap-1.5 overflow-hidden relative'
            : 'h-full flex flex-col gap-2 overflow-hidden relative'
      }
    >
      {/* Fullscreen / Focus-Mode Toast (inside fullscreen container) */}
      {fullscreenToast && (
        <div
          role="status"
          data-testid="fullscreen-toast"
          className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-lg border border-cyan-500/40 bg-slate-950/95 text-slate-100 text-xs font-mono shadow-xl backdrop-blur-md"
        >
          {fullscreenToast}
        </div>
      )}

      {/* TOP TOOLBAR */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setLeftOpen((o) => !o)}
            title={leftOpen ? 'Collapse IC Library' : 'Expand IC Library'}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>

          <input
            type="text"
            aria-label="Project Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg text-sm font-semibold bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white w-44 sm:w-52 truncate"
          />

          <label className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold hidden sm:inline">Kit:</span>
            <select
              aria-label="Workspace Kit"
              data-testid="kit-selector"
              value={kit}
              onChange={(e) => handleKitChange(e.target.value as KitType)}
              className="px-2 py-1.5 rounded-lg text-xs font-medium bg-slate-50 dark:bg-[#0D1220] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="standard">Standard</option>
              <option value="extended">Computer Architecture</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              onSaveProject(name, components, wires, powerOn, trainerState, kit);
              setSaveNotice(true);
              setTimeout(() => setSaveNotice(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saveNotice ? 'Saved' : 'Save'}
          </button>

          <select
            aria-label="Load Preset Circuit"
            onChange={(e) => {
              const preset = BREADBOARD_PRESETS.find((p) => p.id === e.target.value);
              if (preset) {
                setSimMemory(undefined);
                setWaveformSamples([]);
                lastSampleSigRef.current = '';
                commitState(
                  preset.components,
                  preset.wires,
                  preset.trainerState ?? createDefaultTrainerState(),
                  preset.kit ?? 'standard'
                );
                setName(preset.name);
                setSelectedCompId(preset.components[0]?.id ?? null);
                setSelectedWireId(null);
                setMigrationWarnings([]);
              }
            }}
            defaultValue=""
            className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0D1220] border border-slate-300 dark:border-slate-700 max-w-[175px]"
          >
            <option value="" disabled>
              Load Preset...
            </option>
            {BREADBOARD_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Undo (Ctrl+Z)"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Redo (Ctrl+Y)"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" />

          <button
            type="button"
            onClick={() => setPowerOn((p) => !p)}
            title="Toggle Trainer +5V DC Power Supply"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border cursor-pointer whitespace-nowrap ${
              powerOn
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-[#00E5A0]'
                : 'border-rose-500/50 bg-rose-500/15 text-rose-600 dark:text-[#FF5277]'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {powerOn ? '5.0V ON' : '0.0V OFF'}
          </button>

          <button
            type="button"
            disabled={!isClockRunMode}
            title={
              isClockRunMode
                ? 'Start or Stop the Clock Generator'
                : `Clock Mode is ${clockMode} — switch to RUN on Trainer Panel to oscillate`
            }
            onClick={() =>
              isClockRunMode &&
              setTrainerState((prev) => ({ ...prev, clockRunning: !prev.clockRunning }))
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
              isClockRunMode && trainerState.clockRunning
                ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-600 dark:text-[#00D9FF]'
                : 'border-slate-300 dark:border-slate-700 text-slate-500'
            }`}
          >
            {isClockRunMode && trainerState.clockRunning ? (
              <Square className="w-3 h-3" />
            ) : (
              <Play className="w-3 h-3" />
            )}
            {isClockRunMode
              ? trainerState.clockRunning
                ? 'Stop CLK'
                : 'Run CLK'
              : `CLK: ${clockMode}`}
          </button>

          <button
            type="button"
            onClick={() => {
              setSimMemory(undefined);
              setWaveformSamples([]);
              lastSampleSigRef.current = '';
              setComponents((prev) =>
                prev.map((c) => ({ ...c, internalState: undefined }))
              );
            }}
            title="Reset IC Flip-Flops & Counters"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="self-test-btn"
            onClick={runSelfTest}
            title="Run headless self-test across active kit boards (does not modify your circuit)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-300 hover:border-violet-400 cursor-pointer whitespace-nowrap"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Self-Test
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-rose-500 text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          ) : (
            <div className="inline-flex items-center gap-1 bg-rose-500/10 border border-rose-500/40 rounded-lg px-2 py-1">
              <span className="text-[11px] font-medium text-rose-500">Clear?</span>
              <button
                type="button"
                onClick={() => {
                  setSimMemory(undefined);
                  setWaveformSamples([]);
                  lastSampleSigRef.current = '';
                  commitState([], [], createDefaultTrainerState(), kit);
                  setSelectedCompId(null);
                  setSelectedWireId(null);
                  setConfirmClear(false);
                }}
                className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-1.5 py-0.5 rounded text-[11px] text-slate-400 cursor-pointer"
              >
                No
              </button>
            </div>
          )}

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" />

          <button
            type="button"
            onClick={() => zoomByCenter(1 / 1.2)}
            disabled={view.zoom <= activeMinZoom + 0.001}
            title={`Zoom Out (Min ${Math.round(activeMinZoom * 100)}%)`}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span
            data-testid="zoom-percent"
            className="text-xs font-mono w-12 text-center tabular-nums font-semibold"
          >
            {Math.round(view.zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomByCenter(1.2)}
            disabled={view.zoom >= MAX_ZOOM - 0.001}
            title="Zoom In (Max 400%)"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={fitToScreen}
            title="Fit Entire Scene to Canvas"
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer whitespace-nowrap"
          >
            Fit
          </button>
          {kit === 'extended' && (
            <select
              aria-label="Go to module"
              data-testid="goto-module-selector"
              value=""
              onChange={(e) => {
                const modId = e.target.value as BoardId;
                if (modId) focusOnModule(modId);
              }}
              className="px-2 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1220] text-slate-700 dark:text-slate-200 hover:border-cyan-500 cursor-pointer"
            >
              <option value="" disabled>
                Go to...
              </option>
              <option value="core">Trainer</option>
              <option value="bb2">Breadboard 2</option>
              <option value="bb3">Breadboard 3</option>
            </select>
          )}

          <button
            type="button"
            data-testid="fullscreen-btn"
            onClick={toggleFullscreen}
            title="Full screen (F)"
            aria-label={isFullscreen ? 'Exit full screen (F)' : 'Full screen (F)'}
            aria-pressed={isFullscreen}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 text-cyan-500" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={exportCircuitImage}
            title="Export Circuit PNG"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={exportCircuitJSON}
            title="Export Circuit JSON"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowGuide((g) => !g)}
            title="Quick-Start Lab Guide"
            className={`p-2 rounded-lg border cursor-pointer ${
              showGuide
                ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-600 dark:text-[#00D9FF]'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="assistant-toolbar-btn"
            onClick={() => {
              if (rightOpen && rightTab === 'assistant') {
                setRightOpen(false);
              } else {
                setRightTab('assistant');
                setRightOpen(true);
              }
            }}
            title="LogicLab Assistant"
            aria-label="LogicLab Assistant"
            aria-pressed={rightOpen && rightTab === 'assistant'}
            className={`p-2 rounded-lg border cursor-pointer ${
              rightOpen && rightTab === 'assistant'
                ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-600 dark:text-[#00D9FF]'
                : 'border-slate-200 dark:border-slate-700 hover:border-cyan-500 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Bot className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setRightOpen((o) => !o)}
            title={rightOpen ? 'Collapse Inspector' : 'Expand Inspector'}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {rightOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* MAIN 3-PANE WORKSPACE */}
      <div className="flex-1 min-h-0 flex gap-2.5 overflow-hidden relative">
        {/* LEFT SIDEBAR: IC LIBRARY & EXPERIMENTS */}
        {leftOpen && (
          <div
            data-testid="left-sidebar"
            className={
              isFullscreen
                ? 'absolute top-0 bottom-0 left-0 z-30 w-64 h-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md p-3 space-y-3 overflow-y-auto shadow-2xl'
                : 'w-64 shrink-0 h-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3 space-y-3 overflow-y-auto'
            }
          >
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                data-testid="left-tab-ics"
                onClick={() => setLeftTab('ics')}
                className={`py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  leftTab === 'ics'
                    ? 'bg-white dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF] shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                ICs ({kit === 'extended' ? COMPUTER_ARCH_IC_LIBRARY.length : IC_LIBRARY.length})
              </button>
              <button
                type="button"
                data-testid="left-tab-experiments"
                onClick={() => {
                  setLeftTab('experiments');
                  setRightTab('experiment');
                  setRightOpen(true);
                }}
                className={`py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  leftTab === 'experiments'
                    ? 'bg-white dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF] shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Experiments ({EXPERIMENT_GROUPS.length})
              </button>
            </div>

            {leftTab === 'experiments' ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                  {(['ALL', 'combinational', 'sequential'] as const).map((dom) => (
                    <button
                      key={dom}
                      type="button"
                      onClick={() => setExpDomainFilter(dom)}
                      className={`py-1 rounded text-[10px] font-mono cursor-pointer ${
                        expDomainFilter === dom
                          ? 'bg-white dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF] font-bold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {dom === 'ALL' ? 'All' : dom === 'combinational' ? 'Comb' : 'Seq'}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(['ALL', 'Beginner', 'Intermediate', 'Advanced'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setExpTierFilter(tier)}
                      className={`py-1 rounded text-[9px] font-mono border cursor-pointer ${
                        expTierFilter === tier
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF] font-bold'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      {tier === 'ALL' ? 'All' : tier.slice(0, 3)}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  {EXPERIMENT_GROUPS.filter(
                    (g) =>
                      (expDomainFilter === 'ALL' || g.domain === expDomainFilter) &&
                      (expTierFilter === 'ALL' || g.tier === expTierFilter)
                  ).map((g) => {
                    const defaultVariant = g.variants.gates ?? g.variants.ic!;
                    const isSelected = activeExperimentGroup.groupId === g.groupId;
                    const doneGates = g.variants.gates && expProgress[g.variants.gates.id]?.completed;
                    const doneIC = g.variants.ic && expProgress[g.variants.ic.id]?.completed;
                    const anyDone = Boolean(doneGates || doneIC);
                    return (
                      <button
                        key={g.groupId}
                        type="button"
                        onClick={() => {
                          setActiveExpId(defaultVariant.id);
                          setExpCheckResult(null);
                          setRightTab('experiment');
                          setRightOpen(true);
                        }}
                        className={`w-full text-left p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-cyan-500 bg-cyan-500/12'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] hover:border-cyan-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                          <span className="text-cyan-600 dark:text-[#00D9FF]">{g.tier}</span>
                          <span className="text-slate-400">
                            {anyDone ? '✓ Done' : `${g.variants.gates ? 'A' : ''}${g.variants.gates && g.variants.ic ? '/' : ''}${g.variants.ic ? 'B' : ''}`}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white mt-0.5 leading-snug">
                          {g.title}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
            <>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  IC Library (Breadboard)
                </span>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {filteredICs.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setTool('wire');
                  setPendingPlacement(null);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                  tool === 'wire' && !pendingPlacement
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-[#00D9FF]'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Waypoints className="w-3.5 h-3.5" />
                  Jumper Wire Tool (W)
                </span>
                <span className="text-[10px] font-mono opacity-75">ACTIVE</span>
              </button>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Switches (S0–S15), LEDs (L0–L15), Clock, and Power live on the Trainer Panel around the breadboard.
              </p>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  aria-label="Filter ICs by name, number, function, or series"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search 7408, 7490, CMOS..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-cyan-500"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Clear filter"
                    className="absolute right-2 top-2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                {(['ALL', 'TTL', 'CMOS'] as const).map((series) => (
                  <button
                    key={series}
                    type="button"
                    onClick={() => setSeriesFilter(series)}
                    className={`py-1 rounded text-[11px] font-mono font-medium cursor-pointer ${
                      seriesFilter === series
                        ? 'bg-white dark:bg-[#172033] text-slate-900 dark:text-[#00D9FF] shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {series === 'ALL' ? 'All' : series}
                  </button>
                ))}
              </div>

              {kit === 'extended' && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {COMPUTER_ARCH_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCompArchCategoryFilter(cat)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                        compArchCategoryFilter === cat
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF] font-semibold'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {cat === 'ALL'
                        ? 'All Categories'
                        : cat === 'Supporting Logic ICs'
                          ? 'Supporting'
                          : cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {kit === 'extended' ? 'Comp Arch + Logic ICs' : 'TTL & CMOS ICs'} ({filteredICs.length})
                </span>
                {(searchTerm || seriesFilter !== 'ALL' || (kit === 'extended' && compArchCategoryFilter !== 'ALL')) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setSeriesFilter('ALL');
                      setCompArchCategoryFilter('ALL');
                    }}
                    className="text-[11px] text-cyan-600 dark:text-[#00D9FF] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="space-y-1">
                {filteredICs.map((ic) => (
                  <button
                    key={ic.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/logiclab-part',
                        JSON.stringify({
                          kind: 'IC',
                          icId: ic.id,
                          label: `U: ${ic.number}`,
                        })
                      );
                    }}
                    onClick={() =>
                      setPendingPlacement({
                        icId: ic.id,
                        label: `U: ${ic.number}`,
                      })
                    }
                    className={`w-full text-left px-2.5 py-2 rounded-lg border text-xs cursor-grab active:cursor-grabbing transition-colors ${
                      pendingPlacement?.icId === ic.id
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-[#00D9FF]'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] hover:border-cyan-500/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {ic.displayName ?? ic.number}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {ic.pinCount}p · {ic.family.split(' ')[0]}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {ic.name}
                    </div>
                  </button>
                ))}
                {filteredICs.length === 0 && (
                  <div className="py-4 text-center text-xs text-slate-500">
                    No matching ICs.
                  </div>
                )}
                {UNVERIFIED_ICS.filter(
                  (u) =>
                    normalizedQuery &&
                    (u.number.toLowerCase().includes(normalizedQuery) ||
                      u.name.toLowerCase().includes(normalizedQuery))
                ).map((u) => (
                  <div
                    key={u.number}
                    className="px-2.5 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-600 dark:text-amber-300"
                  >
                    <div className="font-mono font-bold">{u.number} (Excluded)</div>
                    <div className="opacity-90">{u.status}</div>
                  </div>
                ))}
              </div>
            </div>
            </>
            )}
          </div>
        )}

        {/* CENTER WORKSPACE: UNIFIED DIGITAL LOGIC TRAINER PANEL + BREADBOARD */}
        <div className="flex-1 min-w-0 h-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1220] p-2.5 flex flex-col gap-2 overflow-hidden">
          {/* Tool Mode + Wire Color + Rail Link Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'select' as const, label: 'Select (V)', icon: MousePointer2 },
                { id: 'wire' as const, label: 'Wire (W)', icon: Waypoints },
                { id: 'move' as const, label: 'Move (M)', icon: Move },
                { id: 'hand' as const, label: 'Hand (H)', icon: Hand },
              ].map((t) => {
                const Icon = t.icon;
                const active = tool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTool(t.id);
                      if (t.id !== 'wire') setWireStartHole(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-cyan-500 bg-cyan-600 text-white dark:bg-[#00D9FF] dark:text-[#080B12]'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#172033] text-slate-700 dark:text-slate-200 hover:border-cyan-500/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setRailPowerEnabled((r) => !r)}
                title="Link or isolate breadboard bus rails from main supply"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono border cursor-pointer whitespace-nowrap ${
                  railPowerEnabled
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-[#00E5A0]'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                }`}
              >
                {railPowerEnabled ? 'Rails: Linked' : 'Rails: Isolated'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 mr-0.5">
                Wire:
              </span>
              {WIRE_COLOR_PALETTE.map((wc) => (
                <button
                  key={wc.color}
                  type="button"
                  title={wc.name}
                  onClick={() => selectWirePaletteColor(wc.color)}
                  className={`w-4.5 h-4.5 rounded-full border cursor-pointer transition-transform ${
                    wireColor.toUpperCase() === wc.color.toUpperCase()
                      ? 'ring-2 ring-cyan-400 scale-110'
                      : 'border-slate-500/60 hover:scale-105'
                  }`}
                  style={{ backgroundColor: wc.color }}
                />
              ))}
              <WireColorPopover
                activeColor={wireColor}
                recentCustomColors={recentCustomColors}
                onSelectColor={selectWirePaletteColor}
                onApplyCustomHex={handleApplyCustomWireHex}
                alignRight
              />
            </div>
          </div>

          {/* Single-Line Dynamic Workflow Hint Bar */}
          <div
            data-testid="hint-bar"
            className={`px-3 py-1.5 rounded-lg border text-xs font-mono flex items-center justify-between gap-2 shrink-0 h-8 ${
              toolHint.tone === 'error'
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-[#FF5277]'
                : toolHint.tone === 'amber'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                  : toolHint.tone === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-[#00E5A0]'
                    : toolHint.tone === 'info'
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-700 dark:text-[#00D9FF]'
                      : 'bg-slate-50 dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <span className="truncate">{toolHint.text}</span>
            {(wireStartHole || pendingPlacement || draggingWireEnd) && (
              <button
                type="button"
                onClick={() => {
                  setWireStartHole(null);
                  setPendingPlacement(null);
                  setDraggingWireEnd(null);
                }}
                className="underline cursor-pointer shrink-0"
              >
                Cancel (Esc)
              </button>
            )}
          </div>

          {/* Full-Viewport Pannable / Zoomable Trainer Panel Canvas */}
          <div
            ref={canvasContainerRef}
            style={{ touchAction: 'none' }}
            onContextMenu={(e) => {
              if (wireStartHole || pendingPlacement || draggingWireEnd) {
                e.preventDefault();
                setWireStartHole(null);
                setPendingPlacement(null);
                setDraggingWireEnd(null);
              }
            }}
            onPointerDown={(e) => {
              pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

              if (pointersRef.current.size === 2) {
                panDragRef.current = null;
                compDragRef.current = null;
                wasPanningRef.current = true;
                const pts = Array.from(pointersRef.current.values());
                const rect = e.currentTarget.getBoundingClientRect();
                const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
                const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
                const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
                pinchPrevRef.current = { dist: Math.max(1, dist), midX, midY };
                return;
              }

              if (
                pointersRef.current.size === 1 &&
                (spacePressed || e.button === 1 || (tool === 'hand' && e.button === 0))
              ) {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                wasPanningRef.current = false;
                panDragRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  origPanX: viewRef.current.pan.x,
                  origPanY: viewRef.current.pan.y,
                };
              }
            }}
            onPointerMove={(e) => {
              if (pointersRef.current.has(e.pointerId)) {
                pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
              }

              if (scrollDragRef.current) {
                isFittedRef.current = false;
                const sd = scrollDragRef.current;
                const deltaPx =
                  (sd.axis === 'x' ? e.clientX : e.clientY) - sd.startClient;
                const ratioDelta = deltaPx / Math.max(1, sd.trackSpanPx);
                const panDelta = -ratioDelta * sd.panSpan;
                const cur = viewRef.current;
                const nextPan = clampPan(
                  {
                    x: sd.axis === 'x' ? sd.origPan + panDelta : cur.pan.x,
                    y: sd.axis === 'y' ? sd.origPan + panDelta : cur.pan.y,
                  },
                  cur.zoom,
                  e.currentTarget.clientWidth,
                  e.currentTarget.clientHeight,
                  activeSceneW,
                  activeSceneH
                );
                setView({ zoom: cur.zoom, pan: nextPan });
                return;
              }

              if (knobDragRef.current) {
                const kd = knobDragRef.current;
                const delta =
                  (kd.startY - e.clientY + (e.clientX - kd.startX)) / 150;
                const nextHz = normToHz(kd.startNorm + delta);
                setTrainerState((prev) => ({ ...prev, clockHz: nextHz }));
                return;
              }

              if (pointersRef.current.size === 2 && pinchPrevRef.current) {
                isFittedRef.current = false;
                const pts = Array.from(pointersRef.current.values());
                const rect = e.currentTarget.getBoundingClientRect();
                const nextMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
                const nextMidY = (pts[0].y + pts[1].y) / 2 - rect.top;
                const nextDist = Math.max(
                  1,
                  Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
                );
                const scaleFactor = nextDist / pinchPrevRef.current.dist;
                const prev = pinchPrevRef.current;
                const cur = viewRef.current;
                setView(
                  pinchZoomAndPan({
                    currentZoom: cur.zoom,
                    currentPan: cur.pan,
                    scaleFactor,
                    prevMidX: prev.midX,
                    prevMidY: prev.midY,
                    nextMidX,
                    nextMidY,
                    viewportW: e.currentTarget.clientWidth,
                    viewportH: e.currentTarget.clientHeight,
                    boardW: activeSceneW,
                    boardH: activeSceneH,
                    minZoom: activeMinZoom,
                  })
                );
                pinchPrevRef.current = { dist: nextDist, midX: nextMidX, midY: nextMidY };
                wasPanningRef.current = true;
                return;
              }

              if (panDragRef.current) {
                isFittedRef.current = false;
                const dx = e.clientX - panDragRef.current.startX;
                const dy = e.clientY - panDragRef.current.startY;
                if (Math.hypot(dx, dy) >= 6) {
                  wasPanningRef.current = true;
                }
                const cur = viewRef.current;
                const nextPan = clampPan(
                  {
                    x: panDragRef.current.origPanX + dx,
                    y: panDragRef.current.origPanY + dy,
                  },
                  cur.zoom,
                  e.currentTarget.clientWidth,
                  e.currentTarget.clientHeight,
                  activeSceneW,
                  activeSceneH
                );
                setView({ zoom: cur.zoom, pan: nextPan });
                return;
              }

              if (compDragRef.current && tool === 'move') {
                const dist = Math.hypot(
                  e.clientX - compDragRef.current.startClientX,
                  e.clientY - compDragRef.current.startClientY
                );
                if (dist >= 6) {
                  compDragRef.current.moved = true;
                  const pt = clientToSceneCoords(e.clientX, e.clientY);
                  const snapped = pt
                    ? findClosestEndpoint(pt.x, pt.y, snapRadiusScene * 1.6, kit)
                    : null;
                  const parsed = snapped ? parseHoleId(snapped) : null;
                  if (parsed && parsed.kind === 'TERMINAL') {
                    const dragInfo = compDragRef.current;
                    const moving = components.find((c) => c.id === dragInfo.compId);
                    if (moving) {
                      const check = validateICPlacement(
                        parsed.col,
                        moving.icId,
                        moving.id,
                        undefined,
                        parsed.boardId
                      );
                      if (check.valid) {
                        setComponents((prev) =>
                          prev.map((c) =>
                            c.id === dragInfo.compId
                              ? {
                                  ...c,
                                  boardId:
                                    parsed.boardId === 'core' ? undefined : parsed.boardId,
                                  col: check.snappedCol,
                                  row: 'E',
                                }
                              : c
                          )
                        );
                      }
                    }
                  }
                }
              }
            }}
            onPointerUp={(e) => {
              pointersRef.current.delete(e.pointerId);
              if (pointersRef.current.size < 2) {
                pinchPrevRef.current = null;
              }
              scrollDragRef.current = null;
              knobDragRef.current = null;

              if (draggingWireEnd) {
                if (hoverHole && !activeWireTargetError) {
                  const nextWires = wires.map((w) =>
                    w.id === draggingWireEnd.wireId
                      ? { ...w, [draggingWireEnd.end]: hoverHole }
                      : w
                  );
                  commitState(components, nextWires);
                  flashWireNotice('Wire endpoint updated');
                } else if (activeWireTargetError) {
                  flashWireNotice(activeWireTargetError);
                }
                setDraggingWireEnd(null);
              }

              if (compDragRef.current) {
                const dragInfo = compDragRef.current;
                compDragRef.current = null;
                if (dragInfo.moved) {
                  const restored = components.map((c) =>
                    c.id === dragInfo.compId
                      ? {
                          ...c,
                          boardId:
                            dragInfo.origBoardId === 'core' ? undefined : dragInfo.origBoardId,
                          col: dragInfo.origCol,
                          row: dragInfo.origRow,
                        }
                      : c
                  );
                  setHistory((h) => [
                    ...h.slice(-30),
                    { components: restored, wires, trainerState, kit },
                  ]);
                  setFuture([]);
                }
              }

              if (pointersRef.current.size === 0) {
                panDragRef.current = null;
                setTimeout(() => {
                  wasPanningRef.current = false;
                }, 0);
              }
            }}
            onPointerCancel={(e) => {
              pointersRef.current.delete(e.pointerId);
              if (pointersRef.current.size < 2) pinchPrevRef.current = null;
              scrollDragRef.current = null;
              knobDragRef.current = null;
              if (pointersRef.current.size === 0) {
                panDragRef.current = null;
                compDragRef.current = null;
                setDraggingWireEnd(null);
                wasPanningRef.current = false;
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              const pt = clientToSceneCoords(e.clientX, e.clientY);
              if (pt) {
                setCursorBoardPos(pt);
                const snapped = findClosestEndpoint(pt.x, pt.y, snapRadiusScene, kit);
                if (snapped) setHoverHole(snapped);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              const raw = e.dataTransfer.getData('application/logiclab-part');
              if (!raw) return;
              try {
                const parsed = JSON.parse(raw) as {
                  kind: string;
                  icId?: string;
                  label: string;
                };
                if (parsed.kind !== 'IC' || !parsed.icId) return;
                const pt = clientToSceneCoords(e.clientX, e.clientY);
                const hole = pt
                  ? findClosestEndpoint(pt.x, pt.y, snapRadiusScene * 2, kit)
                  : hoverHole;
                if (hole) placeICAtHole({ icId: parsed.icId, label: parsed.label }, hole);
              } catch {
                // ignore malformed drop payload
              }
            }}
            className={`flex-1 min-h-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-[#070A11] relative select-none ${
              isPanCursor
                ? 'cursor-grab active:cursor-grabbing'
                : activeWireTargetError
                  ? 'cursor-not-allowed'
                  : ''
            }`}
          >
            {/* Floating Coordinate + Net HUD */}
            <div className="absolute top-2.5 left-2.5 right-2.5 z-20 pointer-events-none flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-900/90 text-slate-100 border border-slate-700 text-xs font-mono shadow-sm">
                <span className={hoverHole ? 'text-amber-300 font-semibold' : ''}>
                  {hoverPinTooltip
                    ? `${hoverPinTooltip}${hoverNetName ? ` - ${hoverNetName}` : ''}`
                    : hoverHole
                      ? `${formatHoleCoordinate(hoverHole)}${hoverNetName ? ` - ${hoverNetName}` : ''}`
                      : 'Hover terminal or breadboard hole'}
                </span>
                {hoverHole && (
                  <span className="text-cyan-400">
                    ·{' '}
                    {simResult.holeStates[hoverHole] === '1'
                      ? 'HIGH (+5V)'
                      : simResult.holeStates[hoverHole] === '0'
                        ? 'LOW (0V)'
                        : simResult.holeStates[hoverHole] === 'X'
                          ? 'UNKNOWN (X)'
                          : 'FLOAT (Z)'}
                  </span>
                )}
              </div>

              <div className="hidden lg:inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-900/80 text-slate-300 border border-slate-700 text-[11px] font-mono">
                <span>F Full Screen · Hand (H) / Space+Drag / Shift+Wheel / Arrows Pan · Wheel / Pinch Zoom</span>
              </div>
            </div>

            {/* Migration Warning Banner */}
            {migrationWarnings.length > 0 && (
              <div className="absolute top-12 right-4 z-30 max-w-sm rounded-xl border border-amber-500/40 bg-slate-950/95 p-3 text-xs text-amber-200 shadow-xl space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5 text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Legacy Circuit Migrated
                  </span>
                  <button
                    type="button"
                    onClick={() => setMigrationWarnings([])}
                    className="p-0.5 rounded hover:bg-slate-800 text-slate-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {migrationWarnings.map((w, idx) => (
                  <div key={idx} className="text-[11px] opacity-90">
                    {w}
                  </div>
                ))}
              </div>
            )}

            {/* Dismissible Tutorial & Keyboard Shortcuts Overlay */}
            {showGuide && (
              <div className="absolute bottom-8 right-8 z-30 max-w-md rounded-xl border border-cyan-500/40 bg-slate-950/92 backdrop-blur-md p-3 text-xs text-slate-100 shadow-xl space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#00D9FF]">
                    Trainer Lab Quick Guide &amp; Shortcuts
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowGuide(false);
                      try {
                        localStorage.setItem('logiclab_bb_guide_dismissed', '1');
                      } catch {
                        // ignore
                      }
                    }}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                <ol className="space-y-0.5 text-slate-300 list-decimal list-inside">
                  <li>Place an IC (like 74LS08) across the center breadboard rows</li>
                  <li>Wire +5V binding post to Pin 14 and GND post to Pin 7</li>
                  <li>Wire switches S0, S1 to Pin 1, 2 and Pin 3 to LED L0</li>
                  <li>Turn POWER ON and flip S0–S1 UP/DOWN to test the truth table</li>
                </ol>
                <div className="pt-1.5 border-t border-slate-800 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-300">
                  <div><span className="text-cyan-400">F</span> Full Screen</div>
                  <div><span className="text-cyan-400">Esc</span> Exit / Cancel</div>
                  <div><span className="text-cyan-400">V/W/M/H</span> Tools</div>
                  <div><span className="text-cyan-400">Del</span> Delete Selected</div>
                  <div><span className="text-cyan-400">Space+Drag</span> Pan</div>
                  <div><span className="text-cyan-400">Ctrl+Z/Y</span> Undo / Redo</div>
                </div>
              </div>
            )}

            {/* UNIFIED TRANSFORMED TRAINER + BREADBOARD SVG SCENE */}
            <div
              style={{
                width: activeSceneW,
                height: activeSceneH,
                transformOrigin: '0 0',
                transform: `translate(${view.pan.x}px, ${view.pan.y}px) scale(${view.zoom})`,
              }}
            >
              <svg
                ref={svgRef}
                viewBox={`0 0 ${activeSceneW} ${activeSceneH}`}
                width={activeSceneW}
                height={activeSceneH}
                onPointerMove={(e) => {
                  if (panDragRef.current || scrollDragRef.current || knobDragRef.current || pointersRef.current.size > 1) return;
                  const pt = clientToSceneCoords(e.clientX, e.clientY);
                  if (!pt) return;
                  setCursorBoardPos(pt);
                  const closest = findClosestEndpoint(pt.x, pt.y, snapRadiusScene, kit);
                  if (closest !== hoverHole) setHoverHole(closest);
                }}
                onPointerLeave={() => {
                  setHoverHole(null);
                  setCursorBoardPos(null);
                  setHoverPinTooltip(null);
                }}
                onClick={(e) => {
                  if (wasPanningRef.current || spacePressed || tool === 'hand') return;
                  if ((tool === 'wire' || pendingPlacement) && hoverHole) {
                    const target = e.target as SVGElement;
                    if (target.tagName === 'svg' || target.dataset.boardBody === '1') {
                      handleHoleClick(hoverHole);
                    }
                  }
                }}
                className="select-none drop-shadow-xl"
              >
                <defs>
                  <filter id="led-soft-glow" x="-80%" y="-80%" width="260%" height="260%">
                    <feGaussianBlur
                      stdDeviation={Math.max(2.5, Math.min(8, 4.5 / Math.max(MIN_ZOOM, view.zoom)))}
                      result="blur"
                    />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  <linearGradient id="trainer-frame-grad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#1D4ED8" />
                    <stop offset="50%" stopColor="#1E40AF" />
                    <stop offset="100%" stopColor="#1E3A8A" />
                  </linearGradient>
                </defs>

                {/* RECTANGULAR BLUE-FRAMED UNIVERSITY DIGITAL LOGIC TRAINER CHASSIS */}
                <rect
                  data-board-body="1"
                  x="2"
                  y="2"
                  width={SCENE_W - 4}
                  height={SCENE_H - 4}
                  rx="18"
                  fill="url(#trainer-frame-grad)"
                  stroke="#60A5FA"
                  strokeWidth="3"
                />
                <rect
                  data-board-body="1"
                  x="16"
                  y="16"
                  width={SCENE_W - 32}
                  height={SCENE_H - 32}
                  rx="12"
                  fill="#0B1324"
                  stroke="#3B82F6"
                  strokeWidth="1.5"
                />

                {/* Corner Brushed Brass/Steel Screws */}
                {[
                  [28, 28],
                  [SCENE_W - 28, 28],
                  [28, SCENE_H - 28],
                  [SCENE_W - 28, SCENE_H - 28],
                ].map(([sx, sy], idx) => (
                  <g key={idx}>
                    <circle cx={sx} cy={sy} r="6.5" fill="#475569" stroke="#94A3B8" strokeWidth="1.2" />
                    <line x1={sx - 3.5} y1={sy - 3.5} x2={sx + 3.5} y2={sy + 3.5} stroke="#0F172A" strokeWidth="1.6" />
                  </g>
                ))}

                {/* ===================================================== */}
                {/* TOP-LEFT: POWER SECTION                               */}
                {/* ===================================================== */}
                <g>
                  <rect
                    x="32"
                    y="30"
                    width="444"
                    height="172"
                    rx="10"
                    fill="#111C33"
                    stroke="#3B82F6"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                  <text
                    x="48"
                    y="50"
                    fill="#93C5FD"
                    fontSize={labelFontSize * 0.95}
                    fontWeight="800"
                    fontFamily="monospace"
                    letterSpacing="1"
                  >
                    DC POWER SUPPLY (+5V)
                  </text>

                  {/* POWER ON/OFF Rocker Switch with Lit Lamp */}
                  <g
                    onPointerDown={(e) => {
                      if (e.button !== 0 || spacePressed || tool === 'hand') return;
                      e.stopPropagation();
                      switchDownPosRef.current = { x: e.clientX, y: e.clientY };
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (wasPanningRef.current || spacePressed || tool === 'hand') return;
                      if (switchDownPosRef.current) {
                        const d = Math.hypot(
                          e.clientX - switchDownPosRef.current.x,
                          e.clientY - switchDownPosRef.current.y
                        );
                        switchDownPosRef.current = null;
                        if (d >= 6) return;
                      }
                      setPowerOn((p) => !p);
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x="48"
                      y="68"
                      width="88"
                      height="96"
                      rx="8"
                      fill="#1E293B"
                      stroke={powerOn ? '#00E5A0' : '#475569'}
                      strokeWidth="2"
                    />
                    <rect
                      x="58"
                      y={powerOn ? 76 : 114}
                      width="68"
                      height="42"
                      rx="5"
                      fill={powerOn ? '#DC2626' : '#334155'}
                      stroke="#94A3B8"
                      strokeWidth="1.2"
                      style={{ transition: 'all 120ms ease-out' }}
                    />
                    {/* Lit Rocker Lamp */}
                    <circle
                      cx="92"
                      cy={powerOn ? 92 : 134}
                      r="6"
                      fill={powerOn ? '#FCA5A5' : '#475569'}
                    />
                    <text
                      x="92"
                      y={powerOn ? 110 : 148}
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="11"
                      fontWeight="800"
                      fontFamily="monospace"
                    >
                      {powerOn ? 'ON' : 'OFF'}
                    </text>
                    <text
                      x="92"
                      y="180"
                      textAnchor="middle"
                      fill="#CBD5E1"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      POWER
                    </text>
                  </g>

                  {/* Voltage Digital Readout (5.0V ON / 0.0V OFF) */}
                  <rect
                    x="152"
                    y="72"
                    width="108"
                    height="56"
                    rx="7"
                    fill="#020617"
                    stroke="#334155"
                    strokeWidth="2"
                  />
                  <text
                    x="206"
                    y="108"
                    textAnchor="middle"
                    fill={powerOn ? '#00E5A0' : '#FF5277'}
                    fontSize="24"
                    fontWeight="800"
                    fontFamily="monospace"
                  >
                    {simResult.trainerOutputs.voltageText}
                  </text>
                  <text
                    x="206"
                    y="148"
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    REGULATED DC
                  </text>

                  {/* Large Red +5V Binding Post & Black GND Binding Post */}
                  <text x="306" y="72" textAnchor="middle" fill="#FCA5A5" fontSize="12" fontWeight="800" fontFamily="monospace">
                    +5V
                  </text>
                  <circle cx="306" cy="100" r="19" fill="#991B1B" stroke="#EF4444" strokeWidth="3" />
                  <PanelTerminalSocket
                    id="P:VCC_POST"
                    x={306}
                    y={100}
                    ringColor="#FCA5A5"
                    radius={11}
                    state={simResult.holeStates['P:VCC_POST'] ?? 'Z'}
                    isHovered={hoverHole === 'P:VCC_POST'}
                    sameNet={hoverNetHoles.has('P:VCC_POST')}
                    isStart={wireStartHole === 'P:VCC_POST'}
                    onSelect={handleHoleClick}
                    onHoverChange={setHoverHole}
                  />

                  <text x="382" y="72" textAnchor="middle" fill="#CBD5E1" fontSize="12" fontWeight="800" fontFamily="monospace">
                    GND
                  </text>
                  <circle cx="382" cy="100" r="19" fill="#0F172A" stroke="#64748B" strokeWidth="3" />
                  <PanelTerminalSocket
                    id="P:GND_POST"
                    x={382}
                    y={100}
                    ringColor="#94A3B8"
                    radius={11}
                    state={simResult.holeStates['P:GND_POST'] ?? 'Z'}
                    isHovered={hoverHole === 'P:GND_POST'}
                    sameNet={hoverNetHoles.has('P:GND_POST')}
                    isStart={wireStartHole === 'P:GND_POST'}
                    onSelect={handleHoleClick}
                    onHoverChange={setHoverHole}
                  />

                  {/* Convenience HIGH (+5V) & LOW (GND) Sockets */}
                  <PanelTerminalSocket
                    id="P:HIGH_SOCK"
                    x={306}
                    y={164}
                    ringColor="#EF4444"
                    radius={10}
                    state={simResult.holeStates['P:HIGH_SOCK'] ?? 'Z'}
                    isHovered={hoverHole === 'P:HIGH_SOCK'}
                    sameNet={hoverNetHoles.has('P:HIGH_SOCK')}
                    isStart={wireStartHole === 'P:HIGH_SOCK'}
                    onSelect={handleHoleClick}
                    onHoverChange={setHoverHole}
                  />
                  <text x="306" y="190" textAnchor="middle" fill="#FCA5A5" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                    HIGH (+5V)
                  </text>

                  <PanelTerminalSocket
                    id="P:LOW_SOCK"
                    x={382}
                    y={164}
                    ringColor="#64748B"
                    radius={10}
                    state={simResult.holeStates['P:LOW_SOCK'] ?? 'Z'}
                    isHovered={hoverHole === 'P:LOW_SOCK'}
                    sameNet={hoverNetHoles.has('P:LOW_SOCK')}
                    isStart={wireStartHole === 'P:LOW_SOCK'}
                    onSelect={handleHoleClick}
                    onHoverChange={setHoverHole}
                  />
                  <text x="382" y="190" textAnchor="middle" fill="#CBD5E1" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                    LOW (GND)
                  </text>
                </g>

                {/* ===================================================== */}
                {/* TOP-MIDDLE: CLOCK & DEBOUNCED PULSERS (A & B)         */}
                {/* ===================================================== */}
                <g>
                  <rect
                    x="490"
                    y="30"
                    width="902"
                    height="172"
                    rx="10"
                    fill="#111C33"
                    stroke="#3B82F6"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                  <text
                    x="506"
                    y="50"
                    fill="#93C5FD"
                    fontSize={labelFontSize * 0.95}
                    fontWeight="800"
                    fontFamily="monospace"
                    letterSpacing="1"
                  >
                    CLOCK GENERATOR (1Hz–1kHz) &amp; DEBOUNCED PULSERS
                  </text>

                  <ClockModeSelector
                    clockMode={clockMode}
                    spacePressed={spacePressed}
                    toolIsHand={tool === 'hand'}
                    onSelectMode={(nextMode) =>
                      commitState(components, wires, {
                        ...trainerState,
                        clockMode: nextMode,
                      })
                    }
                  />

                  {/* Rotary Frequency Knob (Click & Drag + Arrow Keys — RUN mode only) */}
                  <g
                    tabIndex={isClockRunMode ? 0 : -1}
                    data-freq-knob="1"
                    role="slider"
                    aria-disabled={!isClockRunMode}
                    aria-label="Clock Frequency Knob (1Hz to 1kHz)"
                    aria-valuemin={1}
                    aria-valuemax={1000}
                    aria-valuenow={trainerState.clockHz}
                    opacity={isClockRunMode ? 1 : 0.35}
                    onPointerDown={(e) => {
                      if (!isClockRunMode || e.button !== 0 || spacePressed || tool === 'hand') return;
                      e.stopPropagation();
                      knobDragRef.current = {
                        startY: e.clientY,
                        startX: e.clientX,
                        startNorm: hzToNorm(trainerState.clockHz),
                      };
                    }}
                    onKeyDown={(e) => {
                      if (!isClockRunMode) return;
                      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
                        e.preventDefault();
                        e.stopPropagation();
                        setTrainerState((prev) => ({
                          ...prev,
                          clockHz: normToHz(hzToNorm(prev.clockHz) + 0.05),
                        }));
                      } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
                        e.preventDefault();
                        e.stopPropagation();
                        setTrainerState((prev) => ({
                          ...prev,
                          clockHz: normToHz(hzToNorm(prev.clockHz) - 0.05),
                        }));
                      }
                    }}
                    className={
                      isClockRunMode
                        ? 'cursor-ns-resize focus:outline-none'
                        : 'cursor-not-allowed focus:outline-none'
                    }
                  >
                    <circle cx="566" cy="112" r="36" fill="#0F172A" stroke="#3B82F6" strokeWidth="2" />
                    <circle cx="566" cy="112" r="27" fill="#1E293B" stroke="#64748B" strokeWidth="2" />
                    <g transform={`rotate(${knobAngleDeg} 566 112)`}>
                      <line
                        x1="566"
                        y1="112"
                        x2="566"
                        y2="88"
                        stroke="#00D9FF"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                    </g>
                    <text
                      x="566"
                      y="170"
                      textAnchor="middle"
                      fill="#00D9FF"
                      fontSize="12"
                      fontWeight="800"
                      fontFamily="monospace"
                    >
                      {formatFreqLabel(trainerState.clockHz)}
                    </text>
                    <text
                      x="566"
                      y="186"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      FREQ KNOB
                    </text>
                  </g>

                  {/* RUN / STOP Toggle (RUN mode only) */}
                  <g
                    opacity={isClockRunMode ? 1 : 0.35}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isClockRunMode || wasPanningRef.current || spacePressed || tool === 'hand') return;
                      setTrainerState((prev) => ({
                        ...prev,
                        clockRunning: !prev.clockRunning,
                      }));
                    }}
                    className={isClockRunMode ? 'cursor-pointer' : 'cursor-not-allowed'}
                  >
                    <rect
                      x="634"
                      y="68"
                      width="102"
                      height="44"
                      rx="7"
                      fill={isClockRunMode && trainerState.clockRunning ? '#065F46' : '#1E293B'}
                      stroke={isClockRunMode && trainerState.clockRunning ? '#00E5A0' : '#475569'}
                      strokeWidth="2"
                    />
                    <text
                      x="685"
                      y="95"
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="12"
                      fontWeight="800"
                      fontFamily="monospace"
                    >
                      {trainerState.clockRunning ? 'CLK: RUN' : 'CLK: STOP'}
                    </text>
                  </g>

                  {/* SINGLE-STEP Clock Button (RUN mode only) */}
                  <g
                    opacity={isClockRunMode ? 1 : 0.35}
                    onPointerDown={(e) => {
                      if (!isClockRunMode || e.button !== 0 || spacePressed || tool === 'hand') return;
                      e.stopPropagation();
                      setTrainerState((prev) => ({
                        ...prev,
                        clockRunning: false,
                        clockState: prev.clockState === '1' ? '0' : '1',
                      }));
                    }}
                    className={isClockRunMode ? 'cursor-pointer' : 'cursor-not-allowed'}
                  >
                    <rect
                      x="634"
                      y="124"
                      width="102"
                      height="44"
                      rx="7"
                      fill="#1E293B"
                      stroke="#38BDF8"
                      strokeWidth="2"
                    />
                    <text
                      x="685"
                      y="151"
                      textAnchor="middle"
                      fill="#E0F2FE"
                      fontSize="11.5"
                      fontWeight="800"
                      fontFamily="monospace"
                    >
                      STEP
                    </text>
                  </g>

                  {/* Clock Output Terminal + Status LED */}
                  <circle
                    cx="804"
                    cy="84"
                    r="8"
                    fill={
                      powerOn &&
                      (clockMode === 'HIGH' ||
                        (clockMode === 'RUN' && trainerState.clockState === '1'))
                        ? '#00D9FF'
                        : '#1E293B'
                    }
                    stroke="#64748B"
                    strokeWidth="1.5"
                  />
                  <PanelTerminalSocket
                    id="P:CLK_OUT"
                    x={804}
                    y={122}
                    ringColor="#3B82F6"
                    radius={11}
                    state={simResult.holeStates['P:CLK_OUT'] ?? 'Z'}
                    isHovered={hoverHole === 'P:CLK_OUT'}
                    sameNet={hoverNetHoles.has('P:CLK_OUT')}
                    isStart={wireStartHole === 'P:CLK_OUT'}
                    onSelect={handleHoleClick}
                    onHoverChange={setHoverHole}
                  />
                  <text
                    x="804"
                    y="154"
                    textAnchor="middle"
                    fill="#CBD5E1"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    CLK OUT
                  </text>

                  {/* PULSE A & PULSE B Debounced Momentary Buttons with Q and Q-bar */}
                  {[
                    {
                      id: 'A' as const,
                      x: 874,
                      qTerm: 'P:PULSE_A_Q' as PanelTerminalId,
                      qbTerm: 'P:PULSE_A_QB' as PanelTerminalId,
                      active: trainerState.pulseA === '1',
                    },
                    {
                      id: 'B' as const,
                      x: 1146,
                      qTerm: 'P:PULSE_B_Q' as PanelTerminalId,
                      qbTerm: 'P:PULSE_B_QB' as PanelTerminalId,
                      active: trainerState.pulseB === '1',
                    },
                  ].map((p) => (
                    <g key={p.id}>
                      <rect
                        x={p.x}
                        y="64"
                        width="244"
                        height="122"
                        rx="8"
                        fill="#0F172A"
                        stroke="#334155"
                        strokeWidth="1.5"
                      />
                      <g
                        onPointerDown={(e) => {
                          if (e.button !== 0 || spacePressed || tool === 'hand') return;
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          setTrainerState((prev) =>
                            p.id === 'A'
                              ? { ...prev, pulseA: '1' }
                              : { ...prev, pulseB: '1' }
                          );
                        }}
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          setTrainerState((prev) =>
                            p.id === 'A'
                              ? { ...prev, pulseA: '0' }
                              : { ...prev, pulseB: '0' }
                          );
                        }}
                        onPointerCancel={() => {
                          setTrainerState((prev) =>
                            p.id === 'A'
                              ? { ...prev, pulseA: '0' }
                              : { ...prev, pulseB: '0' }
                          );
                        }}
                        className="cursor-pointer"
                      >
                        <rect
                          x={p.x + 16}
                          y="82"
                          width="96"
                          height="78"
                          rx="10"
                          fill={p.active ? '#0284C7' : '#1E293B'}
                          stroke={p.active ? '#38BDF8' : '#64748B'}
                          strokeWidth="2.2"
                        />
                        <circle
                          cx={p.x + 64}
                          cy="112"
                          r="18"
                          fill={p.active ? '#38BDF8' : '#334155'}
                          stroke="#94A3B8"
                          strokeWidth="2"
                        />
                        <text
                          x={p.x + 64}
                          y="148"
                          textAnchor="middle"
                          fill="#F8FAFC"
                          fontSize="11.5"
                          fontWeight="800"
                          fontFamily="monospace"
                        >
                          PULSE {p.id}
                        </text>
                      </g>

                      <text
                        x={p.x + 148}
                        y="96"
                        textAnchor="end"
                        fill="#00E5A0"
                        fontSize="12"
                        fontWeight="800"
                        fontFamily="monospace"
                      >
                        Q
                      </text>
                      <PanelTerminalSocket
                        id={p.qTerm}
                        x={p.x + 180}
                        y={92}
                        ringColor="#00E5A0"
                        radius={10}
                        state={simResult.holeStates[p.qTerm] ?? 'Z'}
                        isHovered={hoverHole === p.qTerm}
                        sameNet={hoverNetHoles.has(p.qTerm)}
                        isStart={wireStartHole === p.qTerm}
                        onSelect={handleHoleClick}
                        onHoverChange={setHoverHole}
                      />

                      <text
                        x={p.x + 148}
                        y="154"
                        textAnchor="end"
                        fill="#CBD5E1"
                        fontSize="12"
                        fontWeight="800"
                        fontFamily="monospace"
                      >
                        Q&apos;
                      </text>
                      <PanelTerminalSocket
                        id={p.qbTerm}
                        x={p.x + 180}
                        y={150}
                        ringColor="#7C5CFF"
                        radius={10}
                        state={simResult.holeStates[p.qbTerm] ?? 'Z'}
                        isHovered={hoverHole === p.qbTerm}
                        sameNet={hoverNetHoles.has(p.qbTerm)}
                        isStart={wireStartHole === p.qbTerm}
                        onSelect={handleHoleClick}
                        onHoverChange={setHoverHole}
                      />
                    </g>
                  ))}
                </g>

                {/* ===================================================== */}
                {/* CENTER: 830-POINT SOLDERLESS BREADBOARD (ICs & WIRES) */}
                {/* ===================================================== */}
                <g>
                  <rect
                    data-board-body="1"
                    x={BB_OFFSET_X + 4}
                    y={BB_OFFSET_Y + 4}
                    width={BOARD_W - 8}
                    height={BOARD_H - 8}
                    rx="12"
                    fill="#F4F1EA"
                    stroke="#CBD5E1"
                    strokeWidth="2.5"
                  />
                  <rect
                    data-board-body="1"
                    x={BB_OFFSET_X + 12}
                    y={BB_OFFSET_Y + 12}
                    width={BOARD_W - 24}
                    height={BOARD_H - 24}
                    rx="8"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="1"
                  />

                  {/* Top Power Rail Stripes */}
                  <line
                    x1={BB_OFFSET_X + LEFT_PAD - 10}
                    y1={BB_OFFSET_Y + TOP_RAIL_Y1 - 12}
                    x2={BB_OFFSET_X + BOARD_W - LEFT_PAD + 10}
                    y2={BB_OFFSET_Y + TOP_RAIL_Y1 - 12}
                    stroke="#EF4444"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <line
                    x1={BB_OFFSET_X + LEFT_PAD - 10}
                    y1={BB_OFFSET_Y + TOP_RAIL_Y2 + 12}
                    x2={BB_OFFSET_X + BOARD_W - LEFT_PAD + 10}
                    y2={BB_OFFSET_Y + TOP_RAIL_Y2 + 12}
                    stroke="#2563EB"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <text x={BB_OFFSET_X + 26} y={BB_OFFSET_Y + TOP_RAIL_Y1 + 5} fill="#DC2626" fontSize={labelFontSize} fontWeight="800" fontFamily="monospace">+</text>
                  <text x={BB_OFFSET_X + 26} y={BB_OFFSET_Y + TOP_RAIL_Y2 + 5} fill="#2563EB" fontSize={labelFontSize} fontWeight="800" fontFamily="monospace">−</text>

                  {/* Bottom Power Rail Stripes */}
                  <line
                    x1={BB_OFFSET_X + LEFT_PAD - 10}
                    y1={BB_OFFSET_Y + BOT_RAIL_Y1 - 12}
                    x2={BB_OFFSET_X + BOARD_W - LEFT_PAD + 10}
                    y2={BB_OFFSET_Y + BOT_RAIL_Y1 - 12}
                    stroke="#EF4444"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <line
                    x1={BB_OFFSET_X + LEFT_PAD - 10}
                    y1={BB_OFFSET_Y + BOT_RAIL_Y2 + 12}
                    x2={BB_OFFSET_X + BOARD_W - LEFT_PAD + 10}
                    y2={BB_OFFSET_Y + BOT_RAIL_Y2 + 12}
                    stroke="#2563EB"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <text x={BB_OFFSET_X + 26} y={BB_OFFSET_Y + BOT_RAIL_Y1 + 5} fill="#DC2626" fontSize={labelFontSize} fontWeight="800" fontFamily="monospace">+</text>
                  <text x={BB_OFFSET_X + 26} y={BB_OFFSET_Y + BOT_RAIL_Y2 + 5} fill="#2563EB" fontSize={labelFontSize} fontWeight="800" fontFamily="monospace">−</text>

                  {/* Center DIP Isolation Trench */}
                  <rect
                    data-board-body="1"
                    x={BB_OFFSET_X + 22}
                    y={BB_OFFSET_Y + 174}
                    width={BOARD_W - 44}
                    height="20"
                    rx="4"
                    fill="#D6D3CD"
                    stroke="#CBD5E1"
                  />

                  {/* Column Labels */}
                  {(isLowDetail ? CORE_MAJOR_COLS : CORE_ALL_COLS).map((col) => {
                    const x = BB_OFFSET_X + LEFT_PAD + (col - 1) * COL_PITCH;
                    return (
                      <g key={col}>
                        <text x={x} y={BB_OFFSET_Y + 70} textAnchor="middle" fill="#334155" fontSize={labelFontSize * 0.85} fontWeight="700" fontFamily="monospace">{col}</text>
                        <text x={x} y={BB_OFFSET_Y + 301} textAnchor="middle" fill="#334155" fontSize={labelFontSize * 0.85} fontWeight="700" fontFamily="monospace">{col}</text>
                      </g>
                    );
                  })}

                  {/* Row Letters A-E & F-J */}
                  {!isLowDetail && [...TOP_ROWS, ...BOT_ROWS].map((row) => (
                    <g key={row}>
                      <text x={BB_OFFSET_X + 34} y={BB_OFFSET_Y + TOP_ROW_Y[row] + 4.5} textAnchor="middle" fill="#334155" fontSize={labelFontSize * 0.9} fontWeight="800" fontFamily="monospace">{row}</text>
                      <text x={BB_OFFSET_X + BOARD_W - 26} y={BB_OFFSET_Y + TOP_ROW_Y[row] + 4.5} textAnchor="middle" fill="#334155" fontSize={labelFontSize * 0.9} fontWeight="800" fontFamily="monospace">{row}</text>
                    </g>
                  ))}

                  {/* 830 Breadboard Holes */}
                  <BreadboardHolesLayer
                    holeStates={simResult.holeStates}
                    hoverHole={hoverHole}
                    hoverNetHoles={hoverNetHoles}
                    wireStartHole={wireStartHole}
                    onHoleSelect={handleHoleClick}
                  />

                  {/* IC Placement Ghost Preview */}
                  {pendingPlacement && placementPreview && (placementPreview.boardId ?? 'core') === 'core' && (() => {
                    const ic = getICById(pendingPlacement.icId);
                    const half = ic ? ic.pinCount / 2 : 7;
                    const x0 = BB_OFFSET_X + LEFT_PAD + (placementPreview.snappedCol - 1) * COL_PITCH - 9;
                    const y0 = BB_OFFSET_Y + TOP_ROW_Y.E - 4;
                    const w = (half - 1) * COL_PITCH + 18;
                    const h = TOP_ROW_Y.F - TOP_ROW_Y.E + 8;
                    return (
                      <g className="pointer-events-none">
                        <rect
                          x={x0}
                          y={y0}
                          width={w}
                          height={h}
                          rx="4"
                          fill={placementPreview.valid ? 'rgba(0, 217, 255, 0.25)' : 'rgba(255, 82, 119, 0.28)'}
                          stroke={placementPreview.valid ? '#00D9FF' : '#FF5277'}
                          strokeWidth="2.5"
                          strokeDasharray="5 3"
                        />
                      </g>
                    );
                  })()}

                  {/* Breadboard DIP ICs */}
                  {components.map((comp) => {
                    if (comp.kind !== 'IC' || (comp.boardId ?? 'core') !== 'core') return null;
                    const ic = getICById(comp.icId);
                    const isSelected = selectedCompId === comp.id;
                    const placements = getComponentPinPlacements(comp);
                    const half = ic ? ic.pinCount / 2 : 7;
                    const xStart = BB_OFFSET_X + LEFT_PAD + (comp.col - 1) * COL_PITCH;
                    const xEnd = xStart + (half - 1) * COL_PITCH;
                    const yTop = BB_OFFSET_Y + TOP_ROW_Y.E;
                    const yBot = BB_OFFSET_Y + TOP_ROW_Y.F;
                    const pwr = simResult.poweredICs[comp.id];
                    const powered = powerOn && pwr?.hasVcc && pwr?.hasGnd;

                    return (
                      <g
                        key={comp.id}
                        onPointerDown={(e) => {
                          if (tool !== 'move' || e.button !== 0 || spacePressed) return;
                          e.stopPropagation();
                          setSelectedCompId(comp.id);
                          setSelectedWireId(null);
                          compDragRef.current = {
                            compId: comp.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            moved: false,
                            origCol: comp.col,
                            origRow: comp.row,
                            origBoardId: comp.boardId ?? 'core',
                          };
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (wasPanningRef.current || spacePressed || tool === 'hand') return;
                          setSelectedCompId(comp.id);
                          setSelectedWireId(null);
                        }}
                        className={tool === 'move' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}
                      >
                        {placements.map((pl) => {
                          const { x, y } = getHoleCoords(pl.holeId);
                          const st = simResult.pinStates[`${comp.id}:${pl.pinNumber}`] ?? 'Z';
                          const pinHovered = hoverHole === pl.holeId;
                          const pinSameNet = hoverNetHoles.has(pl.holeId);
                          const pinStart = wireStartHole === pl.holeId;
                          return (
                            <g
                              key={pl.pinNumber}
                              onPointerEnter={() => {
                                setHoverHole(pl.holeId);
                                setHoverPinTooltip(`${comp.label} Pin ${pl.pinNumber} (${pl.pinName})`);
                              }}
                              onPointerLeave={() => setHoverPinTooltip(null)}
                              onClick={(e) => {
                                if (tool === 'wire') {
                                  e.stopPropagation();
                                  handleHoleClick(pl.holeId);
                                }
                              }}
                              className={tool === 'wire' ? 'cursor-crosshair' : ''}
                            >
                              <rect x={x - 9} y={y - 9} width="18" height="18" fill="transparent" />
                              <rect
                                x={x - 3.5}
                                y={pl.pinNumber <= half ? y - 10 : y - 1}
                                width="7"
                                height="11"
                                rx="1"
                                fill={
                                  pinHovered || pinStart
                                    ? '#F59E0B'
                                    : pinSameNet
                                      ? '#FDE68A'
                                      : st === '1'
                                        ? '#00E5A0'
                                        : st === 'X'
                                          ? '#FF5277'
                                          : '#CBD5E1'
                                }
                                stroke="#0F172A"
                                strokeWidth="0.7"
                              />
                            </g>
                          );
                        })}

                        <rect
                          x={xStart - 9}
                          y={yTop + 4}
                          width={xEnd - xStart + 18}
                          height={yBot - yTop - 8}
                          rx="4"
                          fill="#111827"
                          stroke={isSelected ? '#00D9FF' : powered ? '#334155' : '#FF5277'}
                          strokeWidth={isSelected ? '2.8' : '1.6'}
                        />
                        <path
                          d={`M ${xStart - 9} ${(yTop + yBot) / 2 - 5} A 5 5 0 0 1 ${xStart - 9} ${(yTop + yBot) / 2 + 5}`}
                          fill="#334155"
                        />
                        <circle cx={xStart - 2} cy={yBot - 9} r="2.2" fill="#94A3B8" />
                        <text
                          x={(xStart + xEnd) / 2}
                          y={(yTop + yBot) / 2 + 4}
                          textAnchor="middle"
                          fill="#F8FAFC"
                          fontSize={labelFontSize * 0.9}
                          fontWeight="800"
                          fontFamily="monospace"
                        >
                          {ic?.number ?? comp.icId}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* ===================================================== */}
                {/* RIGHT: OUTPUT INDICATORS (16 LEDs L0..L15 + 7-SEG)    */}
                {/* ===================================================== */}
                <g>
                  <rect
                    x="1410"
                    y="30"
                    width="422"
                    height="760"
                    rx="10"
                    fill="#111C33"
                    stroke="#3B82F6"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                  <text
                    x="1428"
                    y="50"
                    fill="#93C5FD"
                    fontSize={labelFontSize * 0.95}
                    fontWeight="800"
                    fontFamily="monospace"
                    letterSpacing="1"
                  >
                    OUTPUT INDICATORS (L0–L15)
                  </text>

                  {/* 16 LEDs L0..L15 with Built-in Current-Limiting Resistor */}
                  {simResult.trainerOutputs.leds.map((led) => {
                    const sock = PANEL_TERMINAL_COORDS[led.terminalId];
                    const ledY = sock.y - 34;
                    return (
                      <g key={led.terminalId}>
                        <text
                          x={sock.x}
                          y={ledY - 22}
                          textAnchor="middle"
                          fill="#CBD5E1"
                          fontSize="11.5"
                          fontWeight="800"
                          fontFamily="monospace"
                        >
                          L{led.index}
                        </text>
                        <circle
                          cx={sock.x}
                          cy={ledY}
                          r="15"
                          fill={led.lit ? '#00E5A0' : '#1E293B'}
                          stroke={led.lit ? '#A7F3D0' : '#475569'}
                          strokeWidth="2"
                        />
                        {led.unknown && (
                          <text
                            x={sock.x}
                            y={ledY + 4}
                            textAnchor="middle"
                            fill="#94A3B8"
                            fontSize="12"
                            fontWeight="800"
                            fontFamily="monospace"
                          >
                            ?
                          </text>
                        )}
                        <PanelTerminalSocket
                          id={led.terminalId}
                          x={sock.x}
                          y={sock.y}
                          ringColor="#00E5A0"
                          radius={10}
                          state={led.state}
                          isHovered={hoverHole === led.terminalId}
                          sameNet={hoverNetHoles.has(led.terminalId)}
                          isStart={wireStartHole === led.terminalId}
                          onSelect={handleHoleClick}
                          onHoverChange={setHoverHole}
                        />
                      </g>
                    );
                  })}

                  {/* BCD 7-Segment Display + Inputs A, B, C, D, DP */}
                  <rect
                    x="1430"
                    y="518"
                    width="382"
                    height="256"
                    rx="10"
                    fill="#090F1D"
                    stroke="#334155"
                    strokeWidth="1.8"
                  />
                  <text
                    x="1621"
                    y="538"
                    textAnchor="middle"
                    fill="#93C5FD"
                    fontSize="11.5"
                    fontWeight="800"
                    fontFamily="monospace"
                  >
                    BCD 7-SEGMENT DISPLAY
                  </text>

                  {/* 7-Segment Module Housing */}
                  <g transform="translate(1576, 550)">
                    <rect x="0" y="0" width="90" height="128" rx="8" fill="#020617" stroke="#334155" strokeWidth="2" />
                    {(['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const).map((seg) => (
                      <path
                        key={seg}
                        d={SEG_GEOM[seg]}
                        fill={
                          simResult.trainerOutputs.sevenSeg.segments[seg]
                            ? '#00E5A0'
                            : '#1E293B'
                        }
                      />
                    ))}
                    <circle
                      cx="79"
                      cy="112"
                      r="5.5"
                      fill={simResult.trainerOutputs.sevenSeg.dp ? '#00E5A0' : '#1E293B'}
                    />
                  </g>
                  <text
                    x="1621"
                    y="696"
                    textAnchor="middle"
                    fill={simResult.trainerOutputs.sevenSeg.blank ? '#64748B' : '#00E5A0'}
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {simResult.trainerOutputs.sevenSeg.blank
                      ? 'BLANK'
                      : `BCD: ${simResult.trainerOutputs.sevenSeg.value}`}
                  </text>

                  {[
                    { id: 'P:SEG_A' as PanelTerminalId, label: 'A(1)' },
                    { id: 'P:SEG_B' as PanelTerminalId, label: 'B(2)' },
                    { id: 'P:SEG_C' as PanelTerminalId, label: 'C(4)' },
                    { id: 'P:SEG_D' as PanelTerminalId, label: 'D(8)' },
                    { id: 'P:SEG_DP' as PanelTerminalId, label: 'DP' },
                  ].map((pin) => {
                    const pt = PANEL_TERMINAL_COORDS[pin.id];
                    return (
                      <g key={pin.id}>
                        <text
                          x={pt.x}
                          y={pt.y - 18}
                          textAnchor="middle"
                          fill="#CBD5E1"
                          fontSize="10.5"
                          fontWeight="800"
                          fontFamily="monospace"
                        >
                          {pin.label}
                        </text>
                        <PanelTerminalSocket
                          id={pin.id}
                          x={pt.x}
                          y={pt.y}
                          ringColor="#00D9FF"
                          radius={10}
                          state={simResult.holeStates[pin.id] ?? 'Z'}
                          isHovered={hoverHole === pin.id}
                          sameNet={hoverNetHoles.has(pin.id)}
                          isStart={wireStartHole === pin.id}
                          onSelect={handleHoleClick}
                          onHoverChange={setHoverHole}
                        />
                      </g>
                    );
                  })}
                </g>

                {/* ===================================================== */}
                {/* BOTTOM: 16 LOGIC INPUT SWITCHES (S0..S15)             */}
                {/* ===================================================== */}
                <g>
                  <rect
                    x="32"
                    y="608"
                    width="1360"
                    height="182"
                    rx="10"
                    fill="#111C33"
                    stroke="#3B82F6"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                  <text
                    x="48"
                    y="628"
                    fill="#93C5FD"
                    fontSize={labelFontSize * 0.95}
                    fontWeight="800"
                    fontFamily="monospace"
                    letterSpacing="1"
                  >
                    LOGIC INPUT SWITCHES S0–S15 (UP = +5V / 1 · DOWN = 0V / 0)
                  </text>

                  {trainerState.switches.map((swVal, idx) => {
                    const termId = `P:SW_${idx}` as PanelTerminalId;
                    const pt = PANEL_TERMINAL_COORDS[termId];
                    const engineState = simResult.holeStates[termId] ?? 'Z';
                    const isUp = swVal === '1';

                    return (
                      <g key={termId}>
                        <PanelTerminalSocket
                          id={termId}
                          x={pt.x}
                          y={pt.y}
                          ringColor="#00D9FF"
                          radius={10}
                          state={engineState}
                          isHovered={hoverHole === termId}
                          sameNet={hoverNetHoles.has(termId)}
                          isStart={wireStartHole === termId}
                          onSelect={handleHoleClick}
                          onHoverChange={setHoverHole}
                        />

                        {/* Large Toggle Switch Body (>= 40px effective hit area at Fit zoom) */}
                        <g
                          onPointerDown={(e) => {
                            if (e.button !== 0 || spacePressed || tool === 'hand') return;
                            e.stopPropagation();
                            switchDownPosRef.current = { x: e.clientX, y: e.clientY };
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (wasPanningRef.current || spacePressed || tool === 'hand') return;
                            if (switchDownPosRef.current) {
                              const d = Math.hypot(
                                e.clientX - switchDownPosRef.current.x,
                                e.clientY - switchDownPosRef.current.y
                              );
                              switchDownPosRef.current = null;
                              if (d >= 6) return;
                            }
                            toggleTrainerSwitch(idx);
                          }}
                          className="cursor-pointer"
                        >
                          <rect
                            x={pt.x - 36}
                            y={pt.y + 18}
                            width="72"
                            height="112"
                            fill="transparent"
                          />
                          <rect
                            x={pt.x - 24}
                            y={pt.y + 24}
                            width="48"
                            height="64"
                            rx="7"
                            fill="#0F172A"
                            stroke={powerOn && isUp ? '#00E5A0' : '#475569'}
                            strokeWidth="2"
                          />
                          <text x={pt.x} y={pt.y + 37} textAnchor="middle" fill="#64748B" fontSize="9.5" fontWeight="800" fontFamily="monospace">
                            1
                          </text>
                          <text x={pt.x} y={pt.y + 82} textAnchor="middle" fill="#64748B" fontSize="9.5" fontWeight="800" fontFamily="monospace">
                            0
                          </text>
                          {/* Switch Pivot Base */}
                          <circle cx={pt.x} cy={pt.y + 56} r="7" fill="#334155" stroke="#94A3B8" strokeWidth="1.2" />
                          {/* 120ms Animated Toggle Lever */}
                          <g
                            style={{
                              transform: `translateY(${isUp ? '-13px' : '13px'})`,
                              transition: 'transform 120ms ease-out',
                            }}
                          >
                            <line
                              x1={pt.x}
                              y1={pt.y + 56}
                              x2={pt.x}
                              y2={pt.y + (isUp ? 42 : 70)}
                              stroke="#E2E8F0"
                              strokeWidth="6"
                              strokeLinecap="round"
                            />
                            <circle
                              cx={pt.x}
                              cy={pt.y + 56}
                              r="9.5"
                              fill={powerOn && isUp ? '#00E5A0' : '#94A3B8'}
                              stroke="#0F172A"
                              strokeWidth="1.5"
                            />
                          </g>

                          {/* Engine-Driven 1 / 0 / Z State Badge */}
                          <rect
                            x={pt.x - 16}
                            y={pt.y + 94}
                            width="32"
                            height="19"
                            rx="4"
                            fill={
                              engineState === '1'
                                ? '#065F46'
                                : engineState === 'X'
                                  ? '#881337'
                                  : '#1E293B'
                            }
                            stroke={engineState === '1' ? '#00E5A0' : '#475569'}
                            strokeWidth="1"
                          />
                          <text
                            x={pt.x}
                            y={pt.y + 107.5}
                            textAnchor="middle"
                            fill={engineState === '1' ? '#A7F3D0' : '#CBD5E1'}
                            fontSize="11.5"
                            fontWeight="800"
                            fontFamily="monospace"
                          >
                            {engineState}
                          </text>
                          <text
                            x={pt.x}
                            y={pt.y + 128}
                            textAnchor="middle"
                            fill="#CBD5E1"
                            fontSize="11.5"
                            fontWeight="800"
                            fontFamily="monospace"
                          >
                            S{idx}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </g>

                <ExpansionModulesLayer
                  kit={kit}
                  holeStates={simResult.holeStates}
                  hoverHole={hoverHole}
                  hoverNetHoles={hoverNetHoles}
                  wireStartHole={wireStartHole}
                  onHoleSelect={handleHoleClick}
                  onHoverChange={setHoverHole}
                  onPinTooltip={setHoverPinTooltip}
                  components={components}
                  poweredICs={simResult.poweredICs}
                  pinStates={simResult.pinStates}
                  powerOn={powerOn}
                  selectedCompId={selectedCompId}
                  tool={tool}
                  spacePressed={spacePressed}
                  wasPanningRef={wasPanningRef}
                  onSelectComp={handleSelectComp}
                  onStartDragComp={handleStartDragComp}
                  pendingPlacement={pendingPlacement}
                  placementPreview={placementPreview}
                  isLowDetail={isLowDetail}
                />

                {/* ===================================================== */}
                {/* JUMPER WIRES (ABOVE PANEL & BREADBOARD, BELOW GLOW)   */}
                {/* ===================================================== */}
                <g data-layer="wires">
                  {wires.map((w, idx) => {
                    const rawP1 = getHoleCoords(w.from);
                    const rawP2 = getHoleCoords(w.to);
                    const isDraggingFrom =
                      draggingWireEnd?.wireId === w.id && draggingWireEnd.end === 'from';
                    const isDraggingTo =
                      draggingWireEnd?.wireId === w.id && draggingWireEnd.end === 'to';
                    const p1 =
                      isDraggingFrom && (hoverHole ? getHoleCoords(hoverHole) : cursorBoardPos)
                        ? hoverHole
                          ? getHoleCoords(hoverHole)
                          : cursorBoardPos!
                        : rawP1;
                    const p2 =
                      isDraggingTo && (hoverHole ? getHoleCoords(hoverHole) : cursorBoardPos)
                        ? hoverHole
                          ? getHoleCoords(hoverHole)
                          : cursorBoardPos!
                        : rawP2;
                    const d = buildOrthogonalWirePath(p1, p2, idx);
                    const isSelected = selectedWireId === w.id;
                    const st = simResult.holeStates[w.from];
                    const plugRadius = Math.max(4.8, wireStrokeWidth * 1.15);

                    return (
                      <WireCableGraphic
                        key={w.id}
                        wire={w}
                        pathD={d}
                        p1={p1}
                        p2={p2}
                        wireOutlineWidth={wireOutlineWidth}
                        wireStrokeWidth={wireStrokeWidth}
                        wireHitWidth={wireHitWidth}
                        plugRadius={plugRadius}
                        isSelected={isSelected}
                        powerOn={powerOn}
                        state={st}
                        outlineColor={isSelected ? '#FFFFFF' : '#090D16'}
                        onSelectWire={() => {
                          if (wasPanningRef.current || spacePressed || tool === 'hand') return;
                          setSelectedWireId(w.id);
                          setSelectedCompId(null);
                        }}
                        onStartDragEnd={(end) => {
                          if (spacePressed || tool === 'hand') return;
                          setDraggingWireEnd({ wireId: w.id, end });
                        }}
                      />
                    );
                  })}
                </g>

                {/* ===================================================== */}
                {/* LED SOFT GLOW OVERLAY (ABOVE WIRES)                   */}
                {/* ===================================================== */}
                <g data-layer="led-glow" className="pointer-events-none">
                  {simResult.trainerOutputs.leds.map((led) => {
                    if (!led.lit) return null;
                    const sock = PANEL_TERMINAL_COORDS[led.terminalId];
                    const ledY = sock.y - 34;
                    const r = Math.max(18, Math.min(28, 22 / Math.sqrt(Math.max(MIN_ZOOM, view.zoom))));
                    return (
                      <g key={`glow-${led.terminalId}`} filter="url(#led-soft-glow)">
                        <circle cx={sock.x} cy={ledY} r={r} fill="#00E5A0" fillOpacity="0.28" />
                        <circle cx={sock.x} cy={ledY} r="13" fill="#00E5A0" fillOpacity="0.34" />
                      </g>
                    );
                  })}
                </g>

                {/* ===================================================== */}
                {/* PULSING AMBER START RING + LIVE WIRE PREVIEW          */}
                {/* ===================================================== */}
                {wireStartHole && (() => {
                  const p1 = getHoleCoords(wireStartHole);
                  const p2 = hoverHole ? getHoleCoords(hoverHole) : cursorBoardPos;
                  const d = p2 ? buildOrthogonalWirePath(p1, p2, wires.length) : null;
                  const isInvalid = Boolean(activeWireTargetError && hoverHole);
                  return (
                    <g className="pointer-events-none">
                      <circle
                        cx={p1.x}
                        cy={p1.y}
                        r="14"
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="2.6"
                        className="animate-ping"
                        style={{ transformOrigin: `${p1.x}px ${p1.y}px` }}
                      />
                      <circle cx={p1.x} cy={p1.y} r="10" fill="none" stroke="#F59E0B" strokeWidth="2.6" />
                      {d && p2 && (
                        <path
                          d={d}
                          fill="none"
                          stroke={isInvalid ? '#FF5277' : wireColor}
                          strokeWidth={wireStrokeWidth}
                          strokeDasharray="6 4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {p2 && !isInvalid && hoverHole && (
                        <circle cx={p2.x} cy={p2.y} r="12" fill="none" stroke="#F59E0B" strokeWidth="2.8" />
                      )}
                      {p2 && isInvalid && (
                        <g>
                          <circle cx={p2.x} cy={p2.y} r="11" fill="rgba(255, 82, 119, 0.22)" stroke="#FF5277" strokeWidth="2" />
                          <line x1={p2.x - 5} y1={p2.y - 5} x2={p2.x + 5} y2={p2.y + 5} stroke="#FF5277" strokeWidth="2.6" strokeLinecap="round" />
                          <line x1={p2.x + 5} y1={p2.y - 5} x2={p2.x - 5} y2={p2.y + 5} stroke="#FF5277" strokeWidth="2.6" strokeLinecap="round" />
                        </g>
                      )}
                    </g>
                  );
                })()}

                {draggingWireEnd && activeWireTargetError && hoverHole && (() => {
                  const pt = getHoleCoords(hoverHole);
                  return (
                    <g className="pointer-events-none">
                      <circle cx={pt.x} cy={pt.y} r="11" fill="rgba(255, 82, 119, 0.22)" stroke="#FF5277" strokeWidth="2" />
                      <line x1={pt.x - 5} y1={pt.y - 5} x2={pt.x + 5} y2={pt.y + 5} stroke="#FF5277" strokeWidth="2.6" strokeLinecap="round" />
                      <line x1={pt.x + 5} y1={pt.y - 5} x2={pt.x - 5} y2={pt.y + 5} stroke="#FF5277" strokeWidth="2.6" strokeLinecap="round" />
                    </g>
                  );
                })()}
              </svg>
            </div>

            {/* HORIZONTAL SCROLLBAR (Pan Left / Right at any zoom) */}
            <div
              data-testid="h-scrollbar"
              className="absolute bottom-1.5 left-3 right-5 h-3 rounded-full bg-slate-900/75 border border-slate-700/80 z-20 cursor-pointer"
              onPointerDown={(e) => {
                e.stopPropagation();
                isFittedRef.current = false;
                const rect = e.currentTarget.getBoundingClientRect();
                const usable = rect.width * (1 - scrollMetrics.xSize);
                const thumbStart = scrollMetrics.xRatio * usable;
                const localX = e.clientX - rect.left;
                const spanX = Math.max(1, scrollMetrics.maxX - scrollMetrics.minX);
                if (localX < thumbStart || localX > thumbStart + rect.width * scrollMetrics.xSize) {
                  const clickRatio = clamp((localX - (rect.width * scrollMetrics.xSize) / 2) / Math.max(1, usable), 0, 1);
                  const nextX = scrollMetrics.maxX - clickRatio * spanX;
                  setView((cur) => ({ ...cur, pan: { ...cur.pan, x: nextX } }));
                }
                scrollDragRef.current = {
                  axis: 'x',
                  startClient: e.clientX,
                  origPan: viewRef.current.pan.x,
                  trackSpanPx: Math.max(20, usable),
                  panSpan: spanX,
                };
              }}
            >
              <div
                className="h-full rounded-full bg-cyan-400/75 hover:bg-cyan-300 transition-colors"
                style={{
                  width: `${scrollMetrics.xSize * 100}%`,
                  marginLeft: `${scrollMetrics.xRatio * (1 - scrollMetrics.xSize) * 100}%`,
                }}
              />
            </div>

            {/* VERTICAL SCROLLBAR (Pan Up / Down at any zoom) */}
            <div
              data-testid="v-scrollbar"
              className="absolute top-11 bottom-5 right-1.5 w-3 rounded-full bg-slate-900/75 border border-slate-700/80 z-20 cursor-pointer"
              onPointerDown={(e) => {
                e.stopPropagation();
                isFittedRef.current = false;
                const rect = e.currentTarget.getBoundingClientRect();
                const usable = rect.height * (1 - scrollMetrics.ySize);
                const thumbStart = scrollMetrics.yRatio * usable;
                const localY = e.clientY - rect.top;
                const spanY = Math.max(1, scrollMetrics.maxY - scrollMetrics.minY);
                if (localY < thumbStart || localY > thumbStart + rect.height * scrollMetrics.ySize) {
                  const clickRatio = clamp((localY - (rect.height * scrollMetrics.ySize) / 2) / Math.max(1, usable), 0, 1);
                  const nextY = scrollMetrics.maxY - clickRatio * spanY;
                  setView((cur) => ({ ...cur, pan: { ...cur.pan, y: nextY } }));
                }
                scrollDragRef.current = {
                  axis: 'y',
                  startClient: e.clientY,
                  origPan: viewRef.current.pan.y,
                  trackSpanPx: Math.max(20, usable),
                  panSpan: spanY,
                };
              }}
            >
              <div
                className="w-full rounded-full bg-cyan-400/75 hover:bg-cyan-300 transition-colors"
                style={{
                  height: `${scrollMetrics.ySize * 100}%`,
                  marginTop: `${scrollMetrics.yRatio * (1 - scrollMetrics.ySize) * 100}%`,
                }}
              />
            </div>

            {/* COMPACT MINI-MAP (Bottom-Right) */}
            <div
              data-testid="minimap"
              onPointerDown={(e) => {
                e.stopPropagation();
                isFittedRef.current = false;
                const rect = e.currentTarget.getBoundingClientRect();
                const sceneX = ((e.clientX - rect.left) / rect.width) * activeSceneW;
                const sceneY = ((e.clientY - rect.top) / rect.height) * activeSceneH;
                const el = canvasContainerRef.current;
                if (!el) return;
                const cur = viewRef.current;
                const nextPan = clampPan(
                  {
                    x: el.clientWidth / 2 - sceneX * cur.zoom,
                    y: el.clientHeight / 2 - sceneY * cur.zoom,
                  },
                  cur.zoom,
                  el.clientWidth,
                  el.clientHeight,
                  activeSceneW,
                  activeSceneH
                );
                setView({ zoom: cur.zoom, pan: nextPan });
              }}
              title="Click to jump anywhere on the Workspace"
              className="hidden sm:block absolute bottom-6 right-6 z-20 w-32 h-14 rounded-md border border-blue-400/50 bg-[#081022]/90 overflow-hidden cursor-pointer shadow-lg"
            >
              <svg viewBox={`0 0 ${activeSceneW} ${activeSceneH}`} className="w-full h-full">
                <rect x="16" y="16" width={SCENE_W - 32} height={SCENE_H - 32} fill="#111C33" stroke="#3B82F6" strokeWidth="18" />
                <rect x={BB_OFFSET_X} y={BB_OFFSET_Y} width={BOARD_W} height={BOARD_H} fill="#E2E8F0" fillOpacity="0.45" />
                {kit === 'extended' && (
                  <>
                    <rect x={1900} y={0} width={1600} height={440} fill="#111C33" stroke="#3B82F6" strokeWidth="18" />
                    <rect x={1924} y={40} width={BOARD_W} height={BOARD_H} fill="#E2E8F0" fillOpacity="0.45" />
                    <rect x={0} y={860} width={1600} height={440} fill="#111C33" stroke="#3B82F6" strokeWidth="18" />
                    <rect x={24} y={900} width={BOARD_W} height={BOARD_H} fill="#E2E8F0" fillOpacity="0.45" />
                  </>
                )}
                <rect
                  x={-view.pan.x / view.zoom}
                  y={-view.pan.y / view.zoom}
                  width={viewportSize.w / view.zoom}
                  height={viewportSize.h / view.zoom}
                  fill="rgba(0, 217, 255, 0.18)"
                  stroke="#00D9FF"
                  strokeWidth="22"
                />
              </svg>
            </div>
          </div>

          {/* Bottom Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
            <span>
              ICs: {components.length} · Wires: {wires.length} ·{' '}
              {simResult.diagnostics.filter((d) => d.severity === 'error').length} Errors · t={simResult.simTime}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                data-testid="waveform-toggle-btn"
                onClick={() => {
                  setWaveformOpen((o) => {
                    if (o) setWaveformPickMode(false);
                    return !o;
                  });
                }}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-xs font-mono cursor-pointer ${
                  waveformOpen
                    ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-600 dark:text-[#00D9FF]'
                    : 'border-slate-300 dark:border-slate-700 hover:border-cyan-500/50'
                }`}
              >
                <Activity className="w-3 h-3" />
                Waveform ({waveformChannels.length}/8)
              </button>
              <span>
                Tool: {tool.toUpperCase()} · CLK:{' '}
                {isClockRunMode
                  ? `${formatFreqLabel(trainerState.clockHz)} (${trainerState.clockRunning ? 'RUN' : 'STOP'})`
                  : `CONST ${clockMode}`}
              </span>
            </div>
          </div>

          <WaveformDrawer
            open={waveformOpen}
            onToggleOpen={() => {
              setWaveformOpen(false);
              setWaveformPickMode(false);
            }}
            channels={waveformChannels}
            samples={waveformSamples}
            paused={waveformPaused}
            onTogglePause={() => setWaveformPaused((p) => !p)}
            pickMode={waveformPickMode}
            onTogglePickMode={() => setWaveformPickMode((p) => !p)}
            onClearSamples={() => {
              setWaveformSamples([]);
              lastSampleSigRef.current = '';
            }}
            onRemoveChannel={(id) =>
              setWaveformChannels((prev) => prev.filter((c) => c.id !== id))
            }
            simTime={simResult.simTime}
          />
        </div>

        {/* RIGHT SIDEBAR: INSPECTOR, EXPERIMENT LAB & ASSISTANT */}
        {rightOpen && (
          <div
            data-testid="right-sidebar"
            className={
              isFullscreen
                ? `absolute top-0 bottom-0 right-0 z-30 w-72 xl:w-80 h-full bg-slate-50/95 dark:bg-[#080B12]/95 backdrop-blur-md rounded-xl p-1 shadow-2xl ${
                    rightTab === 'assistant' ? 'flex flex-col gap-2.5 overflow-hidden' : 'space-y-3 overflow-y-auto'
                  }`
                : `w-72 xl:w-80 shrink-0 h-full ${
                    rightTab === 'assistant' ? 'flex flex-col gap-2.5 overflow-hidden' : 'space-y-3 overflow-y-auto'
                  }`
            }
          >
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shrink-0">
              <button
                type="button"
                data-testid="right-tab-inspector"
                onClick={() => setRightTab('inspector')}
                className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold cursor-pointer truncate ${
                  rightTab === 'inspector'
                    ? 'bg-slate-100 dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Inspector
              </button>
              <button
                type="button"
                data-testid="right-tab-experiment"
                onClick={() => {
                  setRightTab('experiment');
                  setInExperimentSession(true);
                }}
                className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold cursor-pointer truncate ${
                  rightTab === 'experiment'
                    ? 'bg-slate-100 dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Experiment Lab
              </button>
              <button
                type="button"
                data-testid="right-tab-assistant"
                onClick={() => setRightTab('assistant')}
                className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold cursor-pointer truncate ${
                  rightTab === 'assistant'
                    ? 'bg-slate-100 dark:bg-[#172033] text-cyan-700 dark:text-[#00D9FF]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Assistant
              </button>
            </div>

            {rightTab === 'assistant' ? (
              <div className="flex-1 min-h-0 flex flex-col">
                <AssistantPanel
                  getCircuitContext={getAssistantCircuitContext}
                  onClose={() => setRightOpen(false)}
                />
              </div>
            ) : rightTab === 'experiment' ? (
              <ExperimentLabPanel
                group={activeExperimentGroup}
                activeExperiment={activeExperiment}
                onSelectVariant={(id) => {
                  setActiveExpId(id);
                  setExpCheckResult(null);
                }}
                checklist={experimentChecklist}
                checkResult={expCheckResult}
                stats={expProgress[activeExperiment.id]}
                notebookEntry={notebook[activeExperiment.id]}
                onPlaceRequiredICs={handlePlaceExperimentICs}
                onRunCheck={handleRunExperimentCheck}
                onTraceWaveform={handleTraceExperimentWaveform}
                onRevealHint={(lvl) => {
                  setExpProgress((prev) => {
                    const cur = prev[activeExperiment.id] ?? {
                      experimentId: activeExperiment.id,
                      attempts: 0,
                      hintsUsed: 0,
                      score: 0,
                      completed: false,
                    };
                    const updated = {
                      ...prev,
                      [activeExperiment.id]: {
                        ...cur,
                        hintsUsed: Math.max(cur.hintsUsed, lvl),
                      },
                    };
                    saveExperimentProgress(updated);
                    return updated;
                  });
                }}
                onSaveNotebook={(obs, conc, markComplete) => {
                  const prevNb = notebook[activeExperiment.id];
                  onSaveNotebookEntry?.({
                    experimentId: activeExperiment.id,
                    completed: markComplete ?? prevNb?.completed ?? false,
                    observations: obs,
                    recordedTable: prevNb?.recordedTable ?? {},
                    conclusion: conc,
                    updatedAt: new Date().toISOString(),
                    lastCheckResult: prevNb?.lastCheckResult,
                    waveformSnapshot: prevNb?.waveformSnapshot,
                  });
                }}
                onCaptureWaveformSnapshot={handleCaptureWaveformSnapshot}
              />
            ) : (
            <>
            {selfTestResults && (
              <div
                data-testid="self-test-panel"
                className="rounded-xl border border-violet-500/40 bg-white dark:bg-[#111827] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <FlaskConical className="w-4 h-4 text-violet-500 dark:text-violet-400 shrink-0" />
                      <span>Self-Test Results</span>
                    </h2>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {selfTestResults.kit === 'extended'
                        ? 'Computer Architecture Kit · Isolated Engine Check'
                        : 'Standard Kit · Isolated Engine Check'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                        selfTestResults.allPass
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-[#00E5A0]'
                          : 'bg-rose-500/15 text-rose-600 dark:text-[#FF5277]'
                      }`}
                    >
                      {selfTestResults.allPass
                        ? `PASS ${selfTestResults.passedCount}/${selfTestResults.totalCount}`
                        : `FAIL ${selfTestResults.passedCount}/${selfTestResults.totalCount}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelfTestResults(null)}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
                      aria-label="Close self-test results"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
                  {selfTestResults.boards.map((board) => (
                    <div
                      key={board.boardId}
                      data-testid={`self-test-board-${board.boardId}`}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {board.boardName}
                        </span>
                        <span
                          className={`shrink-0 font-mono font-bold ${
                            board.allPass
                              ? 'text-emerald-600 dark:text-[#00E5A0]'
                              : 'text-rose-600 dark:text-[#FF5277]'
                          }`}
                        >
                          {board.allPass ? 'PASS' : 'FAIL'} ({board.passedCount}/{board.totalCount})
                        </span>
                      </div>
                      <div className="space-y-1 font-mono text-[11px]">
                        {board.steps.map((s) => (
                          <div
                            key={s.id}
                            className="px-2 py-1 rounded bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-slate-700 dark:text-slate-300" title={s.label}>
                                {s.label}
                              </span>
                              <span
                                className={`shrink-0 font-bold ${
                                  s.pass
                                    ? 'text-emerald-600 dark:text-[#00E5A0]'
                                    : 'text-rose-600 dark:text-[#FF5277]'
                                }`}
                              >
                                {s.pass ? 'PASS' : `FAIL (${s.actual})`}
                              </span>
                            </div>
                            {!s.pass && (s.badConnections?.length || s.suggestedFix) && (
                              <div className="text-[10px] font-sans text-rose-500 dark:text-rose-400 leading-snug">
                                {s.badConnections && s.badConnections.length > 0 && (
                                  <div>Fault: {s.badConnections.join('; ')}</div>
                                )}
                                {s.suggestedFix && (
                                  <div className="text-amber-600 dark:text-[#FFB84D]">
                                    Fix: {s.suggestedFix}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Inspector
                </h2>
                <div className="flex items-center gap-1">
                  {selectedComp && (
                    <>
                      <button
                        type="button"
                        onClick={() => setTool('move')}
                        title="Move IC (M)"
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
                      >
                        <Move className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={duplicateSelected}
                        title="Duplicate IC"
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  {(selectedComp || selectedWire) && (
                    <button
                      type="button"
                      onClick={deleteSelected}
                      title="Delete Selected (Del)"
                      className="p-1.5 rounded border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {selectedWire && (
                <div className="space-y-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 font-mono space-y-1.5">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Selected Jumper Wire
                    </div>
                    <div>
                      From: {formatHoleCoordinate(selectedWire.from)}{' '}
                      <span className="text-amber-400">
                        ({simResult.holeNets[selectedWire.from] ?? 'Net'})
                      </span>
                    </div>
                    <div>To: {formatHoleCoordinate(selectedWire.to)}</div>
                    <div>
                      Signal:{' '}
                      <LogicStateBadge state={simResult.holeStates[selectedWire.from]} compact />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Wire Color
                      </div>
                      <WireColorPopover
                        activeColor={selectedWire.color}
                        recentCustomColors={recentCustomColors}
                        onSelectColor={(c) =>
                          commitState(
                            components,
                            wires.map((w) =>
                              w.id === selectedWire.id ? { ...w, color: c } : w
                            )
                          )
                        }
                        onApplyCustomHex={handleApplyCustomWireHex}
                        alignRight
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {WIRE_COLOR_PALETTE.map((wc) => (
                        <button
                          key={wc.color}
                          type="button"
                          title={wc.name}
                          onClick={() =>
                            commitState(
                              components,
                              wires.map((w) =>
                                w.id === selectedWire.id ? { ...w, color: wc.color } : w
                              )
                            )
                          }
                          className={`w-6 h-6 rounded-full border cursor-pointer ${
                            selectedWire.color.toUpperCase() === wc.color.toUpperCase()
                              ? 'ring-2 ring-white scale-110'
                              : 'border-slate-500/60'
                          }`}
                          style={{ backgroundColor: wc.color }}
                        />
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={deleteSelected}
                    className="w-full py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 font-medium cursor-pointer"
                  >
                    Delete Wire
                  </button>
                </div>
              )}

              {selectedComp && (
                <div className="space-y-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {formatComponentDisplayName(selectedComp)}
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      {(selectedComp.boardId ?? 'core') === 'bb2'
                        ? 'Breadboard 2 · '
                        : (selectedComp.boardId ?? 'core') === 'bb3'
                          ? 'Breadboard 3 · '
                          : 'Breadboard '}
                      Col {selectedComp.col} (Rows E–F)
                    </div>
                  </div>

                  {icChecklist.length > 0 && (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {selectedIC?.number} Wiring Checklist
                      </div>
                      <div className="space-y-1.5">
                        {icChecklist.map((item, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-xs">
                            <span
                              className={`font-mono font-bold mt-0.5 ${
                                item.done ? 'text-emerald-500' : 'text-slate-400'
                              }`}
                            >
                              {item.done ? '[✓]' : '[ ]'}
                            </span>
                            <div className="min-w-0">
                              <div
                                className={
                                  item.done
                                    ? 'text-slate-800 dark:text-slate-100'
                                    : 'text-slate-500 dark:text-slate-400'
                                }
                              >
                                {item.label}
                              </div>
                              <div className="text-[11px] font-mono text-slate-400">
                                {item.detail}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedIC && (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Pinout &amp; Live States
                        </div>
                        <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                          {getComponentPinPlacements(selectedComp).map((pin) => {
                            const st = simResult.pinStates[`${selectedComp.id}:${pin.pinNumber}`] ?? 'Z';
                            const pinDesc =
                              selectedIC.pins.find((p) => p.number === pin.pinNumber)?.description ??
                              pin.direction;
                            return (
                              <div
                                key={pin.pinNumber}
                                onClick={() => {
                                  if (waveformPickMode) {
                                    addWaveformChannelForHole(
                                      pin.holeId,
                                      `${selectedIC.number} ${pin.pinNumber}:${pin.pinName}`
                                    );
                                  } else if (tool === 'wire') {
                                    handleHoleClick(pin.holeId);
                                  }
                                }}
                                title={pinDesc}
                                className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs font-mono hover:bg-slate-50 dark:hover:bg-[#172033] cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <div className="truncate">
                                    {pin.pinNumber}. {pin.pinName}{' '}
                                    <span className="text-[10px] text-slate-400">
                                      ({formatHoleCoordinate(pin.holeId)})
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {pin.direction} · {pinDesc}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <LogicStateBadge state={st} compact />
                                  <button
                                    type="button"
                                    title="Watch pin in Waveform Viewer"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      addWaveformChannelForHole(
                                        pin.holeId,
                                        `${selectedIC.number} ${pin.pinNumber}:${pin.pinName}`
                                      );
                                    }}
                                    className="p-0.5 rounded text-slate-400 hover:text-cyan-400 cursor-pointer"
                                  >
                                    <Activity className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {selectedIC.number} Function Table
                        </div>
                        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                          <table className="w-full text-[11px] font-mono tabular-nums text-left">
                            <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-600 dark:text-slate-400">
                              <tr>
                                {selectedIC.functionTable.headers.map((h) => (
                                  <th key={h} className="px-2 py-1 whitespace-nowrap">
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                              {selectedIC.functionTable.rows.map((row, idx) => (
                                <tr key={idx}>
                                  {row.map((cell, ci) => (
                                    <td key={ci} className="px-2 py-1 whitespace-nowrap">
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {selectedIC.functionTableNote && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                            {selectedIC.functionTableNote}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!selectedComp && !selectedWire && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Click any IC on the breadboard or any jumper wire to inspect live pin states and wiring checklist.
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-cyan-600 dark:text-[#00D9FF]" />
                Troubleshooting &amp; Status
              </h2>

              {simResult.diagnostics.length === 0 ? (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-600 dark:text-[#00E5A0] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    All powered ICs connected properly. Simulation running nominally.
                  </span>
                </div>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {simResult.diagnostics.map((d) => (
                    <div
                      key={d.id}
                      className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                        d.severity === 'error'
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#FF5277]'
                          : d.severity === 'warning'
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-[#FFB84D]'
                            : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-600 dark:text-[#00D9FF]'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">{d.title}</div>
                        <div className="opacity-90 mt-0.5">{d.message}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
