import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PINOUT_REFERENCE } from '../../data/pinoutReference';
import { IC_LIBRARY } from '../../engine/gateCatalog';
import { GOLDEN_MODELS } from '../golden/icGoldenModels';

describe('Coverage Guard — every catalog IC has reference, golden model, and verification tests', () => {
  it('ensures every IC in IC_LIBRARY has a pinoutReference entry, golden model, and entries in tests 3–5', () => {
    expect(IC_LIBRARY.length).toBeGreaterThanOrEqual(27);

    const icTestSrc = fs.readFileSync(
      path.resolve(__dirname, 'icBehaviorAndElectrical.test.ts'),
      'utf8'
    );
    expect(icTestSrc).toContain('describe(\'Test 3A');
    expect(icTestSrc).toContain('it.each(COMBINATIONAL_IDS)');
    expect(icTestSrc).toContain('describe(\'Test 3B');
    expect(icTestSrc).toContain('it.each(SEQUENTIAL_IDS)');
    expect(icTestSrc).toContain('describe(\'Test 4');
    expect(icTestSrc).toContain('describe(\'Test 5');
    expect(icTestSrc).toContain('it.each(IC_LIBRARY.map');

    for (const ic of IC_LIBRARY) {
      expect(
        PINOUT_REFERENCE[ic.id],
        `Missing PINOUT_REFERENCE entry for ${ic.id} (${ic.number})`
      ).toBeDefined();

      const golden = GOLDEN_MODELS[ic.id];
      expect(
        golden,
        `Missing GOLDEN_MODELS entry for ${ic.id} (${ic.number})`
      ).toBeDefined();
      expect(['combinational', 'sequential']).toContain(golden.kind);
    }

    // Also guard against stale entries that do not correspond to catalog ICs
    const catalogIds = new Set(IC_LIBRARY.map((ic) => ic.id));
    for (const refId of Object.keys(PINOUT_REFERENCE)) {
      expect(catalogIds.has(refId)).toBe(true);
    }
    for (const goldId of Object.keys(GOLDEN_MODELS)) {
      expect(catalogIds.has(goldId)).toBe(true);
    }
  });
});

describe('Pinout Verification — catalog matches datasheet PINOUT_REFERENCE & structural invariants', () => {
  it.each(IC_LIBRARY.map((ic) => ({ icId: ic.id, number: ic.number })))(
    '$number ($icId): matches datasheet pin count, pin numbers 1..N, single VCC/GND, names, directions & golden I/O pins',
    ({ icId }) => {
      const ic = IC_LIBRARY.find((c) => c.id === icId)!;
      const ref = PINOUT_REFERENCE[icId];
      const golden = GOLDEN_MODELS[icId];

      expect(ref).toBeDefined();
      expect(golden).toBeDefined();

      // Package count & numbering invariants
      expect(ic.pinCount).toBe(ref.pinCount);
      expect(ic.pins).toHaveLength(ic.pinCount);

      const numbers = ic.pins.map((p) => p.number).sort((a, b) => a - b);
      expect(numbers).toEqual(Array.from({ length: ic.pinCount }, (_, i) => i + 1));

      // Exactly 1 VCC and 1 GND pin
      const vccPins = ic.pins.filter((p) => p.direction === 'VCC');
      const gndPins = ic.pins.filter((p) => p.direction === 'GND');
      expect(vccPins).toHaveLength(1);
      expect(gndPins).toHaveLength(1);

      // Exact match against immutable datasheet reference on every pin
      for (const refPin of ref.pins) {
        const catPin = ic.pins.find((p) => p.number === refPin.number);
        expect(catPin, `${ic.number} pin ${refPin.number} missing`).toBeDefined();
        expect(catPin!.name, `${ic.number} pin ${refPin.number} name mismatch`).toBe(refPin.name);
        expect(catPin!.direction, `${ic.number} pin ${refPin.number} direction mismatch`).toBe(
          refPin.direction
        );
      }

      // Golden model input/output pin sets match catalog non-power/non-NC pins
      const catInputPins = ic.pins
        .filter((p) => p.direction === 'INPUT' || p.direction === 'CLOCK')
        .map((p) => p.number)
        .sort((a, b) => a - b);
      const catOutputPins = ic.pins
        .filter((p) => p.direction === 'OUTPUT')
        .map((p) => p.number)
        .sort((a, b) => a - b);

      expect([...golden.inputPins].sort((a, b) => a - b)).toEqual(catInputPins);
      expect([...golden.outputPins].sort((a, b) => a - b)).toEqual(catOutputPins);
    }
  );
});
