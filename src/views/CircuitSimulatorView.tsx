import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Copy,
  Download,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Square,
  StepForward,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getSchematicPorts,
  simulateSchematic,
} from '../engine/schematicEngine';
import { SCHEMATIC_PRESETS } from '../engine/presetsAndStorage';
import {
  LogicState,
  SchematicNode,
  SchematicNodeKind,
  SchematicWire,
} from '../types/electronics';
import { LogicStateBadge, SevenSegmentSVG } from '../components/LogicSymbols';

interface CircuitSimulatorViewProps {
  initialNodes?: SchematicNode[];
  initialWires?: SchematicWire[];
  projectName: string;
  onSaveProject: (
    name: string,
    nodes: SchematicNode[],
    wires: SchematicWire[]
  ) => void;
}

const NODE_W = 128;
const CANVAS_W = 1080;
const CANVAS_H = 540;

const PALETTE_GROUPS: {
  title: string;
  items: { kind: SchematicNodeKind; label: string; keywords: string }[];
}[] = [
  {
    title: 'Sources',
    items: [
      { kind: 'INPUT_SWITCH', label: 'Toggle Switch', keywords: 'switch input toggle binary' },
      { kind: 'CLOCK_SOURCE', label: 'Clock 1Hz', keywords: 'clock pulse osc generator' },
      { kind: 'CONST_HIGH', label: 'Logic HIGH (1)', keywords: 'vcc high 1 constant' },
      { kind: 'CONST_LOW', label: 'Logic LOW (0)', keywords: 'gnd low 0 constant' },
    ],
  },
  {
    title: 'Logic Gates',
    items: [
      { kind: 'GATE_AND', label: 'AND Gate', keywords: 'and gate 7408' },
      { kind: 'GATE_OR', label: 'OR Gate', keywords: 'or gate 7432' },
      { kind: 'GATE_NOT', label: 'NOT Inverter', keywords: 'not inverter 7404' },
      { kind: 'GATE_NAND', label: 'NAND Gate', keywords: 'nand universal 7400' },
      { kind: 'GATE_NOR', label: 'NOR Gate', keywords: 'nor universal 7402' },
      { kind: 'GATE_XOR', label: 'XOR Gate', keywords: 'xor exclusive 7486' },
      { kind: 'GATE_XNOR', label: 'XNOR Gate', keywords: 'xnor equivalence' },
      { kind: 'GATE_TRISTATE', label: 'Tri-State Buffer', keywords: 'tristate buffer high-z' },
    ],
  },
  {
    title: 'Flip-Flops & Outputs',
    items: [
      { kind: 'FF_D', label: 'D Flip-Flop', keywords: 'd flip flop sequential 7474' },
      { kind: 'FF_JK', label: 'JK Flip-Flop', keywords: 'jk flip flop sequential 7476' },
      { kind: 'FF_T', label: 'T Flip-Flop', keywords: 't toggle flip flop counter' },
      { kind: 'FF_SR', label: 'SR Flip-Flop', keywords: 'sr set reset latch' },
      { kind: 'OUTPUT_LED', label: 'LED Indicator', keywords: 'led output lamp indicator' },
      { kind: 'LOGIC_PROBE', label: 'Logic Probe', keywords: 'probe meter test state' },
      { kind: 'SEVEN_SEGMENT', label: '7-Segment BCD', keywords: 'seven segment display bcd hex' },
    ],
  },
];

function getPortPosition(
  node: SchematicNode,
  portId: string
): { x: number; y: number } {
  const ports = getSchematicPorts(node.kind);
  const leftPorts = ports.filter((p) => p.side === 'left');
  const rightPorts = ports.filter((p) => p.side === 'right');
  const height = Math.max(58, Math.max(leftPorts.length, rightPorts.length) * 24 + 24);

  const lIdx = leftPorts.findIndex((p) => p.id === portId);
  if (lIdx >= 0) {
    const step = height / (leftPorts.length + 1);
    return { x: node.x, y: node.y + step * (lIdx + 1) };
  }
  const rIdx = rightPorts.findIndex((p) => p.id === portId);
  const step = height / (rightPorts.length + 1);
  return { x: node.x + NODE_W, y: node.y + step * (rIdx + 1) };
}

function bcdToSegments(b3: LogicState, b2: LogicState, b1: LogicState, b0: LogicState) {
  const val =
    (b3 === '1' ? 8 : 0) +
    (b2 === '1' ? 4 : 0) +
    (b1 === '1' ? 2 : 0) +
    (b0 === '1' ? 1 : 0);
  const map: Record<number, string[]> = {
    0: ['a', 'b', 'c', 'd', 'e', 'f'],
    1: ['b', 'c'],
    2: ['a', 'b', 'd', 'e', 'g'],
    3: ['a', 'b', 'c', 'd', 'g'],
    4: ['b', 'c', 'f', 'g'],
    5: ['a', 'c', 'd', 'f', 'g'],
    6: ['a', 'c', 'd', 'e', 'f', 'g'],
    7: ['a', 'b', 'c'],
    8: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    9: ['a', 'b', 'c', 'd', 'f', 'g'],
    10: ['a', 'b', 'c', 'e', 'f', 'g'],
    11: ['c', 'd', 'e', 'f', 'g'],
    12: ['a', 'd', 'e', 'f'],
    13: ['b', 'c', 'd', 'e', 'g'],
    14: ['a', 'd', 'e', 'f', 'g'],
    15: ['a', 'e', 'f', 'g'],
  };
  const segs: Record<string, boolean> = {};
  for (const s of map[val] ?? []) segs[s] = true;
  return { segs, val };
}

export function CircuitSimulatorView({
  initialNodes,
  initialWires,
  projectName,
  onSaveProject,
}: CircuitSimulatorViewProps) {
  const [name, setName] = useState(projectName);
  const [nodes, setNodes] = useState<SchematicNode[]>(
    initialNodes ?? SCHEMATIC_PRESETS[0].nodes
  );
  const [wires, setWires] = useState<SchematicWire[]>(
    initialWires ?? SCHEMATIC_PRESETS[0].wires
  );
  const [running, setRunning] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [pendingWireFrom, setPendingWireFrom] = useState<{
    nodeId: string;
    portId: string;
  } | null>(null);
  const [cursorSvgPos, setCursorSvgPos] = useState<{ x: number; y: number } | null>(
    null
  );
  const [saveNotice, setSaveNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // Collapsible sidebars & fullscreen mode
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Zoom & Pan
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  // Undo / Redo stacks
  const [history, setHistory] = useState<
    { nodes: SchematicNode[]; wires: SchematicWire[] }[]
  >([]);
  const [future, setFuture] = useState<
    { nodes: SchematicNode[]; wires: SchematicWire[] }[]
  >([]);

  const commitState = useCallback(
    (nextNodes: SchematicNode[], nextWires: SchematicWire[]) => {
      setHistory((h) => [...h.slice(-30), { nodes, wires }]);
      setFuture([]);
      setNodes(nextNodes);
      setWires(nextWires);
    },
    [nodes, wires]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setFuture((f) => [{ nodes, wires }, ...f]);
    setHistory((h) => h.slice(0, -1));
    setNodes(prev.nodes);
    setWires(prev.wires);
  }, [history, nodes, wires]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setHistory((h) => [...h, { nodes, wires }]);
    setFuture((f) => f.slice(1));
    setNodes(next.nodes);
    setWires(next.wires);
  }, [future, nodes, wires]);

  // Waveform history: array of snapshots per channel
  const [waveHistory, setWaveHistory] = useState<Record<string, LogicState[]>>({});

  // Node dragging state
  const dragRef = useRef<{
    nodeId: string;
    offsetX: number;
    offsetY: number;
    startNodes: SchematicNode[];
    moved: boolean;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const finishNodeDrag = useCallback(() => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag && drag.moved) {
      setHistory((h) => [...h.slice(-30), { nodes: drag.startNodes, wires }]);
      setFuture([]);
    }
  }, [wires]);

  useEffect(() => {
    const onWindowPointerUp = () => {
      if (dragRef.current) finishNodeDrag();
      panDragRef.current = null;
    };
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    return () => {
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
    };
  }, [finishNodeDrag]);

  useEffect(() => {
    if (initialNodes) setNodes(initialNodes);
    if (initialWires) setWires(initialWires);
    setName(projectName);
  }, [initialNodes, initialWires, projectName]);

  const sim = useMemo(
    () => simulateSchematic(nodes, wires, running),
    [nodes, wires, running]
  );

  // Sync sequential flip-flop state after edge transitions
  useEffect(() => {
    if (!running) return;
    const changed = sim.nextNodes.some(
      (n, idx) =>
        n.qState !== nodes[idx]?.qState || n.prevClk !== nodes[idx]?.prevClk
    );
    if (changed) {
      setNodes(sim.nextNodes);
    }
  }, [sim.nextNodes, nodes, running]);

  // Clock generator auto-tick & waveform capture
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setNodes((prev) =>
        prev.map((n) =>
          n.kind === 'CLOCK_SOURCE'
            ? { ...n, state: n.state === '1' ? '0' : '1' }
            : n
        )
      );
      setWaveHistory((prev) => {
        const next: Record<string, LogicState[]> = {};
        const watched = nodes.filter(
          (n) =>
            n.kind === 'CLOCK_SOURCE' ||
            n.kind === 'INPUT_SWITCH' ||
            n.kind === 'OUTPUT_LED' ||
            n.kind === 'LOGIC_PROBE' ||
            n.kind === 'FF_D' ||
            n.kind === 'FF_T' ||
            n.kind === 'FF_JK'
        );
        for (const n of watched) {
          const val =
            n.kind === 'OUTPUT_LED' || n.kind === 'LOGIC_PROBE'
              ? sim.portValues[`${n.id}:in0`] ?? 'Z'
              : n.kind.startsWith('FF_')
                ? sim.portValues[`${n.id}:q`] ?? '0'
                : sim.portValues[`${n.id}:out`] ?? '0';
          const arr = prev[n.label] ?? [];
          next[n.label] = [...arr.slice(-31), val];
        }
        return next;
      });
    }, 700);
    return () => clearInterval(timer);
  }, [running, nodes, sim.portValues]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (inInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key === 'Escape') {
        setPendingWireFrom(null);
        setSelectedWireId(null);
        if (isFullscreen) setIsFullscreen(false);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedWireId) {
          commitState(
            nodes,
            wires.filter((w) => w.id !== selectedWireId)
          );
          setSelectedWireId(null);
        } else if (selectedNodeId) {
          commitState(
            nodes.filter((n) => n.id !== selectedNodeId),
            wires.filter(
              (w) =>
                w.fromNodeId !== selectedNodeId && w.toNodeId !== selectedNodeId
            )
          );
          setSelectedNodeId(null);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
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
  }, [
    selectedWireId,
    selectedNodeId,
    nodes,
    wires,
    commitState,
    handleUndo,
    handleRedo,
    isFullscreen,
  ]);

  const toSvgCoords = useCallback((clientX: number, clientY: number) => {
    if (!svgRef.current) return { x: 0, y: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    if (
      !Number.isFinite(clientX) ||
      !Number.isFinite(clientY) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return { x: CANVAS_W / 2, y: CANVAS_H / 2 };
    }
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((clientY - rect.top) / rect.height) * CANVAS_H,
    };
  }, []);

  const addNodeAt = useCallback(
    (kind: SchematicNodeKind, label: string, x?: number, y?: number) => {
      const newNode: SchematicNode = {
        id: `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        kind,
        label,
        x:
          x !== undefined
            ? Math.max(16, Math.min(CANVAS_W - NODE_W - 16, Math.round(x)))
            : 180 + (nodes.length % 5) * 44,
        y:
          y !== undefined
            ? Math.max(16, Math.min(CANVAS_H - 90, Math.round(y)))
            : 90 + (nodes.length % 4) * 58,
        state: '0',
        qState: '0',
        prevClk: '0',
      };
      commitState([...nodes, newNode], wires);
      setSelectedNodeId(newNode.id);
      setSelectedWireId(null);
    },
    [nodes, wires, commitState]
  );

  const handlePortClick = (
    nodeId: string,
    portId: string,
    side: 'left' | 'right'
  ) => {
    if (side === 'right') {
      setPendingWireFrom({ nodeId, portId });
      setSelectedWireId(null);
    } else if (pendingWireFrom && pendingWireFrom.nodeId !== nodeId) {
      const newWire: SchematicWire = {
        id: `sw-${Date.now().toString(36)}`,
        fromNodeId: pendingWireFrom.nodeId,
        fromPort: pendingWireFrom.portId,
        toNodeId: nodeId,
        toPort: portId,
      };
      commitState(nodes, [
        ...wires.filter((w) => !(w.toNodeId === nodeId && w.toPort === portId)),
        newWire,
      ]);
      setPendingWireFrom(null);
      setSelectedWireId(newWire.id);
    }
  };

  const stepClock = () => {
    setNodes((prev) =>
      prev.map((n) =>
        n.kind === 'CLOCK_SOURCE'
          ? { ...n, state: n.state === '1' ? '0' : '1' }
          : n
      )
    );
  };

  const resetSequential = () => {
    setNodes((prev) =>
      prev.map((n) =>
        n.kind.startsWith('FF_')
          ? { ...n, qState: '0', prevClk: '0' }
          : n.kind === 'CLOCK_SOURCE'
            ? { ...n, state: '0' }
            : n
      )
    );
    setWaveHistory({});
  };

  const handleClearCanvas = () => {
    commitState([], []);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setPendingWireFrom(null);
    setWaveHistory({});
    setConfirmClear(false);
  };

  const handleFitToScreen = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const exportSchematicJson = () => {
    const blob = new Blob([JSON.stringify({ name, nodes, wires }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSchematicPng = () => {
    if (!svgRef.current) return;
    const svgClone = svgRef.current.cloneNode(true) as SVGSVGElement;
    svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svgClone.setAttribute('width', String(CANVAS_W));
    svgClone.setAttribute('height', String(CANVAS_H));
    const xml = new XMLSerializer().serializeToString(svgClone);
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = CANVAS_W * 1.5;
      canvas.height = CANVAS_H * 1.5;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#080B12';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-schematic.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const duplicateSelectedNode = () => {
    if (!selectedNode) return;
    const copy: SchematicNode = {
      ...selectedNode,
      id: `n-${Date.now().toString(36)}`,
      label: `${selectedNode.label} Copy`,
      x: Math.min(CANVAS_W - NODE_W - 16, selectedNode.x + 28),
      y: Math.min(CANVAS_H - 90, selectedNode.y + 28),
    };
    commitState([...nodes, copy], wires);
    setSelectedNodeId(copy.id);
  };

  const filteredGroups = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return PALETTE_GROUPS;
    return PALETTE_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.keywords.toLowerCase().includes(q)
      ),
    })).filter((g) => g.items.length > 0);
  }, [searchTerm]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const selectedWire = wires.find((w) => w.id === selectedWireId);

  const pendingOriginPos = useMemo(() => {
    if (!pendingWireFrom) return null;
    const node = nodes.find((n) => n.id === pendingWireFrom.nodeId);
    if (!node) return null;
    return getPortPosition(node, pendingWireFrom.portId);
  }, [pendingWireFrom, nodes]);

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-[#080B12] p-3 flex flex-col gap-3 overflow-hidden'
          : 'space-y-3'
      }
    >
      {/* Unified EDA Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setLeftOpen((o) => !o)}
            title={leftOpen ? 'Collapse Component Palette' : 'Expand Component Palette'}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-cyan-500 cursor-pointer"
          >
            {leftOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <input
            type="text"
            aria-label="Schematic Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-2.5 py-1 rounded-md text-sm font-semibold bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800 w-44 sm:w-52 truncate"
          />

          <button
            type="button"
            onClick={() => {
              onSaveProject(name, nodes, wires);
              setSaveNotice(true);
              setTimeout(() => setSaveNotice(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saveNotice ? 'Saved' : 'Save'}
          </button>

          <select
            aria-label="Load Schematic Preset"
            defaultValue=""
            onChange={(e) => {
              const p = SCHEMATIC_PRESETS.find((x) => x.id === e.target.value);
              if (p) {
                commitState(p.nodes, p.wires);
                setName(p.name);
                setWaveHistory({});
                setSelectedNodeId(null);
                setSelectedWireId(null);
              }
            }}
            className="px-2.5 py-1.5 rounded-md text-xs bg-slate-50 dark:bg-[#0D1220] border border-slate-300 dark:border-slate-700 max-w-[170px]"
          >
            <option value="" disabled>
              Load Preset...
            </option>
            {SCHEMATIC_PRESETS.map((p) => (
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
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Redo (Ctrl+Shift+Z)"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" />

          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border cursor-pointer ${
              running
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-[#00E5A0]'
                : 'border-slate-300 dark:border-slate-700 text-slate-500'
            }`}
          >
            {running ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {running ? 'Running' : 'Paused'}
          </button>

          <button
            type="button"
            onClick={stepClock}
            title="Step Clock Pulse"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            <StepForward className="w-3.5 h-3.5" />
            Step CLK
          </button>

          <button
            type="button"
            onClick={resetSequential}
            title="Reset Flip-Flops & Waveforms"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)))}
            title="Zoom Out"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono w-10 text-center text-slate-500">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.15).toFixed(2)))}
            title="Zoom In"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitToScreen}
            className="px-2 py-1.5 rounded-md text-xs border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            Fit
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-1 px-2 py-1 rounded-md border border-rose-500/50 bg-rose-500/10 text-xs">
              <span className="text-rose-500 font-medium">Clear?</span>
              <button
                type="button"
                onClick={handleClearCanvas}
                className="px-1.5 py-0.5 rounded bg-rose-500 text-white font-semibold cursor-pointer"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              title="Clear Schematic"
              className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:border-rose-500 hover:text-rose-500 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={exportSchematicPng}
            title="Export PNG Image"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={exportSchematicJson}
            title="Export JSON"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            title={isFullscreen ? 'Exit Full-Screen' : 'Full-Screen Workspace'}
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setRightOpen((o) => !o)}
            title={rightOpen ? 'Collapse Node Inspector' : 'Expand Node Inspector'}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-cyan-500 cursor-pointer"
          >
            {rightOpen ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Main Collapsible 3-Pane Schematic Workspace */}
      <div className="flex gap-3 flex-1 min-h-0">
        {/* Left Collapsible Component Palette */}
        {leftOpen && (
          <aside className="w-64 shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3 flex flex-col gap-3 max-h-[580px]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search gates, flip-flops..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800 focus:border-cyan-500 outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
              {filteredGroups.map((grp) => (
                <div key={grp.title} className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    {grp.title}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {grp.items.map((it) => (
                      <button
                        key={it.kind}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            'application/logiclab-node',
                            JSON.stringify({ kind: it.kind, label: it.label })
                          );
                        }}
                        onClick={() => addNodeAt(it.kind, it.label)}
                        className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1220] hover:border-cyan-500 text-xs text-left flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate font-medium">{it.label}</span>
                        <Plus className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </aside>
        )}

        {/* Center Interactive Schematic Canvas */}
        <div
          className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080B12] lab-grid-bg relative overflow-hidden flex flex-col"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const raw = e.dataTransfer.getData('application/logiclab-node');
            if (!raw) return;
            try {
              const spec = JSON.parse(raw) as {
                kind: SchematicNodeKind;
                label: string;
              };
              const pt = toSvgCoords(e.clientX, e.clientY);
              addNodeAt(spec.kind, spec.label, pt.x - NODE_W / 2, pt.y - 30);
            } catch {
              // ignore invalid drop payload
            }
          }}
        >
          {pendingWireFrom && (
            <div className="absolute top-3 left-3 z-20 px-3 py-1.5 rounded-md bg-cyan-500/20 border border-cyan-500/40 text-xs font-mono text-cyan-700 dark:text-[#00D9FF] flex items-center gap-3">
              <span>Click any left-side input port to connect (Esc/Right-click cancels)</span>
              <button
                type="button"
                onClick={() => setPendingWireFrom(null)}
                className="underline cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <div
            className="flex-1 overflow-hidden relative"
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.08 : -0.08;
                setZoom((z) => Math.max(0.55, Math.min(2.4, +(z + delta).toFixed(2))));
              }
            }}
            onPointerDown={(e) => {
              if (spacePressed || e.button === 1) {
                e.preventDefault();
                panDragRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  origPanX: pan.x,
                  origPanY: pan.y,
                };
              } else {
                setSelectedNodeId(null);
                setSelectedWireId(null);
              }
            }}
            onPointerMove={(e) => {
              if (panDragRef.current) {
                setPan({
                  x: panDragRef.current.origPanX + (e.clientX - panDragRef.current.startX),
                  y: panDragRef.current.origPanY + (e.clientY - panDragRef.current.startY),
                });
              }
            }}
            onPointerUp={() => {
              panDragRef.current = null;
            }}
            onContextMenu={(e) => {
              if (pendingWireFrom) {
                e.preventDefault();
                setPendingWireFrom(null);
              }
            }}
            style={{ cursor: spacePressed ? 'grab' : 'default' }}
          >
            <div
              className="w-full h-full flex items-center justify-center origin-center transition-transform duration-75"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
            >
              <svg
                ref={svgRef}
                viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                className={`w-full ${isFullscreen ? 'h-[66vh]' : 'h-[500px]'} select-none`}
                onPointerMove={(e) => {
                  const pt = toSvgCoords(e.clientX, e.clientY);
                  if (pendingWireFrom) {
                    setCursorSvgPos(pt);
                  }
                  if (!dragRef.current) return;
                  if (e.buttons === 0) {
                    finishNodeDrag();
                    return;
                  }
                  const { nodeId, offsetX, offsetY } = dragRef.current;
                  dragRef.current.moved = true;
                  setNodes((prev) =>
                    prev.map((n) =>
                      n.id === nodeId
                        ? {
                            ...n,
                            x: Math.max(10, Math.min(CANVAS_W - NODE_W - 10, Math.round(pt.x - offsetX))),
                            y: Math.max(10, Math.min(CANVAS_H - 90, Math.round(pt.y - offsetY))),
                          }
                        : n
                    )
                  );
                }}
                onPointerUp={finishNodeDrag}
                onPointerCancel={finishNodeDrag}
              >
                {/* Live Dashed Wire Preview */}
                {pendingOriginPos && cursorSvgPos && (
                  <path
                    d={`M ${pendingOriginPos.x} ${pendingOriginPos.y} C ${(pendingOriginPos.x + cursorSvgPos.x) / 2} ${pendingOriginPos.y}, ${(pendingOriginPos.x + cursorSvgPos.x) / 2} ${cursorSvgPos.y}, ${cursorSvgPos.x} ${cursorSvgPos.y}`}
                    fill="none"
                    stroke="#00D9FF"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                    className="pointer-events-none"
                  />
                )}

                {/* Connected Signal Wires */}
                {wires.map((w) => {
                  const fromN = nodes.find((n) => n.id === w.fromNodeId);
                  const toN = nodes.find((n) => n.id === w.toNodeId);
                  if (!fromN || !toN) return null;
                  const p1 = getPortPosition(fromN, w.fromPort);
                  const p2 = getPortPosition(toN, w.toPort);
                  const val = sim.wireValues[w.id] ?? 'Z';
                  const isWireSel = w.id === selectedWireId;
                  const stroke = isWireSel
                    ? '#00D9FF'
                    : val === '1'
                      ? '#00E5A0'
                      : val === 'X'
                        ? '#FF5277'
                        : val === 'Z'
                          ? '#FFB84D'
                          : '#475569';
                  const midX = (p1.x + p2.x) / 2;
                  const d = `M ${p1.x} ${p1.y} C ${midX} ${p1.y}, ${midX} ${p2.y}, ${p2.x} ${p2.y}`;
                  return (
                    <g
                      key={w.id}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedWireId(w.id);
                        setSelectedNodeId(null);
                      }}
                      className="cursor-pointer"
                    >
                      <path d={d} fill="none" stroke="transparent" strokeWidth="14" />
                      <path
                        d={d}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={isWireSel ? '4' : '2.6'}
                      />
                    </g>
                  );
                })}

                {/* Schematic Nodes */}
                {nodes.map((node) => {
                  const ports = getSchematicPorts(node.kind);
                  const leftPorts = ports.filter((p) => p.side === 'left');
                  const rightPorts = ports.filter((p) => p.side === 'right');
                  const h = Math.max(
                    58,
                    Math.max(leftPorts.length, rightPorts.length) * 24 + 24
                  );
                  const isSel = node.id === selectedNodeId;
                  const ledVal =
                    node.kind === 'OUTPUT_LED' || node.kind === 'LOGIC_PROBE'
                      ? sim.portValues[`${node.id}:in0`] ?? 'Z'
                      : undefined;

                  const bcdInfo =
                    node.kind === 'SEVEN_SEGMENT'
                      ? bcdToSegments(
                          sim.portValues[`${node.id}:b3`] ?? '0',
                          sim.portValues[`${node.id}:b2`] ?? '0',
                          sim.portValues[`${node.id}:b1`] ?? '0',
                          sim.portValues[`${node.id}:b0`] ?? '0'
                        )
                      : null;

                  return (
                    <g key={node.id}>
                      <rect
                        x={node.x}
                        y={node.y}
                        width={NODE_W}
                        height={h}
                        rx="8"
                        className="fill-white dark:fill-[#111827] cursor-move"
                        stroke={
                          isSel
                            ? '#00D9FF'
                            : ledVal === '1'
                              ? '#00E5A0'
                              : '#334155'
                        }
                        strokeWidth={isSel ? '2.2' : '1.4'}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          if (spacePressed) return;
                          setSelectedNodeId(node.id);
                          setSelectedWireId(null);
                          const pt = toSvgCoords(e.clientX, e.clientY);
                          dragRef.current = {
                            nodeId: node.id,
                            offsetX: pt.x - node.x,
                            offsetY: pt.y - node.y,
                            startNodes: nodes,
                            moved: false,
                          };
                        }}
                      />

                      <text
                        x={node.x + NODE_W / 2}
                        y={node.y + 18}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="700"
                        className="fill-slate-900 dark:fill-slate-100 pointer-events-none"
                      >
                        {node.label}
                      </text>

                      {node.kind === 'INPUT_SWITCH' && (
                        <g
                          onClick={(e) => {
                            e.stopPropagation();
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === node.id
                                  ? { ...n, state: n.state === '1' ? '0' : '1' }
                                  : n
                              )
                            );
                          }}
                          className="cursor-pointer"
                        >
                          <rect
                            x={node.x + 32}
                            y={node.y + 26}
                            width="64"
                            height="21"
                            rx="4"
                            fill={node.state === '1' ? '#00D9FF' : '#334155'}
                          />
                          <text
                            x={node.x + 64}
                            y={node.y + 40}
                            textAnchor="middle"
                            fontSize="10"
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight="700"
                            fill={node.state === '1' ? '#080B12' : '#E2E8F0'}
                          >
                            {node.state === '1' ? 'HIGH (1)' : 'LOW (0)'}
                          </text>
                        </g>
                      )}

                      {node.kind === 'CLOCK_SOURCE' && (
                        <text
                          x={node.x + NODE_W / 2}
                          y={node.y + 41}
                          textAnchor="middle"
                          fontSize="11"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="700"
                          fill={node.state === '1' ? '#FFB84D' : '#64748B'}
                          className="pointer-events-none"
                        >
                          CLK: {node.state}
                        </text>
                      )}

                      {node.kind === 'OUTPUT_LED' && (
                        <g className="pointer-events-none">
                          {ledVal === '1' && (
                            <circle
                              cx={node.x + NODE_W / 2}
                              cy={node.y + 38}
                              r="15"
                              fill="#00E5A0"
                              opacity="0.24"
                            />
                          )}
                          <circle
                            cx={node.x + NODE_W / 2}
                            cy={node.y + 38}
                            r="10"
                            fill={
                              ledVal === '1'
                                ? '#00E5A0'
                                : ledVal === 'X'
                                  ? '#FF5277'
                                  : '#334155'
                            }
                          />
                        </g>
                      )}

                      {node.kind === 'LOGIC_PROBE' && (
                        <text
                          x={node.x + NODE_W / 2}
                          y={node.y + 41}
                          textAnchor="middle"
                          fontSize="12"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="700"
                          fill={
                            ledVal === '1'
                              ? '#00E5A0'
                              : ledVal === 'X'
                                ? '#FF5277'
                                : '#94A3B8'
                          }
                          className="pointer-events-none"
                        >
                          [{ledVal}]
                        </text>
                      )}

                      {bcdInfo && (
                        <text
                          x={node.x + NODE_W / 2}
                          y={node.y + 66}
                          textAnchor="middle"
                          fontSize="24"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="700"
                          fill="#00D9FF"
                          className="pointer-events-none"
                        >
                          {bcdInfo.val.toString(16).toUpperCase()}
                        </text>
                      )}

                      {/* Interactive Signal Ports */}
                      {ports.map((p) => {
                        const pos = getPortPosition(node, p.id);
                        const pVal = sim.portValues[`${node.id}:${p.id}`] ?? 'Z';
                        const isWireOrigin =
                          pendingWireFrom?.nodeId === node.id &&
                          pendingWireFrom?.portId === p.id;
                        const isValidTarget =
                          pendingWireFrom &&
                          pendingWireFrom.nodeId !== node.id &&
                          p.side === 'left';
                        return (
                          <g
                            key={p.id}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePortClick(node.id, p.id, p.side);
                            }}
                            className="cursor-crosshair"
                          >
                            <circle cx={pos.x} cy={pos.y} r="10" fill="transparent" />
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r={isWireOrigin || isValidTarget ? '6.8' : '5.5'}
                              fill={
                                isWireOrigin
                                  ? '#00D9FF'
                                  : isValidTarget
                                    ? '#38BDF8'
                                    : pVal === '1'
                                      ? '#00E5A0'
                                      : pVal === 'X'
                                        ? '#FF5277'
                                        : '#475569'
                              }
                              stroke={isWireOrigin || isValidTarget ? '#FFFFFF' : '#0F172A'}
                              strokeWidth="1.4"
                            />
                            <text
                              x={p.side === 'left' ? pos.x + 10 : pos.x - 10}
                              y={pos.y + 3}
                              textAnchor={p.side === 'left' ? 'start' : 'end'}
                              fontSize="8.5"
                              fontFamily="JetBrains Mono, monospace"
                              className="fill-slate-500 dark:fill-slate-400 pointer-events-none"
                            >
                              {p.label}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0D1220]/90 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
            <span>
              Nodes: {nodes.length} · Wires: {wires.length}
            </span>
            <span>
              Click output port (right) → input port (left) to wire · Hold Space+Drag to pan · Wheel to zoom
            </span>
          </div>
        </div>

        {/* Right Collapsible Node & Wire Inspector */}
        {rightOpen && (
          <aside className="w-72 shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-4 overflow-y-auto max-h-[580px]">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {selectedWire ? 'Wire Properties' : 'Node Inspector'}
              </h2>
              {selectedNode && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={duplicateSelectedNode}
                    title="Duplicate Node"
                    className="p-1.5 rounded border border-slate-300 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      commitState(
                        nodes.filter((n) => n.id !== selectedNode.id),
                        wires.filter(
                          (w) =>
                            w.fromNodeId !== selectedNode.id &&
                            w.toNodeId !== selectedNode.id
                        )
                      );
                      setSelectedNodeId(null);
                    }}
                    className="p-1.5 rounded border border-rose-500/40 text-rose-500 cursor-pointer"
                    title="Delete Node"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {selectedWire && (
                <button
                  type="button"
                  onClick={() => {
                    commitState(
                      nodes,
                      wires.filter((w) => w.id !== selectedWire.id)
                    );
                    setSelectedWireId(null);
                  }}
                  className="p-1.5 rounded border border-rose-500/40 text-rose-500 cursor-pointer"
                  title="Delete Wire"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {selectedWire ? (
              <div className="space-y-3 text-xs font-mono">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">From:</span>
                    <span>
                      {nodes.find((n) => n.id === selectedWire.fromNodeId)?.label ?? selectedWire.fromNodeId} : {selectedWire.fromPort}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">To:</span>
                    <span>
                      {nodes.find((n) => n.id === selectedWire.toNodeId)?.label ?? selectedWire.toNodeId} : {selectedWire.toPort}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-slate-500">Signal:</span>
                    <LogicStateBadge state={sim.wireValues[selectedWire.id] ?? 'Z'} compact />
                  </div>
                </div>
              </div>
            ) : selectedNode ? (
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Label</label>
                  <input
                    type="text"
                    value={selectedNode.label}
                    onChange={(e) =>
                      setNodes((prev) =>
                        prev.map((n) =>
                          n.id === selectedNode.id ? { ...n, label: e.target.value } : n
                        )
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded text-xs font-mono bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                  />
                </div>

                {selectedNode.kind === 'SEVEN_SEGMENT' && (
                  <div className="flex justify-center py-2">
                    <SevenSegmentSVG
                      segments={
                        bcdToSegments(
                          sim.portValues[`${selectedNode.id}:b3`] ?? '0',
                          sim.portValues[`${selectedNode.id}:b2`] ?? '0',
                          sim.portValues[`${selectedNode.id}:b1`] ?? '0',
                          sim.portValues[`${selectedNode.id}:b0`] ?? '0'
                        ).segs
                      }
                    />
                  </div>
                )}

                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-medium text-slate-500">Live Port States</div>
                  {getSchematicPorts(selectedNode.kind).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-xs font-mono"
                    >
                      <span>
                        {p.label} ({p.side === 'left' ? 'IN' : 'OUT'})
                      </span>
                      <LogicStateBadge
                        state={sim.portValues[`${selectedNode.id}:${p.id}`] ?? 'Z'}
                        compact
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
                <p>
                  Drag components from the left palette or click to add them to the canvas.
                </p>
                <p>
                  Click an output port (right side) then click any input port (left side) to create a connection. Click any wire to inspect or delete it.
                </p>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Live Waveform Oscilloscope Tray */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-600 dark:text-[#00D9FF]" />
            Logic Analyzer Waveform Monitor
          </h2>
          <button
            type="button"
            onClick={() => setWaveHistory({})}
            className="text-xs font-mono text-slate-500 hover:text-cyan-500 cursor-pointer"
          >
            Clear Trace
          </button>
        </div>

        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {Object.entries(waveHistory).map(([label, trace]) => {
            const w = 640;
            const step = w / 32;
            const path = trace
              .map((val, idx) => {
                const x1 = idx * step;
                const x2 = (idx + 1) * step;
                const y = val === '1' ? 6 : 24;
                if (idx === 0) return `M ${x1} ${y} L ${x2} ${y}`;
                const prevY = trace[idx - 1] === '1' ? 6 : 24;
                return `${prevY !== y ? `L ${x1} ${y}` : ''} L ${x2} ${y}`;
              })
              .join(' ');
            return (
              <div
                key={label}
                className="flex items-center gap-3 px-3 py-1 rounded bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800"
              >
                <span className="w-24 text-xs font-mono font-semibold truncate text-slate-700 dark:text-slate-300">
                  {label}
                </span>
                <svg viewBox="0 0 640 30" className="flex-1 h-6">
                  <path d={path} fill="none" stroke="#00D9FF" strokeWidth="2" />
                </svg>
                <span className="w-8 text-right text-xs font-mono text-emerald-500">
                  {trace[trace.length - 1] ?? '0'}
                </span>
              </div>
            );
          })}
          {Object.keys(waveHistory).length === 0 && (
            <div className="text-xs font-mono text-slate-500 py-2 text-center">
              Press Running to capture live timing waveforms from inputs, clocks, flip-flops, and LEDs.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
