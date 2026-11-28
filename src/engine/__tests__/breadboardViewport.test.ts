import { describe, expect, it } from 'vitest';
import {
  FIT_PADDING,
  MAX_ZOOM,
  MIN_ZOOM,
  clampPan,
  computeFitView,
  computeScrollbarMetrics,
  getPanBounds,
  getZoomAdaptiveMetrics,
  panBy,
  pinchZoomAndPan,
  resizeViewTransform,
  zoomAtPoint,
} from '../breadboardViewport';

const BOARD_W = 1352;
const BOARD_H = 376;
const SCENE_W = 1860;
const SCENE_H = 820;

describe('breadboardViewport pure view math', () => {
  it('fits entire 63-column breadboard inside 1366x768 and 1920x1080 viewports with >= 16px padding', () => {
    for (const [vw, vh] of [
      [1260, 580],
      [1810, 880],
      [600, 400],
    ]) {
      const fit = computeFitView(vw, vh, BOARD_W, BOARD_H, FIT_PADDING);
      const renderedW = BOARD_W * fit.zoom;
      const renderedH = BOARD_H * fit.zoom;

      expect(fit.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
      expect(fit.zoom).toBeLessThanOrEqual(MAX_ZOOM);
      expect(fit.pan.x).toBeGreaterThanOrEqual(FIT_PADDING - 0.001);
      expect(fit.pan.y).toBeGreaterThanOrEqual(FIT_PADDING - 0.001);
      expect(fit.pan.x + renderedW).toBeLessThanOrEqual(vw - FIT_PADDING + 0.001);
      expect(fit.pan.y + renderedH).toBeLessThanOrEqual(vh - FIT_PADDING + 0.001);
    }
  });

  it('keeps the exact board point under the cursor fixed during zoom-in and zoom-out', () => {
    const vw = 1280;
    const vh = 640;
    const initial = computeFitView(vw, vh, BOARD_W, BOARD_H);
    const cursorX = 820;
    const cursorY = 310;

    const boardBeforeX = (cursorX - initial.pan.x) / initial.zoom;
    const boardBeforeY = (cursorY - initial.pan.y) / initial.zoom;

    const zoomedIn = zoomAtPoint({
      currentZoom: initial.zoom,
      currentPan: initial.pan,
      targetZoom: 2.2,
      cursorX,
      cursorY,
      viewportW: vw,
      viewportH: vh,
      boardW: BOARD_W,
      boardH: BOARD_H,
    });

    expect(zoomedIn.zoom).toBeCloseTo(2.2, 5);
    const boardAfterInX = (cursorX - zoomedIn.pan.x) / zoomedIn.zoom;
    const boardAfterInY = (cursorY - zoomedIn.pan.y) / zoomedIn.zoom;
    expect(boardAfterInX).toBeCloseTo(boardBeforeX, 4);
    expect(boardAfterInY).toBeCloseTo(boardBeforeY, 4);

    const zoomedOut = zoomAtPoint({
      currentZoom: zoomedIn.zoom,
      currentPan: zoomedIn.pan,
      targetZoom: 0.6,
      cursorX,
      cursorY,
      viewportW: vw,
      viewportH: vh,
      boardW: BOARD_W,
      boardH: BOARD_H,
    });

    const boardAfterOutX = (cursorX - zoomedOut.pan.x) / zoomedOut.zoom;
    const boardAfterOutY = (cursorY - zoomedOut.pan.y) / zoomedOut.zoom;
    expect(boardAfterOutX).toBeCloseTo(boardBeforeX, 4);
    expect(boardAfterOutY).toBeCloseTo(boardBeforeY, 4);
  });

  it('clamps zoom strictly within 25% to 400%', () => {
    const low = zoomAtPoint({
      currentZoom: 1,
      currentPan: { x: 0, y: 0 },
      targetZoom: 0.05,
      cursorX: 400,
      cursorY: 200,
      viewportW: 1200,
      viewportH: 600,
      boardW: BOARD_W,
      boardH: BOARD_H,
    });
    expect(low.zoom).toBe(MIN_ZOOM);

    const high = zoomAtPoint({
      currentZoom: 1,
      currentPan: { x: 0, y: 0 },
      targetZoom: 10,
      cursorX: 400,
      cursorY: 200,
      viewportW: 1200,
      viewportH: 600,
      boardW: BOARD_W,
      boardH: BOARD_H,
    });
    expect(high.zoom).toBe(MAX_ZOOM);
  });

  it('clamps pan so the board can never be dragged completely off-screen', () => {
    const vw = 1200;
    const vh = 600;
    const zoom = 1.2;
    const minVisible = 64;

    const farLeft = clampPan(
      { x: -10000, y: -10000 },
      zoom,
      vw,
      vh,
      BOARD_W,
      BOARD_H,
      minVisible
    );
    expect(farLeft.x + BOARD_W * zoom).toBeGreaterThanOrEqual(minVisible);
    expect(farLeft.y + BOARD_H * zoom).toBeGreaterThanOrEqual(minVisible);

    const farRight = clampPan(
      { x: 10000, y: 10000 },
      zoom,
      vw,
      vh,
      BOARD_W,
      BOARD_H,
      minVisible
    );
    expect(farRight.x).toBeLessThanOrEqual(vw - minVisible);
    expect(farRight.y).toBeLessThanOrEqual(vh - minVisible);
  });

  it('supports 4-way panning (left, right, up, down) and clamping across multiple zoom levels', () => {
    const vw = 1200;
    const vh = 680;
    const minVisible = 64;

    for (const zoom of [0.5, 1.0, 2.5]) {
      const start = { x: (vw - SCENE_W * zoom) / 2, y: (vh - SCENE_H * zoom) / 2 };

      const left = panBy(start, -150, 0, zoom, vw, vh, SCENE_W, SCENE_H, minVisible);
      const right = panBy(start, 150, 0, zoom, vw, vh, SCENE_W, SCENE_H, minVisible);
      const up = panBy(start, 0, -150, zoom, vw, vh, SCENE_W, SCENE_H, minVisible);
      const down = panBy(start, 0, 150, zoom, vw, vh, SCENE_W, SCENE_H, minVisible);

      expect(left.x).toBeLessThan(start.x);
      expect(right.x).toBeGreaterThan(start.x);
      expect(up.y).toBeLessThan(start.y);
      expect(down.y).toBeGreaterThan(start.y);

      // Extreme pans in every direction stay within valid pan bounds
      const bounds = getPanBounds(zoom, vw, vh, SCENE_W, SCENE_H, minVisible);
      const extremeNeg = panBy(start, -50000, -50000, zoom, vw, vh, SCENE_W, SCENE_H, minVisible);
      const extremePos = panBy(start, 50000, 50000, zoom, vw, vh, SCENE_W, SCENE_H, minVisible);

      expect(extremeNeg.x).toBe(bounds.minX);
      expect(extremeNeg.y).toBe(bounds.minY);
      expect(extremePos.x).toBe(bounds.maxX);
      expect(extremePos.y).toBe(bounds.maxY);

      // Both edges of the trainer panel remain reachable into the viewport
      expect(extremeNeg.x + SCENE_W * zoom).toBeGreaterThanOrEqual(minVisible);
      expect(extremePos.x).toBeLessThanOrEqual(vw - minVisible);
    }
  });

  it('computes normalized scrollbar metrics across horizontal and vertical pan bounds', () => {
    const vw = 1200;
    const vh = 680;
    const zoom = 1.5;
    const bounds = getPanBounds(zoom, vw, vh, SCENE_W, SCENE_H);

    const topLeft = computeScrollbarMetrics({ x: bounds.maxX, y: bounds.maxY }, zoom, vw, vh, SCENE_W, SCENE_H);
    expect(topLeft.xRatio).toBeCloseTo(0, 5);
    expect(topLeft.yRatio).toBeCloseTo(0, 5);

    const botRight = computeScrollbarMetrics({ x: bounds.minX, y: bounds.minY }, zoom, vw, vh, SCENE_W, SCENE_H);
    expect(botRight.xRatio).toBeCloseTo(1, 5);
    expect(botRight.yRatio).toBeCloseTo(1, 5);
  });

  it('supports simultaneous two-finger pinch zoom and pan around midpoint', () => {
    const res = pinchZoomAndPan({
      currentZoom: 1.0,
      currentPan: { x: 40, y: 100 },
      scaleFactor: 1.5,
      prevMidX: 500,
      prevMidY: 300,
      nextMidX: 540,
      nextMidY: 320,
      viewportW: 1200,
      viewportH: 600,
      boardW: BOARD_W,
      boardH: BOARD_H,
    });
    expect(res.zoom).toBeCloseTo(1.5, 5);
    const boardAtPrev = { x: (500 - 40) / 1.0, y: (300 - 100) / 1.0 };
    const boardAtNext = {
      x: (540 - res.pan.x) / res.zoom,
      y: (320 - res.pan.y) / res.zoom,
    };
    expect(boardAtNext.x).toBeCloseTo(boardAtPrev.x, 4);
    expect(boardAtNext.y).toBeCloseTo(boardAtPrev.y, 4);
  });

  it('keeps effective label size >= 12px and wire stroke ~2.5px at Fit zoom', () => {
    const fit1366 = computeFitView(1260, 580, BOARD_W, BOARD_H);
    const metrics = getZoomAdaptiveMetrics(fit1366.zoom);
    expect(metrics.labelFontSize * fit1366.zoom).toBeGreaterThanOrEqual(12);
    expect(metrics.wireStrokeWidth * fit1366.zoom).toBeCloseTo(2.5, 2);
  });

  it('refits automatically on resize / fullscreen toggle when in Fit state', () => {
    const normalW = 1100;
    const normalH = 560;
    const fullW = 1920;
    const fullH = 980;

    const initialFit = computeFitView(normalW, normalH, SCENE_W, SCENE_H, FIT_PADDING);
    const entered = resizeViewTransform({
      currentZoom: initialFit.zoom,
      currentPan: initialFit.pan,
      isFitted: true,
      prevViewportW: normalW,
      prevViewportH: normalH,
      nextViewportW: fullW,
      nextViewportH: fullH,
      boardW: SCENE_W,
      boardH: SCENE_H,
      padding: FIT_PADDING,
    });

    const expectedFullFit = computeFitView(fullW, fullH, SCENE_W, SCENE_H, FIT_PADDING);
    expect(entered.isFitted).toBe(true);
    expect(entered.zoom).toBeCloseTo(expectedFullFit.zoom, 5);
    expect(entered.pan.x).toBeCloseTo(expectedFullFit.pan.x, 5);
    expect(entered.pan.y).toBeCloseTo(expectedFullFit.pan.y, 5);

    const exited = resizeViewTransform({
      currentZoom: entered.zoom,
      currentPan: entered.pan,
      isFitted: true,
      prevViewportW: fullW,
      prevViewportH: fullH,
      nextViewportW: normalW,
      nextViewportH: normalH,
      boardW: SCENE_W,
      boardH: SCENE_H,
      padding: FIT_PADDING,
    });
    expect(exited.zoom).toBeCloseTo(initialFit.zoom, 5);
    expect(exited.pan.x).toBeCloseTo(initialFit.pan.x, 5);
    expect(exited.pan.y).toBeCloseTo(initialFit.pan.y, 5);
  });

  it('preserves manual zoom and keeps the exact same board point centered across resize', () => {
    const prevW = 1100;
    const prevH = 580;
    const nextW = 1920;
    const nextH = 980;
    const manualZoom = 1.65;

    // Center the camera on board coordinate (930, 410)
    const targetCenterX = 930;
    const targetCenterY = 410;
    const initialPan = {
      x: prevW / 2 - targetCenterX * manualZoom,
      y: prevH / 2 - targetCenterY * manualZoom,
    };

    const grown = resizeViewTransform({
      currentZoom: manualZoom,
      currentPan: initialPan,
      isFitted: false,
      prevViewportW: prevW,
      prevViewportH: prevH,
      nextViewportW: nextW,
      nextViewportH: nextH,
      boardW: SCENE_W,
      boardH: SCENE_H,
    });

    expect(grown.isFitted).toBe(false);
    expect(grown.zoom).toBeCloseTo(manualZoom, 5);
    const centerBoardAfterGrowX = (nextW / 2 - grown.pan.x) / grown.zoom;
    const centerBoardAfterGrowY = (nextH / 2 - grown.pan.y) / grown.zoom;
    expect(centerBoardAfterGrowX).toBeCloseTo(targetCenterX, 4);
    expect(centerBoardAfterGrowY).toBeCloseTo(targetCenterY, 4);

    // Shrink back -> manual zoom and center still preserved
    const shrunk = resizeViewTransform({
      currentZoom: grown.zoom,
      currentPan: grown.pan,
      isFitted: false,
      prevViewportW: nextW,
      prevViewportH: nextH,
      nextViewportW: prevW,
      nextViewportH: prevH,
      boardW: SCENE_W,
      boardH: SCENE_H,
    });
    expect(shrunk.zoom).toBeCloseTo(manualZoom, 5);
    expect((prevW / 2 - shrunk.pan.x) / shrunk.zoom).toBeCloseTo(targetCenterX, 4);
    expect((prevH / 2 - shrunk.pan.y) / shrunk.zoom).toBeCloseTo(targetCenterY, 4);
  });

  it('keeps visible wire stroke within 1.5–5 px and hit stroke >= 12 px at 25%, 100%, and 400% zoom', () => {
    for (const zoom of [0.25, 1.0, 4.0]) {
      const metrics = getZoomAdaptiveMetrics(zoom);
      const visibleStrokePx = metrics.wireStrokeWidth * zoom;
      const renderedCorePx = metrics.wireStrokeWidth * 1.06 * zoom;
      const hitStrokePx = metrics.wireHitWidth * zoom;

      expect(visibleStrokePx).toBeGreaterThanOrEqual(1.5);
      expect(visibleStrokePx).toBeLessThanOrEqual(5);
      expect(renderedCorePx).toBeGreaterThanOrEqual(1.5);
      expect(renderedCorePx).toBeLessThanOrEqual(5);
      expect(hitStrokePx).toBeGreaterThanOrEqual(12);
    }
  });
});


