import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Power, RotateCcw, StepForward, Volume2 } from 'lucide-react';
import { LogicStateBadge, SevenSegmentSVG } from '../components/LogicSymbols';
import { LogicState } from '../types/electronics';

type TrainerExperimentMode =
  | 'logic-gates'
  | 'full-adder'
  | 'bcd-counter'
  | 'decoder-3to8';

export function TrainerKitView() {
  const [powerOn, setPowerOn] = useState(true);
  const [switches, setSwitches] = useState<(0 | 1)[]>([1, 0, 1, 0, 0, 1, 0, 1]);
  const [pushBtn, setPushBtn] = useState<0 | 1>(0);
  const [clockRunning, setClockRunning] = useState(true);
  const [clockFreqHz, setClockFreqHz] = useState(2);
  const [clockLevel, setClockLevel] = useState<0 | 1>(0);
  const [counterVal, setCounterVal] = useState(0);
  const [patchMode, setPatchMode] = useState<TrainerExperimentMode>('bcd-counter');
  const [probeChannel, setProbeChannel] = useState<number>(0);
  const [buzzerEnabled, setBuzzerEnabled] = useState(false);
  const [waveData, setWaveData] = useState<Record<string, (0 | 1)[]>>({
    CLK: [0, 1, 0, 1, 0, 1],
    Q0: [0, 1, 0, 1, 0, 1],
    Q1: [0, 0, 1, 1, 0, 0],
    Q2: [0, 0, 0, 0, 1, 1],
  });

  // Clock oscillator
  useEffect(() => {
    if (!powerOn || !clockRunning) return;
    const intervalMs = Math.max(120, Math.round(500 / clockFreqHz));
    const timer = setInterval(() => {
      setClockLevel((prev) => {
        const next = prev === 1 ? 0 : 1;
        if (prev === 0 && next === 1) {
          setCounterVal((c) => (c + 1) % 10);
        }
        return next;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [powerOn, clockRunning, clockFreqHz]);

  // Capture waveform samples
  useEffect(() => {
    if (!powerOn) return;
    setWaveData((prev) => ({
      CLK: [...prev.CLK.slice(-27), clockLevel],
      Q0: [...prev.Q0.slice(-27), (counterVal & 1) as 0 | 1],
      Q1: [...prev.Q1.slice(-27), ((counterVal >> 1) & 1) as 0 | 1],
      Q2: [...prev.Q2.slice(-27), ((counterVal >> 2) & 1) as 0 | 1],
    }));
  }, [powerOn, clockLevel, counterVal]);

  // Compute 8 output LEDs & 7-segment readout dynamically based on Trainer Kit Patch Mode
  const { redLeds, greenLeds, sevenSegDigit } = useMemo(() => {
    if (!powerOn) {
      return {
        redLeds: Array(8).fill(0) as (0 | 1)[],
        greenLeds: Array(8).fill(0) as (0 | 1)[],
        sevenSegDigit: -1,
      };
    }

    if (patchMode === 'logic-gates') {
      const a = switches[0];
      const b = switches[1];
      const r: (0 | 1)[] = [
        (a & b) as 0 | 1, // AND
        (a | b) as 0 | 1, // OR
        (a ^ 1) as 0 | 1, // NOT A
        ((a & b) ^ 1) as 0 | 1, // NAND
        ((a | b) ^ 1) as 0 | 1, // NOR
        (a ^ b) as 0 | 1, // XOR
        ((a ^ b) ^ 1) as 0 | 1, // XNOR
        pushBtn,
      ];
      const nibble = (switches[3] << 3) | (switches[2] << 2) | (switches[1] << 1) | switches[0];
      return { redLeds: r, greenLeds: [...switches], sevenSegDigit: nibble };
    }

    if (patchMode === 'full-adder') {
      const a = switches[0];
      const b = switches[1];
      const cin = switches[2];
      const sum = ((a + b + cin) & 1) as 0 | 1;
      const cout = ((a + b + cin) >> 1) as 0 | 1;
      const r: (0 | 1)[] = [sum, cout, a, b, cin, 0, 0, 0];
      const g: (0 | 1)[] = [sum, cout, clockLevel, pushBtn, 0, 0, 0, 0];
      return { redLeds: r, greenLeds: g, sevenSegDigit: a + b + cin };
    }

    if (patchMode === 'decoder-3to8') {
      const sel = (switches[2] << 2) | (switches[1] << 1) | switches[0];
      const dec = Array(8)
        .fill(0)
        .map((_, idx) => (idx === sel ? 1 : 0)) as (0 | 1)[];
      return { redLeds: dec, greenLeds: dec, sevenSegDigit: sel };
    }

    // bcd-counter
    const bits: (0 | 1)[] = [
      (counterVal & 1) as 0 | 1,
      ((counterVal >> 1) & 1) as 0 | 1,
      ((counterVal >> 2) & 1) as 0 | 1,
      ((counterVal >> 3) & 1) as 0 | 1,
      clockLevel,
      pushBtn,
      0,
      0,
    ];
    return { redLeds: bits, greenLeds: bits, sevenSegDigit: counterVal };
  }, [powerOn, patchMode, switches, pushBtn, counterVal, clockLevel]);

  const segMap: Record<number, Record<string, boolean>> = {
    0: { a: true, b: true, c: true, d: true, e: true, f: true },
    1: { b: true, c: true },
    2: { a: true, b: true, d: true, e: true, g: true },
    3: { a: true, b: true, c: true, d: true, g: true },
    4: { b: true, c: true, f: true, g: true },
    5: { a: true, c: true, d: true, f: true, g: true },
    6: { a: true, c: true, d: true, e: true, f: true, g: true },
    7: { a: true, b: true, c: true },
    8: { a: true, b: true, c: true, d: true, e: true, f: true, g: true },
    9: { a: true, b: true, c: true, d: true, f: true, g: true },
    10: { a: true, b: true, c: true, e: true, f: true, g: true },
    11: { c: true, d: true, e: true, f: true, g: true },
    12: { a: true, d: true, e: true, f: true },
    13: { b: true, c: true, d: true, e: true, g: true },
    14: { a: true, d: true, e: true, f: true, g: true },
    15: { a: true, e: true, f: true, g: true },
  };

  const probeVal: LogicState = !powerOn
    ? 'Z'
    : redLeds[probeChannel] === 1
      ? '1'
      : '0';

  const triggerManualPulse = () => {
    setPushBtn(1);
    setCounterVal((c) => (c + 1) % 10);
    setTimeout(() => setPushBtn(0), 180);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Virtual Digital Electronics Trainer Kit
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            University hardware bench unit with +5V DC PSU, logic switches, clock generator,
            7-segment display, logic probe, and oscilloscope.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Patch Mode:</span>
          <select
            value={patchMode}
            onChange={(e) => setPatchMode(e.target.value as TrainerExperimentMode)}
            className="px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700"
          >
            <option value="bcd-counter">BCD Counter (0–9 + Clock)</option>
            <option value="logic-gates">Gate Verification Array (SW0, SW1)</option>
            <option value="full-adder">Full Adder (SW0=A, SW1=B, SW2=Cin)</option>
            <option value="decoder-3to8">3-to-8 Line Decoder (SW2..SW0)</option>
          </select>
        </div>
      </div>

      {/* Trainer Chassis */}
      <div className="rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#0D1220] p-6 space-y-6">
        {/* Top Row: Power Supply + Timing + Logic Probe */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Power Supply Module */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                DC Regulated Power Supply
              </span>
              <button
                type="button"
                onClick={() => setPowerOn((p) => !p)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono font-bold cursor-pointer ${
                  powerOn
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-[#00E5A0] border border-emerald-500/40'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500 border border-slate-400/30'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {powerOn ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">+5V Rail</div>
                <div className="text-xl font-bold tabular-nums text-cyan-600 dark:text-[#00D9FF]">
                  {powerOn ? '+5.00 V' : '0.00 V'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">GND Ref</div>
                <div className="text-xl font-bold tabular-nums text-slate-700 dark:text-slate-300">
                  0.00 V
                </div>
              </div>
            </div>
          </div>

          {/* Clock & Pulse Generator */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Clock &amp; Monoshot Pulse Generator
              </span>
              <span
                className={`font-mono text-xs px-2 py-0.5 rounded ${
                  powerOn && clockLevel === 1
                    ? 'bg-amber-500/20 text-amber-500'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                }`}
              >
                CLK: {powerOn ? clockLevel : 'Z'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setClockRunning((r) => !r)}
                className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                {clockRunning ? 'Pause Auto CLK' : 'Start Auto CLK'}
              </button>
              <button
                type="button"
                onClick={triggerManualPulse}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium bg-cyan-600 text-white dark:bg-[#00D9FF] dark:text-[#080B12] cursor-pointer"
              >
                <StepForward className="w-3.5 h-3.5" />
                Manual Pulse
              </button>
              <button
                type="button"
                onClick={() => setCounterVal(0)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>

            <div className="flex items-center gap-3">
              <label className="text-xs font-mono text-slate-500 whitespace-nowrap">
                Freq: {clockFreqHz} Hz
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={clockFreqHz}
                onChange={(e) => setClockFreqHz(Number(e.target.value))}
                className="flex-1 accent-cyan-500"
              />
            </div>
          </div>

          {/* Logic Probe & Buzzer */}
          <div className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Digital Logic Probe
              </span>
              <button
                type="button"
                onClick={() => setBuzzerEnabled((b) => !b)}
                className={`inline-flex items-center gap-1 text-xs font-mono px-2 py-0.5 rounded border cursor-pointer ${
                  buzzerEnabled
                    ? 'border-cyan-500 text-cyan-500'
                    : 'border-slate-300 dark:border-slate-700 text-slate-500'
                }`}
              >
                <Volume2 className="w-3 h-3" />
                {buzzerEnabled ? 'Beep ON' : 'Mute'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <select
                value={probeChannel}
                onChange={(e) => setProbeChannel(Number(e.target.value))}
                className="px-2 py-1.5 rounded text-xs font-mono bg-slate-50 dark:bg-[#080B12] border border-slate-300 dark:border-slate-700"
              >
                {Array.from({ length: 8 }, (_, i) => (
                  <option key={i} value={i}>
                    Channel Y{i}
                  </option>
                ))}
              </select>
              <LogicStateBadge state={probeVal} />
            </div>
            <div className="text-xs font-mono text-slate-500">
              Measured Voltage:{' '}
              <span className="text-slate-900 dark:text-white font-semibold">
                {probeVal === '1' ? '4.85 V' : probeVal === '0' ? '0.08 V' : 'Hi-Z'}
              </span>
            </div>
          </div>
        </div>

        {/* Middle Row: 8 Input Switches + Output LEDs + 7-Segment Display */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 8 Logic Input Switches */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              8-Bit Logic Input Toggle Bank (SW7 .. SW0)
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {switches.map((val, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    setSwitches((prev) =>
                      prev.map((v, i) => (i === idx ? (v === 1 ? 0 : 1) : v))
                    )
                  }
                  className={`flex flex-col items-center justify-between py-2.5 px-1 rounded-lg border font-mono transition-colors cursor-pointer ${
                    powerOn && val === 1
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-[#00D9FF]'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080B12] text-slate-500'
                  }`}
                >
                  <span className="text-[10px]">SW{idx}</span>
                  <span className="text-sm font-bold my-1">{val}</span>
                  <span className="text-[9px]">{val === 1 ? 'HI' : 'LO'}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Red & Green LED Output Bank */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Dual Logic Output LED Indicators (Y0 .. Y7)
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-8 gap-2">
                {redLeds.map((v, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1">
                    <div
                      className={`w-6 h-6 rounded-full border transition-all ${
                        v === 1
                          ? 'bg-[#FF5277] border-[#FF5277] shadow-[0_0_12px_rgba(255,82,119,0.6)]'
                          : 'bg-slate-200 dark:bg-slate-800 border-slate-400 dark:border-slate-700'
                      }`}
                    />
                    <span className="text-[10px] font-mono text-slate-500">R{idx}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-8 gap-2">
                {greenLeds.map((v, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1">
                    <div
                      className={`w-6 h-6 rounded-full border transition-all ${
                        v === 1
                          ? 'bg-[#00E5A0] border-[#00E5A0] shadow-[0_0_12px_rgba(0,229,160,0.6)]'
                          : 'bg-slate-200 dark:bg-slate-800 border-slate-400 dark:border-slate-700'
                      }`}
                    />
                    <span className="text-[10px] font-mono text-slate-500">G{idx}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 7-Segment Display */}
          <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 flex flex-col items-center justify-center space-y-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              7-Segment Hex
            </span>
            <SevenSegmentSVG segments={segMap[sevenSegDigit] ?? {}} />
            <span className="text-xs font-mono text-slate-500">
              {sevenSegDigit >= 0 ? `Val: ${sevenSegDigit}` : 'OFF'}
            </span>
          </div>
        </div>

        {/* Oscilloscope Multi-Channel Timing Viewer */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-600 dark:text-[#00D9FF]" />
              4-Channel Digital Storage Oscilloscope
            </span>
            <span className="text-xs font-mono text-slate-500">
              Timebase: {Math.round(500 / clockFreqHz)} ms/div
            </span>
          </div>

          <div className="space-y-2">
            {Object.entries(waveData).map(([ch, samples], chIdx) => {
              const colors = ['#FFB84D', '#00D9FF', '#00E5A0', '#7C5CFF'];
              const w = 700;
              const step = w / Math.max(1, samples.length);
              const d = samples
                .map((s, idx) => {
                  const x1 = idx * step;
                  const x2 = (idx + 1) * step;
                  const y = s === 1 ? 6 : 24;
                  if (idx === 0) return `M ${x1} ${y} L ${x2} ${y}`;
                  const py = samples[idx - 1] === 1 ? 6 : 24;
                  return `${py !== y ? `L ${x1} ${y}` : ''} L ${x2} ${y}`;
                })
                .join(' ');
              return (
                <div
                  key={ch}
                  className="flex items-center gap-3 px-3 py-1.5 rounded bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-slate-800"
                >
                  <span className="w-12 text-xs font-mono font-bold" style={{ color: colors[chIdx] }}>
                    {ch}
                  </span>
                  <svg viewBox="0 0 700 30" className="flex-1 h-7">
                    <path d={d} fill="none" stroke={colors[chIdx]} strokeWidth="2.2" />
                  </svg>
                  <span className="w-6 text-right font-mono text-xs text-slate-400">
                    {samples[samples.length - 1]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
