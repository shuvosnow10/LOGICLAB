# LOGICLAB Architecture

## 1. Strict Separation: Pure Engine vs. React UI
- **`src/engine/`** contains zero React, DOM, or UI imports (`breadboardEngine.ts`, `gateCatalog.ts`, `icLibraryData.ts`, `breadboardViewport.ts`, `presetsAndStorage.ts`, `sceneModules.ts`, `selfTestRunner.ts`). All electrical connectivity, unit-delay event simulation, IC catalog definitions, viewport math, modular scene layout, headless self-testing, and project persistence are pure TypeScript modules tested directly via Vitest.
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

## 5. Read-Only AI Tutor Assistant (`api/chat.ts`, `src/server/`, `src/assistant/`)
- **Server-Side Isolation (`api/chat.ts`, `src/server/chatHandler.ts`, `src/server/gemini.ts`)**: Production requests deploy as a Vercel Serverless Function at `POST /api/chat` (mirrored in dev by a `vite.config.ts` `configureServer` middleware reading `.env.local` via `loadEnv`). Only `src/server/gemini.ts` imports `@google/genai` (`generateContentStream`), holds the server-only system instruction, and reads `GEMINI_API_KEY` and `GEMINI_MODEL` (`gemini-3.5-flash` default) from server environment variables. `chatHandler.ts` enforces method, origin/referer (`ALLOWED_ORIGINS` or same host), per-IP rate limiting, `40 KB` body / `12 KB` context limits, `30 s` timeouts, plain-text chunk streaming, and sanitized error responses.
- **Pure Context Snapshot (`src/assistant/buildContext.ts`)**: Builds a compact read-only JSON snapshot solely when a message is sent (never on render or during streaming), omitting any stored experiment solution wiring/oracles and capping output at `12 KB` (`truncated: true`, dropping net details first).
- **Right-Panel Tab & Hotkey Isolation (`src/assistant/AssistantPanel.tsx`, `src/assistant/chatStorage.ts`, `src/views/BreadboardView.tsx`)**: Mounted as the third tab (`Assistant`) in the existing right panel inside the full-screen workspace container. Renders Markdown/GFM safely with `react-markdown` + `remark-gfm` (inert escaped raw HTML, `noopener noreferrer` external links, horizontally scrollable tables), maintains up to 30 messages in `localStorage`, and suppresses all workspace single-key/wire-cancel hotkeys while focus is inside the Assistant panel.

## 6. Extended Kit ("Computer Architecture Kit") & Headless Self-Test
- **Modular Scene Layout (`src/engine/sceneModules.ts`, `src/components/ExpansionModulesLayer.tsx`)**:
  - Standard Kit (`kit: 'standard'`) renders only `core` (`1860×820`) so geometry and layout remain regression-locked (`src/tests/layoutLock.test.ts`).
  - Computer Architecture Kit (`kit: 'extended'`) adds `bb2` (`Breadboard 2` at `x=1900, y=0`, `1600×440`) and `bb3` (`Breadboard 3` at `x=0, y=860`, `1600×440`), each with an 830-hole breadboard (`BB2-T`/`BB2-R`, `BB3-T`/`BB3-R`) and an 8-pair `+5V / GND` power strip (`BB2-PWR`, `BB3-PWR`), yielding a `3500×1300` scene (`EXTENDED_MIN_ZOOM = 0.15`, module focus via `computeModuleFocusView`, downgrade guard via `canSwitchKit`).
- **Memoized Hole Layers & Save Format v2 (`src/views/BreadboardView.tsx`, `src/engine/presetsAndStorage.ts`)**:
  - `BreadboardHolesLayer` and `ExpansionHolesLayer` are `React.memo`-wrapped and receive zero `zoom`, `pan`, `view`, or `isLowDetail` props, preventing pan/zoom hole re-renders.
  - `SAVE_FORMAT_VERSION = 2` persists `kit` and per-component `boardId`, migrating v1 Standard saves cleanly via `migrateSavedProject` and inferring `extended` when expansion endpoints exist (`inferProjectKit`).
- **Headless Multi-Board Self-Test (`src/engine/selfTestRunner.ts`)**:
  - `runTrainerSelfTest(kit, options?)` runs combinational (`74LS08`), latch (`74LS00`), and sequential (`74LS74`) checks against disposable circuit copies per active board (`Core (Trainer)` in Standard Kit; `Core (Trainer)`, `Breadboard 2`, `Breadboard 3`, and `Cross-Board (Trainer ↔ Breadboard 2)` in Extended Kit). Results render solely inside the right side panel (`data-testid="self-test-panel"`), leaving user workspace state untouched.

