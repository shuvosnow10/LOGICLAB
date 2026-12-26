import React, { useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import {
  COMPUTER_ARCH_IC_LIBRARY,
  filterExtendedICCatalog,
} from '../engine/icLibraryData';
import { DipICPinoutDiagram } from '../components/LogicSymbols';
import { ICDefinition } from '../types/electronics';

interface ICLibraryViewProps {
  onLoadICInBreadboard: (ic: ICDefinition) => void;
}

export function ICLibraryView({ onLoadICInBreadboard }: ICLibraryViewProps) {
  const [search, setSearch] = useState('');
  const [familyFilter, setFamilyFilter] = useState<'ALL' | 'TTL (74LS)' | 'CMOS (CD4000)' | 'Memory / Timer'>('ALL');
  const [selectedId, setSelectedId] = useState(COMPUTER_ARCH_IC_LIBRARY[0].id);
  const [highlightPin, setHighlightPin] = useState<number | null>(null);

  const filtered =
    familyFilter === 'Memory / Timer'
      ? filterExtendedICCatalog(search, 'ALL').filter(
          (ic) => ic.category === 'Memory' || ic.category === 'Clock Generation'
        )
      : filterExtendedICCatalog(
          search,
          familyFilter === 'ALL' ? 'ALL' : familyFilter.includes('TTL') ? 'TTL' : 'CMOS'
        );

  const selectedIC =
    COMPUTER_ARCH_IC_LIBRARY.find((ic) => ic.id === selectedId) ??
    filtered[0] ??
    COMPUTER_ARCH_IC_LIBRARY[0];

  const selectedPinInfo = highlightPin
    ? selectedIC.pins.find((p) => p.number === highlightPin)
    : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Digital IC Datasheet &amp; Pinout Library
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Verified 74LS TTL, CD4000 CMOS, SRAM/EEPROM memory, and NE555 DIP integrated circuits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 7400, 74163, 28C16, 555..."
              className="pl-9 pr-3 py-2 rounded-lg text-xs bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 w-56"
            />
          </div>
          <div className="inline-flex p-1 rounded-lg bg-slate-200/80 dark:bg-[#111827] border border-slate-300 dark:border-slate-800">
            {(['ALL', 'TTL (74LS)', 'CMOS (CD4000)', 'Memory / Timer'] as const).map((fam) => (
              <button
                key={fam}
                type="button"
                onClick={() => setFamilyFilter(fam)}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                  familyFilter === fam
                    ? 'bg-white dark:bg-[#172033] text-slate-900 dark:text-[#00D9FF]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {fam}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Searchable List */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3 max-h-[680px] overflow-y-auto space-y-1.5">
          {filtered.map((ic) => (
            <button
              key={ic.id}
              type="button"
              onClick={() => {
                setSelectedId(ic.id);
                setHighlightPin(null);
              }}
              className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                selectedIC.id === ic.id
                  ? 'border-cyan-500 bg-cyan-500/10'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                  {ic.displayName ?? ic.number}
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {ic.pinCount}-pin · {ic.family.split(' ')[0]}
                </span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                {ic.name}
              </div>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="text-xs text-slate-500 p-4 text-center">
              No ICs match &ldquo;{search}&rdquo;.
            </div>
          )}
        </div>

        {/* Datasheet Details & Pinout */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="text-xs font-mono text-cyan-600 dark:text-[#00D9FF]">
                {selectedIC.family} · {selectedIC.category} · {selectedIC.pinCount}-Pin DIP
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {selectedIC.number} — {selectedIC.name}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {selectedIC.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLoadICInBreadboard(selectedIC)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
            >
              Place on Breadboard
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Supply Voltage</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {selectedIC.supplyVoltage}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Propagation / Speed</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {selectedIC.propagationDelay}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Power Pins</div>
              <div className="font-semibold text-rose-500 mt-0.5">
                VCC: Pin {selectedIC.pins.find((p) => p.direction === 'VCC')?.number} · GND: Pin{' '}
                {selectedIC.pins.find((p) => p.direction === 'GND')?.number}
              </div>
            </div>
          </div>

          {/* Interactive DIP Pinout */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080B12] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Physical Top-View Pinout (Click any pin to inspect)
              </span>
              {selectedPinInfo && (
                <span className="font-mono text-cyan-600 dark:text-[#00D9FF]">
                  Pin {selectedPinInfo.number} ({selectedPinInfo.name}): {selectedPinInfo.description}
                </span>
              )}
            </div>
            <DipICPinoutDiagram
              ic={selectedIC}
              highlightPin={highlightPin}
              onSelectPin={setHighlightPin}
            />
          </div>

          {/* Function Table & Pin Reference */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-6 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Function Table
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs font-mono tabular-nums text-left">
                  <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-600 dark:text-slate-400">
                    <tr>
                      {selectedIC.functionTable.headers.map((h) => (
                        <th key={h} className="px-3 py-2">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {selectedIC.functionTable.rows.map((row, idx) => (
                      <tr key={idx}>
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3 py-1.5">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {selectedIC.functionTableNote && (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {selectedIC.functionTableNote}
                </p>
              )}
              <div className="pt-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Practical Circuit Application
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {selectedIC.practicalExample}
                </p>
              </div>
            </div>

            <div className="md:col-span-6 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Complete Pin Specification
              </h3>
              <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                {selectedIC.pins.map((p) => (
                  <div
                    key={p.number}
                    onClick={() => setHighlightPin(p.number)}
                    className={`px-3 py-1.5 flex items-center justify-between text-xs font-mono cursor-pointer ${
                      highlightPin === p.number ? 'bg-cyan-500/10' : ''
                    }`}
                  >
                    <span className="font-semibold">
                      {p.number}. {p.name}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 truncate max-w-[60%]">
                      {p.description}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
