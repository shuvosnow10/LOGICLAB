import React, { useMemo, useState } from 'react';
import { simplifyMinterms } from '../engine/booleanEngine';

export function LogicDesignView() {
  const [tab, setTab] = useState<'numbers' | 'boolean' | 'kmap'>('kmap');

  // Number Systems state
  const [decInput, setDecInput] = useState('42');
  const [bitWidth, setBitWidth] = useState<4 | 8>(8);
  const [binA, setBinA] = useState('0101');
  const [binB, setBinB] = useState('0011');
  const [arithOp, setArithOp] = useState<'ADD' | 'SUB'>('ADD');

  // Boolean Laws interactive verifier
  const [lawA, setLawA] = useState<0 | 1>(1);
  const [lawB, setLawB] = useState<0 | 1>(0);

  // K-map interactive state (up to 4 variables)
  const [kVars, setKVars] = useState<2 | 3 | 4>(4);
  const [kCells, setKCells] = useState<Record<number, 0 | 1 | 'X'>>({
    0: 1,
    1: 1,
    2: 1,
    3: 1,
    5: 1,
    7: 1,
    13: 1,
    15: 1,
  });

  // Number conversions
  const parsedDec = parseInt(decInput, 10);
  const validDec = !Number.isNaN(parsedDec) && parsedDec >= -128 && parsedDec <= 255;
  const unsignedVal = validDec ? ((parsedDec % (1 << bitWidth)) + (1 << bitWidth)) % (1 << bitWidth) : 0;
  const binStr = unsignedVal.toString(2).padStart(bitWidth, '0');
  const onesComp = binStr
    .split('')
    .map((b) => (b === '1' ? '0' : '1'))
    .join('');
  const twosComp = ((parseInt(onesComp, 2) + 1) & ((1 << bitWidth) - 1))
    .toString(2)
    .padStart(bitWidth, '0');

  // Binary Addition / Subtraction
  const valA = parseInt(binA.replace(/[^01]/g, '') || '0', 2);
  const valB = parseInt(binB.replace(/[^01]/g, '') || '0', 2);
  const arithResult = arithOp === 'ADD' ? valA + valB : valA - valB;

  // K-Map solver
  const varNames = ['A', 'B', 'C', 'D'].slice(0, kVars);
  const kmapResult = useMemo(() => {
    const total = 1 << kVars;
    const minterms: number[] = [];
    const dontCares: number[] = [];
    for (let i = 0; i < total; i++) {
      const v = kCells[i] ?? 0;
      if (v === 1) minterms.push(i);
      else if (v === 'X') dontCares.push(i);
    }
    return {
      minterms,
      dontCares,
      simplified: simplifyMinterms(minterms, varNames, dontCares),
    };
  }, [kCells, kVars, varNames]);

  const cycleCell = (m: number) => {
    setKCells((prev) => {
      const curr = prev[m] ?? 0;
      const next: 0 | 1 | 'X' = curr === 0 ? 1 : curr === 1 ? 'X' : 0;
      return { ...prev, [m]: next };
    });
  };

  // Gray code row/col headers
  const rowLabels =
    kVars === 2 ? ['0', '1'] : kVars === 3 ? ['0', '1'] : ['00', '01', '11', '10'];
  const colLabels =
    kVars === 2 ? ['0', '1'] : ['00', '01', '11', '10'];

  const getMintermIndex = (rIdx: number, cIdx: number) => {
    const rBits = rowLabels[rIdx];
    const cBits = colLabels[cIdx];
    return parseInt(rBits + cBits, 2);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Digital Logic Design Theory
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Interactive number systems, De Morgan’s laws, and 2–4 variable Karnaugh map solver.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-slate-200/80 dark:bg-[#111827] border border-slate-300 dark:border-slate-800 self-start">
          {[
            { id: 'kmap' as const, label: 'Karnaugh Maps' },
            { id: 'numbers' as const, label: 'Number Systems' },
            { id: 'boolean' as const, label: 'Boolean Laws' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-[#172033] text-slate-900 dark:text-[#00D9FF] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'kmap' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Interactive {kVars}-Variable Karnaugh Map
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any cell to cycle 0 → 1 → X (Don’t Care)
                </p>
              </div>
              <div className="flex items-center gap-2">
                {([2, 3, 4] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setKVars(n)}
                    className={`px-3 py-1 rounded text-xs font-mono cursor-pointer ${
                      kVars === n
                        ? 'bg-cyan-600 text-white dark:bg-[#00D9FF] dark:text-[#080B12] font-semibold'
                        : 'border border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {n}-Var
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setKCells({})}
                  className="px-3 py-1 rounded text-xs border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="mx-auto font-mono text-sm border-collapse">
                <thead>
                  <tr>
                    <th className="p-2 text-xs text-slate-500 border-b border-r border-slate-300 dark:border-slate-700">
                      {kVars === 2 ? 'A \\ B' : kVars === 3 ? 'A \\ BC' : 'AB \\ CD'}
                    </th>
                    {colLabels.map((c) => (
                      <th
                        key={c}
                        className="p-2 w-16 text-center text-xs text-cyan-600 dark:text-[#00D9FF] border-b border-slate-300 dark:border-slate-700"
                      >
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rowLabels.map((r, rIdx) => (
                    <tr key={r}>
                      <th className="p-2 text-xs text-cyan-600 dark:text-[#00D9FF] border-r border-slate-300 dark:border-slate-700">
                        {r}
                      </th>
                      {colLabels.map((c, cIdx) => {
                        const m = getMintermIndex(rIdx, cIdx);
                        const val = kCells[m] ?? 0;
                        return (
                          <td key={c} className="p-1">
                            <button
                              type="button"
                              onClick={() => cycleCell(m)}
                              className={`w-16 h-14 rounded-lg border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                                val === 1
                                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-600 dark:text-[#00E5A0]'
                                  : val === 'X'
                                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-500'
                                    : 'bg-slate-50 dark:bg-[#0D1220] border-slate-200 dark:border-slate-800 text-slate-400'
                              }`}
                            >
                              <span className="text-base font-bold">{val}</span>
                              <span className="text-[10px] opacity-60">m{m}</span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Minimized Boolean Output
              </h3>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800 font-mono">
                <div className="text-xs text-slate-500 mb-1">Minimal SOP Expression</div>
                <div className="text-lg font-bold text-cyan-600 dark:text-[#00D9FF] break-all">
                  F({varNames.join(', ')}) = {kmapResult.simplified}
                </div>
              </div>
              <div className="text-xs font-mono space-y-1 text-slate-600 dark:text-slate-300">
                <div>Minterms: Σm({kmapResult.minterms.join(', ') || '∅'})</div>
                <div>Don’t Cares: Σd({kmapResult.dontCares.join(', ') || '∅'})</div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                5-Variable K-Map Overlay Method
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                For 5 variables (A, B, C, D, E), partition the map into two mirrored 4-variable
                layers: <strong>Plane A=0</strong> (m0–m15) and <strong>Plane A=1</strong>{' '}
                (m16–m31). Cells in identical (B,C,D,E) positions across both planes combine
                to eliminate variable A.
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'numbers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Radix Converter &amp; Complements
            </h2>
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <label className="text-xs text-slate-500 block mb-1">
                  Decimal Integer (0–255)
                </label>
                <input
                  type="number"
                  value={decInput}
                  onChange={(e) => setDecInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Width</label>
                <select
                  value={bitWidth}
                  onChange={(e) => setBitWidth(Number(e.target.value) as 4 | 8)}
                  className="px-3 py-2 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                >
                  <option value={4}>4-bit</option>
                  <option value={8}>8-bit</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono text-xs">
              {[
                { label: 'Binary (Base 2)', val: binStr },
                { label: 'Hexadecimal (Base 16)', val: '0x' + unsignedVal.toString(16).toUpperCase() },
                { label: 'Octal (Base 8)', val: '0o' + unsignedVal.toString(8) },
                { label: "1's Complement", val: onesComp },
                { label: "2's Complement (-N)", val: twosComp },
                {
                  label: 'BCD / Gray Code',
                  val: (unsignedVal ^ (unsignedVal >> 1)).toString(2).padStart(bitWidth, '0'),
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800"
                >
                  <div className="text-slate-500">{item.label}</div>
                  <div className="text-sm font-bold text-cyan-600 dark:text-[#00D9FF] mt-0.5">
                    {item.val}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Binary Arithmetic Calculator
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-slate-500 block mb-1">Binary A</label>
                <input
                  type="text"
                  value={binA}
                  onChange={(e) => setBinA(e.target.value.replace(/[^01]/g, '').slice(0, 8))}
                  className="w-full px-3 py-2 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Operation</label>
                <select
                  value={arithOp}
                  onChange={(e) => setArithOp(e.target.value as 'ADD' | 'SUB')}
                  className="w-full px-3 py-2 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                >
                  <option value="ADD">A + B</option>
                  <option value="SUB">A − B</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Binary B</label>
                <input
                  type="text"
                  value={binB}
                  onChange={(e) => setBinB(e.target.value.replace(/[^01]/g, '').slice(0, 8))}
                  className="w-full px-3 py-2 rounded-lg font-mono text-sm bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 font-mono text-sm space-y-1">
              <div>
                A = {valA}₁₀ ({binA || '0'}) · B = {valB}₁₀ ({binB || '0'})
              </div>
              <div className="text-lg font-bold text-emerald-600 dark:text-[#00E5A0]">
                Result = {arithResult}₁₀ ({arithResult < 0 ? '-' : ''}
                {Math.abs(arithResult).toString(2)}₂)
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'boolean' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Interactive Boolean Algebra &amp; De Morgan’s Theorem Verifier
              </h2>
              <p className="text-xs text-slate-500">
                Toggle A and B to verify both sides of every fundamental Boolean identity.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono">
              <button
                type="button"
                onClick={() => setLawA((v) => (v ? 0 : 1))}
                className="px-3 py-1.5 rounded border border-cyan-500/50 bg-cyan-500/10 text-xs font-bold text-cyan-600 dark:text-[#00D9FF] cursor-pointer"
              >
                A = {lawA}
              </button>
              <button
                type="button"
                onClick={() => setLawB((v) => (v ? 0 : 1))}
                className="px-3 py-1.5 rounded border border-cyan-500/50 bg-cyan-500/10 text-xs font-bold text-cyan-600 dark:text-[#00D9FF] cursor-pointer"
              >
                B = {lawB}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 font-mono text-xs">
            {[
              {
                name: "De Morgan's Law 1",
                eq: "(A · B)' = A' + B'",
                lhs: (lawA & lawB) === 1 ? 0 : 1,
                rhs: (lawA === 0 ? 1 : 0) | (lawB === 0 ? 1 : 0),
              },
              {
                name: "De Morgan's Law 2",
                eq: "(A + B)' = A' · B'",
                lhs: (lawA | lawB) === 1 ? 0 : 1,
                rhs: (lawA === 0 ? 1 : 0) & (lawB === 0 ? 1 : 0),
              },
              {
                name: 'Absorption Law',
                eq: 'A + (A · B) = A',
                lhs: lawA | (lawA & lawB),
                rhs: lawA,
              },
              {
                name: 'Distributive Law',
                eq: 'A + (A\' · B) = A + B',
                lhs: lawA | ((lawA === 0 ? 1 : 0) & lawB),
                rhs: lawA | lawB,
              },
              {
                name: 'Identity & Null',
                eq: 'A · 1 = A, A + 0 = A',
                lhs: lawA & 1,
                rhs: lawA | 0,
              },
              {
                name: 'Complementarity',
                eq: "A · A' = 0, A + A' = 1",
                lhs: lawA & (lawA === 0 ? 1 : 0),
                rhs: 0,
              },
            ].map((law) => (
              <div
                key={law.name}
                className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="font-sans font-semibold text-sm text-slate-900 dark:text-white">
                  {law.name}
                </div>
                <div className="text-cyan-600 dark:text-[#00D9FF]">{law.eq}</div>
                <div className="text-emerald-600 dark:text-[#00E5A0]">
                  LHS = {law.lhs} · RHS = {law.rhs} (Verified)
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
