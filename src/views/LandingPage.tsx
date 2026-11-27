import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Binary,
  BookOpen,
  Cpu,
  FlaskConical,
  Grid3X3,
  Layers,
  Microchip,
  Play,
  Sliders,
} from 'lucide-react';
import { NavSection } from '../types/electronics';
import { GateSymbolSVG } from '../components/LogicSymbols';

interface LandingPageProps {
  onNavigate: (section: NavSection) => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  // Interactive live hero circuit demo state
  const [heroA, setHeroA] = useState<0 | 1>(1);
  const [heroB, setHeroB] = useState<0 | 1>(0);
  const [heroC, setHeroC] = useState<0 | 1>(1);
  const [autoCycle, setAutoCycle] = useState(true);

  useEffect(() => {
    if (!autoCycle) return;
    const timer = setInterval(() => {
      setHeroB((prev) => (prev === 1 ? 0 : 1));
    }, 1800);
    return () => clearInterval(timer);
  }, [autoCycle]);

  const xorOut: 0 | 1 = heroA ^ heroB ? 1 : 0;
  const sumOut: 0 | 1 = xorOut ^ heroC ? 1 : 0;
  const carryOut: 0 | 1 = (heroA & heroB) | (xorOut & heroC) ? 1 : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080B12] text-slate-900 dark:text-slate-100">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#080B12]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            LOGICLAB
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#capabilities"
              className="hover:text-slate-900 dark:hover:text-[#00D9FF] transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#breadboard-engine"
              className="hover:text-slate-900 dark:hover:text-[#00D9FF] transition-colors whitespace-nowrap shrink-0"
            >
              Breadboard
            </a>
            <a
              href="#trainer-kit"
              className="hover:text-slate-900 dark:hover:text-[#00D9FF] transition-colors whitespace-nowrap shrink-0"
            >
              Trainer Kit
            </a>
            <a
              href="#experiments"
              className="hover:text-slate-900 dark:hover:text-[#00D9FF] transition-colors whitespace-nowrap shrink-0"
            >
              Experiments
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enter Virtual Lab
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800/80 lab-grid-bg">
        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-mono tracking-widest uppercase text-cyan-600 dark:text-[#00D9FF]">
              Digital System Design · Virtual Hardware Laboratory
            </p>
            <div className="space-y-3">
              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.06] text-slate-900 dark:text-white text-balance">
                LOGICLAB
              </h1>
              <p className="font-mono text-base sm:text-lg font-semibold tracking-wider text-slate-700 dark:text-slate-200">
                BUILD. CONNECT. SIMULATE.
              </p>
              <p className="text-lg font-medium text-cyan-700 dark:text-[#00D9FF]">
                “Your Digital Electronics Laboratory. Reimagined.”
              </p>
            </div>

            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Learn digital electronics, construct real-world logic circuits, experiment with
              verified TTL and CMOS integrated circuits, and simulate hardware systems on an
              electrically accurate 830-point breadboard.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('breadboard')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold bg-slate-900 text-white dark:bg-[#00D9FF] dark:text-[#080B12] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                ENTER VIRTUAL LAB
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('gates')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-100 hover:border-cyan-500 dark:hover:border-[#00D9FF] transition-colors cursor-pointer whitespace-nowrap"
              >
                EXPLORE LOGIC GATES
              </button>
            </div>

            <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono text-slate-500 dark:text-slate-400">
              <span>24 Verified TTL &amp; CMOS ICs</span>
              <span aria-hidden="true">·</span>
              <span>830-Point Breadboard Connectivity</span>
              <span aria-hidden="true">·</span>
              <span>4-State Logic Engine (0 / 1 / Z / X)</span>
            </div>
          </div>

          {/* Interactive Live Full-Adder Hero Stage */}
          <div className="lg:col-span-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1220] p-6 shadow-sm">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Live Interactive Full Adder Kernel
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click inputs A, B, or Cin to propagate real logic signals
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAutoCycle((v) => !v)}
                  className={`px-3 py-1.5 rounded-md text-xs font-mono border transition-colors cursor-pointer whitespace-nowrap ${
                    autoCycle
                      ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-[#00D9FF]'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {autoCycle ? 'Clock: Auto' : 'Clock: Manual'}
                </button>
              </div>

              {/* Interactive SVG Signal Network */}
              <div className="py-6">
                <svg viewBox="0 0 540 240" className="w-full h-auto select-none">
                  {/* Signal Wires */}
                  {/* A to XOR1 and AND1 */}
                  <path
                    d="M 74 44 L 160 44 L 185 44"
                    stroke={heroA ? '#00D9FF' : '#334155'}
                    strokeWidth="2.5"
                    fill="none"
                  />
                  <path
                    d="M 130 44 L 130 144 L 185 144"
                    stroke={heroA ? '#00D9FF' : '#334155'}
                    strokeWidth="2"
                    fill="none"
                  />
                  {/* B to XOR1 and AND1 */}
                  <path
                    d="M 74 114 L 150 114 L 150 64 L 185 64"
                    stroke={heroB ? '#00D9FF' : '#334155'}
                    strokeWidth="2.5"
                    fill="none"
                  />
                  <path
                    d="M 150 114 L 150 164 L 185 164"
                    stroke={heroB ? '#00D9FF' : '#334155'}
                    strokeWidth="2"
                    fill="none"
                  />
                  {/* Cin to XOR2 and AND2 */}
                  <path
                    d="M 74 196 L 280 196 L 280 96 L 315 96"
                    stroke={heroC ? '#00D9FF' : '#334155'}
                    strokeWidth="2.5"
                    fill="none"
                  />
                  <path
                    d="M 280 196 L 280 196 L 315 196"
                    stroke={heroC ? '#00D9FF' : '#334155'}
                    strokeWidth="2"
                    fill="none"
                  />
                  {/* XOR1 Out */}
                  <path
                    d="M 255 54 L 315 54 L 315 76"
                    stroke={xorOut ? '#00E5A0' : '#334155'}
                    strokeWidth="2.5"
                    fill="none"
                  />
                  <path
                    d="M 295 54 L 295 176 L 315 176"
                    stroke={xorOut ? '#00E5A0' : '#334155'}
                    strokeWidth="2"
                    fill="none"
                  />
                  {/* XOR2 -> SUM */}
                  <path
                    d="M 385 86 L 456 86"
                    stroke={sumOut ? '#00E5A0' : '#334155'}
                    strokeWidth="3"
                    fill="none"
                  />
                  {/* AND1 & AND2 -> OR -> COUT */}
                  <path
                    d="M 255 154 L 400 154 L 400 170 L 415 170"
                    stroke={heroA & heroB ? '#FFB84D' : '#334155'}
                    strokeWidth="2"
                    fill="none"
                  />
                  <path
                    d="M 385 186 L 415 186"
                    stroke={xorOut & heroC ? '#FFB84D' : '#334155'}
                    strokeWidth="2"
                    fill="none"
                  />
                  <path
                    d="M 465 178 L 490 178"
                    stroke={carryOut ? '#00E5A0' : '#334155'}
                    strokeWidth="3"
                    fill="none"
                  />

                  {/* Gate Blocks */}
                  <g transform="translate(185, 34)">
                    <rect
                      width="70"
                      height="40"
                      rx="6"
                      className="fill-slate-100 dark:fill-[#172033] stroke-slate-300 dark:stroke-slate-700"
                      strokeWidth="1.5"
                    />
                    <text
                      x="35"
                      y="24"
                      textAnchor="middle"
                      className="fill-slate-800 dark:fill-slate-100 font-mono text-[11px] font-semibold"
                    >
                      XOR1
                    </text>
                  </g>
                  <g transform="translate(315, 66)">
                    <rect
                      width="70"
                      height="40"
                      rx="6"
                      className="fill-slate-100 dark:fill-[#172033] stroke-slate-300 dark:stroke-slate-700"
                      strokeWidth="1.5"
                    />
                    <text
                      x="35"
                      y="24"
                      textAnchor="middle"
                      className="fill-slate-800 dark:fill-slate-100 font-mono text-[11px] font-semibold"
                    >
                      XOR2
                    </text>
                  </g>
                  <g transform="translate(185, 134)">
                    <rect
                      width="70"
                      height="40"
                      rx="6"
                      className="fill-slate-100 dark:fill-[#172033] stroke-slate-300 dark:stroke-slate-700"
                      strokeWidth="1.5"
                    />
                    <text
                      x="35"
                      y="24"
                      textAnchor="middle"
                      className="fill-slate-800 dark:fill-slate-100 font-mono text-[11px] font-semibold"
                    >
                      AND1
                    </text>
                  </g>
                  <g transform="translate(315, 166)">
                    <rect
                      width="70"
                      height="40"
                      rx="6"
                      className="fill-slate-100 dark:fill-[#172033] stroke-slate-300 dark:stroke-slate-700"
                      strokeWidth="1.5"
                    />
                    <text
                      x="35"
                      y="24"
                      textAnchor="middle"
                      className="fill-slate-800 dark:fill-slate-100 font-mono text-[11px] font-semibold"
                    >
                      AND2
                    </text>
                  </g>
                  <g transform="translate(415, 158)">
                    <rect
                      width="50"
                      height="40"
                      rx="6"
                      className="fill-slate-100 dark:fill-[#172033] stroke-slate-300 dark:stroke-slate-700"
                      strokeWidth="1.5"
                    />
                    <text
                      x="25"
                      y="24"
                      textAnchor="middle"
                      className="fill-slate-800 dark:fill-slate-100 font-mono text-[11px] font-semibold"
                    >
                      OR
                    </text>
                  </g>

                  {/* Interactive Input Toggles */}
                  {[
                    { label: 'A', val: heroA, y: 28, toggle: () => { setAutoCycle(false); setHeroA((v) => (v ? 0 : 1)); } },
                    { label: 'B', val: heroB, y: 98, toggle: () => { setAutoCycle(false); setHeroB((v) => (v ? 0 : 1)); } },
                    { label: 'Cin', val: heroC, y: 180, toggle: () => { setAutoCycle(false); setHeroC((v) => (v ? 0 : 1)); } },
                  ].map((inp) => (
                    <g
                      key={inp.label}
                      transform={`translate(12, ${inp.y})`}
                      onClick={inp.toggle}
                      className="cursor-pointer"
                    >
                      <rect
                        width="62"
                        height="32"
                        rx="6"
                        fill={inp.val ? 'rgba(0, 217, 255, 0.16)' : 'rgba(148, 163, 184, 0.12)'}
                        stroke={inp.val ? '#00D9FF' : '#475569'}
                        strokeWidth="1.5"
                      />
                      <text
                        x="31"
                        y="20"
                        textAnchor="middle"
                        className="font-mono text-xs font-bold"
                        fill={inp.val ? '#00D9FF' : '#94A3B8'}
                      >
                        {inp.label}: {inp.val}
                      </text>
                    </g>
                  ))}

                  {/* Output LEDs */}
                  <g transform="translate(456, 68)">
                    <rect
                      width="74"
                      height="36"
                      rx="6"
                      fill={sumOut ? 'rgba(0, 229, 160, 0.16)' : 'rgba(148, 163, 184, 0.1)'}
                      stroke={sumOut ? '#00E5A0' : '#475569'}
                      strokeWidth="1.5"
                    />
                    <text
                      x="37"
                      y="22"
                      textAnchor="middle"
                      className="font-mono text-xs font-bold"
                      fill={sumOut ? '#00E5A0' : '#94A3B8'}
                    >
                      SUM: {sumOut}
                    </text>
                  </g>
                  <g transform="translate(486, 160)">
                    <rect
                      width="48"
                      height="36"
                      rx="6"
                      fill={carryOut ? 'rgba(0, 229, 160, 0.16)' : 'rgba(148, 163, 184, 0.1)'}
                      stroke={carryOut ? '#00E5A0' : '#475569'}
                      strokeWidth="1.5"
                    />
                    <text
                      x="24"
                      y="22"
                      textAnchor="middle"
                      className="font-mono text-xs font-bold"
                      fill={carryOut ? '#00E5A0' : '#94A3B8'}
                    >
                      C: {carryOut}
                    </text>
                  </g>
                </svg>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
                <span>
                  {heroA} + {heroB} + {heroC} = {carryOut}
                  {sumOut}₂ ({heroA + heroB + heroC}₁₀)
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('simulator')}
                  className="text-cyan-600 dark:text-[#00D9FF] hover:underline cursor-pointer"
                >
                  Open in Circuit Simulator →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Modules Showcase */}
      <section id="capabilities" className="max-w-7xl mx-auto px-6 py-20 space-y-16">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            Built for Real Digital System Design
          </h2>
          <p className="text-slate-600 dark:text-slate-300">
            Every simulator, breadboard hole, and DIP integrated circuit is governed by genuine
            Boolean and electrical connectivity models.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: Binary,
              title: 'Learn Every Logic Gate',
              desc: 'Interactive AND, OR, NOT, NAND, NOR, XOR, XNOR, Buffer, and Tri-State gates with multi-input toggling and universal NAND/NOR synthesis.',
              action: () => onNavigate('gates'),
              cta: 'Open Gate Lab',
            },
            {
              icon: Cpu,
              title: 'Gate-Level Circuit Simulator',
              desc: 'Construct combinational and sequential schematics with real flip-flops, clocks, tri-state buses, and live waveform inspection.',
              action: () => onNavigate('simulator'),
              cta: 'Launch Simulator',
            },
            {
              icon: Grid3X3,
              title: '830-Point Virtual Breadboard',
              desc: 'Place DIP-14 and DIP-16 ICs across the center trench, wire terminal strips and +5V/GND rails, and diagnose floating pins or shorts.',
              action: () => onNavigate('breadboard'),
              cta: 'Open Breadboard',
              id: 'breadboard-engine',
            },
            {
              icon: Sliders,
              title: 'Virtual Digital Trainer Kit',
              desc: 'University bench unit featuring +5V/GND power control, 8 toggle switches, clock/pulse generator, 7-segment displays, logic probe, and scope.',
              action: () => onNavigate('trainer'),
              cta: 'Launch Trainer Kit',
              id: 'trainer-kit',
            },
            {
              icon: Microchip,
              title: 'Verified TTL & CMOS IC Library',
              desc: '24 datasheet-accurate 74LS and CD4000 chips including 7400, 7402, 7408, 7474, 7476, 7483, 7490, 74138, 74151, and 4017.',
              action: () => onNavigate('ic-library'),
              cta: 'Browse ICs',
            },
            {
              icon: FlaskConical,
              title: 'University Practical Laboratory',
              desc: 'Guided DSD experiments, combinational/sequential labs, K-map & Quine-McCluskey minimizer, and graded challenges with lab notebook.',
              action: () => onNavigate('practical-lab'),
              cta: 'View Experiments',
              id: 'experiments',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                id={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 flex flex-col justify-between gap-5 hover:border-cyan-500/50 transition-colors"
              >
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#172033] border border-slate-200 dark:border-slate-700 flex items-center justify-center text-cyan-600 dark:text-[#00D9FF]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={item.action}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-600 dark:text-[#00D9FF] hover:underline cursor-pointer self-start"
                >
                  {item.cta}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Gate Preview Strip */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1220] p-8 flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="space-y-2 max-w-xl">
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
              Master Digital Electronics from First Principles
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Move seamlessly from truth tables and Karnaugh maps to physical DIP-14 wiring and
              multi-stage clocked counters.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-slate-700 dark:text-slate-300">
            <GateSymbolSVG type="AND" activeOut className="w-20 h-12" />
            <GateSymbolSVG type="NAND" className="w-20 h-12" />
            <GateSymbolSVG type="XOR" activeOut className="w-20 h-12" />
            <button
              type="button"
              onClick={() => onNavigate('truth-table')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-slate-900 text-white dark:bg-[#7C5CFF] dark:text-white hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              Try Truth Table &amp; K-Map Solver
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 dark:border-slate-800/80 py-8 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono">LOGICLAB · Digital Electronics Laboratory</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('ic-library')}
              className="hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
            >
              IC Datasheets
            </button>
            <button
              type="button"
              onClick={() => onNavigate('practical-lab')}
              className="hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
            >
              Practical Lab
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
            >
              Open Workspace
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
