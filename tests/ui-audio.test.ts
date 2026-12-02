import { describe, expect, it } from 'vitest';
import { positionAt } from '../src/ui/audio';
import { PALETTE, colorCss, colorHex, paletteSlot } from '../src/ui/lib/inks';

describe('playback position', () => {
  it('advances from the offset and stops at the end of a one-shot', () => {
    const v = { startedAt: 10, offset: 0.2, length: 1, looping: false };
    expect(positionAt(v, 10)).toBeCloseTo(0.2);
    expect(positionAt(v, 10.5)).toBeCloseTo(0.7);
    expect(positionAt(v, 12)).toBe(1);
    // A voice scheduled slightly ahead has not moved yet.
    expect(positionAt(v, 9.99)).toBeCloseTo(0.2);
  });

  it('wraps a loop, so a swap lands on the same place in the cycle', () => {
    const v = { startedAt: 0, offset: 0, length: 4, looping: true };
    expect(positionAt(v, 9.5)).toBeCloseTo(1.5);
    // The swapped-in voice starts where the old one will be at the swap time.
    const when = 9.515;
    const next = { startedAt: when, offset: positionAt(v, when), length: 4, looping: true };
    expect(positionAt(next, 12)).toBeCloseTo(positionAt(v, 12));
  });
});

/** Relative luminance of a hex colour (WCAG). */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('colours', () => {
  it('runs orange, green, purple, cyan, pink first, each hue in a tone for light, dark and screen surfaces', () => {
    expect(PALETTE.slice(0, 5).map((p) => p.id)).toEqual(['orange', 'green', 'purple', 'cyan', 'pink']);
    expect(new Set(PALETTE.map((p) => p.id)).size).toBe(PALETTE.length);
    for (const p of PALETTE) {
      // The light tone reads on the light panel, the dark tone and the calm screen tone on the display.
      expect(contrast(p.light, '#DFE4EA')).toBeGreaterThan(3);
      expect(contrast(p.dark, '#0A0C10')).toBeGreaterThan(6);
      expect(contrast(p.screen, '#0A0C10')).toBeGreaterThan(5);
      expect(luminance(p.dark)).toBeGreaterThan(luminance(p.light));
    }
  });

  it('draws the display in the earlier inks, each on its own hue', () => {
    const screen = Object.fromEntries(PALETTE.map((p) => [p.id, p.screen]));
    expect(screen).toMatchObject({ blue: '#7C93C4', green: '#8DB38B', yellow: '#D0A85C', orange: '#C8846A', cyan: '#5EA8A7', purple: '#A683B1' });
    expect(colorHex(undefined, 0, 'screen')).toBe('#C8846A');
  });

  it('reads a written colour as its palette slot, so it takes the right tone, and keeps any other colour', () => {
    expect(paletteSlot('green')).toBe(1);
    expect(paletteSlot(PALETTE[2].light)).toBe(2);
    expect(paletteSlot(PALETTE[3].dark.toLowerCase())).toBe(3);
    // Earlier versions' inks land on their own hue (slate blue on blue), or the nearest (steel on blue).
    expect(paletteSlot('#7C93C4')).toBe(6);
    expect(paletteSlot('#8A9BA8')).toBe(6);
    expect(colorCss('pink', 0)).toBe('var(--pink)');
    expect(colorCss(undefined, 9)).toBe('var(--green)');
    expect(colorCss('#123456', 0)).toBe('#123456');
    expect(colorHex('cyan', 0, 'dark')).toBe(PALETTE[3].dark);
    expect(paletteSlot('#8DB38B')).toBe(1);
  });
});
