import React from 'react';
import {
  BOT_ROWS,
  BREADBOARD_COLS,
  RAIL_HOLES,
  TOP_ROWS,
  getComponentPinPlacements,
  makePowerStripHoleId,
  makeRailHoleId,
  makeTerminalHoleId,
} from '../engine/breadboardEngine';
import { getICById } from '../engine/icLibraryData';
import {
  BB_BOARD_H,
  BB_BOARD_W,
  BB_BOT_RAIL_Y1,
  BB_BOT_RAIL_Y2,
  BB_COL_PITCH,
  BB_LEFT_PAD,
  BB_ROW_Y,
  BB_TOP_RAIL_Y1,
  BB_TOP_RAIL_Y2,
  POWER_STRIP_HOLES,
  getPowerStripSocketCoords,
  getSceneModules,
} from '../engine/sceneModules';
import {
  BoardId,
  BreadboardComponent,
  BreadboardRow,
  HoleId,
  KitType,
  LogicState,
  RailId,
} from '../types/electronics';

const EXP_ALL_COLS = [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 63];
const EXP_MAJOR_COLS = [1, 30, 63];

export function getExpansionHoleCoords(
  boardId: 'bb2' | 'bb3',
  origin: { x: number; y: number },
  hole: HoleId
): { x: number; y: number } {
  if (hole.startsWith('BB2-PWR:') || hole.startsWith('BB3-PWR:')) {
    const [, polarity, idxStr] = hole.split(':');
    return getPowerStripSocketCoords(
      boardId,
      polarity === 'GND' ? 'GND' : 'VCC',
      Number(idxStr)
    );
  }
  if (hole.startsWith('BB2-R:') || hole.startsWith('BB3-R:')) {
    const [, railId, idxStr] = hole.split(':');
    const idx = Number(idxStr);
    const group = Math.floor((idx - 1) / 5);
    const inGroup = (idx - 1) % 5;
    const visualCol = 2 + group * 6 + inGroup;
    const x = origin.x + BB_LEFT_PAD + (visualCol - 1) * BB_COL_PITCH;
    const yMap: Record<RailId, number> = {
      TOP_POS: origin.y + BB_TOP_RAIL_Y1,
      TOP_NEG: origin.y + BB_TOP_RAIL_Y2,
      BOT_POS: origin.y + BB_BOT_RAIL_Y1,
      BOT_NEG: origin.y + BB_BOT_RAIL_Y2,
    };
    return { x, y: yMap[railId as RailId] ?? origin.y + BB_TOP_RAIL_Y1 };
  }
  const [, colStr, row] = hole.split(':');
  const col = Number(colStr);
  return {
    x: origin.x + BB_LEFT_PAD + (col - 1) * BB_COL_PITCH,
    y: origin.y + (BB_ROW_Y[row as BreadboardRow] ?? 162),
  };
}

interface ExpansionHolesLayerProps {
  boardId: 'bb2' | 'bb3';
  originX: number;
  originY: number;
  holeStates: Record<string, LogicState>;
  hoverHole: HoleId | null;
  hoverNetHoles: ReadonlySet<HoleId>;
  wireStartHole: HoleId | null;
  onHoleSelect: (holeId: HoleId) => void;
  onHoverChange: (holeId: HoleId | null) => void;
}

const RAIL_IDS: RailId[] = ['TOP_POS', 'TOP_NEG', 'BOT_POS', 'BOT_NEG'];

export const ExpansionHolesLayer = React.memo(function ExpansionHolesLayer({
  boardId,
  originX,
  originY,
  holeStates,
  hoverHole,
  hoverNetHoles,
  wireStartHole,
  onHoleSelect,
  onHoverChange,
}: ExpansionHolesLayerProps) {
  const origin = { x: originX, y: originY };
  return (
    <g data-testid={`expansion-holes-${boardId}`}>
      {RAIL_IDS.map((railId) =>
        Array.from({ length: RAIL_HOLES }, (_, i) => {
          const idx = i + 1;
          const holeId = makeRailHoleId(boardId, railId, idx);
          const { x, y } = getExpansionHoleCoords(boardId, origin, holeId);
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
        })
      )}

      {Array.from({ length: BREADBOARD_COLS }, (_, ci) => {
        const col = ci + 1;
        return [...TOP_ROWS, ...BOT_ROWS].map((row) => {
          const holeId = makeTerminalHoleId(boardId, col, row);
          const { x, y } = getExpansionHoleCoords(boardId, origin, holeId);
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
        });
      })}

      {Array.from({ length: POWER_STRIP_HOLES }, (_, i) => {
        const idx = i + 1;
        return (['VCC', 'GND'] as const).map((polarity) => {
          const holeId = makePowerStripHoleId(boardId, polarity, idx);
          const { x, y } = getPowerStripSocketCoords(boardId, polarity, idx);
          const st = holeStates[holeId] ?? 'Z';
          const isHovered = hoverHole === holeId;
          const sameNet = hoverNetHoles.has(holeId);
          const isStart = wireStartHole === holeId;
          const ringColor = polarity === 'VCC' ? '#EF4444' : '#64748B';
          const stroke = isStart || isHovered || sameNet ? '#F59E0B' : ringColor;
          const strokeWidth = isStart || isHovered ? 3.2 : sameNet ? 2.6 : 2;
          return (
            <g
              key={holeId}
              onPointerEnter={() => onHoverChange(holeId)}
              onPointerLeave={() => onHoverChange(null)}
              onClick={(e) => {
                e.stopPropagation();
                onHoleSelect(holeId);
              }}
              className="cursor-crosshair"
            >
              <circle cx={x} cy={y} r={18} fill="transparent" />
              <circle
                cx={x}
                cy={y}
                r={10}
                fill={
                  sameNet && !isHovered && !isStart
                    ? 'rgba(253, 230, 138, 0.28)'
                    : '#0F172A'
                }
                stroke={stroke}
                strokeWidth={strokeWidth}
              />
              <circle
                cx={x}
                cy={y}
                r={4.8}
                fill={
                  isStart || isHovered
                    ? '#F59E0B'
                    : sameNet
                      ? '#FDE68A'
                      : st === '1'
                        ? '#00E5A0'
                        : st === 'X'
                          ? '#FF5277'
                          : '#1E293B'
                }
                stroke="#475569"
                strokeWidth="1"
              />
            </g>
          );
        });
      })}
    </g>
  );
});

export interface ExpansionModulesLayerProps {
  kit: KitType;
  holeStates: Record<string, LogicState>;
  hoverHole: HoleId | null;
  hoverNetHoles: ReadonlySet<HoleId>;
  wireStartHole: HoleId | null;
  onHoleSelect: (holeId: HoleId) => void;
  onHoverChange: (holeId: HoleId | null) => void;
  onPinTooltip: (tip: string | null) => void;
  components: BreadboardComponent[];
  poweredICs: Record<string, { hasVcc: boolean; hasGnd: boolean }>;
  pinStates: Record<string, LogicState>;
  powerOn: boolean;
  selectedCompId: string | null;
  tool: 'select' | 'wire' | 'move' | 'hand';
  spacePressed: boolean;
  wasPanningRef: React.MutableRefObject<boolean>;
  onSelectComp: (compId: string) => void;
  onStartDragComp: (comp: BreadboardComponent, clientX: number, clientY: number) => void;
  pendingPlacement: { icId: string; label: string } | null;
  placementPreview: {
    valid: boolean;
    snappedCol: number;
    boardId?: BoardId;
    icId: string;
  } | null;
  isLowDetail: boolean;
}

export const ExpansionModulesLayer = React.memo(function ExpansionModulesLayer({
  kit,
  holeStates,
  hoverHole,
  hoverNetHoles,
  wireStartHole,
  onHoleSelect,
  onHoverChange,
  onPinTooltip,
  components,
  poweredICs,
  pinStates,
  powerOn,
  selectedCompId,
  tool,
  spacePressed,
  wasPanningRef,
  onSelectComp,
  onStartDragComp,
  pendingPlacement,
  placementPreview,
  isLowDetail,
}: ExpansionModulesLayerProps) {
  if (kit !== 'extended') return null;

  const expansionModules = getSceneModules('extended').filter(
    (m): m is typeof m & { id: 'bb2' | 'bb3' } => m.id === 'bb2' || m.id === 'bb3'
  );
  const visibleCols = isLowDetail ? EXP_MAJOR_COLS : EXP_ALL_COLS;

  return (
    <g data-layer="expansion-modules">
      {expansionModules.map((mod) => {
        const bbX = mod.breadboardOrigin.x;
        const bbY = mod.breadboardOrigin.y;
        const strip = mod.powerStripOrigin!;
        const boardComps = components.filter(
          (c) => c.kind === 'IC' && (c.boardId ?? 'core') === mod.id
        );

        return (
          <g key={mod.id} data-testid={`scene-module-${mod.id}`}>
            {/* Blue-framed expansion module chassis matching core Trainer */}
            <rect
              data-board-body="1"
              x={mod.x + 2}
              y={mod.y + 2}
              width={mod.width - 4}
              height={mod.height - 4}
              rx="18"
              fill="url(#trainer-frame-grad)"
              stroke="#60A5FA"
              strokeWidth="3"
            />
            <rect
              data-board-body="1"
              x={mod.x + 14}
              y={mod.y + 14}
              width={mod.width - 28}
              height={mod.height - 28}
              rx="12"
              fill="#0B1324"
              stroke="#3B82F6"
              strokeWidth="1.5"
            />

            {[
              [mod.x + 24, mod.y + 24],
              [mod.x + mod.width - 24, mod.y + 24],
              [mod.x + 24, mod.y + mod.height - 24],
              [mod.x + mod.width - 24, mod.y + mod.height - 24],
            ].map(([sx, sy], idx) => (
              <g key={idx}>
                <circle cx={sx} cy={sy} r="5.5" fill="#475569" stroke="#94A3B8" strokeWidth="1.2" />
                <line
                  x1={sx - 3}
                  y1={sy - 3}
                  x2={sx + 3}
                  y2={sy + 3}
                  stroke="#0F172A"
                  strokeWidth="1.5"
                />
              </g>
            ))}

            <text
              x={mod.x + 42}
              y={mod.y + 32}
              fill="#93C5FD"
              fontSize="13"
              fontWeight="800"
              fontFamily="monospace"
              letterSpacing="1"
            >
              {mod.title} · EXPANSION MODULE
            </text>

            {/* 830-Point Expansion Breadboard Body */}
            <rect
              data-board-body="1"
              x={bbX + 4}
              y={bbY + 4}
              width={BB_BOARD_W - 8}
              height={BB_BOARD_H - 8}
              rx="12"
              fill="#F4F1EA"
              stroke="#CBD5E1"
              strokeWidth="2.5"
            />
            <rect
              data-board-body="1"
              x={bbX + 12}
              y={bbY + 12}
              width={BB_BOARD_W - 24}
              height={BB_BOARD_H - 24}
              rx="8"
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="1"
            />

            {/* Top Power Rail Stripes */}
            <line
              x1={bbX + BB_LEFT_PAD - 10}
              y1={bbY + BB_TOP_RAIL_Y1 - 12}
              x2={bbX + BB_BOARD_W - BB_LEFT_PAD + 10}
              y2={bbY + BB_TOP_RAIL_Y1 - 12}
              stroke="#EF4444"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <line
              x1={bbX + BB_LEFT_PAD - 10}
              y1={bbY + BB_TOP_RAIL_Y2 + 12}
              x2={bbX + BB_BOARD_W - BB_LEFT_PAD + 10}
              y2={bbY + BB_TOP_RAIL_Y2 + 12}
              stroke="#2563EB"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <text x={bbX + 26} y={bbY + BB_TOP_RAIL_Y1 + 5} fill="#DC2626" fontSize="13" fontWeight="800" fontFamily="monospace">+</text>
            <text x={bbX + 26} y={bbY + BB_TOP_RAIL_Y2 + 5} fill="#2563EB" fontSize="13" fontWeight="800" fontFamily="monospace">−</text>

            {/* Bottom Power Rail Stripes */}
            <line
              x1={bbX + BB_LEFT_PAD - 10}
              y1={bbY + BB_BOT_RAIL_Y1 - 12}
              x2={bbX + BB_BOARD_W - BB_LEFT_PAD + 10}
              y2={bbY + BB_BOT_RAIL_Y1 - 12}
              stroke="#EF4444"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <line
              x1={bbX + BB_LEFT_PAD - 10}
              y1={bbY + BB_BOT_RAIL_Y2 + 12}
              x2={bbX + BB_BOARD_W - BB_LEFT_PAD + 10}
              y2={bbY + BB_BOT_RAIL_Y2 + 12}
              stroke="#2563EB"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <text x={bbX + 26} y={bbY + BB_BOT_RAIL_Y1 + 5} fill="#DC2626" fontSize="13" fontWeight="800" fontFamily="monospace">+</text>
            <text x={bbX + 26} y={bbY + BB_BOT_RAIL_Y2 + 5} fill="#2563EB" fontSize="13" fontWeight="800" fontFamily="monospace">−</text>

            {/* Center DIP Isolation Trench */}
            <rect
              data-board-body="1"
              x={bbX + 22}
              y={bbY + 174}
              width={BB_BOARD_W - 44}
              height="20"
              rx="4"
              fill="#D6D3CD"
              stroke="#CBD5E1"
            />

            {/* Column Numbers (LOD simplified below 42% zoom) */}
            {visibleCols.map((col) => {
              const x = bbX + BB_LEFT_PAD + (col - 1) * BB_COL_PITCH;
              return (
                <g key={col}>
                  <text x={x} y={bbY + 70} textAnchor="middle" fill="#334155" fontSize="11" fontWeight="700" fontFamily="monospace">
                    {col}
                  </text>
                  <text x={x} y={bbY + 301} textAnchor="middle" fill="#334155" fontSize="11" fontWeight="700" fontFamily="monospace">
                    {col}
                  </text>
                </g>
              );
            })}

            {/* Row Letters A-E & F-J (hidden at low zoom) */}
            {!isLowDetail &&
              [...TOP_ROWS, ...BOT_ROWS].map((row) => (
                <g key={row}>
                  <text x={bbX + 34} y={bbY + BB_ROW_Y[row] + 4.5} textAnchor="middle" fill="#334155" fontSize="11.5" fontWeight="800" fontFamily="monospace">
                    {row}
                  </text>
                  <text x={bbX + BB_BOARD_W - 26} y={bbY + BB_ROW_Y[row] + 4.5} textAnchor="middle" fill="#334155" fontSize="11.5" fontWeight="800" fontFamily="monospace">
                    {row}
                  </text>
                </g>
              ))}

            {/* Right-side Power Distribution Strip */}
            <rect
              data-board-body="1"
              x={strip.x}
              y={strip.y}
              width={strip.width}
              height={strip.height}
              rx="10"
              fill="#111C33"
              stroke="#3B82F6"
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
            <text
              x={strip.x + strip.width / 2}
              y={strip.y + 22}
              textAnchor="middle"
              fill="#93C5FD"
              fontSize="11"
              fontWeight="800"
              fontFamily="monospace"
            >
              POWER STRIP
            </text>
            <text x={strip.x + 54} y={strip.y + 44} textAnchor="middle" fill="#FCA5A5" fontSize="12" fontWeight="800" fontFamily="monospace">
              +5V
            </text>
            <text x={strip.x + 126} y={strip.y + 44} textAnchor="middle" fill="#CBD5E1" fontSize="12" fontWeight="800" fontFamily="monospace">
              GND
            </text>
            {Array.from({ length: POWER_STRIP_HOLES }, (_, i) => {
              const idx = i + 1;
              const y = strip.y + 72 + i * 40;
              return (
                <text
                  key={idx}
                  x={strip.x + 18}
                  y={y + 4}
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {idx}
                </text>
              );
            })}

            {/* Memoized 830 Breadboard Holes + 16 Power Distribution Strip Sockets */}
            <ExpansionHolesLayer
              boardId={mod.id}
              originX={bbX}
              originY={bbY}
              holeStates={holeStates}
              hoverHole={hoverHole}
              hoverNetHoles={hoverNetHoles}
              wireStartHole={wireStartHole}
              onHoleSelect={onHoleSelect}
              onHoverChange={onHoverChange}
            />

            {/* Ghost IC Placement Preview */}
            {pendingPlacement &&
              placementPreview &&
              placementPreview.boardId === mod.id &&
              (() => {
                const ic = getICById(pendingPlacement.icId);
                const half = ic ? ic.pinCount / 2 : 7;
                const x0 = bbX + BB_LEFT_PAD + (placementPreview.snappedCol - 1) * BB_COL_PITCH - 9;
                const y0 = bbY + BB_ROW_Y.E - 4;
                const w = (half - 1) * BB_COL_PITCH + 18;
                const h = BB_ROW_Y.F - BB_ROW_Y.E + 8;
                return (
                  <g className="pointer-events-none">
                    <rect
                      x={x0}
                      y={y0}
                      width={w}
                      height={h}
                      rx="4"
                      fill={
                        placementPreview.valid
                          ? 'rgba(0, 217, 255, 0.25)'
                          : 'rgba(255, 82, 119, 0.28)'
                      }
                      stroke={placementPreview.valid ? '#00D9FF' : '#FF5277'}
                      strokeWidth="2.5"
                      strokeDasharray="5 3"
                    />
                  </g>
                );
              })()}

            {/* Placed DIP ICs on this expansion board */}
            {boardComps.map((comp) => {
              const ic = getICById(comp.icId);
              const isSelected = selectedCompId === comp.id;
              const placements = getComponentPinPlacements(comp);
              const half = ic ? ic.pinCount / 2 : 7;
              const xStart = bbX + BB_LEFT_PAD + (comp.col - 1) * BB_COL_PITCH;
              const xEnd = xStart + (half - 1) * BB_COL_PITCH;
              const yTop = bbY + BB_ROW_Y.E;
              const yBot = bbY + BB_ROW_Y.F;
              const pwr = poweredICs[comp.id];
              const powered = powerOn && pwr?.hasVcc && pwr?.hasGnd;

              return (
                <g
                  key={comp.id}
                  onPointerDown={(e) => {
                    if (tool !== 'move' || e.button !== 0 || spacePressed) return;
                    e.stopPropagation();
                    onSelectComp(comp.id);
                    onStartDragComp(comp, e.clientX, e.clientY);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (wasPanningRef.current || spacePressed || tool === 'hand') return;
                    onSelectComp(comp.id);
                  }}
                  className={
                    tool === 'move' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                  }
                >
                  {placements.map((pl) => {
                    const { x, y } = getExpansionHoleCoords(mod.id, mod.breadboardOrigin, pl.holeId);
                    const st = pinStates[`${comp.id}:${pl.pinNumber}`] ?? 'Z';
                    const pinHovered = hoverHole === pl.holeId;
                    const pinSameNet = hoverNetHoles.has(pl.holeId);
                    const pinStart = wireStartHole === pl.holeId;
                    return (
                      <g
                        key={pl.pinNumber}
                        onPointerEnter={() => {
                          onHoverChange(pl.holeId);
                          onPinTooltip(`${comp.label} Pin ${pl.pinNumber} (${pl.pinName})`);
                        }}
                        onPointerLeave={() => onPinTooltip(null)}
                        onClick={(e) => {
                          if (tool === 'wire') {
                            e.stopPropagation();
                            onHoleSelect(pl.holeId);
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
                    fontSize="11.5"
                    fontWeight="800"
                    fontFamily="monospace"
                  >
                    {ic?.number ?? comp.icId}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
});
