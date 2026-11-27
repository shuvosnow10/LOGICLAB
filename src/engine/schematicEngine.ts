import { LogicState, SchematicNode, SchematicNodeKind, SchematicWire } from '../types/electronics';
import { evaluateGateLogic } from './gateDefinitions';

export interface NodePortSpec {
  id: string;
  label: string;
  side: 'left' | 'right';
}

export function getSchematicPorts(kind: SchematicNodeKind): NodePortSpec[] {
  switch (kind) {
    case 'INPUT_SWITCH':
    case 'CLOCK_SOURCE':
    case 'CONST_HIGH':
    case 'CONST_LOW':
      return [{ id: 'out', label: 'Y', side: 'right' }];
    case 'GATE_NOT':
    case 'GATE_BUFFER':
      return [
        { id: 'in0', label: 'A', side: 'left' },
        { id: 'out', label: 'Y', side: 'right' },
      ];
    case 'GATE_TRISTATE':
      return [
        { id: 'in0', label: 'A', side: 'left' },
        { id: 'en', label: 'EN', side: 'left' },
        { id: 'out', label: 'Y', side: 'right' },
      ];
    case 'GATE_AND':
    case 'GATE_OR':
    case 'GATE_NAND':
    case 'GATE_NOR':
    case 'GATE_XOR':
    case 'GATE_XNOR':
      return [
        { id: 'in0', label: 'A', side: 'left' },
        { id: 'in1', label: 'B', side: 'left' },
        { id: 'out', label: 'Y', side: 'right' },
      ];
    case 'FF_D':
      return [
        { id: 'd', label: 'D', side: 'left' },
        { id: 'clk', label: 'CLK', side: 'left' },
        { id: 'q', label: 'Q', side: 'right' },
        { id: 'qn', label: "Q'", side: 'right' },
      ];
    case 'FF_T':
      return [
        { id: 't', label: 'T', side: 'left' },
        { id: 'clk', label: 'CLK', side: 'left' },
        { id: 'q', label: 'Q', side: 'right' },
        { id: 'qn', label: "Q'", side: 'right' },
      ];
    case 'FF_JK':
      return [
        { id: 'j', label: 'J', side: 'left' },
        { id: 'clk', label: 'CLK', side: 'left' },
        { id: 'k', label: 'K', side: 'left' },
        { id: 'q', label: 'Q', side: 'right' },
        { id: 'qn', label: "Q'", side: 'right' },
      ];
    case 'FF_SR':
      return [
        { id: 's', label: 'S', side: 'left' },
        { id: 'clk', label: 'CLK', side: 'left' },
        { id: 'r', label: 'R', side: 'left' },
        { id: 'q', label: 'Q', side: 'right' },
        { id: 'qn', label: "Q'", side: 'right' },
      ];
    case 'OUTPUT_LED':
    case 'LOGIC_PROBE':
      return [{ id: 'in0', label: 'IN', side: 'left' }];
    case 'SEVEN_SEGMENT':
      return [
        { id: 'b3', label: 'D3', side: 'left' },
        { id: 'b2', label: 'D2', side: 'left' },
        { id: 'b1', label: 'D1', side: 'left' },
        { id: 'b0', label: 'D0', side: 'left' },
      ];
  }
}

export interface SchematicSimResult {
  portValues: Record<string, LogicState>; // `${nodeId}:${portId}`
  wireValues: Record<string, LogicState>;
  nextNodes: SchematicNode[];
  contentionWires: string[];
}

export function simulateSchematic(
  nodes: SchematicNode[],
  wires: SchematicWire[],
  running: boolean
): SchematicSimResult {
  const portValues: Record<string, LogicState> = {};

  if (!running) {
    return {
      portValues,
      wireValues: {},
      nextNodes: nodes,
      contentionWires: [],
    };
  }

  // Initialize flip-flop outputs from stored qState
  for (const node of nodes) {
    if (
      node.kind === 'FF_D' ||
      node.kind === 'FF_JK' ||
      node.kind === 'FF_SR' ||
      node.kind === 'FF_T'
    ) {
      const q = node.qState ?? '0';
      portValues[`${node.id}:q`] = q;
      portValues[`${node.id}:qn`] = q === '1' ? '0' : '1';
    }
  }

  const getInputPort = (nodeId: string, portId: string): LogicState => {
    const incoming = wires.filter((w) => w.toNodeId === nodeId && w.toPort === portId);
    if (incoming.length === 0) return 'Z';
    const vals = incoming
      .map((w) => portValues[`${w.fromNodeId}:${w.fromPort}`] ?? 'Z')
      .filter((v) => v !== 'Z');
    if (vals.length === 0) return 'Z';
    if (vals.includes('X') || (vals.includes('1') && vals.includes('0'))) return 'X';
    return vals[0];
  };

  // Iterative propagation for combinational network
  for (let iter = 0; iter < 24; iter++) {
    let changed = false;
    for (const node of nodes) {
      const setOut = (port: string, val: LogicState) => {
        const key = `${node.id}:${port}`;
        if (portValues[key] !== val) {
          portValues[key] = val;
          changed = true;
        }
      };

      switch (node.kind) {
        case 'INPUT_SWITCH':
        case 'CLOCK_SOURCE':
          setOut('out', node.state === '1' ? '1' : '0');
          break;
        case 'CONST_HIGH':
          setOut('out', '1');
          break;
        case 'CONST_LOW':
          setOut('out', '0');
          break;
        case 'GATE_NOT':
          setOut('out', evaluateGateLogic('NOT', [getInputPort(node.id, 'in0')]));
          break;
        case 'GATE_BUFFER':
          setOut('out', evaluateGateLogic('BUFFER', [getInputPort(node.id, 'in0')]));
          break;
        case 'GATE_TRISTATE':
          setOut(
            'out',
            evaluateGateLogic(
              'TRISTATE',
              [getInputPort(node.id, 'in0')],
              getInputPort(node.id, 'en')
            )
          );
          break;
        case 'GATE_AND':
          setOut(
            'out',
            evaluateGateLogic('AND', [
              getInputPort(node.id, 'in0'),
              getInputPort(node.id, 'in1'),
            ])
          );
          break;
        case 'GATE_OR':
          setOut(
            'out',
            evaluateGateLogic('OR', [
              getInputPort(node.id, 'in0'),
              getInputPort(node.id, 'in1'),
            ])
          );
          break;
        case 'GATE_NAND':
          setOut(
            'out',
            evaluateGateLogic('NAND', [
              getInputPort(node.id, 'in0'),
              getInputPort(node.id, 'in1'),
            ])
          );
          break;
        case 'GATE_NOR':
          setOut(
            'out',
            evaluateGateLogic('NOR', [
              getInputPort(node.id, 'in0'),
              getInputPort(node.id, 'in1'),
            ])
          );
          break;
        case 'GATE_XOR':
          setOut(
            'out',
            evaluateGateLogic('XOR', [
              getInputPort(node.id, 'in0'),
              getInputPort(node.id, 'in1'),
            ])
          );
          break;
        case 'GATE_XNOR':
          setOut(
            'out',
            evaluateGateLogic('XNOR', [
              getInputPort(node.id, 'in0'),
              getInputPort(node.id, 'in1'),
            ])
          );
          break;
        case 'OUTPUT_LED':
        case 'LOGIC_PROBE':
          portValues[`${node.id}:in0`] = getInputPort(node.id, 'in0');
          break;
        case 'SEVEN_SEGMENT':
          portValues[`${node.id}:b0`] = getInputPort(node.id, 'b0');
          portValues[`${node.id}:b1`] = getInputPort(node.id, 'b1');
          portValues[`${node.id}:b2`] = getInputPort(node.id, 'b2');
          portValues[`${node.id}:b3`] = getInputPort(node.id, 'b3');
          break;
      }
    }
    if (!changed) break;
  }

  // Sequential rising-edge update
  const nextNodes = nodes.map((node) => {
    if (
      node.kind !== 'FF_D' &&
      node.kind !== 'FF_JK' &&
      node.kind !== 'FF_SR' &&
      node.kind !== 'FF_T'
    ) {
      return node;
    }
    const clk = getInputPort(node.id, 'clk');
    const prevClk = node.prevClk ?? '0';
    let q = node.qState ?? '0';
    if (prevClk === '0' && clk === '1') {
      if (node.kind === 'FF_D') {
        const d = getInputPort(node.id, 'd');
        if (d === '0' || d === '1') q = d;
      } else if (node.kind === 'FF_T') {
        const t = getInputPort(node.id, 't');
        if (t === '1') q = q === '1' ? '0' : '1';
      } else if (node.kind === 'FF_JK') {
        const j = getInputPort(node.id, 'j');
        const k = getInputPort(node.id, 'k');
        if (j === '1' && k === '0') q = '1';
        else if (j === '0' && k === '1') q = '0';
        else if (j === '1' && k === '1') q = q === '1' ? '0' : '1';
      } else if (node.kind === 'FF_SR') {
        const s = getInputPort(node.id, 's');
        const r = getInputPort(node.id, 'r');
        if (s === '1' && r === '0') q = '1';
        else if (s === '0' && r === '1') q = '0';
      }
    }
    portValues[`${node.id}:q`] = q;
    portValues[`${node.id}:qn`] = q === '1' ? '0' : '1';
    return {
      ...node,
      qState: q,
      prevClk: clk === '1' ? ('1' as const) : ('0' as const),
    };
  });

  const wireValues: Record<string, LogicState> = {};
  const contentionWires: string[] = [];
  for (const w of wires) {
    const val = portValues[`${w.fromNodeId}:${w.fromPort}`] ?? 'Z';
    wireValues[w.id] = val;
    if (val === 'X') contentionWires.push(w.id);
  }

  return {
    portValues,
    wireValues,
    nextNodes,
    contentionWires,
  };
}
