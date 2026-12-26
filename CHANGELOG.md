# Changelog

## 2026-12-01 — Isolated Headless Multi-Board Self-Test

### Fixed & Added
- **Pure Headless Self-Test Engine (`src/engine/selfTestRunner.ts`)**:
  - Replaced inline workspace-mutating self-test logic with pure `runTrainerSelfTest(kit, options?)` executing entirely on isolated copies without reading or mutating user components, wires, trainer switches, clock mode, power state, kit selection, camera, undo history, or saved projects.
  - **Standard Kit Coverage**: Runs `74LS08` (4-combo truth table), `74LS00` (NAND latch Set+Hold), and `74LS74` (rising-edge D flip-flop) on `Core (Trainer)`.
  - **Computer Architecture Kit (`extended`) Coverage**: Runs all checks separately on `Core (Trainer)`, `Breadboard 2` (using `BB2-T:*` & `BB2-PWR:*`), `Breadboard 3` (using `BB3-T:*` & `BB3-PWR:*`), and a `Cross-Board (Trainer ↔ Breadboard 2)` signal check (`P:SW_4 -> BB2 74LS08 Pin 3 -> P:LED_4`), reporting PASS/FAIL per board and per step.
- **Side-Panel-Only Self-Test Results (`src/views/BreadboardView.tsx`)**:
  - Removed the floating canvas Self-Test overlay and rendered per-board Self-Test results cleanly inside the existing right side panel (`data-testid="self-test-panel"`).
- **Tests & Docs (`src/engine/__tests__/selfTestRunner.test.ts`, `VERIFICATION.md`, `MODEL.md`, `ARCHITECTURE.md`)**:
  - Added Vitest verification for strict workspace isolation, Standard/Extended multi-board coverage, and per-board fault injection isolating `Breadboard 2` failures while `Core (Trainer)` and `Breadboard 3` continue to pass.

## 2026-11-30 — Extended Kit ("Computer Architecture Kit")

### Added
- **Modular Scene & Expansion Breadboards (`src/engine/sceneModules.ts`, `src/components/ExpansionModulesLayer.tsx`, `src/types/electronics.ts`)**:
  - Added optional `Computer Architecture Kit` (`kit: 'extended'`) alongside `Standard Kit` (`kit: 'standard'`) while preserving the `1860×820` Standard scene unchanged (`layoutLock.test.ts` intact).
  - Placed `Breadboard 2` (`bb2`, `x=1900, y=0`) to the right and `Breadboard 3` (`bb3`, `x=0, y=860`) below Trainer Core (`3500×1300` total canvas), each with an 830-hole solderless breadboard (`BB2-T`/`BB2-R`, `BB3-T`/`BB3-R`) and an 8-pair `+5V / GND` Power Distribution Strip (`BB2-PWR`, `BB3-PWR`).
  - Wrapped `BreadboardHolesLayer` and `ExpansionHolesLayer` in `React.memo` isolated from `zoom`/`pan`/`view`/`isLowDetail` props so zooming and panning do not re-render breadboard holes.
- **Multi-Board Simulation, Viewport Focus & Save Format v2 (`src/engine/breadboardEngine.ts`, `src/engine/breadboardViewport.ts`, `src/engine/presetsAndStorage.ts`, `src/views/BreadboardView.tsx`, `src/App.tsx`)**:
  - Extended endpoint parsing, Union-Find netlist, IC placement validation (`14, 16, 24, 28, 40`-pin DIP support), Inspector board labels, and cross-board wiring across all 3 boards and 2 power strips.
  - Added toolbar `Kit` selector (with `canSwitchKit` guard blocking downgrade while expansion items remain), `Go to` module focus dropdown (`computeModuleFocusView`), `EXTENDED_MIN_ZOOM = 0.15`, extended minimap, and Save Format v2 migration (`SAVE_FORMAT_VERSION = 2`, `inferProjectKit`, `migrateSavedProject`).

## 2026-11-28 — Read-Only LogicLab Assistant (Server-Side Gemini Proxy, Context Builder & Right-Panel Tab)

### Added
- **Server-Side Gemini Endpoint (`api/chat.ts`, `src/server/chatHandler.ts`, `src/server/gemini.ts`, `vite.config.ts`, `.env.example`)**:
  - Added Vercel Serverless Function `POST /api/chat` and matching dev-only Vite middleware (`loadEnv` server-side) backed by `@google/genai` `generateContentStream` (`DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash'`, overridable via `GEMINI_MODEL`).
  - Kept the API key (`GEMINI_API_KEY`) and system prompt strictly server-side; enforced `405` on non-POST, `403` origin/referer allowlist (`ALLOWED_ORIGINS` / same host), `429` in-memory per-IP rate limit (20 req / 10 min), `413` body (`40 KB`) and context (`12 KB`) caps, `400` payload validation (max 20 messages, 2000 chars each), `503` when unconfigured or `ASSISTANT_ENABLED=false`, `maxOutputTokens: 1024`, 30 s abort timeout, plain-text chunk streaming, and sanitized error JSON without keys or stack traces.
- **Pure Circuit Context Snapshot (`src/assistant/buildContext.ts`)**:
  - Built a React-free JSON snapshot generator evaluated only on send: app mode (without any solution wiring), power & clock state, placed ICs (pins, nets, power status), trainer switch/LED/7-seg states, multi-endpoint readable nets, engine diagnostics, selected component, failed `lastCheckResult` rows only, and catalog pin/function references, capped at `12 KB` (`truncated: true` with nets dropped first).
- **Right-Panel Assistant Tab (`src/assistant/AssistantPanel.tsx`, `src/assistant/chatStorage.ts`, `src/views/BreadboardView.tsx`)**:
  - Added one matching toolbar Assistant toggle next to the Inspector toggle and an `Assistant` tab inside the existing right panel (renders inside the full-screen container).
  - Implemented safe Markdown + GFM rendering (`react-markdown` + `remark-gfm` with raw HTML rendered as inert text, horizontally scrolling tables, `noopener noreferrer` links), streaming with `Stop` abort, `Include my circuit` toggle, 4 quick-action chips, friendly error cards with `Retry` (including preview `404`/HTML detection), 30-message `localStorage` persistence with `Clear chat`, and chat-focused hotkey/`Esc` isolation.
- **Verification & Docs (`src/assistant/__tests__/*`, `README.md`, `ARCHITECTURE.md`)**:
  - Added Vitest suites for `buildContext`, server validation/streaming/sanitization, client secret scanning, and client interaction/markdown/hotkey guards; documented Vercel deployment and `Assistant setup` in `README.md`.

## 2026-11-28 — Added 74LS73A & 74LS76A Dual JK Flip-Flops

### Added & Updated
- **IC Catalog & Search (`src/engine/gateCatalog.ts`, `src/engine/icLibraryData.ts`, `src/types/electronics.ts`)**:
  - Added **`74LS73A`** (`id: '7473'`, display `"7473 / 74LS73A"`, aliases `7473`, `73`, `74LS73`, `74LS73A`, 14-pin DIP, non-standard `VCC = Pin 4`, `GND = Pin 11`).
  - Added **`74LS76A`** (`id: '7476'`, display `"7476 / 74LS76A"`, aliases `7476`, `76`, `74LS76`, `74LS76A`, 16-pin DIP, non-standard `VCC = Pin 5`, `GND = Pin 13`).
  - Added `filterICCatalog` and `getICById` alias matching so searches by `"7473"`, `"73"`, `"7476"`, and `"76"` locate both ICs.
- **Simulation Engine (`src/engine/breadboardEngine.ts`)**:
  - Added `7473_FF` falling-edge dual JK flip-flop evaluation with active-LOW `/CLR` override, power-up `'X'` state, independent FF1/FF2 units, and TTL floating-input grouping.
  - Added simultaneous `/PRE=0, /CLR=0 -> (1, 1)` release race detection on `7476_FF` (and `74112_FF` / `7474_FF`), outputting `'X'` and emitting `"Race: preset and clear released together"`.
- **Inspector & Checklist (`src/views/BreadboardView.tsx`, `src/views/ICLibraryView.tsx`)**:
  - Surfaced `/CLR` and `/PRE` tie-HIGH guidance in the side-panel wiring checklist and rendered `functionTableNote` (setup/hold limitation and floating input rules) beneath the Function Table without changing scene geometry.
- **Documentation & Tests (`MODEL.md`, `src/engine/__tests__/breadboardEngine.test.ts`)**:
  - Added table-driven Vitest verification covering exact pinouts, catalog-driven power pin checks (`4/11` vs `14/7` and `5/13` vs `16/8`), falling-edge JK truth tables across both flip-flops, async `/PRE` & `/CLR` overrides & race warning, independent FFs, divide-by-2 & 0–3 ripple counting, search aliases, and project save/load.

## 2026-11-28 — Thinner Connecting Wires with Preserved 12px Hit Target

### Changed
- **Visible Wire Thickness & Proportional Outline (`src/engine/breadboardViewport.ts`, `src/components/TrainerSvgOverlays.tsx`, `src/views/BreadboardView.tsx`)**:
  - Reduced `WIRE_STROKE_TARGET_PX` from `4.0` to `2.5` and SVG clamp range from `[3.0, 7.5]` to `[1.15, 6.0]` so visible wires render at ~`2.5 px` at Fit zoom and remain within `1.5 px`–`5 px` on screen across `25%`–`400%` zoom.
  - Scaled `wireOutlineWidth` proportionally (`wireStrokeWidth * 1.5`, replacing `wireStrokeWidth + 2.4`).
  - Added `wireHitWidth = Math.max(16.4, wireOutlineWidth + 10, 12 / safeZoom)` and wired it into `WireCableGraphic` so the invisible click/hit stroke stays at least `12 px` on screen at `25%`, `100%`, and `400%` zoom.
- **Tests (`src/engine/__tests__/breadboardViewport.test.ts`)**:
  - Updated Fit-zoom wire metric assertion and added coverage checking `1.5–5 px` visible stroke and `>= 12 px` hit stroke at `25%`, `100%`, and `400%` zoom.

## 2026-11-28 — Reliable Breadboard Full-Screen & Focus Mode

### Fixed & Added
- **Native Fullscreen API + CSS Focus-Mode Fallback (`src/engine/fullscreenController.ts`, `src/views/BreadboardView.tsx`, `src/App.tsx`)**:
  - Repaired the existing toolbar full-screen button (`Maximize2` / `Minimize2`, tooltip `"Full screen (F)"`) instead of adding a duplicate button.
  - Calls standard `requestFullscreen()` with `webkitRequestFullscreen` / `webkitRequestFullScreen` fallbacks on the outer breadboard workspace container (containing toolbar, sidebars, scene, overlays, toasts, and waveform drawer) and listens to `fullscreenchange` / `webkitfullscreenchange` so `Esc` or browser-chrome exit stays synchronized.
  - Falls back cleanly to full-viewport CSS focus mode (`fixed inset-0 z-50`) when the Fullscreen API is unavailable or rejected (e.g. inside restricted iframes) and displays `"Full screen was blocked by the browser. Using focus mode."`.
  - Displays `"Press Esc to exit full screen"` toast inside the workspace container on entry; adds `F` full-screen toggle (ignored inside inputs, selects, textareas, and `contentEditable` elements) and updates the Quick Guide & Keyboard Shortcuts overlay + HUD.
  - Hides the main App sidebar, top navigation header, page margins, and tutorial banner while in full-screen/focus mode; library and inspector sidebars start collapsed and render as overlays when opened so they never resize or shift the scene.
- **Center-Preserving & Fit-Aware Camera Resize (`src/engine/breadboardViewport.ts`, `src/views/BreadboardView.tsx`)**:
  - Added pure `resizeViewTransform`: `ResizeObserver` refits automatically when the camera is in `Fit` state, or preserves manual zoom and keeps the exact board center point centered on window resize and full-screen enter/exit.
- **Tests (`src/engine/__tests__/fullscreenController.test.ts`, `src/engine/__tests__/breadboardViewport.test.ts`)**:
  - Added Vitest tests for mocked Fullscreen API (enter, `webkit` fallback, exit, `fullscreenchange` Esc sync, rejection -> focus fallback, `F` hotkey input guard) and camera resize behavior.

## 2026-11-27 — Event-Driven Simulation Engine, Validated 74LS Catalog & Waveform Viewer

### Added
- **Event-Driven Unit-Delay 4-State Engine (`src/engine/breadboardEngine.ts`, `src/types/electronics.ts`)**:
  - Decomposed multi-gate and sequential ICs into `SimUnit` primitives executed across unit-delay delta waves (`MAX_WAVES = 64`) with persistent `BreadboardSimMemory` (`simTime`, `deltaCyclesUsed`, `netStates`).
  - Added power-up `'X'` state for gate-built latches (`74LS00`, `74LS02`, D latches) and edge-triggered flip-flops (`74LS74`, `74LS76`, `74LS112`).
  - Implemented SR latch simultaneous forbidden-input release race detection (`"Race: forbidden input released"` + outputs to `'X'`).
  - Added delta-cycle snapshot & per-SCC autonomous `'X'` feedback loop oscillation detection (`"Oscillation detected on net ..."`).
  - Tracked edge detection across delta steps for ripple cascades such as `74LS90` / `74LS93` (`QA -> CKB`).
- **Validated IC Catalog (`src/engine/gateCatalog.ts`, `src/engine/icLibraryData.ts`)**:
  - Added `validateICCatalog` (enforces 14/16 pins and contiguous `1..pinCount` without duplicates or gaps).
  - Verified exact pinouts and simulation models for `74LS74`, `74LS112`, `74LS83A` (`7483` alias), `74LS138`, `74LS139`, `74LS147` (corrected `10=I1, 11=I2, 12=I3, 13=I9`), `74LS148`, `74LS151`, `74LS153`, `74LS157`, `74LS90`, and `74LS93`.
  - Excluded unverified ICs (`74LS75`, `74LS279`, `74LS194`, `74LS85`) into `UNVERIFIED_ICS` (`"pinout needs datasheet verification"`), surfaced in Left Sidebar search when queried.
- **Collapsible Waveform Viewer & Inspector Function Tables (`src/components/WaveformDrawer.tsx`, `src/views/BreadboardView.tsx`)**:
  - Added bottom Waveform Drawer (closed by default, outside the frozen SVG scene) supporting up to 8 traced nets/pins/terminals plotted (`0`, `1`, `Z`, `X`) vs `simTime`, with Pause, Clear, horizontal scroll, and channel removal.
  - Enhanced Right Inspector with per-pin description/direction, trace toggle, and full IC datasheet function table; expanded toolbar `Self-Test` with `74LS00` SR latch Set/Hold and `74LS74` rising-edge checks.
- **Visual Freeze Snapshot Guard & Expanded Test Suite (`src/tests/layoutLock.test.ts`, `src/engine/__tests__/breadboardEngine.test.ts`)**:
  - Locked trainer/breadboard SVG geometry, coordinates, palette, and typography; added Part 1 latch/race/oscillation tests and exhaustive Part 2 IC tests (including all 512 `74LS83A` combinations).
- **Documentation (`/ARCHITECTURE.md`, `/MODEL.md`)**:
  - Documented unit-delay delta scheduling, latch/race semantics, oscillation detection, explicit non-modeling of setup/hold times, and engine/UI separation.

## 2026-11-27 — Digital Logic Trainer Panel & 4-Way Viewport Pan Fix

### Fixed
- **4-Way Pan Bug Root Cause & Resolution (`src/views/BreadboardView.tsx`, `src/engine/breadboardViewport.ts`)**:
  - *Root cause*: The custom `wheel` listener ignored `e.deltaX` and `e.shiftKey`, always calling `zoomAtPoint` on `e.deltaY`, while `ResizeObserver` re-ran `computeFitView` on slight container shifts, resetting `pan`. Horizontal scrollbars, arrow-key panning, and a `Hand` pan tool were also absent.
  - *Fix*: Added `getPanBounds`, `panBy`, and `computeScrollbarMetrics` to `breadboardViewport.ts`; added a `Hand (H)` pan tool, `Shift+wheel` horizontal pan, 2D trackpad `deltaX/deltaY` pan (`Ctrl/Meta+wheel` and vertical mouse-wheel zoom), `Arrow` keys 4-way pan, draggable horizontal (`data-testid="h-scrollbar"`) and vertical (`data-testid="v-scrollbar"`) scrollbars, clickable viewport mini-map (`data-testid="minimap"`), and restricted `ResizeObserver` auto-fit to initial viewport measurement so user pan/zoom is preserved.

### Added
- **Unified Digital Logic Trainer Panel (`src/views/BreadboardView.tsx`, `src/engine/breadboardEngine.ts`, `src/types/electronics.ts`)**:
  - Built a unified blue-framed SVG trainer (`1860×820`) that pans and zooms with the central 830-hole breadboard so jumper wires run seamlessly between panel terminals and breadboard holes:
    - **Top-Left Power Section**: `POWER` ON/OFF rocker switch with lit indicator lamp, `5.0V` / `0.0V` readout, `+5V` red & `GND` black binding posts (`P:VCC_POST`, `P:GND_POST`), and `HIGH (+5V)` / `LOW (GND)` sockets (`P:HIGH_SOCK`, `P:LOW_SOCK`).
    - **Top-Middle Clock & Pulsers**: `CLK OUT` (`P:CLK_OUT`), logarithmic frequency knob (`1 Hz`–`1 kHz`, pointer drag + keyboard arrows), `RUN/STOP` toggle, `STEP` single-step trigger, and two debounced `PULSE A` & `PULSE B` momentary pushbuttons with complementary `Q`/`Q'` terminals.
    - **Right Output Indicators**: 16 built-in-resistor LEDs (`L0–L15`, `P:LED_0..15`) showing lit (HIGH & powered), dark (LOW), or dark + `?` badge (floating `Z` / unknown `X`), plus a BCD 7-segment display (`P:SEG_A..D`, `P:SEG_DP`) with invalid/floating/unpowered blanking.
    - **Bottom Logic Input Switches**: 16 toggle switches (`S0–S15`, `P:SW_0..15`, UP=`1`/`+5V`, DOWN=`0`/`0V`) with 120ms animated levers, live `1/0/Z` state badges, and `72×112` SVG hit areas.
- **IC-Only Breadboard & Legacy Migration (`src/engine/breadboardEngine.ts`, `src/engine/presetsAndStorage.ts`)**:
  - Breadboard holds only ICs and wires; legacy saved circuits containing breadboard-mounted switches, LEDs, resistors, or clocks are automatically migrated onto Trainer Panel switches/LEDs with a clear banner.
  - Updated `Self-Test` toolbar check to build `S0/S1 -> 74LS08 -> L0` and verify all 4 AND truth table cases.
  - Updated `/MODEL.md`, `breadboardViewport.test.ts`, and `breadboardEngine.test.ts`.

## 2026-11-27 — Wiring, Switches, LEDs, Electrical Simulation Model & Self-Test

### Added
- **`/MODEL.md`**: Documents digital voltage logic thresholds (`>= 2.0V` HIGH / `<= 0.8V` LOW), TTL (`74LS`) vs CMOS (`CD4xxx`) floating input rules, missing VCC/GND `X` propagation, bus contention resolution, and LED series-resistor modeling.
- **`src/engine/__tests__/breadboardEngine.test.ts`**: Vitest simulation suite covering the 7408 4-input truth table, missing VCC (`Pin 14`) and GND (`Pin 7`) `X` outputs, TTL vs CMOS floating input diagnostics, two-output contention diagnostics, center-trench isolation vs wire bridging, LED missing-resistor warning + reverse-bias behavior, and save/load persistence round-trip.
- **Toolbar `Self-Test` Action (`src/views/BreadboardView.tsx`)**: Builds a live `74LS08 + 2 switches + 330Ω resistor + Green LED` circuit, evaluates all four `(0,0)`, `(0,1)`, `(1,0)`, `(1,1)` combinations through `simulateBreadboard`, and presents pass/fail results per step in an overlay card.

### Changed
- **`src/types/electronics.ts` & `src/engine/presetsAndStorage.ts`**: Replaced amber (`#FFB84D`) wire color with blue (`#3B82F6`) so amber remains reserved for hover/selection highlights; added `holeNets`, `netHoles`, `hasSeriesResistor`, and `reason` to simulation output; added series `330Ω` resistors to breadboard presets.
- **`src/engine/breadboardViewport.ts`**: Set Fit-zoom wire stroke to `4.0px` (`wireOutlineWidth = wireStrokeWidth + 2.4`) for high-contrast cable rendering.
- **`src/engine/breadboardEngine.ts`**:
  - Upgraded `DIP_SWITCH` to an 8-position bank (`16` pins across rows `E`/`F`).
  - Computed Union-Find `holeNets` / `netHoles` mappings (`"Net N"`), series-resistor validation (`hasSeriesResistor` + `"No current-limiting resistor"` warning), explicit `Pin 14` / `Pin 7` missing-power diagnostics, TTL vs CMOS floating-input handling, and driver-pin contention messages.
- **`src/views/BreadboardView.tsx`**:
  - Implemented mutually exclusive `Select (V)`, `Wire (W)`, and `Move (M)` tool state machine with a one-line dynamic hint bar (`data-testid="hint-bar"`), `6px` drag threshold (switches toggle cleanly in `Select` and `Wire` modes; component drag restricted to `Move`), Right-click/`Esc` cancel, `Delete` removal, and `Ctrl+Z`/`Ctrl+Y` undo/redo.
  - Upgraded wiring with pulsing amber start ring, live preview wire, `14px` screen-space snapping, invalid-target red `X` cursor + hint reason, rounded right-angle corners, dark contrast under-stroke, metallic plug caps, rail-aware Red (`+5V`) / Black (`GND`) auto-color selection, selectable white outline with draggable end handles + Inspector color picker, and full-net amber hover highlighting (`"F12 - Net N"`).
  - Upgraded switches (120ms animated toggle lever with `ON`/`OFF` + `1`/`0`, 2-pin SPST bridge, momentary pointer-hold Pushbutton, 8-position DIP bank, 3-pin SPDT slide switch) and 5mm LEDs (longer Anode `A+` / shorter Cathode `K−` leads, tinted domes, zoom-scaled post-wire glow layer, Inspector OFF diagnostics, and `"⚠ No resistor"` warning badge).

## 2026-11-27 — Virtual Breadboard Layout, Viewport, Zoom/Pan & Sizing Fix

### Added
- **`src/engine/breadboardViewport.ts`**: Pure TypeScript viewport math module (zero React/UI imports) implementing `computeFitView` (with 16px margin), `zoomAtPoint` (`25%–400%` bounds), `clampPan`, `pinchZoomAndPan`, and `getZoomAdaptiveMetrics`.
- **`src/engine/__tests__/breadboardViewport.test.ts`**: Vitest unit test suite covering fit-to-bounds scaling across 1366x768 and 1920x1080 viewports, cursor-centered zoom invariance, 25%–400% clamping, pan boundary clamping, two-finger pinch zoom + pan, and adaptive label/wire sizing at Fit zoom.
- **`vitest` devDependency & `npm test` script** in `package.json`.

### Changed
- **`src/App.tsx`**: Auto-collapses the main navigation sidebar to icons on the `breadboard` route and removes outer height constraints/padding so the Virtual Breadboard workspace fills 100% of remaining viewport height.
- **`src/views/BreadboardView.tsx`**:
  - Library and Inspector sidebars now initialize collapsed on viewports under `1400px` wide and use a full-height flex layout (`h-full flex flex-col`).
  - Added `ResizeObserver` and `window` resize handling to auto-fit all 63 columns and both power rail pairs with `16px` padding on load, resize, panel collapse/expand, and **Fit** click.
  - Replaced synthetic wheel zoom with a non-passive cursor-centered wheel listener (`25%–400%`), added pointer-event panning (`Space+Drag`, middle-mouse drag, two-finger drag) with off-screen clamping, and added two-finger pinch-zoom (`touch-action: none`).
  - Enlarged `SWITCH` / `PUSHBUTTON` / `SPST_SWITCH` / `SPDT_SWITCH` / `CLOCK` footprints (`>= 3x2` hole pitches), `LED` footprints (`>= 2x2` hole pitches), hole hit targets (`18x18` SVG hitboxes), wire strokes (`>= 3px` effective), and component/board labels (`>= 12px` effective at Fit zoom with high-contrast stroke halos).
  - Converted the Quick-Start guide banner into a dismissible floating overlay so it never reduces canvas size.
  - Changed connected-hole hover highlighting to bright amber (`#F59E0B` / `#FDE68A`), distinct from red/blue power rail markings, with coordinate & state tooltips.
  - Extracted memoized `BreadboardHolesLayer` (`React.memo`) for smooth 830-hole zoom and pan performance.

