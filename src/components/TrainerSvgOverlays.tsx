import React from 'react';
import { BreadboardWire, ClockMode, LogicState } from '../types/electronics';

export function ClockModeSelector({
  clockMode,
  onSelectMode,
  spacePressed,
  toolIsHand,
}: {
  clockMode: ClockMode;
  onSelectMode: (mode: ClockMode) => void;
  spacePressed: boolean;
  toolIsHand: boolean;
}) {
  const modes: { id: ClockMode; label: string; activeFill: string; activeStroke: string; textFill: string }[] = [
    { id: 'RUN', label: 'RUN', activeFill: '#065F46', activeStroke: '#00E5A0', textFill: '#F8FAFC' },
    { id: 'HIGH', label: 'HIGH', activeFill: '#0E7490', activeStroke: '#00D9FF', textFill: '#F8FAFC' },
    { id: 'LOW', label: 'LOW', activeFill: '#7F1D1D', activeStroke: '#FF5277', textFill: '#F8FAFC' },
  ];

  return (
    <g data-testid="clock-mode-selector">
      <text
        x="1138"
        y="49"
        textAnchor="end"
        fill="#94A3B8"
        fontSize="10"
        fontWeight="700"
        fontFamily="monospace"
      >
        CLK MODE
      </text>
      <rect
        x="1146"
        y="35"
        width="234"
        height="22"
        rx="5"
        fill="#0F172A"
        stroke="#334155"
        strokeWidth="1.2"
      />
      {modes.map((m, idx) => {
        const bx = 1148 + idx * 77;
        const active = clockMode === m.id;
        return (
          <g
            key={m.id}
            data-testid={`clock-mode-${m.id}`}
            onClick={(e) => {
              e.stopPropagation();
              if (spacePressed || toolIsHand) return;
              onSelectMode(m.id);
            }}
            className="cursor-pointer"
          >
            <rect
              x={bx}
              y="37"
              width="75"
              height="18"
              rx="4"
              fill={active ? m.activeFill : '#1E293B'}
              stroke={active ? m.activeStroke : 'transparent'}
              strokeWidth="1.3"
            />
            <text
              x={bx + 37.5}
              y="49"
              textAnchor="middle"
              fill={active ? m.textFill : '#94A3B8'}
              fontSize="10"
              fontWeight="800"
              fontFamily="monospace"
            >
              {m.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function WireCableGraphic({
  wire,
  pathD,
  p1,
  p2,
  wireOutlineWidth,
  wireStrokeWidth,
  wireHitWidth,
  plugRadius,
  isSelected,
  powerOn,
  state,
  outlineColor,
  onSelectWire,
  onStartDragEnd,
}: {
  wire: BreadboardWire;
  pathD: string;
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  wireOutlineWidth: number;
  wireStrokeWidth: number;
  wireHitWidth?: number;
  plugRadius: number;
  isSelected: boolean;
  powerOn: boolean;
  state: LogicState | undefined;
  outlineColor?: string;
  onSelectWire: () => void;
  onStartDragEnd: (end: 'from' | 'to') => void;
}) {
  return (
    <g
      onClick={(e) => {
        e.stopPropagation();
        onSelectWire();
      }}
      className="cursor-pointer"
    >
      {/* Generous invisible hit area */}
      <path d={pathD} fill="none" stroke="transparent" strokeWidth={wireHitWidth ?? wireOutlineWidth + 10} />

      {/* Drop shadow for 3D cable lift */}
      <path
        d={pathD}
        fill="none"
        stroke="#020617"
        strokeWidth={wireOutlineWidth + 2}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.45}
      />

      {/* Crisp dark insulation jacket outline (or white selection halo) */}
      <path
        d={pathD}
        fill="none"
        stroke={outlineColor ?? (isSelected ? '#FFFFFF' : '#090D16')}
        strokeWidth={isSelected ? wireOutlineWidth + 2.4 : wireOutlineWidth + 0.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={isSelected ? 0.98 : 0.92}
      />

      {/* Saturated polymer insulation core */}
      <path
        d={pathD}
        fill="none"
        stroke={wire.color}
        strokeWidth={wireStrokeWidth * 1.06}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Subtle top specular cable sheen */}
      <path
        d={pathD}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={Math.max(0.85, wireStrokeWidth * 0.22)}
        strokeOpacity={isSelected ? 0.45 : 0.25}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Energized HIGH pulse indicator */}
      {powerOn && state === '1' && (
        <path
          d={pathD}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={Math.max(1, wireStrokeWidth * 0.3)}
          strokeDasharray="6 8"
          strokeOpacity="0.65"
          strokeLinecap="round"
        />
      )}

      {/* Realistic molded jumper plug boots & metallic tips */}
      {[p1, p2].map((pt, i) => (
        <g key={i}>
          <circle
            cx={pt.x}
            cy={pt.y}
            r={plugRadius + 1.6}
            fill="#0F172A"
            stroke={wire.color}
            strokeWidth="1.6"
          />
          <circle
            cx={pt.x}
            cy={pt.y}
            r={plugRadius * 0.78}
            fill="#1E293B"
            stroke="#94A3B8"
            strokeWidth="0.9"
          />
          <circle cx={pt.x} cy={pt.y} r={plugRadius * 0.36} fill="#E2E8F0" />
        </g>
      ))}

      {isSelected && (
        <>
          <g
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartDragEnd('from');
            }}
            className="cursor-grab"
          >
            <circle
              cx={p1.x}
              cy={p1.y}
              r={plugRadius + 6}
              fill="rgba(255,255,255,0.22)"
              stroke="#FFFFFF"
              strokeWidth="2.2"
            />
          </g>
          <g
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartDragEnd('to');
            }}
            className="cursor-grab"
          >
            <circle
              cx={p2.x}
              cy={p2.y}
              r={plugRadius + 6}
              fill="rgba(255,255,255,0.22)"
              stroke="#FFFFFF"
              strokeWidth="2.2"
            />
          </g>
        </>
      )}
    </g>
  );
}
