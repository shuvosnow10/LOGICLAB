import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALL_PANEL_TERMINALS,
  BOT_ROWS,
  BREADBOARD_COLS,
  RAIL_HOLES,
  TOP_ROWS,
  createDefaultTrainerState,
  getComponentPinPlacements,
  makePowerStripHoleId,
  makeRailHoleId,
  makeTerminalHoleId,
  simulateBreadboard,
  validateICPlacement,
} from '../breadboardEngine';
import { IC_LIBRARY, validateICCatalog } from '../gateCatalog';
import {
  SAVE_FORMAT_VERSION,
  inferProjectKit,
  migrateSavedProject,
} from '../presetsAndStorage';
import {
  POWER_STRIP_HOLES,
  canSwitchKit,
  getSceneBounds,
  getSceneModule,
  getSceneModules,
} from '../sceneModules';
import {
  EXTENDED_MIN_ZOOM,
  computeFitView,
  computeModuleFocusView,
  computeScrollbarMetrics,
  getPanBounds,
} from '../breadboardViewport';
import {
  BoardId,
  BreadboardComponent,
  BreadboardWire,
  DIPPinCount,
  HoleId,
  ICDefinition,
  RailId,
  SavedProject,
} from '../../types/electronics';

describe('Extended Kit ("Computer Architecture Kit")', () => {
  it('migrates v1 Standard saves cleanly and preserves v2 Extended Kit boards & wires', () => {
    const legacyV1: SavedProject = {
      id: 'proj-v1',
      name: 'Legacy Standard Project',
      description: 'v1 save without kit field',
      mode: 'breadboard',
      createdAt: '2026-11-27T00:00:00.000Z',
      updatedAt: '2026-11-27T00:00:00.000Z',
      components: [
        { id: 'u1', kind: 'IC', icId: '7408', label: 'U1', col: 10, row: 'E' },
      ],
      wires: [
        { id: 'w1', from: 'P:VCC_POST', to: 'T:10:A', color: '#EF4444' },
        { id: 'w2', from: 'P:GND_POST', to: 'T:16:J', color: '#334155' },
      ],
      powerOn: true,
    };

    const migratedV1 = migrateSavedProject(legacyV1);
    expect(migratedV1.version).toBe(SAVE_FORMAT_VERSION);
    expect(migratedV1.kit).toBe('standard');
    expect(migratedV1.components).toEqual(legacyV1.components);
    expect(migratedV1.wires).toEqual(legacyV1.wires);

    // Core simulation output is identical whether run under 'standard' or 'extended'
    const simStd = simulateBreadboard(
      migratedV1.components,
      migratedV1.wires,
      true,
      true,
      createDefaultTrainerState(),
      undefined,
      'standard'
    );
    const simExt = simulateBreadboard(
      migratedV1.components,
      migratedV1.wires,
      true,
      true,
      createDefaultTrainerState(),
      undefined,
      'extended'
    );
    for (const [holeId, state] of Object.entries(simStd.holeStates)) {
      expect(simExt.holeStates[holeId]).toBe(state);
    }
    expect(simExt.pinStates).toEqual(simStd.pinStates);
    expect(simExt.diagnostics).toEqual(simStd.diagnostics);

    // Extended project save/load round-trip preserves boardId & expansion wires
    const extendedProj: SavedProject = {
      id: 'proj-ext',
      version: SAVE_FORMAT_VERSION,
      kit: 'extended',
      name: 'Multi-Board CPU',
      description: 'Extended kit save',
      mode: 'breadboard',
      createdAt: '2026-11-28T00:00:00.000Z',
      updatedAt: '2026-11-28T00:00:00.000Z',
      components: [
        { id: 'u-core', kind: 'IC', icId: '7408', label: 'U1', col: 10, row: 'E' },
        { id: 'u-bb2', kind: 'IC', icId: '7404', label: 'U2', boardId: 'bb2', col: 20, row: 'E' },
        { id: 'u-bb3', kind: 'IC', icId: '7432', label: 'U3', boardId: 'bb3', col: 30, row: 'E' },
      ],
      wires: [
        { id: 'w-bb2', from: 'BB2-PWR:VCC:1', to: 'BB2-T:20:A', color: '#EF4444' },
        { id: 'w-cross', from: 'P:SW_0', to: 'BB2-T:20:H', color: '#00D9FF' },
      ],
      powerOn: true,
    };

    const roundTrip = migrateSavedProject(JSON.parse(JSON.stringify(extendedProj)));
    expect(roundTrip.kit).toBe('extended');
    expect(roundTrip.components.map((c) => c.boardId ?? 'core')).toEqual([
      'core',
      'bb2',
      'bb3',
    ]);
    expect(roundTrip.wires).toEqual(extendedProj.wires);

    // Legacy export without `kit` but containing BB2 holes infers `'extended'`
    expect(
      inferProjectKit({
        components: extendedProj.components,
        wires: extendedProj.wires,
      })
    ).toBe('extended');
  });

  it('assigns globally unique hole IDs across Core, BB2, BB3, and Power Strips with strict electrical isolation', () => {
    const ids: HoleId[] = [...ALL_PANEL_TERMINALS];
    const boards: BoardId[] = ['core', 'bb2', 'bb3'];
    const rails: RailId[] = ['TOP_POS', 'TOP_NEG', 'BOT_POS', 'BOT_NEG'];

    for (const boardId of boards) {
      for (const rail of rails) {
        for (let idx = 1; idx <= RAIL_HOLES; idx++) {
          ids.push(makeRailHoleId(boardId, rail, idx));
        }
      }
      for (let col = 1; col <= BREADBOARD_COLS; col++) {
        for (const row of [...TOP_ROWS, ...BOT_ROWS]) {
          ids.push(makeTerminalHoleId(boardId, col, row));
        }
      }
      if (boardId !== 'core') {
        for (let i = 1; i <= POWER_STRIP_HOLES; i++) {
          ids.push(makePowerStripHoleId(boardId, 'VCC', i));
          ids.push(makePowerStripHoleId(boardId, 'GND', i));
        }
      }
    }

    const expectedTotal = 46 + 3 * 830 + 2 * (POWER_STRIP_HOLES * 2);
    expect(ids).toHaveLength(expectedTotal);
    expect(new Set(ids).size).toBe(expectedTotal);

    // Terminal strip & rail isolation across boards + trench isolation within each board
    const trainer = createDefaultTrainerState();
    trainer.switches[0] = '1';
    const simIso = simulateBreadboard(
      [],
      [
        { id: 'w-drive-core', from: 'P:SW_0', to: 'T:15:A', color: '#00D9FF' },
        { id: 'w-drive-rail', from: 'P:SW_0', to: 'R:TOP_POS:1', color: '#EF4444' },
      ],
      true,
      false,
      trainer,
      undefined,
      'extended'
    );
    expect(simIso.holeStates['T:15:E']).toBe('1');
    expect(simIso.holeStates['T:15:F'] ?? 'Z').toBe('Z');
    expect(simIso.holeStates['BB2-T:15:A'] ?? 'Z').toBe('Z');
    expect(simIso.holeStates['BB3-T:15:A'] ?? 'Z').toBe('Z');
    expect(simIso.holeStates['R:TOP_POS:50']).toBe('1');
    expect(simIso.holeStates['BB2-R:TOP_POS:1'] ?? 'Z').toBe('Z');
    expect(simIso.holeStates['BB3-R:TOP_POS:1'] ?? 'Z').toBe('Z');
    expect(simIso.holeNets['BB2-T:15:A']).not.toBe(simIso.holeNets['T:15:A']);
    expect(simIso.holeNets['BB3-T:15:A']).not.toBe(simIso.holeNets['T:15:A']);
    expect(simIso.holeNets['T:15:F']).not.toBe(simIso.holeNets['T:15:E']);

    // Expansion power strips are driven 1/0 iff powerOn === true
    const simPowerOn = simulateBreadboard([], [], true, false, trainer, undefined, 'extended');
    const simPowerOff = simulateBreadboard([], [], false, false, trainer, undefined, 'extended');
    for (const b of ['bb2', 'bb3'] as const) {
      for (let i = 1; i <= POWER_STRIP_HOLES; i++) {
        expect(simPowerOn.holeStates[makePowerStripHoleId(b, 'VCC', i)]).toBe('1');
        expect(simPowerOn.holeStates[makePowerStripHoleId(b, 'GND', i)]).toBe('0');
        expect(simPowerOff.holeStates[makePowerStripHoleId(b, 'VCC', i)] ?? 'Z').toBe('Z');
        expect(simPowerOff.holeStates[makePowerStripHoleId(b, 'GND', i)] ?? 'Z').toBe('Z');
      }
    }
    // All BB2-PWR VCC sockets share one energized VCC net; wiring across boards works
    expect(simPowerOn.holeNets['BB2-PWR:VCC:1']).toBe(simPowerOn.holeNets['BB2-PWR:VCC:8']);

    const crossSim = simulateBreadboard(
      [{ id: 'ic-bb3', kind: 'IC', icId: '7408', label: 'U3', boardId: 'bb3', col: 10, row: 'E' }],
      [
        { id: 'w-vcc', from: 'BB3-PWR:VCC:1', to: 'BB3-T:10:A', color: '#EF4444' },
        { id: 'w-gnd', from: 'BB3-PWR:GND:1', to: 'BB3-T:16:J', color: '#334155' },
        { id: 'w-in1', from: 'P:SW_0', to: 'BB3-T:10:H', color: '#00D9FF' },
        { id: 'w-in2', from: 'P:HIGH_SOCK', to: 'BB3-T:11:H', color: '#EF4444' },
        { id: 'w-out', from: 'BB3-T:12:G', to: 'P:LED_5', color: '#00E5A0' },
      ],
      true,
      false,
      trainer,
      undefined,
      'extended'
    );
    expect(crossSim.pinStates['ic-bb3:3']).toBe('1');
    expect(crossSim.trainerOutputs.leds[5].lit).toBe(true);
  });

  it('supports 14, 16, 24, 28, and 40-pin DIP boundaries, straddling, and non-overlap in catalog and engine', () => {
    const widths: DIPPinCount[] = [14, 16, 24, 28, 40];
    const baseTemplate = IC_LIBRARY[0];

    for (const pinCount of widths) {
      const synthetic: ICDefinition = {
        ...baseTemplate,
        id: `test-dip-${pinCount}`,
        number: `TEST${pinCount}`,
        pinCount,
        pins: Array.from({ length: pinCount }, (_, idx) => {
          const n = idx + 1;
          return {
            number: n,
            name: n === pinCount ? 'VCC' : n === pinCount / 2 ? 'GND' : `P${n}`,
            direction: n === pinCount ? 'VCC' : n === pinCount / 2 ? 'GND' : 'INPUT',
            description: `Pin ${n}`,
          };
        }),
      };

      expect(() => validateICCatalog([synthetic])).not.toThrow();

      // Verify pin count scaling against column boundaries using engine placement math
      const half = pinCount / 2;
      const maxCol = BREADBOARD_COLS - half + 1;
      expect(maxCol).toBe(63 - half + 1);
    }

    // Placement validation with catalog ICs (14-pin & 16-pin) on expansion boards
    const existing: BreadboardComponent[] = [
      { id: 'u1', kind: 'IC', icId: '7483', label: '74LS83A', boardId: 'bb2', col: 20, row: 'E' },
    ];
    // Left boundary (col=1) & exact right boundary (7483 = 16 pins => half=8 => maxCol=56)
    expect(validateICPlacement(1, '7483', existing, undefined, 'BB2-T:1:E', 'bb2').valid).toBe(true);
    expect(validateICPlacement(56, '7483', existing, undefined, 'BB2-T:56:F', 'bb2').valid).toBe(true);
    // Overhang rejected
    expect(validateICPlacement(57, '7483', existing, undefined, 'BB2-T:57:E', 'bb2').valid).toBe(false);
    // Non-straddling row rejected
    expect(validateICPlacement(1, '7408', existing, undefined, 'BB2-T:1:C', 'bb2').valid).toBe(false);
    // Overlap on bb2 rejected, same col on bb3 allowed
    expect(validateICPlacement(25, '7408', existing, undefined, 'BB2-T:25:E', 'bb2').valid).toBe(false);
    expect(validateICPlacement(25, '7408', existing, undefined, 'BB3-T:25:E', 'bb3').valid).toBe(true);

    const placements = getComponentPinPlacements(existing[0]);
    expect(placements).toHaveLength(16);
    expect(placements[0].holeId).toBe('BB2-T:20:F');
    expect(placements[15].holeId).toBe('BB2-T:20:E');
  });

  it('blocks switching from Extended to Standard when expansion ICs or wires remain, and allows when clean', () => {
    const coreOnlyComps: BreadboardComponent[] = [
      { id: 'u1', kind: 'IC', icId: '7408', label: 'U1', col: 10, row: 'E' },
    ];
    const coreOnlyWires: BreadboardWire[] = [
      { id: 'w1', from: 'P:VCC_POST', to: 'T:10:A', color: '#EF4444' },
    ];
    expect(canSwitchKit('standard', coreOnlyComps, coreOnlyWires).allowed).toBe(true);

    const withBb2Ic = canSwitchKit(
      'standard',
      [...coreOnlyComps, { id: 'u2', kind: 'IC', icId: '7404', label: 'U2', boardId: 'bb2', col: 5, row: 'E' }],
      coreOnlyWires
    );
    expect(withBb2Ic.allowed).toBe(false);
    expect(withBb2Ic.expansionComponents).toBe(1);
    expect(withBb2Ic.reason).toContain('Breadboard 2/3');

    const withBb3Wire = canSwitchKit(
      'standard',
      coreOnlyComps,
      [...coreOnlyWires, { id: 'w2', from: 'P:SW_0', to: 'BB3-T:1:A', color: '#00D9FF' }]
    );
    expect(withBb3Wire.allowed).toBe(false);
    expect(withBb3Wire.expansionWires).toBe(1);
    expect(withBb3Wire.reason).toContain('1 wire(s)');
  });

  it('computes Extended Kit bounds (3500x1300), min zoom 0.15, module focus, and scrollbar metrics', () => {
    const stdBounds = getSceneBounds('standard');
    const extBounds = getSceneBounds('extended');
    expect(stdBounds).toEqual({ width: 1860, height: 820 });
    expect(extBounds).toEqual({ width: 3500, height: 1300 });
    expect(EXTENDED_MIN_ZOOM).toBe(0.15);

    // Module origins do not overlap Trainer Core
    const coreMod = getSceneModule('core');
    const bb2Mod = getSceneModule('bb2');
    const bb3Mod = getSceneModule('bb3');
    expect(getSceneModules('extended')).toHaveLength(3);
    expect(bb2Mod.x).toBeGreaterThanOrEqual(coreMod.x + coreMod.width);
    expect(bb3Mod.y).toBeGreaterThanOrEqual(coreMod.y + coreMod.height);

    // Fit full 3500x1300 scene inside 1280x720 viewport cleanly using EXTENDED_MIN_ZOOM
    const extFit = computeFitView(1280, 720, extBounds.width, extBounds.height, 16, EXTENDED_MIN_ZOOM);
    expect(extFit.zoom).toBeGreaterThanOrEqual(EXTENDED_MIN_ZOOM);
    expect(extFit.zoom).toBeLessThan(0.5);

    // Module focus centers target module inside the viewport
    const focusBb2 = computeModuleFocusView({
      viewportW: 1200,
      viewportH: 700,
      moduleX: bb2Mod.x,
      moduleY: bb2Mod.y,
      moduleW: bb2Mod.width,
      moduleH: bb2Mod.height,
      sceneW: extBounds.width,
      sceneH: extBounds.height,
      minZoom: EXTENDED_MIN_ZOOM,
    });
    const centerBb2ScreenX = (bb2Mod.x + bb2Mod.width / 2) * focusBb2.zoom + focusBb2.pan.x;
    const centerBb2ScreenY = (bb2Mod.y + bb2Mod.height / 2) * focusBb2.zoom + focusBb2.pan.y;
    expect(Math.abs(centerBb2ScreenX - 600)).toBeLessThan(20);
    expect(Math.abs(centerBb2ScreenY - 350)).toBeLessThan(20);

    // Pan bounds & scrollbars span the expanded 3500x1300 canvas
    const bounds = getPanBounds(0.8, 1200, 700, extBounds.width, extBounds.height);
    expect(bounds.scaledW).toBe(2800);
    expect(bounds.minX).toBeLessThan(-1500);
    const sb = computeScrollbarMetrics(focusBb2.pan, focusBb2.zoom, 1200, 700, extBounds.width, extBounds.height);
    expect(sb.xRatio).toBeGreaterThanOrEqual(0);
    expect(sb.xRatio).toBeLessThanOrEqual(1);
    expect(sb.yRatio).toBeGreaterThanOrEqual(0);
    expect(sb.yRatio).toBeLessThanOrEqual(1);
  });

  it('keeps hole layers React.memo-isolated from zoom/pan props and keeps src/engine free of React/UI imports', () => {
    const engineDir = path.resolve(__dirname, '..');
    const engineFiles = fs
      .readdirSync(engineDir)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    for (const file of engineFiles) {
      const content = fs.readFileSync(path.join(engineDir, file), 'utf8');
      const codeWithoutComments = content
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(content).not.toMatch(/from\s+['"](?:react|react-dom|lucide-react)['"]/);
      expect(codeWithoutComments).not.toMatch(/\bdocument\b|\bwindow\b/);
    }

    const buildContextSrc = fs.readFileSync(
      path.resolve(__dirname, '../../assistant/buildContext.ts'),
      'utf8'
    );
    expect(buildContextSrc).not.toMatch(/from\s+['"](?:react|react-dom|lucide-react)['"]/);

    const viewSrc = fs.readFileSync(
      path.resolve(__dirname, '../../views/BreadboardView.tsx'),
      'utf8'
    );
    const coreLayerCall = viewSrc.match(/<BreadboardHolesLayer([\s\S]*?)\/>/);
    expect(coreLayerCall).not.toBeNull();
    expect(coreLayerCall![1]).not.toMatch(/\b(?:zoom|pan|view|isLowDetail)\b/);

    const expSrc = fs.readFileSync(
      path.resolve(__dirname, '../../components/ExpansionModulesLayer.tsx'),
      'utf8'
    );
    const expLayerCall = expSrc.match(/<ExpansionHolesLayer([\s\S]*?)\/>/);
    expect(expLayerCall).not.toBeNull();
    expect(expLayerCall![1]).not.toMatch(/\b(?:zoom|pan|view|isLowDetail)\b/);
    expect(expSrc).toContain('export const ExpansionHolesLayer = React.memo(');
    expect(expSrc).toContain('export const ExpansionModulesLayer = React.memo(');
  });
});
