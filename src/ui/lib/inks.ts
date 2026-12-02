/**
 * The palette: one set of hues for layers, easy controls, sound groups and gallery categories, in this order. Each
 * hue has three tones: a deeper one for light surfaces, a brighter one for dark surfaces (the dark theme, and the
 * keys and labels on the display), and a calm one for what the display draws (waveforms, lanes). Same hue, tuned to
 * what is under it.
 *
 * The calm tones are the earlier inks (terracotta, sage, plum, teal, ochre, slate blue), so the screen keeps their
 * soft look: a layer draws in its hue's calm tone. A control lights the layers it moves in its bright tone, which
 * stands out against the calm ones.
 *
 * In the DOM a colour is the palette's CSS variable (`var(--orange)`), so it takes the right tone wherever it lands;
 * the variables are defined in styles/tokens.css. Canvases ask for a tone's hex.
 */
import type { Track } from '../../core';

export type Tone = 'light' | 'dark' | 'screen';

export const PALETTE = [
  { id: 'orange', name: 'Orange', light: '#DA5500', dark: '#FF8C42', screen: '#C8846A' },
  { id: 'green', name: 'Green', light: '#0A9346', dark: '#46D884', screen: '#8DB38B' },
  { id: 'purple', name: 'Purple', light: '#7B40F2', dark: '#B48CFF', screen: '#A683B1' },
  { id: 'cyan', name: 'Cyan', light: '#0087A6', dark: '#3DCDEB', screen: '#5EA8A7' },
  { id: 'pink', name: 'Pink', light: '#E0308A', dark: '#FF78B9', screen: '#C483A4' },
  { id: 'yellow', name: 'Yellow', light: '#B17000', dark: '#F2CD3C', screen: '#D0A85C' },
  { id: 'blue', name: 'Blue', light: '#1F66EB', dark: '#6AA6FF', screen: '#7C93C4' },
  { id: 'red', name: 'Red', light: '#E2322A', dark: '#FF6A5E', screen: '#C9706B' },
] as const;

export type PaletteId = (typeof PALETTE)[number]['id'];

/**
 * The two inks of earlier versions that are not a calm tone above, on their nearest hue. The other six are calm tones,
 * so a colour saved by an earlier version lands on its own hue.
 */
const LEGACY: Record<string, PaletteId> = { '#c7b699': 'yellow', '#8a9ba8': 'blue' };

const wrap = (i: number) => ((i % PALETTE.length) + PALETTE.length) % PALETTE.length;

/**
 * The palette slot of a colour as written in a patch or project: a hue's id ("orange"), any tone's hex, or an
 * earlier version's ink. -1 for any other colour, which is then used as written.
 */
export function paletteSlot(color: string | undefined): number {
  if (!color) return -1;
  const c = color.trim().toLowerCase();
  const at = PALETTE.findIndex((p) => p.id === c || p.light.toLowerCase() === c || p.dark.toLowerCase() === c || p.screen.toLowerCase() === c);
  return at >= 0 ? at : c in LEGACY ? PALETTE.findIndex((p) => p.id === LEGACY[c]) : -1;
}

/** The palette's colour at a slot, for CSS: its variable, so it follows the theme and the surface. */
export function inkAt(index: number): string {
  return `var(--${PALETTE[wrap(index)].id})`;
}

/** The palette's colour at a slot, as a hex in one tone, for canvases. */
export function hexAt(index: number, tone: Tone): string {
  return PALETTE[wrap(index)][tone];
}

/** A written colour, or the slot's colour when none is written, for CSS. */
export function colorCss(color: string | undefined, fallbackIndex: number): string {
  const slot = paletteSlot(color);
  if (slot >= 0) return inkAt(slot);
  return color && color.trim() ? color : inkAt(fallbackIndex);
}

/** A written colour, or the slot's colour when none is written, as a hex in one tone. */
export function colorHex(color: string | undefined, fallbackIndex: number, tone: Tone): string {
  const slot = paletteSlot(color);
  if (slot >= 0) return hexAt(slot, tone);
  return color && color.trim() ? color : hexAt(fallbackIndex, tone);
}

/** The slot a written colour stands for, or the fallback slot when it is not a palette colour. */
export function slotOf(color: string | undefined, fallbackIndex: number): number {
  const slot = paletteSlot(color);
  return slot >= 0 ? slot : color && color.trim() ? -1 : wrap(fallbackIndex);
}

/** A layer's colour for CSS: the one its patch names, else the palette's in layer order. */
export function trackInk(track: Track, index: number): string {
  return colorCss(typeof track.color === 'string' ? track.color : undefined, index);
}

/** A layer's colour as a hex, for the display's canvases. */
export function trackHex(track: Track, index: number, tone: Tone): string {
  return colorHex(typeof track.color === 'string' ? track.color : undefined, index, tone);
}

/** An easy control's colour for CSS: the palette in control order. The display paints it where the control acts. */
export function controlColor(index: number): string {
  return inkAt(index);
}

/** An easy control's colour as a hex, for the display's canvases. */
export function controlHex(index: number, tone: Tone): string {
  return hexAt(index, tone);
}
