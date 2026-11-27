# LOGICLAB Architecture

## 1. Strict Separation: Pure Engine vs. React UI
- **`src/engine/`** contains zero React, DOM, or UI imports (`breadboardEngine.ts`, `gateCatalog.ts`, `icLibraryData.ts`, `breadboardViewport.ts`, `presetsAndStorage.ts`). All electrical connectivity, unit-delay event simulation, IC catalog definitions, viewport math, and project persistence are pure TypeScript modules tested directly via Vitest.
- **`src/views/` & `src/components/`** subscribe to simulation outputs and invoke `simulateBreadboard(...)` synchronously while managing viewport interactions, inspector panels, and trace drawers.

## 2. Validated IC Catalog (`src/engine/gateCatalog.ts`)
- Holds the single source of truth (`IC_LIBRARY`) for all supported TTL (`74LS`) and CMOS (`CD4000`) DIP packages, complete with exact datasheet pin directions (`INPUT`, `OUTPUT`, `CLOCK`, `VCC`, `GND`, `NC`), active-low flags, descriptions, and `functionTable` data.
- `validateICCatalog` enforces structural integrity at module initialization (14 or 16 pins, unique IDs, contiguous pins `1..pinCount` with no gaps or duplicates).
- `getICById` resolves both canonical IDs (e.g., `'7483'`) and display part numbers (e.g., `'74LS83A'`, `'74LS147'`).
- `UNVERIFIED_ICS` explicitly records chips omitted pending datasheet pin verification (`74LS75`, `74LS279`, `74LS194`, `74LS85`).
- `src/engine/icLibraryData.ts` re-exports from `gateCatalog.ts` for backwards-compatible imports across library and course views.

## 3. Unified Connectivity & Event-Driven Engine (`src/engine/breadboardEngine.ts`)
1. **Netlist Construction (Union-Find)**: Combines all 830 breadboard holes (terminal strips `A–E`, `F–J`, and 4 power rails), 46 Trainer Panel terminals (`+5V`, `GND`, `CLK`, `PULSE A/B`, `S0–S15`, `L0–L15`, `7-Seg`), and all jumper wires into deterministic named nets (`"Net 1"`, `"Net 2"`, ...).
2. **Power Validation**: Checks every IC's exact VCC and GND pin against energized supply nets; unpowered ICs force all outputs to `'X'` and emit pin-specific error diagnostics.
3. **Unit Decomposition & Delta Scheduler**: Splits multi-gate and multi-stage ICs into `SimUnit` primitives (`buildICUnits`), seeds uninitialized flip-flops/gate latches at `'X'`, and steps unit-delay waves (`MAX_WAVES = 64`) using `BreadboardSimMemory` (`time`, `unitOutputs`, `lastUnitInputs`, `unitInternals`, `netStates`, `poweredUnits`, `signature`).
4. **Hazard & Cycle Resolution**: Resolves two-driver bus contention to `'X'`, detects simultaneous SR forbidden-input release races (`"Race: forbidden input released"`), and runs delta-snapshot + per-SCC autonomous `'X'` feedback loop probes (`"Oscillation detected on net ..."`).

## 4. UI Layout, Visual Freeze & Waveform Drawer
- **Frozen Trainer + Breadboard Scene (`src/views/BreadboardView.tsx`)**: The unified SVG scene (`1860×820` chassis, 830 breadboard holes, 46 panel terminals, 16 switches, 16 LEDs, clock/pulser controls, 7-segment display, wire rendering, and pan/zoom metrics) is regression-locked by `src/tests/layoutLock.test.ts`.
- **Right Inspector Pin Function Table**: Displays selected IC pinouts with per-pin descriptions, live logic states, click-to-trace waveform watch toggles, and datasheet truth/function tables outside the SVG scene.
- **Collapsible Waveform Viewer (`src/components/WaveformDrawer.tsx`)**: Mounted as a bottom drawer outside the SVG canvas and closed by default. Records 4-state (`0`, `1`, `Z`, `X`) samples against engine `simTime` for up to 8 clicked pins, holes, or panel terminals, with Pause/Resume, horizontal scroll, Clear, and per-channel removal.
