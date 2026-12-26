import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createDefaultTrainerState,
  simulateBreadboard,
} from '../../engine/breadboardEngine';
import { BreadboardComponent, BreadboardWire } from '../../types/electronics';
import {
  MAX_CONTEXT_BYTES,
  buildCircuitContext,
  utf8ByteLength,
} from '../buildContext';

describe('buildContext — pure read-only circuit snapshot builder', () => {
  it('has zero React or DOM UI imports', () => {
    const srcPath = path.resolve(__dirname, '../buildContext.ts');
    const src = fs.readFileSync(srcPath, 'utf8');
    expect(src).not.toMatch(/from\s+['"]react['"]/);
    expect(src).not.toMatch(/from\s+['"]react-dom['"]/);
    expect(src).not.toMatch(/from\s+['"]\.\.\/views\//);
    expect(src).not.toMatch(/from\s+['"]\.\.\/components\//);
  });

  it('includes ICs, readable nets, switch/LED states, diagnostics, selected component, failed check rows only, and catalog pins without any solution wiring', () => {
    const components: BreadboardComponent[] = [
      {
        id: 'ic-u1',
        kind: 'IC',
        icId: '7408',
        label: 'U1: 74LS08',
        col: 10,
        row: 'E',
      },
      {
        id: 'ic-u2',
        kind: 'IC',
        icId: '7404',
        label: 'U2: 74LS04',
        col: 25,
        row: 'E',
      },
    ];
    const wires: BreadboardWire[] = [
      { id: 'w1', from: 'P:VCC_POST', to: 'T:10:A', color: '#ef4444' }, // U1 pin 14 VCC (E/A-E)
      { id: 'w2', from: 'P:GND_POST', to: 'T:16:J', color: '#111827' }, // U1 pin 7 GND (F/F-J)
      { id: 'w3', from: 'P:SW_0', to: 'T:10:J', color: '#3b82f6' }, // S0 -> U1 pin 1
      { id: 'w4', from: 'P:SW_1', to: 'T:11:J', color: '#22c55e' }, // S1 -> U1 pin 2
      { id: 'w5', from: 'T:12:J', to: 'P:LED_0', color: '#f59e0b' }, // U1 pin 3 -> L0
    ];

    const trainerState = createDefaultTrainerState();
    trainerState.switches[0] = '1';
    trainerState.switches[1] = '1';
    trainerState.clockMode = 'HIGH';
    trainerState.clockHz = 5;

    const simResult = simulateBreadboard(
      components,
      wires,
      true,
      true,
      trainerState
    );

    const snapshot = buildCircuitContext({
      mode: {
        kind: 'experiment',
        experimentId: 'comb-and-gate',
        title: '2-Input AND Gate',
      },
      powerOn: true,
      railPowerEnabled: true,
      trainerState,
      components,
      wires,
      simResult,
      selectedComponentId: 'ic-u1',
      lastCheckResult: {
        passed: false,
        passedCases: 3,
        totalCases: 4,
        failures: ['Case A=1, B=1: expected L0=1, got 0'],
        diagnostics: ['U2 missing VCC/GND'],
        scoreEarned: 0,
        summary: '3/4 passed',
      },
    });

    expect(snapshot.mode).toEqual({
      kind: 'experiment',
      experimentId: 'comb-and-gate',
      title: '2-Input AND Gate',
    });
    expect(snapshot.power).toEqual({ powerOn: true, railPowerEnabled: true });
    expect(snapshot.clock.mode).toBe('HIGH');
    expect(snapshot.clock.hz).toBe(5);
    expect(snapshot.panel.switches.S0).toBe('1');
    expect(snapshot.panel.switches.S1).toBe('1');
    expect(snapshot.panel.leds.L0).toBe('1');

    expect(snapshot.ics).toHaveLength(2);
    const u1 = snapshot.ics.find((i) => i.id === 'ic-u1');
    expect(u1?.partNumber).toBe('74LS08');
    expect(u1?.power.powered).toBe(true);
    expect(u1?.pins?.find((p) => p.pin === 1)?.net).toBeTruthy();

    const u2 = snapshot.ics.find((i) => i.id === 'ic-u2');
    expect(u2?.power.powered).toBe(false);
    expect(snapshot.diagnostics.items.length).toBeGreaterThan(0);

    // Multi-endpoint readable nets include S0.out and U1.pin1
    const s0Net = snapshot.nets.find((n) => n.endpoints.includes('S0.out'));
    expect(s0Net).toBeDefined();
    expect(s0Net?.endpoints).toContain('U1.pin1');
    expect(snapshot.nets.every((n) => n.endpoints.length >= 2)).toBe(true);

    // Selected component & failed check summary only
    expect(snapshot.selectedComponent?.id).toBe('ic-u1');
    expect(snapshot.lastCheckResult?.failedRows).toEqual([
      'Case A=1, B=1: expected L0=1, got 0',
    ]);

    // Catalog pin reference included for placed ICs, and never includes solution wiring/hints
    expect(snapshot.catalog.map((c) => c.id)).toEqual(['7408', '7404']);
    const rawJson = JSON.stringify(snapshot);
    expect(rawJson).not.toContain('combinationalOracle');
    expect(rawJson).not.toContain('sequentialSteps');
    expect(rawJson).not.toContain('hints');
    expect(snapshot.truncated).toBe(false);
  });

  it('caps snapshot at 12 KB, dropping nets detail first and setting truncated: true', () => {
    const components: BreadboardComponent[] = [
      { id: 'ic-1', kind: 'IC', icId: '7483', label: 'U1: 74LS83A', col: 5, row: 'E' },
      { id: 'ic-2', kind: 'IC', icId: '74138', label: 'U2: 74LS138', col: 15, row: 'E' },
      { id: 'ic-3', kind: 'IC', icId: '74151', label: 'U3: 74LS151', col: 25, row: 'E' },
      { id: 'ic-4', kind: 'IC', icId: '7476', label: 'U4: 74LS76A', col: 35, row: 'E' },
      { id: 'ic-5', kind: 'IC', icId: '7490', label: 'U5: 74LS90', col: 45, row: 'E' },
      { id: 'ic-6', kind: 'IC', icId: '7493', label: 'U6: 74LS93', col: 54, row: 'E' },
    ];
    const wires: BreadboardWire[] = [];
    for (let col = 1; col <= 50; col += 2) {
      wires.push({
        id: `w-${col}`,
        from: `T:${col}:A`,
        to: `T:${col + 1}:J`,
        color: '#3b82f6',
      });
    }

    const trainerState = createDefaultTrainerState();
    const simResult = simulateBreadboard(
      components,
      wires,
      true,
      true,
      trainerState
    );

    const bigFailures = Array.from(
      { length: 40 },
      (_, idx) => `Row ${idx}: expected 1010 got 0101 on output LEDs L0..L3`
    );

    const snapshot = buildCircuitContext({
      mode: { kind: 'free' },
      powerOn: true,
      railPowerEnabled: true,
      trainerState,
      components,
      wires,
      simResult,
      selectedComponentId: null,
      lastCheckResult: {
        passed: false,
        passedCases: 0,
        totalCases: 40,
        failures: bigFailures,
        diagnostics: [],
        scoreEarned: 0,
        summary: '0/40 passed',
      },
    });

    const bytes = utf8ByteLength(JSON.stringify(snapshot));
    expect(snapshot.truncated).toBe(true);
    expect(snapshot.nets).toEqual([]);
    expect(bytes).toBeLessThanOrEqual(MAX_CONTEXT_BYTES);
  });
});
