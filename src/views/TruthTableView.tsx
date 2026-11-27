import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { BooleanAST, analyzeBooleanExpression } from '../engine/booleanEngine';

function renderASTDiagram(ast: BooleanAST) {
  // Recursively compute tree nodes and render clean SVG gate diagram
  interface PlacedNode {
    id: number;
    label: string;
    x: number;
    y: number;
    children: PlacedNode[];
  }
  let nextId = 1;
  let leafY = 30;

  const build = (node: BooleanAST, depth: number): PlacedNode => {
    const id = nextId++;
    if (node.type === 'VAR' || node.type === 'CONST') {
      const y = leafY;
      leafY += 44;
      return {
        id,
        label: node.type === 'VAR' ? node.name! : node.value ? '1' : '0',
        x: depth,
        y,
        children: [],
      };
    }
    if (node.type === 'NOT' && node.child) {
      const c = build(node.child, depth + 1);
      return { id, label: 'NOT', x: depth, y: c.y, children: [c] };
    }
    const left = build(node.left!, depth + 1);
    const right = build(node.right!, depth + 1);
    return {
      id,
      label: node.type,
      x: depth,
      y: (left.y + right.y) / 2,
      children: [left, right],
    };
  };

  const root = build(ast, 0);
  const maxDepth = (n: PlacedNode): number =>
    n.children.length === 0 ? n.x : Math.max(...n.children.map(maxDepth));
  const totalDepth = Math.max(1, maxDepth(root));
  const width = Math.max(460, (totalDepth + 2) * 115);
  const height = Math.max(160, leafY + 15);

  const getX = (depth: number) => width - 90 - depth * 105;

  const edges: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const nodes: { id: number; label: string; x: number; y: number; isLeaf: boolean }[] = [];

  const collect = (n: PlacedNode) => {
    const nx = getX(n.x);
    nodes.push({ id: n.id, label: n.label, x: nx, y: n.y, isLeaf: n.children.length === 0 });
    for (const c of n.children) {
      const cx = getX(c.x);
      edges.push({ x1: cx + 26, y1: c.y, x2: nx - 28, y2: n.y });
      collect(c);
    }
  };
  collect(root);

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="min-w-[420px] w-full h-auto max-h-80">
        {edges.map((e, i) => (
          <path
            key={i}
            d={`M ${e.x1} ${e.y1} C ${(e.x1 + e.x2) / 2} ${e.y1}, ${(e.x1 + e.x2) / 2} ${e.y2}, ${e.x2} ${e.y2}`}
            stroke="#00D9FF"
            strokeOpacity="0.6"
            strokeWidth="2"
            fill="none"
          />
        ))}
        {/* Output line */}
        <line
          x1={getX(0) + 28}
          y1={root.y}
          x2={width - 20}
          y2={root.y}
          stroke="#00E5A0"
          strokeWidth="2.5"
        />
        <text
          x={width - 14}
          y={root.y + 4}
          className="fill-emerald-500 font-mono text-xs font-bold"
        >
          Y
        </text>
        {nodes.map((n) => (
          <g key={n.id} transform={`translate(${n.x - 28}, ${n.y - 15})`}>
            <rect
              width="56"
              height="30"
              rx="6"
              className={
                n.isLeaf
                  ? 'fill-slate-100 dark:fill-[#172033] stroke-cyan-500/60'
                  : 'fill-slate-900 dark:fill-[#0D1220] stroke-slate-600'
              }
              strokeWidth="1.5"
            />
            <text
              x="28"
              y="19"
              textAnchor="middle"
              className={`font-mono text-xs font-semibold ${
                n.isLeaf ? 'fill-cyan-700 dark:fill-[#00D9FF]' : 'fill-white'
              }`}
            >
              {n.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function TruthTableView() {
  const [expression, setExpression] = useState("(A AND B) OR (C XOR A')");
  const [varCountMode, setVarCountMode] = useState<'auto' | 2 | 3 | 4 | 5>('auto');

  const forcedVars =
    varCountMode === 'auto'
      ? undefined
      : ['A', 'B', 'C', 'D', 'E'].slice(0, varCountMode);

  const result = useMemo(
    () => analyzeBooleanExpression(expression, forcedVars),
    [expression, forcedVars]
  );

  const presets = [
    { label: 'Full Adder Sum', expr: 'A XOR B XOR C' },
    { label: 'Full Adder Cout', expr: 'AB + C(A XOR B)' },
    { label: '3-Var Majority', expr: 'AB + BC + AC' },
    { label: '2:1 MUX', expr: "S'A + SB" },
    { label: '4-Var SOP', expr: "A'B'C'D + A'BC'D + ABC'D + AB'C'D" },
  ];

  const insertToken = (tok: string) => {
    setExpression((prev) => (prev ? `${prev} ${tok}` : tok));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Truth Table &amp; Boolean Generator
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Parse Boolean expressions, generate canonical SOP/POS, and minimize via Quine-McCluskey.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Variables:</span>
          <select
            value={varCountMode}
            onChange={(e) => {
              const v = e.target.value;
              setVarCountMode(v === 'auto' ? 'auto' : (Number(v) as 2 | 3 | 4 | 5));
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700"
          >
            <option value="auto">Auto-detect</option>
            <option value={2}>2 (A, B)</option>
            <option value={3}>3 (A, B, C)</option>
            <option value={4}>4 (A, B, C, D)</option>
            <option value={5}>5 (A..E)</option>
          </select>
        </div>
      </div>

      {/* Expression Input Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={expression}
            onChange={(e) => setExpression(e.target.value)}
            placeholder="e.g. (A AND B) OR C' or A*B + !C"
            className="flex-1 px-4 py-3 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-cyan-500 text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={() => setExpression('')}
            className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-500 cursor-pointer"
          >
            Clear
          </button>
        </div>

        {/* Operator Keypad & Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR', "'", '(', ')'].map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => insertToken(op)}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1220] text-xs font-mono text-slate-700 dark:text-slate-200 hover:border-cyan-500 cursor-pointer"
              >
                {op}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setVarCountMode('auto');
                  setExpression(p.expr);
                }}
                className="px-2.5 py-1 rounded text-xs font-medium bg-cyan-500/10 text-cyan-700 dark:text-[#00D9FF] hover:bg-cyan-500/20 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {!result.valid && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-[#FF5277] text-xs font-mono">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{result.error}</span>
          </div>
        )}
      </div>

      {result.valid && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Truth Table */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                Generated Truth Table ({result.rows.length} rows)
              </h2>
              <span className="text-xs font-mono text-slate-500">
                Σm: {result.minterms.length}
              </span>
            </div>

            <div className="max-h-[420px] overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs font-mono tabular-nums text-left">
                <thead className="sticky top-0 bg-slate-100 dark:bg-[#0D1220] text-slate-600 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    {result.variables.map((v) => (
                      <th key={v} className="px-3 py-2">
                        {v}
                      </th>
                    ))}
                    <th className="px-3 py-2 text-cyan-600 dark:text-[#00D9FF]">Y</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {result.rows.map((r) => (
                    <tr
                      key={r.index}
                      className={
                        r.output === 1
                          ? 'bg-emerald-500/5 text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      <td className="px-3 py-1.5 opacity-60">{r.index}</td>
                      {result.variables.map((v) => (
                        <td key={v} className="px-3 py-1.5">
                          {r.inputs[v]}
                        </td>
                      ))}
                      <td
                        className={`px-3 py-1.5 font-bold ${
                          r.output === 1 ? 'text-emerald-600 dark:text-[#00E5A0]' : ''
                        }`}
                      >
                        {r.output}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Algebraic Forms & Gate Diagram */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Canonical Forms &amp; Exact Quine-McCluskey Simplification
              </h2>

              <div className="space-y-3 font-mono text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400 mb-1">
                    Simplified Minimal SOP
                  </div>
                  <div className="text-sm font-bold text-cyan-600 dark:text-[#00D9FF] break-all">
                    Y = {result.simplifiedSOP}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500 dark:text-slate-400 mb-1">
                      Minterms Σm
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 break-all">
                      Σm({result.minterms.join(', ') || '∅'})
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500 dark:text-slate-400 mb-1">
                      Maxterms ΠM
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 break-all">
                      ΠM({result.maxterms.join(', ') || '∅'})
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400 mb-1">
                    Canonical SOP (Sum of Products)
                  </div>
                  <div className="text-slate-800 dark:text-slate-200 break-all">
                    {result.canonicalSOP}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400 mb-1">
                    Canonical POS (Product of Sums)
                  </div>
                  <div className="text-slate-800 dark:text-slate-200 break-all">
                    {result.canonicalPOS}
                  </div>
                </div>
              </div>
            </div>

            {result.ast && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Equivalent Gate Logic Network
                </h2>
                {renderASTDiagram(result.ast)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
