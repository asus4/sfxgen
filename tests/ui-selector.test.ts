import { describe, expect, it } from 'vitest';
import {
  BUS_FIELDS,
  COMMON_EFFECT_PARAMS,
  COMMON_SOURCE_PARAMS,
  ENVELOPE_FIELDS,
  MASTER_FIELDS,
  PATCH_FIELDS,
  REPEAT_FIELDS,
  TRACK_FIELDS,
  listEffects,
  listSources,
  type ParamMap,
} from '../src/core';
import {
  CLEAR,
  DOT,
  DOT_SIZE,
  GAP,
  MOST_MARKS,
  STEP_PX,
  TICK_OUT,
  angleToIndex,
  dragToIndex,
  inkGap,
  keyToIndex,
  polar,
  selectorAngle,
  selectorLayout,
  selectorMarks,
  selectorSweep,
} from '../src/ui/components/Selector';
import { OPTION_FAMILIES, TEXT_FAMILIES, optionFamily, optionMarks } from '../src/ui/components/optionIcons';

/** Every enum the editor shows as a selector: more than four options, anywhere in the node metadata. */
function bigEnums(): { where: string; options: string[] }[] {
  const found: { where: string; options: string[] }[] = [];
  const walk = (where: string, params: ParamMap | undefined) => {
    for (const [name, meta] of Object.entries(params ?? {})) {
      if (meta.kind === 'enum' && meta.options && meta.options.length > 4) found.push({ where: `${where}.${name}`, options: [...meta.options] });
      if (meta.fields) walk(`${where}.${name}`, meta.fields);
      if (meta.item?.fields) walk(`${where}.${name}[]`, meta.item.fields);
    }
  };
  for (const s of listSources()) walk(`source:${s.type}`, s.params);
  for (const e of listEffects()) walk(`effect:${e.type}`, e.params);
  walk('source', COMMON_SOURCE_PARAMS);
  walk('effect', COMMON_EFFECT_PARAMS);
  for (const [name, fields] of Object.entries({ BUS_FIELDS, ENVELOPE_FIELDS, MASTER_FIELDS, PATCH_FIELDS, REPEAT_FIELDS, TRACK_FIELDS })) walk(name, fields as ParamMap);
  return found;
}

describe('selector positions', () => {
  it('spreads the options over the knob travel, first to last', () => {
    expect(selectorSweep(5)).toEqual({ start: 135, sweep: 270 });
    expect(selectorAngle(0, 5)).toBe(135);
    expect(selectorAngle(2, 5)).toBe(270); // the middle one points straight up
    expect(selectorAngle(4, 5)).toBe(405);
    expect(selectorAngle(99, 5)).toBe(405);
    expect(selectorAngle(-3, 5)).toBe(135);
    expect(selectorAngle(0, 1)).toBe(270);
  });

  it('keeps the travel centred on the top, and widens it from ten positions', () => {
    for (const n of [2, 5, 8, 10, 11, 14]) {
      const { start, sweep } = selectorSweep(n);
      expect(start + sweep / 2).toBe(270);
      expect(sweep).toBeLessThan(360);
    }
    expect(selectorSweep(9).sweep).toBe(270);
    expect(selectorSweep(10).sweep).toBe(300);
  });

  it('marks more than ten options with ticks instead of text', () => {
    expect(selectorLayout(10).ticks).toBe(false);
    expect(selectorLayout(11).ticks).toBe(true);
    expect(selectorLayout(14).ticks).toBe(true);
    expect(selectorMarks(Array.from({ length: MOST_MARKS + 1 }, (_, i) => `o${i}`))).toEqual([]);
  });

  it('measures the space between two inks', () => {
    const dot = { w: 2, h: 2, round: 2 };
    const word = { w: 9, h: 3, round: 0 };
    // Two round inks: the distance between their centres, less both radii.
    expect(inkGap([0, 0], dot, [10, 0], dot)).toBeCloseTo(6);
    expect(inkGap([0, 0], dot, [6, 8], dot)).toBeCloseTo(6);
    // Two words side by side, then one above the other, then overlapping.
    expect(inkGap([0, 0], word, [20, 0], word)).toBeCloseTo(2);
    expect(inkGap([0, 0], word, [0, 10], word)).toBeCloseTo(4);
    expect(inkGap([0, 0], word, [12, 2], word)).toBeLessThanOrEqual(0);
    // A word beyond a round ink, corner to curve.
    expect(inkGap([0, 0], dot, [14, 6], word)).toBeCloseTo(Math.hypot(14 - 9, 6 - 3) - 2);
  });

  it('sets the marks as close round the cap as they fit: clear of the dots and of each other', () => {
    const dots = { w: DOT + DOT_SIZE, h: DOT + DOT_SIZE, round: DOT + DOT_SIZE };
    for (const { where, options } of bigEnums()) {
      if (options.length > MOST_MARKS) continue;
      const marks = selectorMarks(options);
      const L = selectorLayout(options.length, marks);
      const at = (i: number) => polar(0, 0, L.angles[i], L.ring);
      const clear = L.inks.map((ink, i) => inkGap(at(i), ink, [0, 0], dots));
      const apart: number[] = [];
      L.inks.forEach((a, i) => L.inks.forEach((b, j) => j > i && apart.push(inkGap(at(i), a, at(j), b))));
      expect(Math.min(...clear), where).toBeGreaterThanOrEqual(CLEAR - 0.01);
      expect(Math.min(...apart), where).toBeGreaterThanOrEqual(GAP - 0.01);
      // No closer would do: one of the two holds with nothing to spare.
      expect(Math.min(Math.min(...clear) - CLEAR, Math.min(...apart) - GAP), where).toBeLessThan(0.05);
      // Icons sit on one ring, closer than the old one at 38; words close by.
      if (marks.every((m) => m.kind === 'icon')) expect(L.ring, where).toBeLessThan(32);
      else expect(L.ring, where).toBeLessThan(35);
    }
  });

  it('maps an angle back to the nearest option', () => {
    for (const n of [2, 5, 6, 8, 14]) {
      for (let i = 0; i < n; i++) expect(angleToIndex(selectorAngle(i, n), n)).toBe(i);
    }
    expect(angleToIndex(270, 5)).toBe(2);
    expect(angleToIndex(-90, 5)).toBe(2);
    // The gap at the bottom goes to the nearer end.
    expect(angleToIndex(100, 5)).toBe(0);
    expect(angleToIndex(80, 5)).toBe(4);
  });

  it('steps one option per stretch of drag, up for the next, and stops at the ends', () => {
    expect(dragToIndex(2, 0, 5)).toBe(2);
    expect(dragToIndex(2, -STEP_PX, 5)).toBe(3);
    expect(dragToIndex(2, STEP_PX, 5)).toBe(1);
    expect(dragToIndex(2, -STEP_PX * 0.4, 5)).toBe(2);
    expect(dragToIndex(2, -1000, 5)).toBe(4);
    expect(dragToIndex(2, 1000, 5)).toBe(0);
  });

  it('steps with the keys', () => {
    expect(keyToIndex(1, 'ArrowUp', 5)).toBe(2);
    expect(keyToIndex(1, 'ArrowRight', 5)).toBe(2);
    expect(keyToIndex(1, 'ArrowDown', 5)).toBe(0);
    expect(keyToIndex(0, 'ArrowLeft', 5)).toBe(0);
    expect(keyToIndex(4, 'ArrowUp', 5)).toBe(4);
    expect(keyToIndex(3, 'Home', 5)).toBe(0);
    expect(keyToIndex(1, 'End', 5)).toBe(4);
    expect(keyToIndex(1, 'a', 5)).toBeNull();
    // A value that is not an option: the first key lands on a real one.
    expect(keyToIndex(-1, 'ArrowDown', 5)).toBe(0);
  });

  it('draws inside its box, centred on the knob across', () => {
    for (const { where, options } of bigEnums()) {
      const L = selectorLayout(options.length, selectorMarks(options));
      expect(L.cx * 2, where).toBe(L.width);
      // The cap, then every mark's ink (a tick, to its end).
      expect(L.cy - L.dial / 2, where).toBeGreaterThanOrEqual(0);
      expect(L.cy + L.dial / 2, where).toBeLessThanOrEqual(L.height);
      L.angles.forEach((a, i) => {
        const [x, y] = polar(L.cx, L.cy, a, L.ticks ? TICK_OUT : L.ring);
        const { w, h } = L.inks[i] ?? { w: 0, h: 0 };
        expect(x - w, where).toBeGreaterThanOrEqual(0);
        expect(x + w, where).toBeLessThanOrEqual(L.width);
        expect(y - h, where).toBeGreaterThanOrEqual(0);
        expect(y + h, where).toBeLessThanOrEqual(L.height);
      });
      // Every position's slice of the ring reaches past its mark, and the slices never overlap.
      expect(L.slice * options.length, where).toBeLessThanOrEqual(360);
      expect(L.outer, where).toBeGreaterThan(L.ticks ? TICK_OUT : L.ring);
    }
  });
});

describe('selector marks', () => {
  it('finds selectors to mark in the node registry', () => {
    const wheres = bigEnums().map((e) => e.where);
    expect(wheres).toContain('source:osc.wave');
    expect(wheres).toContain('source:noise.color');
    expect(wheres).toContain('effect:drive.mode');
    expect(wheres).toContain('effect:filter.mode');
    expect(wheres).toContain('source.filter.mode');
  });

  it('gives every option of every big enum an icon or a short text mark, all different', () => {
    for (const { where, options } of bigEnums()) {
      // A crowded selector marks its options with ticks instead.
      if (options.length > MOST_MARKS) continue;
      const marks = selectorMarks(options);
      expect(marks.length, where).toBe(options.length);
      const seen = new Set<string>();
      marks.forEach((m, i) => {
        const id = `${where}: ${options[i]}`;
        if (m.kind === 'icon') {
          expect(m.path, id).toMatch(/^M/);
        } else {
          expect(m.text.length, id).toBeGreaterThanOrEqual(1);
          expect(m.text.length, id).toBeLessThanOrEqual(4);
        }
        const key = m.kind === 'icon' ? m.path : m.text;
        expect(seen.has(key), `${id} repeats a mark`).toBe(false);
        seen.add(key);
      });
    }
  });

  it('finds a family whatever the case, so an easy control labelled "Pink" gets the noise icons', () => {
    expect(optionFamily(['White', 'Pink', 'Brown', 'Blue', 'Violet'])?.name).toBe('noise');
    expect(optionMarks(['Sine', 'Saw', 'Square', 'Triangle', 'Pulse']).every((m) => m.kind === 'icon')).toBe(true);
  });

  it('draws the families the designer asked for', () => {
    const family = (where: string) => optionFamily(bigEnums().find((e) => e.where === where)!.options)?.name;
    expect(family('source:osc.wave')).toBe('wave');
    expect(family('source:noise.color')).toBe('noise');
    expect(family('effect:drive.mode')).toBe('drive');
    expect(family('effect:filter.mode')).toBe('filter');
    expect(family('source.filter.mode')).toBe('filter');
    expect(optionMarks(['even', 'v-twin', 'twin-270', 'crossplane', 'v8', 'boxer']).map((m) => (m.kind === 'text' ? m.text : '?'))).toEqual(['EVN', 'V2', '270', 'XP', 'V8', 'BXR']);
  });

  it('chooses icons by the whole list, not by a name', () => {
    // `peak` and `soft` are pictures only among their own kind.
    expect(optionFamily(['peak', 'rms', 'a', 'b', 'c'])).toBeNull();
    expect(optionMarks(['soft', 'medium', 'firm', 'stiff', 'rigid']).every((m) => m.kind === 'text')).toBe(true);
    expect(optionFamily([])).toBeNull();
    // No option belongs to two icon families, so a list can only match one.
    const names = OPTION_FAMILIES.flatMap((f) => Object.keys(f.icons));
    expect(new Set(names).size).toBe(names.length);
  });

  it('abbreviates an unknown list into different short marks', () => {
    const marks = optionMarks(['cathedral', 'cave', 'car', 'carpet', 'carton', '12', 'x'], 3).map((m) => (m.kind === 'text' ? m.text : '?'));
    expect(marks).toEqual(['CTH', 'CV', 'CAR', 'CRP', 'CRT', '12', 'X']);
    expect(optionMarks(['tank', 'tonk', 'tink', 'tunk', 'tenk'], 3).map((m) => (m.kind === 'text' ? m.text : '?'))).toEqual(['TNK', 'TON', 'TIN', 'TUN', 'TEN']);
  });

  it('keeps every icon inside the 24-unit grid, drawn with absolute starts', () => {
    for (const f of OPTION_FAMILIES) {
      for (const [name, d] of Object.entries(f.icons)) {
        expect(d, `${f.name}.${name}`).toMatch(/^M\d/);
        // Every absolute coordinate pair stays inside the grid with room for the stroke.
        for (const m of d.matchAll(/[ML](-?[\d.]+)[ ,](-?[\d.]+)/g)) {
          for (const v of [Number(m[1]), Number(m[2])]) {
            expect(v, `${f.name}.${name}`).toBeGreaterThanOrEqual(2);
            expect(v, `${f.name}.${name}`).toBeLessThanOrEqual(22);
          }
        }
      }
    }
    for (const f of TEXT_FAMILIES) for (const t of Object.values(f.marks)) expect(t.length).toBeLessThanOrEqual(4);
  });
});
