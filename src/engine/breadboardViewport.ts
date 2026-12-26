export const MIN_ZOOM = 0.25;
export const EXTENDED_MIN_ZOOM = 0.15;
export const MAX_ZOOM = 4.0;
export const FIT_PADDING = 16;

export interface ViewportSize {
  viewportW: number;
  viewportH: number;
}

export interface BoardSize {
  boardW: number;
  boardH: number;
}

export interface PanOffset {
  x: number;
  y: number;
}

export interface ViewTransform {
  zoom: number;
  pan: PanOffset;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function clampZoom(zoom: number, minZoom = MIN_ZOOM): number {
  return clamp(zoom, minZoom, MAX_ZOOM);
}

export function getPanBounds(
  zoom: number,
  viewportW: number,
  viewportH: number,
  boardW: number,
  boardH: number,
  minVisiblePx = 64
): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  scaledW: number;
  scaledH: number;
} {
  const scaledW = boardW * zoom;
  const scaledH = boardH * zoom;

  const visibleW = Math.min(minVisiblePx, scaledW, Math.max(1, viewportW));
  const visibleH = Math.min(minVisiblePx, scaledH, Math.max(1, viewportH));

  return {
    minX: visibleW - scaledW,
    maxX: viewportW - visibleW,
    minY: visibleH - scaledH,
    maxY: viewportH - visibleH,
    scaledW,
    scaledH,
  };
}

/**
 * Clamps pan so at least `minVisiblePx` of the scaled scene remains
 * inside the viewport along both axes, preventing the scene from ever being
 * lost off-screen while allowing any corner to reach the viewport center.
 */
export function clampPan(
  pan: PanOffset,
  zoom: number,
  viewportW: number,
  viewportH: number,
  boardW: number,
  boardH: number,
  minVisiblePx = 64
): PanOffset {
  const { minX, maxX, minY, maxY } = getPanBounds(
    zoom,
    viewportW,
    viewportH,
    boardW,
    boardH,
    minVisiblePx
  );

  return {
    x: clamp(pan.x, minX, maxX),
    y: clamp(pan.y, minY, maxY),
  };
}

/**
 * Applies a delta pan in viewport pixels and clamps within pan bounds.
 */
export function panBy(
  pan: PanOffset,
  dx: number,
  dy: number,
  zoom: number,
  viewportW: number,
  viewportH: number,
  boardW: number,
  boardH: number,
  minVisiblePx = 64
): PanOffset {
  return clampPan(
    { x: pan.x + dx, y: pan.y + dy },
    zoom,
    viewportW,
    viewportH,
    boardW,
    boardH,
    minVisiblePx
  );
}

/**
 * Computes normalized scrollbar thumb position & size in [0..1] across the
 * valid pan range so scrollbars work cleanly at every zoom level.
 */
export function computeScrollbarMetrics(
  pan: PanOffset,
  zoom: number,
  viewportW: number,
  viewportH: number,
  boardW: number,
  boardH: number,
  minVisiblePx = 64
): {
  xRatio: number;
  xSize: number;
  yRatio: number;
  ySize: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  const { minX, maxX, minY, maxY, scaledW, scaledH } = getPanBounds(
    zoom,
    viewportW,
    viewportH,
    boardW,
    boardH,
    minVisiblePx
  );
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  // As pan.x moves from maxX (left edge inside view) to minX (right edge inside view),
  // thumb moves left-to-right: 0 -> 1
  const xSize = clamp(viewportW / Math.max(viewportW, scaledW + viewportW * 0.25), 0.14, 0.85);
  const ySize = clamp(viewportH / Math.max(viewportH, scaledH + viewportH * 0.25), 0.14, 0.85);
  const xRatio = clamp((maxX - pan.x) / spanX, 0, 1);
  const yRatio = clamp((maxY - pan.y) / spanY, 0, 1);
  return { xRatio, xSize, yRatio, ySize, minX, maxX, minY, maxY };
}

/**
 * Computes scale and centered pan so the entire board fits inside
 * (viewportW, viewportH) with `padding` px margin on every side.
 */
export function computeFitView(
  viewportW: number,
  viewportH: number,
  boardW: number,
  boardH: number,
  padding = FIT_PADDING,
  minZoom = MIN_ZOOM
): ViewTransform {
  const safeW = Math.max(40, viewportW - padding * 2);
  const safeH = Math.max(40, viewportH - padding * 2);
  const rawScale = Math.min(safeW / boardW, safeH / boardH);
  const zoom = clampZoom(rawScale, minZoom);

  const pan = clampPan(
    {
      x: (viewportW - boardW * zoom) / 2,
      y: (viewportH - boardH * zoom) / 2,
    },
    zoom,
    viewportW,
    viewportH,
    boardW,
    boardH
  );

  return { zoom, pan };
}

/**
 * Computes scale and centered pan so a specific module bounding box
 * fills the viewport cleanly while staying clamped inside the full scene.
 */
export function computeModuleFocusView(params: {
  viewportW: number;
  viewportH: number;
  moduleX: number;
  moduleY: number;
  moduleW: number;
  moduleH: number;
  sceneW: number;
  sceneH: number;
  padding?: number;
  minZoom?: number;
}): ViewTransform {
  const {
    viewportW,
    viewportH,
    moduleX,
    moduleY,
    moduleW,
    moduleH,
    sceneW,
    sceneH,
    padding = 28,
    minZoom = EXTENDED_MIN_ZOOM,
  } = params;

  const safeW = Math.max(40, viewportW - padding * 2);
  const safeH = Math.max(40, viewportH - padding * 2);
  const rawScale = Math.min(safeW / moduleW, safeH / moduleH);
  const zoom = clampZoom(rawScale, minZoom);

  const cx = moduleX + moduleW / 2;
  const cy = moduleY + moduleH / 2;

  const rawPan: PanOffset = {
    x: viewportW / 2 - cx * zoom,
    y: viewportH / 2 - cy * zoom,
  };

  return {
    zoom,
    pan: clampPan(rawPan, zoom, viewportW, viewportH, sceneW, sceneH),
  };
}

/**
 * Zooms to `targetZoom` while keeping the board coordinate under
 * `(cursorX, cursorY)` fixed at the same viewport pixel, then clamps pan.
 */
export function zoomAtPoint(params: {
  currentZoom: number;
  currentPan: PanOffset;
  targetZoom: number;
  cursorX: number;
  cursorY: number;
  viewportW: number;
  viewportH: number;
  boardW: number;
  boardH: number;
  minZoom?: number;
}): ViewTransform {
  const {
    currentZoom,
    currentPan,
    targetZoom,
    cursorX,
    cursorY,
    viewportW,
    viewportH,
    boardW,
    boardH,
    minZoom = MIN_ZOOM,
  } = params;

  const nextZoom = clampZoom(targetZoom, minZoom);
  const boardX = (cursorX - currentPan.x) / currentZoom;
  const boardY = (cursorY - currentPan.y) / currentZoom;

  const rawPan: PanOffset = {
    x: cursorX - boardX * nextZoom,
    y: cursorY - boardY * nextZoom,
  };

  return {
    zoom: nextZoom,
    pan: clampPan(rawPan, nextZoom, viewportW, viewportH, boardW, boardH),
  };
}

/**
 * Computes two-finger pinch zoom & simultaneous pan around the pinch midpoint.
 */
export function pinchZoomAndPan(params: {
  currentZoom: number;
  currentPan: PanOffset;
  scaleFactor: number;
  prevMidX: number;
  prevMidY: number;
  nextMidX: number;
  nextMidY: number;
  viewportW: number;
  viewportH: number;
  boardW: number;
  boardH: number;
  minZoom?: number;
}): ViewTransform {
  const {
    currentZoom,
    currentPan,
    scaleFactor,
    prevMidX,
    prevMidY,
    nextMidX,
    nextMidY,
    viewportW,
    viewportH,
    boardW,
    boardH,
    minZoom = MIN_ZOOM,
  } = params;

  const nextZoom = clampZoom(currentZoom * scaleFactor, minZoom);
  const boardX = (prevMidX - currentPan.x) / currentZoom;
  const boardY = (prevMidY - currentPan.y) / currentZoom;

  const rawPan: PanOffset = {
    x: nextMidX - boardX * nextZoom,
    y: nextMidY - boardY * nextZoom,
  };

  return {
    zoom: nextZoom,
    pan: clampPan(rawPan, nextZoom, viewportW, viewportH, boardW, boardH),
  };
}

/**
 * Returns SVG-space label font sizes and wire stroke widths so that
 * labels remain >= 12px effective and visible wire strokes stay ~2.5px at Fit
 * zoom (within 1.5px–5px on screen from 25% to 400% zoom), while keeping the
 * invisible hit stroke at least 12px wide on screen at every zoom level.
 */
export const WIRE_STROKE_TARGET_PX = 2.5;
export const WIRE_STROKE_MIN_SVG = 1.15;
export const WIRE_STROKE_MAX_SVG = 6.0;
export const WIRE_OUTLINE_SCALE = 1.5;
export const WIRE_HIT_MIN_SCREEN_PX = 12;
export const WIRE_HIT_MIN_SVG = 16.4;

export function getZoomAdaptiveMetrics(zoom: number, minZoom = MIN_ZOOM): {
  labelFontSize: number;
  wireStrokeWidth: number;
  wireOutlineWidth: number;
  wireHitWidth: number;
} {
  const safeZoom = Math.max(minZoom, zoom);
  const labelFontSize = clamp(12.6 / safeZoom, 9.5, 24);
  const wireStrokeWidth = clamp(
    WIRE_STROKE_TARGET_PX / safeZoom,
    WIRE_STROKE_MIN_SVG,
    WIRE_STROKE_MAX_SVG
  );
  const wireOutlineWidth = wireStrokeWidth * WIRE_OUTLINE_SCALE;
  const wireHitWidth = Math.max(
    WIRE_HIT_MIN_SVG,
    wireOutlineWidth + 10,
    WIRE_HIT_MIN_SCREEN_PX / safeZoom
  );
  return {
    labelFontSize,
    wireStrokeWidth,
    wireOutlineWidth,
    wireHitWidth,
  };
}

/**
 * Updates camera zoom & pan when the canvas container resizes (including entering/exiting
 * full screen or resizing the browser window):
 * - If `isFitted` is true, recomputes Fit view for the new viewport size.
 * - Otherwise preserves the user's manual zoom and keeps the exact board coordinate
 *   that was at the center of the previous viewport centered in the new viewport.
 */
export function resizeViewTransform(params: {
  currentZoom: number;
  currentPan: PanOffset;
  isFitted: boolean;
  prevViewportW: number;
  prevViewportH: number;
  nextViewportW: number;
  nextViewportH: number;
  boardW: number;
  boardH: number;
  padding?: number;
  minZoom?: number;
}): { zoom: number; pan: PanOffset; isFitted: boolean } {
  const {
    currentZoom,
    currentPan,
    isFitted,
    prevViewportW,
    prevViewportH,
    nextViewportW,
    nextViewportH,
    boardW,
    boardH,
    padding = FIT_PADDING,
    minZoom = MIN_ZOOM,
  } = params;

  if (isFitted) {
    const fitted = computeFitView(nextViewportW, nextViewportH, boardW, boardH, padding, minZoom);
    return { ...fitted, isFitted: true };
  }

  const safeZoom = clampZoom(currentZoom, minZoom);
  const safePrevW = Math.max(1, prevViewportW);
  const safePrevH = Math.max(1, prevViewportH);

  const centerBoardX = (safePrevW / 2 - currentPan.x) / safeZoom;
  const centerBoardY = (safePrevH / 2 - currentPan.y) / safeZoom;

  const rawPan: PanOffset = {
    x: nextViewportW / 2 - centerBoardX * safeZoom,
    y: nextViewportH / 2 - centerBoardY * safeZoom,
  };

  return {
    zoom: safeZoom,
    pan: clampPan(rawPan, safeZoom, nextViewportW, nextViewportH, boardW, boardH),
    isFitted: false,
  };
}

