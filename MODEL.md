# LOGICLAB Digital & Electrical Simulation Model

## 1. Digital Logic Voltage Thresholds (Nominal +5.0V TTL/CMOS)
- **Logic HIGH (`'1'`)**: Input/node voltage **>= 2.0V** (nominal `+5.0V`).
- **Logic LOW (`'0'`)**: Input/node voltage **<= 0.8V** (nominal `0.0V`).
- **Floating / High-Impedance (`'Z'`)**: Node has no active driver connected (open circuit).
- **Unknown / Contention (`'X'`)**: Node is indeterminate due to unpowered ICs, floating CMOS inputs, or conflicting drivers.

## 2. IC Power Supply Validation (VCC / VDD & GND / VSS)
- Every IC continuously validates its power pins against the energized supply rails (`+5V` and `GND`).
- When **Trainer POWER is OFF**, all supply posts (`+5V`, `GND`, `HIGH`, `LOW`), breadboard rails, panel switches (`S0..S15`), clock, and pulse outputs float (`'Z'`).
- When **POWER is OFF** or either **VCC** or **GND** is disconnected from an IC:
  - All IC output pins immediately resolve to **`'X'` (Unknown)**.
  - The Diagnostics / Status panel emits an error diagnostic naming the exact missing pin read from the IC catalog entry (for example, `Pin 4` / `Pin 11` on `74LS73A`, `Pin 5` / `Pin 13` on `74LS76A`, `Pin 5` / `Pin 12` on `74LS83A`, or `Pin 14` / `Pin 7` on standard 14-pin DIPs).

## 3. Floating Input Rules (TTL `74LS` vs CMOS `CD4xxx`)
- **TTL (`74LS` series)**: Unconnected (`'Z'`) inputs on an active gate internally float **HIGH (`'1'`)** due to multi-emitter NPN input stage physics. The engine emits a warning diagnostic naming the exact floating input pin(s) so students know to tie unused inputs explicitly (including active-LOW `/CLR` and `/PRE` inputs on flip-flops, which must be tied HIGH for normal clocked operation).
- **CMOS (`CD4000` series)**: Unconnected (`'Z'`) inputs have ultra-high gate impedance and pick up stray charge, resolving to **Unknown (`'X'`)** and propagating `'X'` to affected gate outputs. The engine emits a warning diagnostic naming the floating pin(s).

## 4. Two-Driver Bus Contention
- Multiple active outputs wired onto the same electrical net are checked on every simulation pass:
  - Identical levels (`1` + `1` or `0` + `0`) resolve cleanly without conflict.
  - Opposing active drivers (`'1'` and `'0'`) on the same Union-Find net force the entire net to **`'X' (Contention)`**, set `shortCircuitDetected = true`, and emit an error diagnostic naming **both conflicting driver pins/terminals**.

## 5. Breadboard & Trainer Panel Electrical Model
- **Unified Netlist**: All 830 breadboard holes (5-hole terminal strips `A–E` and `F–J` separated by the center IC trench, plus four continuous 50-hole power rails) and all trainer panel terminals share a single Union-Find netlist.
- **Logic Input Switches (`S0–S15`)**: When Power is ON, UP (`1`) drives `+5V` (`'1'`) and DOWN (`0`) drives `0V` (`'0'`). When Power is OFF, switch terminals float (`'Z'`).
- **Clock & Debounced Pulse Generators (`PULSE A`, `PULSE B`)**: Drive `'1'`/`'0'` (and complementary `Q` / `Q'`) when Power is ON; float (`'Z'`) when Power is OFF.
- **Output LEDs (`L0–L15`)**: Modeled as **high-impedance active-high sinks with built-in current-limiting resistors**. Each LED draws negligible logic current (does not load the node), lights only when Power is ON and its terminal net is `'1'`, remains dark on `'0'`, and displays dark + `?` when `'Z'` or `'X'`.
- **7-Segment BCD Display (`A, B, C, D, DP`)**: Decodes 4-bit BCD (`0..9`) to segments `a–g`. Invalid codes (`10..15`), floating/unknown BCD inputs (`'Z'`/`'X'`), or Power OFF trigger a blanking state (`a–g` off).
- **Breadboard Component Rule**: The breadboard workspace hosts **ICs and jumper wires only**; switches, LEDs, power supply, clock, and 7-segment display live on the surrounding trainer panel. Legacy discrete components in older saved projects are migrated automatically onto available panel switches/LEDs on load.

## 6. Event-Driven Unit-Delay & Delta-Cycle Simulation
- **Unit Decomposition**: Multi-gate DIP packages (`74LS00`, `74LS02`, `74LS04`, `74LS08`, `74LS32`, `74LS86`, `74LS266`, `CD4011`, etc.), dual flip-flops (`74LS73A`, `74LS74`, `74LS76A`, `74LS112`), dual decoders/MUXes (`74LS139`, `74LS153`), and split ripple stages (`74LS90` Mod-2 + Mod-5, `74LS93` Mod-2 + Mod-8) are decomposed into independent `SimUnit` primitives rather than evaluated atomically as a whole chip.
- **Unit Propagation Delay (`deltaCyclesUsed` & `simTime`)**: Every simulation call settles across discrete unit-delay delta waves (`MAX_WAVES = 64`), propagating output changes net-by-net until steady state or cycle detection. `simTime` advances deterministically across delta steps and persistent `BreadboardSimMemory` transitions.
- **Clock Edge Detection Across Delta Steps**: Sequential units (`74LS74` rising `↑`, `74LS73A` / `74LS76A` / `74LS112` / `74LS90` / `74LS93` falling `↓`, `CD4017` rising `↑`) track previous clock levels per unit input (`lastUnitInputs`) both across user/clock ticks and across intra-call delta waves (such as `74LS90`/`74LS93` `QA -> CKB` ripple cascades or `74LS73A` `1Q -> 2CLK`).
- **Timing Model Limitation (Setup / Hold Times)**: **Setup time ($t_{su}$) and hold time ($t_h$) are NOT modeled.** Flip-flops and counters sample synchronous inputs (`D`, `J`, `K`) instantaneously on the active clock edge within a delta wave; therefore, **`J` and `K` must be stable before the falling clock edge**.

## 7. Gate-Built Memory, Power-Up `'X'` State & Races
- **Uninitialized Power-Up (`'X'`)**: Cross-coupled gate latches (`74LS00` NAND / `74LS02` NOR SR latches, gated D latches) and flip-flops (`74LS73A`, `74LS74`, `74LS76A`, `74LS112`) power up with output `'X'` (Unknown) until an active Set, Reset, Preset (`/PRE`), Clear (`/CLR`), or valid clocked transition from/to a known state resolves them. Once resolved, `BreadboardSimMemory` preserves latched state across subsequent simulation steps while powered.
- **SR Latch & Flip-Flop Preset/Clear Simultaneous Release Races**:
  - **Active-LOW NAND SR Latch (`74LS00`)**: `S'=0, R'=0` forces both outputs HIGH (`1, 1`). Releasing simultaneously from `(0, 0)` to Hold `(1, 1)` causes a unit-delay race cycle that resolves outputs to **`'X'`** and emits the warning **`"Race: forbidden input released"`**.
  - **Active-HIGH NOR SR Latch (`74LS02`)**: `S=1, R=1` forces both outputs LOW (`0, 0`). Releasing simultaneously from `(1, 1)` to Hold `(0, 0)` resolves outputs to **`'X'`** and emits the warning **`"Race: forbidden input released"`**.
  - **Flip-Flop Async Preset & Clear (`74LS76A`, `74LS112`, `74LS74`)**: Holding `/PRE=0` and `/CLR=0` together forces `Q=1, /Q=1` (non-stable). Releasing both simultaneously to `(1, 1)` resolves outputs to **`'X'`** and emits the warning **`"Race: preset and clear released together"`**.

## 8. Feedback Cycle & Oscillation Detection
- **Delta-Cycle Snapshot Detection**: During settling, if the full `(unitOutputs, unitInternals)` snapshot repeats (and is not resolved as an SR forbidden-release race) or exceeds `MAX_WAVES = 64`, all varying loop outputs are clamped to **`'X'`**, `unstableOscillation` is set to `true`, downstream logic re-settles with `'X'`, and diagnostics emit **`"Oscillation detected on net Net N"`**.
- **Autonomous `'X'` Self-Loop Probe**: Unstable odd-inversion loops starting at `'X'` (such as `74LS04` `Pin 2 -> Pin 1` or a 3-inverter ring) are analyzed per Strongly Connected Component (SCC) with asynchronous BFS binary seeding followed by synchronous fixed-point verification. Bistable memory loops (`74LS00`/`74LS02` latches at Hold power-up) settle cleanly to a binary fixed point and remain `'X'` without false oscillation warnings, whereas odd-inversion rings fail to find any fixed point and are flagged as oscillating (`'X'` + `"Oscillation detected on net Net N"`).

## 9. Validated IC Catalog & Unverified Exclusions
- **Verified Dedicated ICs (`src/engine/gateCatalog.ts`)**: `74LS00`, `74LS02`, `74LS04`, `74LS08`, `74LS32`, `74LS86`, `74LS266`, `74LS73A` (`id: '7473'`, `VCC=4, GND=11`), `74LS74`, `74LS76A` (`id: '7476'`, `VCC=5, GND=13`), `74LS112`, `74LS83A` (`id: '7483'`, `VCC=5, GND=12`), `74LS138`, `74LS139`, `74LS147` (`10=I1, 11=I2, 12=I3, 13=I9`), `74LS148`, `74LS151`, `74LS153`, `74LS157`, `74LS90` (`VCC=5, GND=10`), `74LS93` (`VCC=5, GND=10`), `CD4011`, `CD4017`, `CD4069`, `CD4070`, `CD4071`, `CD4081`. All entries are checked at startup by `validateICCatalog` (14/16 pins, exact contiguous `1..pinCount`, zero duplicates/gaps).
- **Excluded Unverified ICs**: `74LS75`, `74LS279`, `74LS194`, and `74LS85` are omitted from active simulation and listed in `UNVERIFIED_ICS` as `"pinout needs datasheet verification"`.

## 10. Extended Kit ("Computer Architecture Kit") & Isolated Self-Test
- **Modular Expansion Boards (`bb2`, `bb3`)**: In Extended Kit (`kit: 'extended'`), two additional full-size 830-hole solderless breadboards (`Breadboard 2` to the right of the core chassis and `Breadboard 3` below it) expand the unified Union-Find netlist to `2,568` endpoints (`46` trainer panel terminals + `3 × 830` breadboard holes + `32` power strip sockets).
- **Board Isolation & Cross-Board Wiring**: Terminal strips (`BB2-T:col:row`, `BB3-T:col:row`) and power rails (`BB2-R:...`, `BB3-R:...`) are strictly isolated from Core (`T:...`, `R:...`) and from each other until explicitly bridged with jumper wires. All boards share one global simulation clock, switch/LED trainer state, and Union-Find netlist so signals flow seamlessly across boards.
- **Expansion Power Distribution Strips (`BB2-PWR`, `BB3-PWR`)**: Each expansion breadboard includes an 8-pair `+5V (VCC)` / `GND` power distribution strip (`BB2-PWR:VCC:1..8`, `BB2-PWR:GND:1..8`, `BB3-PWR:VCC:1..8`, `BB3-PWR:GND:1..8`) energized cleanly when Trainer **POWER is ON** and floating (`'Z'`) when POWER is OFF.
- **DIP Package Support (`14`, `16`, `24`, `28`, `40`-Pin)**: `validateICCatalog` and `validateICPlacement` support 14, 16, 24, 28, and 40-pin DIP widths (`pinCount / 2` columns straddling rows `E–F`). *Modeling note*: In hardware, wide 24/28/40-pin DIPs (`0.6"` spacing) occupy wider center spans or dual boards, whereas the simulator places all DIP rows uniformly across the single `E–F` center trench (`2` row pitches apart).
- **Headless Isolated Self-Test (`src/engine/selfTestRunner.ts`)**: Clicking **Self-Test** runs verification circuits on isolated disposable state per active board (`Core (Trainer)` in Standard Kit; `Core (Trainer)`, `Breadboard 2`, `Breadboard 3`, and `Cross-Board (Trainer ↔ Breadboard 2)` in Extended Kit) and reports per-board results solely in the right side panel without altering user components, wires, switches, power, clock mode, selection, camera, undo history, or saved projects.
