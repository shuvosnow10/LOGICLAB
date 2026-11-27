import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALL_PANEL_TERMINALS,
  BOT_ROWS,
  BREADBOARD_COLS,
  RAIL_HOLES,
  TOP_ROWS,
  getPanelTerminalLabel,
} from '../engine/breadboardEngine';
import { HoleId, RailId } from '../types/electronics';
import { formatHoleCoordinate, getHoleCoords } from '../views/BreadboardView';

const BREADBOARD_VIEW_PATH = path.resolve(__dirname, '../views/BreadboardView.tsx');

function readBreadboardViewSource(): string {
  return fs.readFileSync(BREADBOARD_VIEW_PATH, 'utf8');
}

function extractMatchingConstants(src: string) {
  const numConst = (name: string) => {
    const m = src.match(new RegExp(`const\\s+${name}\\s*=\\s*([^;\\n]+);`));
    return m ? m[1].trim() : null;
  };
  return {
    SCENE_W: numConst('SCENE_W'),
    SCENE_H: numConst('SCENE_H'),
    BB_OFFSET_X: numConst('BB_OFFSET_X'),
    BB_OFFSET_Y: numConst('BB_OFFSET_Y'),
    COL_PITCH: numConst('COL_PITCH'),
    LEFT_PAD: numConst('LEFT_PAD'),
    TOP_RAIL_Y1: numConst('TOP_RAIL_Y1'),
    TOP_RAIL_Y2: numConst('TOP_RAIL_Y2'),
    BOT_RAIL_Y1: numConst('BOT_RAIL_Y1'),
    BOT_RAIL_Y2: numConst('BOT_RAIL_Y2'),
    BOARD_W: numConst('BOARD_W'),
    BOARD_H: numConst('BOARD_H'),
  };
}

describe('layoutLock — visual & geometry baseline freeze', () => {
  it('locks scene & breadboard constants and wire palette', () => {
    const src = readBreadboardViewSource();
    const constants = extractMatchingConstants(src);
    const wireColorsMatch = src.match(/const WIRE_COLORS[\s\S]*?= \[([\s\S]*?)\];/);

    expect({
      constants,
      wireColorsBlock: wireColorsMatch ? wireColorsMatch[1].trim() : null,
    }).toMatchSnapshot();
  });

  it('locks positions & IDs of all 830 breadboard holes (terminal strips + rails)', () => {
    const holes: { id: HoleId; coord: string; x: number; y: number }[] = [];

    (['TOP_POS', 'TOP_NEG', 'BOT_POS', 'BOT_NEG'] as RailId[]).forEach((rail) => {
      for (let i = 1; i <= RAIL_HOLES; i++) {
        const id: HoleId = `R:${rail}:${i}`;
        const pt = getHoleCoords(id);
        holes.push({ id, coord: formatHoleCoordinate(id), x: pt.x, y: pt.y });
      }
    });

    for (let col = 1; col <= BREADBOARD_COLS; col++) {
      for (const row of [...TOP_ROWS, ...BOT_ROWS]) {
        const id: HoleId = `T:${col}:${row}`;
        const pt = getHoleCoords(id);
        holes.push({ id, coord: formatHoleCoordinate(id), x: pt.x, y: pt.y });
      }
    }

    expect(holes).toHaveLength(830);
    expect(holes).toMatchSnapshot();
  });

  it('locks positions, labels & IDs of all 46 trainer panel terminals, switches (S0-S15) and LEDs (L0-L15)', () => {
    const terminals = ALL_PANEL_TERMINALS.map((id) => {
      const pt = getHoleCoords(id);
      return {
        id,
        label: getPanelTerminalLabel(id),
        x: pt.x,
        y: pt.y,
      };
    });

    const switches = Array.from({ length: 16 }, (_, idx) => {
      const id = `P:SW_${idx}` as const;
      const pt = getHoleCoords(id);
      return {
        index: idx,
        id,
        terminalX: pt.x,
        terminalY: pt.y,
        hitBox: { x: pt.x - 36, y: pt.y + 18, width: 72, height: 112 },
        bodyRect: { x: pt.x - 24, y: pt.y + 24, width: 48, height: 64 },
        badgeRect: { x: pt.x - 16, y: pt.y + 94, width: 32, height: 19 },
      };
    });

    const leds = Array.from({ length: 16 }, (_, idx) => {
      const id = `P:LED_${idx}` as const;
      const pt = getHoleCoords(id);
      return {
        index: idx,
        id,
        terminalX: pt.x,
        terminalY: pt.y,
        lampCx: pt.x,
        lampCy: pt.y - 34,
        lampRadius: 15,
      };
    });

    expect(terminals).toHaveLength(46);
    expect({ terminals, switches, leds }).toMatchSnapshot();
  });

  it('locks trainer panel controls geometry (power rocker, voltage readout, knob, CLK/STEP, PULSE A/B, 7-seg) and key colors/fonts', () => {
    const src = readBreadboardViewSource();

    // Extract the entire unified trainer + breadboard <svg> drawing template markers, key dimensions, colors, and font sizes
    const svgStart = src.indexOf('{/* UNIFIED TRANSFORMED TRAINER + BREADBOARD SVG SCENE */}');
    const svgEnd = src.indexOf('{/* HORIZONTAL SCROLLBAR');
    expect(svgStart).toBeGreaterThan(-1);
    expect(svgEnd).toBeGreaterThan(svgStart);
    const svgSection = src.slice(svgStart, svgEnd);

    const fontSizes = Array.from(svgSection.matchAll(/fontSize=\{?([^}\s>]+)\}?/g)).map(
      (m) => m[1]
    );
    const colors = Array.from(
      new Set(Array.from(svgSection.matchAll(/#[0-9A-Fa-f]{6}\b/g)).map((m) => m[0]))
    ).sort();

    // Verify key control geometries in the SVG section remain exact
    const controlsGeometry = {
      chassisOuter: svgSection.includes('width={SCENE_W - 4}') && svgSection.includes('height={SCENE_H - 4}') && svgSection.includes('rx="18"'),
      chassisInner: svgSection.includes('x="16"') && svgSection.includes('y="16"') && svgSection.includes('rx="12"'),
      powerSectionRect: svgSection.includes('x="32"') && svgSection.includes('y="30"') && svgSection.includes('width="444"') && svgSection.includes('height="172"'),
      powerRockerRect: svgSection.includes('x="48"') && svgSection.includes('y="68"') && svgSection.includes('width="88"') && svgSection.includes('height="96"'),
      voltageReadoutRect: svgSection.includes('x="152"') && svgSection.includes('y="72"') && svgSection.includes('width="108"') && svgSection.includes('height="56"'),
      clockSectionRect: svgSection.includes('x="490"') && svgSection.includes('y="30"') && svgSection.includes('width="902"') && svgSection.includes('height="172"'),
      freqKnobCircles: svgSection.includes('cx="566" cy="112" r="36"') && svgSection.includes('cx="566" cy="112" r="27"'),
      clkRunStopRect: svgSection.includes('x="634"') && svgSection.includes('y="68"') && svgSection.includes('width="102"') && svgSection.includes('height="44"'),
      stepButtonRect: svgSection.includes('x="634"') && svgSection.includes('y="124"') && svgSection.includes('width="102"') && svgSection.includes('height="44"'),
      clkLedCircle: svgSection.includes('cx="804"') && svgSection.includes('cy="84"') && svgSection.includes('r="8"'),
      pulsePanels: svgSection.includes('x: 874') || src.includes('x: 874'),
      pulseButtonGeometry: svgSection.includes('y="82"') && svgSection.includes('width="96"') && svgSection.includes('height="78"'),
      rightSectionRect: svgSection.includes('x="1410"') && svgSection.includes('y="30"') && svgSection.includes('width="422"') && svgSection.includes('height="760"'),
      sevenSegBox: svgSection.includes('x="1430"') && svgSection.includes('y="518"') && svgSection.includes('width="382"') && svgSection.includes('height="256"'),
      sevenSegHousing: svgSection.includes('transform="translate(1576, 550)"') && svgSection.includes('width="90" height="128"'),
      bottomSwitchSection: svgSection.includes('x="32"') && svgSection.includes('y="608"') && svgSection.includes('width="1360"') && svgSection.includes('height="182"'),
      dipIcBody: svgSection.includes('fill="#111827"') && svgSection.includes('width={xEnd - xStart + 18}') && svgSection.includes('height={yBot - yTop - 8}'),
    };

    expect({
      controlsGeometry,
      fontSizes,
      colors,
    }).toMatchSnapshot();
  });
});
