import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createDefaultTrainerState,
  getHoleStripKey,
  simulateBreadboard,
  validateICPlacement,
} from '../breadboardEngine';
import {
  COMBINATIONAL_BREADBOARD_PRESETS,
  getCombinationalBreadboardPreset,
} from '../combinationalBreadboardPresets';
import { COMBINATIONAL_EXPERIMENTS } from '../experimentsData';
import { BREADBOARD_PRESETS } from '../presetsAndStorage';

describe('Combinational Circuit Laboratory — Breadboard Presets & Simulation', () => {
  it('maps every combinational circuit to its own unique preset and preserves Half Adder verbatim', () => {
    const presetIds = new Set<string>();
    for (const exp of COMBINATIONAL_EXPERIMENTS) {
      const preset = getCombinationalBreadboardPreset(exp.id);
      expect(preset.id).not.toBe(BREADBOARD_PRESETS[0].id);
      expect(presetIds.has(preset.id)).toBe(false);
      presetIds.add(preset.id);
      expect(preset.components.length).toBeGreaterThan(0);
      expect(preset.wires.length).toBeGreaterThan(0);
    }

    const halfAdder = getCombinationalBreadboardPreset('half-adder');
    expect(halfAdder).toEqual(BREADBOARD_PRESETS[1]);
    expect(COMBINATIONAL_BREADBOARD_PRESETS['half-adder']).toBe(BREADBOARD_PRESETS[1]);

    const viewSrc = fs.readFileSync(
      path.resolve(__dirname, '../../views/CombinationalSequentialView.tsx'),
      'utf8'
    );
    expect(viewSrc).toContain('getCombinationalBreadboardPreset(exp.id)');
  });

  it('places all ICs legally without overlap and wires distinct valid endpoints', () => {
    for (const exp of COMBINATIONAL_EXPERIMENTS) {
      const preset = getCombinationalBreadboardPreset(exp.id);
      const placed = [];
      for (const comp of preset.components) {
        const check = validateICPlacement(
          comp.col,
          comp.icId,
          placed,
          undefined,
          undefined,
          comp.boardId ?? 'core'
        );
        expect(check.valid, `${exp.id} ${comp.label}: ${check.reason ?? ''}`).toBe(true);
        placed.push(comp);
      }

      for (const w of preset.wires) {
        expect(w.from).not.toBe(w.to);
        expect(getHoleStripKey(w.from)).not.toBe(getHoleStripKey(w.to));
      }
    }
  });

  it('matches the complete truth table via simulateBreadboard across all 12 combinational circuits', () => {
    for (const exp of COMBINATIONAL_EXPERIMENTS) {
      const preset = getCombinationalBreadboardPreset(exp.id);
      const nInputs = exp.inputs.length;
      const totalCombos = 1 << nInputs;

      for (let mask = 0; mask < totalCombos; mask++) {
        const trainer = createDefaultTrainerState();
        const inpObj: Record<string, 0 | 1> = {};
        exp.inputs.forEach((name, idx) => {
          const bit = ((mask >> (nInputs - 1 - idx)) & 1) as 0 | 1;
          inpObj[name] = bit;
          trainer.switches[idx] = bit === 1 ? '1' : '0';
        });

        const expected = exp.evaluate(inpObj);
        const sim = simulateBreadboard(
          preset.components,
          preset.wires,
          true,
          true,
          trainer
        );

        expect(sim.shortCircuitDetected, `${exp.id} mask=${mask} short circuit`).toBe(false);
        expect(
          sim.diagnostics.filter((d) => d.severity === 'error'),
          `${exp.id} mask=${mask} errors`
        ).toEqual([]);

        for (const comp of preset.components) {
          expect(sim.poweredICs[comp.id], `${exp.id} ${comp.id} powered`).toEqual({
            hasVcc: true,
            hasGnd: true,
          });
        }

        exp.outputs.forEach((outName, outIdx) => {
          const expectedBit = expected[outName] === 1 ? '1' : '0';
          const led = sim.trainerOutputs.leds[outIdx];
          expect(
            led.state,
            `${exp.id} inputs=${JSON.stringify(inpObj)} output=${outName} (L${outIdx})`
          ).toBe(expectedBit);
        });
      }
    }
  });
});
