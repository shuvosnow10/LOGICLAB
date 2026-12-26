import {
  formatReadableHoleName,
  getComponentPinPlacements,
  getPanelTerminalLabel,
} from '../engine/breadboardEngine';
import { ExperimentCheckResult } from '../engine/experimentTypes';
import { getICById } from '../engine/icLibraryData';
import {
  BoardId,
  BreadboardComponent,
  BreadboardSimulationResult,
  BreadboardWire,
  DIPPinCount,
  HoleId,
  KitType,
  LogicState,
  PanelTerminalId,
  TrainerPanelState,
} from '../types/electronics';

export const MAX_CONTEXT_BYTES = 12 * 1024;

export interface BuildCircuitContextInput {
  mode:
    | { kind: 'free' }
    | { kind: 'experiment'; experimentId: string; title: string };
  kit?: KitType;
  powerOn: boolean;
  railPowerEnabled: boolean;
  trainerState: TrainerPanelState;
  components: BreadboardComponent[];
  wires: BreadboardWire[];
  simResult: BreadboardSimulationResult;
  selectedComponentId: string | null;
  lastCheckResult?: ExperimentCheckResult | null;
}

export interface CircuitSnapshotICPin {
  pin: number;
  name: string;
  dir: string;
  net: string | null;
  state: LogicState;
}

export interface CircuitSnapshotIC {
  id: string;
  label: string;
  partNumber: string;
  icId: string | null;
  board: BoardId;
  col: number;
  power: {
    hasVcc: boolean;
    hasGnd: boolean;
    powered: boolean;
  };
  pins?: CircuitSnapshotICPin[];
}

export interface CircuitSnapshotNet {
  net: string;
  state: LogicState;
  endpoints: string[];
}

export interface CircuitSnapshotCatalogEntry {
  id: string;
  number: string;
  displayName?: string;
  name: string;
  pinCount: DIPPinCount;
  pins: Array<{
    pin: number;
    name: string;
    dir: string;
    activeLow?: boolean;
    desc?: string;
  }>;
  functionTable: {
    headers: string[];
    rows: string[][];
  };
  functionTableNote?: string;
}

export interface CircuitSnapshot {
  kit: KitType;
  mode:
    | { kind: 'free' }
    | { kind: 'experiment'; experimentId: string; title: string };
  power: {
    powerOn: boolean;
    railPowerEnabled: boolean;
  };
  clock: {
    mode: string;
    hz: number;
    running: boolean;
    state: '0' | '1';
    pulseA: '0' | '1';
    pulseB: '0' | '1';
  };
  ics: CircuitSnapshotIC[];
  panel: {
    switches: Record<string, '0' | '1'>;
    leds: Record<string, LogicState>;
    sevenSeg: {
      blank: boolean;
      value: string | null;
      inputs: {
        a: LogicState;
        b: LogicState;
        c: LogicState;
        d: LogicState;
        dp: LogicState;
      };
    };
  };
  nets: CircuitSnapshotNet[];
  diagnostics: {
    items: Array<{
      severity: 'error' | 'warning' | 'info';
      title: string;
      message: string;
      componentId?: string;
    }>;
    shortCircuit: boolean;
    oscillation: boolean;
    raceDetected: boolean;
  };
  selectedComponent: {
    id: string;
    label: string;
    kind: string;
    icId?: string;
    col: number;
    row: string;
  } | null;
  lastCheckResult: {
    passed: boolean;
    passedCases: number;
    totalCases: number;
    summary: string;
    failedRows: string[];
    diagnostics: string[];
  } | null;
  catalog: CircuitSnapshotCatalogEntry[];
  truncated: boolean;
}

const textEncoder = new TextEncoder();

export function utf8ByteLength(str: string): number {
  return textEncoder.encode(str).length;
}

function getComponentShortTag(comp: BreadboardComponent, fallbackIdx: number): string {
  const raw = (comp.label ?? '').trim();
  if (raw) {
    const prefix = raw.split(':')[0]?.trim();
    if (prefix) return prefix;
  }
  return `U${fallbackIdx + 1}`;
}

function formatPanelTerminalEndpoint(id: PanelTerminalId): string {
  if (id.startsWith('P:SW_')) {
    const idx = id.slice('P:SW_'.length);
    return `S${idx}.out`;
  }
  if (id.startsWith('P:LED_')) {
    const idx = id.slice('P:LED_'.length);
    return `L${idx}.in`;
  }
  switch (id) {
    case 'P:VCC_POST':
      return '+5V.out';
    case 'P:GND_POST':
      return 'GND.out';
    case 'P:HIGH_SOCK':
      return 'HIGH.out';
    case 'P:LOW_SOCK':
      return 'LOW.out';
    case 'P:CLK_OUT':
      return 'CLK.out';
    case 'P:PULSE_A_Q':
      return 'PULSE_A.Q';
    case 'P:PULSE_A_QB':
      return 'PULSE_A./Q';
    case 'P:PULSE_B_Q':
      return 'PULSE_B.Q';
    case 'P:PULSE_B_QB':
      return 'PULSE_B./Q';
    case 'P:SEG_A':
      return '7SEG.A';
    case 'P:SEG_B':
      return '7SEG.B';
    case 'P:SEG_C':
      return '7SEG.C';
    case 'P:SEG_D':
      return '7SEG.D';
    case 'P:SEG_DP':
      return '7SEG.DP';
    default:
      return getPanelTerminalLabel(id);
  }
}

function formatBoardHoleEndpoint(holeId: HoleId): string {
  if (holeId.startsWith('P:')) {
    return formatPanelTerminalEndpoint(holeId as PanelTerminalId);
  }
  if (holeId.startsWith('BB2-') || holeId.startsWith('BB3-')) {
    return formatReadableHoleName(holeId);
  }
  if (holeId.startsWith('T:')) {
    const [, col, row] = holeId.split(':');
    return `${col}${row}`;
  }
  if (holeId.startsWith('R:')) {
    const [, rail, col] = holeId.split(':');
    return `${rail}:${col}`;
  }
  return holeId;
}

export function buildCircuitContext(
  input: BuildCircuitContextInput
): CircuitSnapshot {
  const {
    mode,
    kit = 'standard',
    powerOn,
    railPowerEnabled,
    trainerState,
    components,
    wires,
    simResult,
    selectedComponentId,
    lastCheckResult,
  } = input;

  // Map component pins -> readable names & collect IC snapshots
  const holeToPinEndpoints = new Map<string, string[]>();
  const ics: CircuitSnapshotIC[] = [];
  const seenCatalogIds = new Set<string>();
  const catalog: CircuitSnapshotCatalogEntry[] = [];

  components.forEach((comp, idx) => {
    const tag = getComponentShortTag(comp, idx);
    const boardId: BoardId = comp.boardId ?? 'core';
    const boardTag = boardId === 'core' ? tag : `${boardId.toUpperCase()} ${tag}`;
    const placements = getComponentPinPlacements(comp);

    for (const pl of placements) {
      const list = holeToPinEndpoints.get(pl.holeId) ?? [];
      list.push(`${boardTag}.pin${pl.pinNumber}`);
      holeToPinEndpoints.set(pl.holeId, list);
    }

    if (comp.kind === 'IC') {
      const icDef = getICById(comp.icId);
      const pwr = simResult.poweredICs[comp.id];

      ics.push({
        id: comp.id,
        label: comp.label,
        partNumber: icDef?.number ?? comp.icId ?? 'IC',
        icId: comp.icId ?? null,
        board: boardId,
        col: comp.col,
        power: {
          hasVcc: Boolean(pwr?.hasVcc),
          hasGnd: Boolean(pwr?.hasGnd),
          powered: Boolean(pwr?.hasVcc && pwr?.hasGnd),
        },
        pins: placements.map((pl) => ({
          pin: pl.pinNumber,
          name: pl.pinName,
          dir: pl.direction,
          net: simResult.holeNets[pl.holeId] ?? null,
          state: simResult.pinStates[`${comp.id}:${pl.pinNumber}`] ?? 'Z',
        })),
      });

      if (icDef && !seenCatalogIds.has(icDef.id)) {
        seenCatalogIds.add(icDef.id);
        catalog.push({
          id: icDef.id,
          number: icDef.number,
          displayName: icDef.displayName,
          name: icDef.name,
          pinCount: icDef.pinCount,
          pins: icDef.pins.map((p) => ({
            pin: p.number,
            name: p.name,
            dir: p.direction,
            ...(p.activeLow ? { activeLow: true } : {}),
            desc: p.description,
          })),
          functionTable: {
            headers: [...icDef.functionTable.headers],
            rows: icDef.functionTable.rows.map((r) => [...r]),
          },
          ...(icDef.functionTableNote
            ? { functionTableNote: icDef.functionTableNote }
            : {}),
        });
      }
    }
  });

  // Track which holes are actively wired so we only report relevant jumper endpoints
  const wiredHoles = new Set<string>();
  for (const w of wires) {
    wiredHoles.add(w.from);
    wiredHoles.add(w.to);
  }

  // Build readable nets containing >= 2 logical endpoints
  const nets: CircuitSnapshotNet[] = [];
  for (const [netName, holes] of Object.entries(simResult.netHoles)) {
    const endpoints: string[] = [];
    const seenEndpoints = new Set<string>();
    const addEndpoint = (ep: string) => {
      if (!seenEndpoints.has(ep)) {
        seenEndpoints.add(ep);
        endpoints.push(ep);
      }
    };

    for (const h of holes) {
      const pinEps = holeToPinEndpoints.get(h);
      if (pinEps && pinEps.length > 0) {
        for (const ep of pinEps) addEndpoint(ep);
        continue;
      }
      if (h.startsWith('P:')) {
        if (wiredHoles.has(h) || holes.some((other) => holeToPinEndpoints.has(other))) {
          addEndpoint(formatPanelTerminalEndpoint(h as PanelTerminalId));
        }
        continue;
      }
      if (wiredHoles.has(h)) {
        addEndpoint(formatBoardHoleEndpoint(h));
      }
    }

    if (endpoints.length >= 2) {
      nets.push({
        net: netName,
        state: simResult.netStates[netName] ?? 'Z',
        endpoints,
      });
    }
  }

  const switches: Record<string, '0' | '1'> = {};
  for (let i = 0; i < 16; i++) {
    switches[`S${i}`] = trainerState.switches[i] ?? '0';
  }

  const leds: Record<string, LogicState> = {};
  for (const led of simResult.trainerOutputs.leds) {
    leds[`L${led.index}`] = led.state;
  }

  const selectedCompRaw = selectedComponentId
    ? components.find((c) => c.id === selectedComponentId) ?? null
    : null;

  const snapshot: CircuitSnapshot = {
    kit,
    mode:
      mode.kind === 'experiment'
        ? {
            kind: 'experiment',
            experimentId: mode.experimentId,
            title: mode.title,
          }
        : { kind: 'free' },
    power: {
      powerOn,
      railPowerEnabled,
    },
    clock: {
      mode: trainerState.clockMode ?? 'RUN',
      hz: trainerState.clockHz,
      running: trainerState.clockRunning,
      state: trainerState.clockState,
      pulseA: trainerState.pulseA,
      pulseB: trainerState.pulseB,
    },
    ics,
    panel: {
      switches,
      leds,
      sevenSeg: {
        blank: simResult.trainerOutputs.sevenSeg.blank,
        value: simResult.trainerOutputs.sevenSeg.value,
        inputs: simResult.trainerOutputs.sevenSeg.inputs,
      },
    },
    nets,
    diagnostics: {
      items: simResult.diagnostics.map((d) => ({
        severity: d.severity,
        title: d.title,
        message: d.message,
        ...(d.componentId ? { componentId: d.componentId } : {}),
      })),
      shortCircuit: simResult.shortCircuitDetected,
      oscillation: simResult.unstableOscillation,
      raceDetected: simResult.raceDetected,
    },
    selectedComponent: selectedCompRaw
      ? {
          id: selectedCompRaw.id,
          label: selectedCompRaw.label,
          kind: selectedCompRaw.kind,
          ...(selectedCompRaw.icId ? { icId: selectedCompRaw.icId } : {}),
          col: selectedCompRaw.col,
          row: selectedCompRaw.row,
        }
      : null,
    lastCheckResult: lastCheckResult
      ? {
          passed: lastCheckResult.passed,
          passedCases: lastCheckResult.passedCases,
          totalCases: lastCheckResult.totalCases,
          summary: lastCheckResult.summary,
          failedRows: [...lastCheckResult.failures],
          diagnostics: [...lastCheckResult.diagnostics],
        }
      : null,
    catalog,
    truncated: false,
  };

  // Enforce 12 KB cap: drop nets detail first and set truncated: true.
  if (utf8ByteLength(JSON.stringify(snapshot)) > MAX_CONTEXT_BYTES) {
    snapshot.nets = [];
    snapshot.truncated = true;
  }

  if (utf8ByteLength(JSON.stringify(snapshot)) > MAX_CONTEXT_BYTES && snapshot.lastCheckResult) {
    snapshot.lastCheckResult.failedRows = snapshot.lastCheckResult.failedRows.slice(0, 5);
  }

  if (utf8ByteLength(JSON.stringify(snapshot)) > MAX_CONTEXT_BYTES) {
    for (const cat of snapshot.catalog) {
      for (const pin of cat.pins) {
        delete pin.desc;
      }
    }
  }

  if (utf8ByteLength(JSON.stringify(snapshot)) > MAX_CONTEXT_BYTES) {
    for (const cat of snapshot.catalog) {
      if (cat.functionTable.rows.length > 6) {
        cat.functionTable.rows = cat.functionTable.rows.slice(0, 6);
      }
    }
  }

  if (utf8ByteLength(JSON.stringify(snapshot)) > MAX_CONTEXT_BYTES) {
    for (const ic of snapshot.ics) {
      delete ic.pins;
    }
  }

  if (utf8ByteLength(JSON.stringify(snapshot)) > MAX_CONTEXT_BYTES) {
    snapshot.catalog = [];
    if (snapshot.lastCheckResult) {
      snapshot.lastCheckResult.failedRows = [];
      snapshot.lastCheckResult.diagnostics = [];
    }
  }

  return snapshot;
}
