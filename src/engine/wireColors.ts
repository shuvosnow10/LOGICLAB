import { WireColor } from '../types/electronics';

export interface NamedWireColor {
  color: WireColor;
  name: string;
}

/**
 * Hover and selection highlight colors in the UI/SVG scene; kept strictly out of the wire palette.
 */
export const HOVER_HIGHLIGHT_COLORS = ['#F59E0B', '#FDE68A'] as const;

/**
 * 12 named distinct insulation colors preserving legacy colors (#EF4444, #334155, #00D9FF, #00E5A0, #3B82F6, #7C5CFF, #F8FAFC)
 * while expanding with Gray, Brown, Orange, Yellow, and Pink. None match hover highlight colors.
 */
export const WIRE_COLOR_PALETTE: NamedWireColor[] = [
  { color: '#EF4444', name: 'Red (+5V)' },
  { color: '#334155', name: 'Black (GND)' },
  { color: '#F8FAFC', name: 'White (Aux)' },
  { color: '#94A3B8', name: 'Gray' },
  { color: '#92400E', name: 'Brown' },
  { color: '#F97316', name: 'Orange' },
  { color: '#FACC15', name: 'Yellow' },
  { color: '#00E5A0', name: 'Green (Output)' },
  { color: '#3B82F6', name: 'Blue (Clock)' },
  { color: '#7C5CFF', name: 'Purple (Bus)' },
  { color: '#EC4899', name: 'Pink' },
  { color: '#00D9FF', name: 'Cyan (Signal)' },
];

export const MAX_RECENT_CUSTOM_COLORS = 5;

const HEX6_RE = /^#?[0-9A-Fa-f]{6}$/;

/**
 * Validates and normalizes a #RRGGBB custom wire hex color string.
 * Rejects malformed values or exact collisions with hover highlight colors (#F59E0B, #FDE68A).
 */
export function validateCustomWireHex(input: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  const trimmed = input.trim();
  if (!HEX6_RE.test(trimmed)) {
    return { valid: false, error: 'Enter a valid 6-digit hex color (e.g. #14B8A6).' };
  }
  const normalized = `#${(trimmed.startsWith('#') ? trimmed.slice(1) : trimmed).toUpperCase()}`;
  if ((HOVER_HIGHLIGHT_COLORS as readonly string[]).includes(normalized)) {
    return {
      valid: false,
      error: `${normalized} is reserved for hover highlight states.`,
    };
  }
  return { valid: true, normalized };
}

/**
 * Prepends a validated custom color to the MRU list, capped cleanly at 5 entries.
 */
export function pushRecentCustomWireColor(
  recent: WireColor[],
  hexInput: string
): { list: WireColor[]; color?: WireColor; error?: string } {
  const res = validateCustomWireHex(hexInput);
  if (!res.valid || !res.normalized) {
    return { list: recent, error: res.error };
  }
  const color = res.normalized;
  const deduped = [color, ...recent.filter((c) => c.toUpperCase() !== color)].slice(
    0,
    MAX_RECENT_CUSTOM_COLORS
  );
  return { list: deduped, color };
}
