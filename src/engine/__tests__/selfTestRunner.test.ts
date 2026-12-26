import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getHoleStripKey,
  makeTerminalHoleId,
  simulateBreadboard,
  validateICPlacement,
} from '../breadboardEngine';
import { IC_LIBRARY } from '../gateCatalog';
import { BREADBOARD_PRESETS } from '../presetsAndStorage';
import { HoleId, ICDefinition } from '../../types/electronics';
import {
  SELF_TEST_SUPPORTED_ICS,
  getSelfTestCapability,
  isSelfTestSupportedIC,
  runTrainerSelfTest,
} from '../selfTestRunner';

function assertNoDuplicateWires(wires: { from: HoleId; to: HoleId }[]) {
  const seenPairs = new Set<string>();
  const seenEndpoints = new Set<string>();
  for (const w of wires) {
    const k1 = getHoleStripKey(w.from);
    const k2 = getHoleStripKey(w.to);
    const pair = k1 < k2 ? `${k1}::${k2}` : `${k2}::${k1}`;
    expect(seenPairs.has(pair)).toBe(false);
    seenPairs.add(pair);

    // Every physical breadboard/panel hole used by Self-Test has at most 1 plug
    expect(seenEndpoints.has(w.from)).toBe(false);
    expect(seenEndpoints.has(w.to)).toBe(false);
    seenEndpoints.add(w.from);
    seenEndpoints.add(w.to);
  }
}

describe('Physical Breadboard Self-Test Suite (All IC Library ICs)', () => {
  it('supports every IC in IC_LIBRARY without exception', () => {
    expect(SELF_TEST_SUPPORTED_ICS.length).toBe(IC_LIBRARY.length);
    for (const ic of IC_LIBRARY) {
      expect(isSelfTestSupportedIC(ic.id)).toBe(true);
      expect(isSelfTestSupportedIC(ic.number)).toBe(true);
      expect(getSelfTestCapability(ic.id).supported).toBe(true);
    }
  });

  it('tests every IC in IC_LIBRARY individually from an empty board with zero duplicate ICs or overlapping wires', () => {
    for (const ic of IC_LIBRARY) {
      const report = runTrainerSelfTest({ kit: 'standard', icId: ic.id });

      expect(report.icId).toBe(ic.id);
      expect(report.allPass).toBe(true);
      expect(report.totalCount).toBeGreaterThan(0);
      expect(report.passedCount).toBe(report.totalCount);
      expect(report.boards).toHaveLength(1);
      expect(report.boards[0].boardId).toBe('core');

      // Only the single target IC is placed
      expect(report.components).toHaveLength(1);
      expect(report.components[0].icId).toBe(ic.id);
      expect(report.testedComponentId).toBe(report.components[0].id);

      const comp = report.components[0];
      const placementCheck = validateICPlacement(
        comp.col,
        comp.icId,
        report.components,
        comp.id,
        makeTerminalHoleId('core', comp.col, 'E'),
        'core'
      );
      expect(placementCheck.valid).toBe(true);
      assertNoDuplicateWires(report.wires);

      // Live breadboard simulation matches final report state with no short circuits
      const liveSim = simulateBreadboard(
        report.components,
        report.wires,
        true,
        true,
        report.trainerState,
        report.finalMemory,
        report.kit
      );
      expect(liveSim.shortCircuitDetected).toBe(false);
      expect(liveSim.poweredICs[comp.id]).toEqual({ hasVcc: true, hasGnd: true });

      // Preserve exact existing 7408, 7400, and 7474 test counts and final outputs
      if (ic.id === '7408') {
        expect(report.totalCount).toBe(4);
        expect(report.passedCount).toBe(4);
        expect(liveSim.trainerOutputs.leds[0].lit).toBe(true);
      } else if (ic.id === '7400') {
        expect(report.totalCount).toBe(4);
        expect(report.passedCount).toBe(4);
        expect(liveSim.trainerOutputs.leds[0].lit).toBe(true);
        expect(liveSim.trainerOutputs.leds[1].lit).toBe(false);
      } else if (ic.id === '7474') {
        expect(report.totalCount).toBe(2);
        expect(report.passedCount).toBe(2);
        expect(liveSim.trainerOutputs.leds[0].lit).toBe(true);
        expect(liveSim.trainerOutputs.leds[1].lit).toBe(false);
      }
    }
  });

  it('reuses already-placed ICs across Core, BB2, BB3, and alias IDs without duplicating ICs or wires', () => {
    // 1) Pre-wired Lab 01 74LS08 preset clicked repeatedly
    const preset7408 = BREADBOARD_PRESETS[0];
    const r1 = runTrainerSelfTest({
      kit: 'standard',
      icId: '7408',
      componentId: preset7408.components[0].id,
      components: preset7408.components,
      wires: preset7408.wires,
    });
    expect(r1.allPass).toBe(true);
    expect(r1.components).toHaveLength(1);
    expect(r1.components[0].id).toBe(preset7408.components[0].id);
    expect(r1.components[0].col).toBe(preset7408.components[0].col);
    expect(r1.wires).toHaveLength(5);
    assertNoDuplicateWires(r1.wires);

    const r2 = runTrainerSelfTest({
      kit: r1.kit,
      icId: '7408',
      componentId: r1.testedComponentId,
      components: r1.components,
      wires: r1.wires,
    });
    expect(r2.allPass).toBe(true);
    expect(r2.components).toHaveLength(1);
    expect(r2.wires).toHaveLength(5);
    assertNoDuplicateWires(r2.wires);

    // 2) "Place on Breadboard" 74LS74 at col 22 with empty wires
    const placed7474 = [
      { id: 'ic-7474', kind: 'IC' as const, icId: '7474', label: 'U1: 74LS74', col: 22, row: 'E' as const },
    ];
    const r7474 = runTrainerSelfTest({
      kit: 'standard',
      icId: '7474',
      componentId: 'ic-7474',
      components: placed7474,
      wires: [],
    });
    expect(r7474.allPass).toBe(true);
    expect(r7474.components).toHaveLength(1);
    expect(r7474.components[0].id).toBe('ic-7474');
    expect(r7474.components[0].col).toBe(22);
    expect(r7474.wires).toHaveLength(8);
    assertNoDuplicateWires(r7474.wires);

    // 3) Extended Kit non-standard power pin ICs on Breadboard 2 (7473) & Breadboard 3 (7490)
    const placedBb2 = [
      {
        id: 'ic-bb2-7473',
        kind: 'IC' as const,
        icId: '7473',
        label: 'U1: 74LS73A',
        boardId: 'bb2' as const,
        col: 30,
        row: 'E' as const,
      },
    ];
    const rBb2 = runTrainerSelfTest({
      kit: 'extended',
      icId: '74LS73A',
      componentId: 'ic-bb2-7473',
      components: placedBb2,
      wires: [],
    });
    expect(rBb2.allPass).toBe(true);
    expect(rBb2.kit).toBe('extended');
    expect(rBb2.boards).toHaveLength(1);
    expect(rBb2.boards[0].boardId).toBe('bb2');
    expect(rBb2.components).toHaveLength(1);
    expect(rBb2.components[0].id).toBe('ic-bb2-7473');
    expect(rBb2.wires.some((w) => w.from === 'BB2-PWR:VCC:1')).toBe(true);
    expect(rBb2.wires.some((w) => w.from === 'BB2-PWR:GND:1')).toBe(true);
    assertNoDuplicateWires(rBb2.wires);

    const placedBb3 = [
      {
        id: 'ic-bb3-7490',
        kind: 'IC' as const,
        icId: '7490',
        label: 'U1: 74LS90',
        boardId: 'bb3' as const,
        col: 18,
        row: 'E' as const,
      },
    ];
    const rBb3 = runTrainerSelfTest({
      kit: 'extended',
      icId: '7490',
      componentId: 'ic-bb3-7490',
      components: placedBb3,
      wires: [],
    });
    expect(rBb3.allPass).toBe(true);
    expect(rBb3.boards[0].boardId).toBe('bb3');
    expect(rBb3.wires.some((w) => w.from === 'BB3-PWR:VCC:1')).toBe(true);
    expect(rBb3.wires.some((w) => w.from === 'BB3-PWR:GND:1')).toBe(true);
    assertNoDuplicateWires(rBb3.wires);

    // 4) Alias lookup for 74LS83 / CD4017
    const rAlias = runTrainerSelfTest({ kit: 'standard', icId: '74LS83' });
    expect(rAlias.icId).toBe('7483');
    expect(rAlias.allPass).toBe(true);
  });

  it('tests ONLY the selected IC when multiple ICs exist on the board and clears conflicting signal wires', () => {
    const twoICs = [
      { id: 'ic-7408', kind: 'IC' as const, icId: '7408', label: 'U1: 74LS08', col: 20, row: 'E' as const },
      { id: 'ic-7400', kind: 'IC' as const, icId: '7400', label: 'U2: 74LS00', col: 8, row: 'E' as const },
    ];
    const conflictingWires = [
      ...BREADBOARD_PRESETS[0].wires,
    ];

    const report = runTrainerSelfTest({
      kit: 'standard',
      icId: '7400',
      componentId: 'ic-7400',
      components: twoICs,
      wires: conflictingWires,
    });

    expect(report.allPass).toBe(true);
    expect(report.icId).toBe('7400');
    expect(report.testedComponentId).toBe('ic-7400');
    expect(report.components).toHaveLength(2);
    expect(report.wires.filter((w) => w.to === 'P:LED_0')).toHaveLength(1);
    expect(report.wires.filter((w) => w.from === 'P:SW_0')).toHaveLength(1);
    expect(report.wires.filter((w) => w.from === 'P:SW_1')).toHaveLength(1);
  });

  it('detects real simulation faults including missing VCC/GND across both basic and complex ICs', () => {
    // 7408 missing VCC
    const f7408 = runTrainerSelfTest({
      kit: 'standard',
      icId: '7408',
      options: {
        transformCircuitForBoard: (_b, comps, wires) => ({
          components: comps,
          wires: wires.filter((w) => w.from !== 'P:VCC_POST'),
        }),
      },
    });
    expect(f7408.allPass).toBe(false);
    expect(f7408.steps[0].label).toContain('[Missing VCC/GND]');
    expect(f7408.steps.find((s) => s.id === 'core-7408-11')?.pass).toBe(false);

    // 7483 missing GND even when sum=0
    const f7483 = runTrainerSelfTest({
      kit: 'standard',
      icId: '7483',
      options: {
        transformCircuitForBoard: (_b, comps, wires) => ({
          components: comps,
          wires: wires.filter((w) => w.from !== 'P:GND_POST'),
        }),
      },
    });
    expect(f7483.allPass).toBe(false);
    expect(f7483.passedCount).toBe(0);
    expect(f7483.steps[0].label).toContain('[Missing VCC/GND]');

    // 4017 missing VDD
    const f4017 = runTrainerSelfTest({
      kit: 'standard',
      icId: '4017',
      options: {
        transformCircuitForBoard: (_b, comps, wires) => ({
          components: comps,
          wires: wires.filter((w) => w.from !== 'P:VCC_POST'),
        }),
      },
    });
    expect(f4017.allPass).toBe(false);
    expect(f4017.steps[0].label).toContain('[Missing VCC/GND]');

    // 7400 missing feedback wire (2Y -> 1B) breaks Hold after Set
    const f7400 = runTrainerSelfTest({
      kit: 'standard',
      icId: '7400',
      options: {
        transformCircuitForBoard: (_b, comps, wires) => ({
          components: comps,
          wires: wires.filter((w) => !w.id.endsWith('-fb2')),
        }),
      },
    });
    expect(f7400.allPass).toBe(false);
    expect(f7400.steps.find((s) => s.id === 'core-7400-hold-set')?.pass).toBe(false);

    // 7474 missing 1/Q LED wire fails D=0 check; missing 1Q LED wire fails D=1 check
    const f7474Qb = runTrainerSelfTest({
      kit: 'standard',
      icId: '7474',
      options: {
        transformCircuitForBoard: (_b, comps, wires) => ({
          components: comps,
          wires: wires.filter((w) => w.to !== 'P:LED_1'),
        }),
      },
    });
    expect(f7474Qb.allPass).toBe(false);
    expect(f7474Qb.steps.find((s) => s.id === 'core-7474-d0')?.pass).toBe(false);

    const f7474Q = runTrainerSelfTest({
      kit: 'standard',
      icId: '7474',
      options: {
        transformCircuitForBoard: (_b, comps, wires) => ({
          components: comps,
          wires: wires.filter((w) => w.to !== 'P:LED_0'),
        }),
      },
    });
    expect(f7474Q.allPass).toBe(false);
    expect(f7474Q.steps.find((s) => s.id === 'core-7474-d1')?.pass).toBe(false);
  });

  it('reports clear messages when an IC lacks test metadata or power/ground pin definitions without mutating inputs', () => {
    const unknownCap = getSelfTestCapability('unknown-ic');
    expect(unknownCap.supported).toBe(false);
    if (!unknownCap.supported) {
      expect(unknownCap.reason).toMatch(/Self-Test unavailable/i);
    }

    const inputComps = [
      { id: 'u-keep', kind: 'IC' as const, icId: '7408', label: 'U1: 74LS08', col: 10, row: 'E' as const },
    ];
    const inputWires: { id: string; from: HoleId; to: HoleId; color: string }[] = [];

    expect(() =>
      runTrainerSelfTest({
        kit: 'standard',
        icId: 'unknown-ic',
        components: inputComps,
        wires: inputWires,
      })
    ).toThrow(/Self-Test unavailable/i);
    expect(inputComps).toHaveLength(1);
    expect(inputWires).toHaveLength(0);

    const baseGate = IC_LIBRARY.find((c) => c.id === '7408')!;
    const noPowerIc: ICDefinition = {
      ...baseGate,
      id: 'custom-nopwr',
      number: '74XX-NOPWR',
      pins: baseGate.pins.map((p) =>
        p.direction === 'VCC' || p.direction === 'GND' ? { ...p, direction: 'NC' } : p
      ),
    };
    const noPowerCap = getSelfTestCapability(noPowerIc.id, noPowerIc);
    expect(noPowerCap.supported).toBe(false);
    if (!noPowerCap.supported) {
      expect(noPowerCap.reason).toMatch(/lacks VCC\/GND/i);
    }

    const noMetaIc: ICDefinition = {
      ...baseGate,
      id: 'custom-nometa',
      number: '74XX-NOMETA',
      functionTable: { headers: [], rows: [] },
    };
    const noMetaCap = getSelfTestCapability(noMetaIc.id, noMetaIc);
    expect(noMetaCap.supported).toBe(false);
    if (!noMetaCap.supported) {
      expect(noMetaCap.reason).toMatch(/no test metadata/i);
    }
  });

  it('wires BreadboardView runSelfTest dynamically using getSelfTestCapability without restricting to 3 ICs', () => {
    const viewSrc = fs.readFileSync(
      path.resolve(__dirname, '../../views/BreadboardView.tsx'),
      'utf8'
    );
    const runSelfTestMatch = viewSrc.match(
      /const runSelfTest = useCallback\(\(\) => \{([\s\S]*?)\}, \[/
    );
    expect(runSelfTestMatch).not.toBeNull();
    const handlerBody = runSelfTestMatch![1];
    expect(handlerBody).toContain('getSelfTestCapability(targetIcId)');
    expect(handlerBody).not.toContain('currently supports 74LS00, 74LS08, and 74LS74');
    expect(handlerBody).toContain('icId: targetIcId');
    expect(handlerBody).toContain('componentId: targetCompId');
    expect(handlerBody).toContain('setSelectedCompId(report.testedComponentId)');
    expect(handlerBody).toContain('setPendingPlacement(null)');
    expect(viewSrc).toContain('data-testid="self-test-panel"');
  });
});
