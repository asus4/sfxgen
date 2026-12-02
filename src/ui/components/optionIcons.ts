/**
 * What marks each position of a rotary selector: a small line icon where the options have a natural picture
 * (waveforms, filter responses, noise spectra, drive curves), a short text mark otherwise.
 *
 * Icons are chosen by family, from the whole option list, never from one option's name: `peak` is a filter response
 * here and nothing in a compressor, `soft` a drive curve and nothing in a knee. A family matches a list when it draws
 * every option in it, so a list may use part of a family (the EQ's bands use six of the filter responses).
 *
 * Paths are drawn in the 24-unit grid of Icon.tsx: 2-unit round strokes, no fill, ink from 3 to 21.
 */

export interface OptionFamily {
  name: string;
  /** What the pictures are, for a person reading the code. */
  doc: string;
  icons: Record<string, string>;
}

export const OPTION_FAMILIES: OptionFamily[] = [
  {
    name: 'wave',
    doc: 'One or two cycles of the waveform, time left to right.',
    icons: {
      sine: 'M3 12c2.5-8 6.5-8 9 0s6.5 8 9 0',
      triangle: 'M3 12l4.5-6 9 12 4.5-6',
      saw: 'M3 18l9-12v12l9-12v12',
      ramp: 'M3 6v12l9-12v12l9-12',
      square: 'M3 18V6h9v12h9V6',
      pulse: 'M3 18V6h4v12h10V6h4',
      random: 'M3 14h4V7h4v10h4v-6h3V8h3',
    },
  },
  {
    name: 'filter',
    doc: 'The magnitude response: level against frequency, low to high.',
    icons: {
      lowpass: 'M3 8h8c4 0 5 4 7 10',
      highcut: 'M3 8h8c4 0 5 4 7 10',
      highpass: 'M21 8h-8c-4 0-5 4-7 10',
      lowcut: 'M21 8h-8c-4 0-5 4-7 10',
      bandpass: 'M3 18c5 0 6-11 9-11s4 11 9 11',
      notch: 'M3 7h5c3 0 3 11 4 11s1-11 4-11h5',
      peak: 'M3 16h4c3 0 3-9 5-9s2 9 5 9h4',
      // Flat in level; the ring is the phase it turns.
      allpass: 'M3 12h5M16 12h5M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
      lowshelf: 'M3 8h5c4 0 4 8 8 8h5',
      highshelf: 'M3 16h5c4 0 4-8 8-8h5',
    },
  },
  {
    name: 'noise',
    doc: 'The spectrum as a block with a tilted top for the coloured noises (flat, falling, rising), the texture in time for the rest.',
    icons: {
      white: 'M3 19v-9h18v9z',
      pink: 'M3 19V8l18 5v6z',
      brown: 'M3 19V5l18 11v3z',
      blue: 'M3 19v-6l18-5v11z',
      violet: 'M3 19v-3L21 5v14z',
      velvet: 'M3 12h18M7 12V6M12 12v6M18 12V7',
      crackle: 'M3 14h3l1-8 1 8h4l1 5 1-5h2l1-10 1 10h2',
      digital: 'M3 16h3V8h3v6h3V6h3v11h3v-7h3',
    },
  },
  {
    name: 'drive',
    doc: 'The transfer curve: output against input, quiet in the middle.',
    icons: {
      tanh: 'M3 19c8 0 10-14 18-14',
      soft: 'M3 18c3 0 5-1 7-4l4-4c2-3 4-4 7-4',
      hard: 'M3 18h5l8-12h5',
      fold: 'M3 9l4 9 10-12 4 9',
      tube: 'M3 20l8-9c3-3.5 6-5 10-5',
      fuzz: 'M3 18h7c2 0 2-12 4-12h7',
      rectify: 'M3 6l9 12 9-12',
    },
  },
];

/** Hand-written text marks for families whose names abbreviate badly. Matched like the icon families. */
export const TEXT_FAMILIES: { name: string; marks: Record<string, string> }[] = [
  { name: 'engine', marks: { even: 'EVN', 'v-twin': 'V2', 'twin-270': '270', crossplane: 'XP', v8: 'V8', boxer: 'BXR' } },
];

export type OptionMark = { kind: 'icon'; path: string } | { kind: 'text'; text: string };

/**
 * How an option is looked up in the families: a parameter's options are lower case ("pink"), an easy control's are
 * labels a person reads ("Pink").
 */
const key = (option: string) => option.trim().toLowerCase();

/** The icon family that draws every one of these options, if there is one. */
export function optionFamily(options: readonly string[]): OptionFamily | null {
  if (options.length === 0) return null;
  return OPTION_FAMILIES.find((f) => options.every((o) => key(o) in f.icons)) ?? null;
}

const clean = (option: string) => option.replace(/[^a-z0-9]/gi, '').toUpperCase();

/** The longest abbreviation: a word that fits `max` stays whole, a longer one is cut to this. */
const ABBREVIATION = 3;

/** A word that fits `max` characters whole, else its first letter and the consonants after it, three in all. */
function abbreviate(option: string, max: number): string {
  const word = clean(option);
  if (word.length <= max || /^\d/.test(word)) return word.slice(0, max);
  const skeleton = word[0] + word.slice(1).replace(/[AEIOU]/g, '');
  return (skeleton.length >= 2 ? skeleton : word).slice(0, Math.min(ABBREVIATION, max));
}

/**
 * One mark per option, in order. A known family gives icons or its own text marks; anything else gets text marks of
 * at most `maxChars` characters, made different from each other.
 */
export function optionMarks(options: readonly string[], maxChars = 3): OptionMark[] {
  const family = optionFamily(options);
  if (family) return options.map((o) => ({ kind: 'icon', path: family.icons[key(o)] }));
  const named = TEXT_FAMILIES.find((f) => options.every((o) => key(o) in f.marks));
  if (named) return options.map((o) => ({ kind: 'text', text: named.marks[key(o)] }));

  const max = Math.max(2, maxChars);
  const taken = new Set<string>();
  return options.map((o, i) => {
    // The skeleton, then the plain start of the word, then the start with a digit: the first one still free.
    const word = clean(o);
    const short = Math.min(ABBREVIATION, max);
    const tries = [abbreviate(o, max), word.slice(0, short), ...Array.from({ length: 10 }, (_, k) => word.slice(0, short - 1) + k)];
    const text = tries.find((t) => t.length > 0 && !taken.has(t)) ?? String(i + 1);
    taken.add(text);
    return { kind: 'text', text };
  });
}
