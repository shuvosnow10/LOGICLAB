# Verification Report

## Summary of Automated Verification

All automated TypeScript checks, production Vite bundle compilation, visual/geometry snapshot freeze checks, simulation engine suites, experiment verification suites, assistant security/streaming suites, Extended Kit checks, and headless Self-Test isolation/fault-injection suites passed after the final code changes.

### 1. Build, Type-Check & Geometry Freeze
- `npx tsc --noEmit` (`lint_applet`): **Passed** (0 errors).
- `npm run build` (`compile_applet`): **Passed**.
- `src/tests/layoutLock.test.ts`: **4 / 4 passed** (54 ms) — existing snapshots and visual/geometry freeze assertions passed unmodified.

### 2. Core Simulation, Viewport, Extended Kit & Headless Self-Test (`src/engine/__tests__/`)
Ran sequentially (`--fileParallelism=false`): **7 / 7 files, 130 / 130 tests passed** in **7.39 s**:
- `src/engine/__tests__/breadboardEngine.test.ts`: **81 / 81 passed** (1,085 ms).
- `src/engine/__tests__/experimentAndControls.test.ts`: **19 / 19 passed** (3,103 ms).
- `src/engine/__tests__/breadboardViewport.test.ts`: **11 / 11 passed** (15 ms).
- `src/engine/__tests__/fullscreenController.test.ts`: **6 / 6 passed** (10 ms).
- `src/engine/__tests__/extendedKit.test.ts`: **6 / 6 passed** (76 ms):
  - Standard v1 save migration (`migrateSavedProject`), identical core hole states across Standard & Extended kits, and v2 Extended save/load round-trip (`boardId`, expansion wires, `inferProjectKit`).
  - Unique IDs across all `2,568` endpoints (`46` trainer terminals + `3 × 830` breadboard holes + `32` expansion power strip sockets), trench/column/board isolation, `powerOn`-gated `BB2-PWR`/`BB3-PWR` rails, and cross-board wiring.
  - `14`, `16`, `24`, `28`, and `40`-pin DIP boundary/straddling/non-overlap checks.
  - `canSwitchKit` guard blocking `extended -> standard` while expansion items remain.
  - Extended viewport (`3500×1300`, `EXTENDED_MIN_ZOOM = 0.15`), `computeModuleFocusView`, and scrollbar metrics.
  - `React.memo` isolation of `BreadboardHolesLayer` and `ExpansionHolesLayer` from `zoom`/`pan`/`view`/`isLowDetail` props, and zero React/DOM/browser imports in `src/engine/` and `src/assistant/buildContext.ts`.
- `src/engine/__tests__/selfTestRunner.test.ts`: **3 / 3 passed** (333 ms):
  - Strict headless isolation: verified deep equality before/after running `runTrainerSelfTest('extended')` and `runTrainerSelfTest('standard')` across workspace `components` (`core`, `bb2`, `bb3`), `wires`, switch states, clock mode, `powerOn`, `railPowerEnabled`, `kit`, `selectedCompId`/`selectedWireId`, `camera` (`zoom`/`pan`), `history.length`, and `savedProject`; verified `BreadboardView.tsx` `runSelfTest` performs zero workspace mutations and renders `data-testid="self-test-panel"` inside `data-testid="right-sidebar"` (no canvas overlay).
  - Standard Kit (`Core (Trainer)`: 6/6) and Computer Architecture Kit (`Core (Trainer)`: 6/6, `Breadboard 2`: 6/6, `Breadboard 3`: 6/6, `Cross-Board (Trainer ↔ Breadboard 2)`: 2/2 — total 20/20) pass cleanly.
  - Isolated fault injection on `Breadboard 2` (both `BB2-PWR:VCC:1` open-wire fault and `BB2-T:20:H` open-column fault) fails explicitly on `Breadboard 2` while `Core (Trainer)` and `Breadboard 3` continue to pass.

### 3. Assistant & Full Verification Suites
- `src/assistant/__tests__/` (`assistantClient.test.ts`, `buildContext.test.ts`, `secretScan.test.ts`, `serverChat.test.ts`): **4 / 4 files, 20 / 20 tests passed**.
- `src/tests/verification/breadboardAndPanel.test.ts`: **13 / 13 passed**.
- `src/tests/verification/coverageAndPinouts.test.ts`: **28 / 28 passed**.
- `src/tests/verification/experimentsAndTools.test.ts`: **77 / 77 passed** (13.54 s).
- `src/tests/verification/icBehaviorAndElectrical.test.ts`: **86 / 86 passed** (55.94 s — exhaustive multi-thousand-vector combinational and 5,000-step sequential PRNG suites).

## What Could Not Be Verified Headlessly
- **Live Browser Rendering & Interactive Visual Inspection**: The Node/Vitest environment has no DOM browser/Playwright runtime, so interactive pointer drag-and-drop, CSS theme contrast, scrollbars/minimap mouse drag smoothness at runtime, and visual alignment/appearance inside a live browser viewport were not visually inspected.
