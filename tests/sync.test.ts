import { describe, expect, it } from 'vitest';
import { syncControlBases, controlsSetting, relativeOffsets, anchorRelativeTargets, applyControls, deepClone, metaAt, render, type Patch } from '../src/core';
import { analyze, describe as describeAnalysis } from '../src/core/analysis';

const patch = (): Patch => ({
  format: 'sfxgen/1',
  name: 'sync',
  duration: 'auto',
  seed: 2,
  tracks: [
    { id: 'tone', gain: 0, source: { type: 'osc', wave: 'sine', freq: 300, env: { attack: 0.001, decay: 0.2 } } },
    { id: 'air', gain: -6, source: { type: 'noise', color: 'pink', env: { attack: 0.001, decay: 0.1 } } },
  ],
  controls: [
    { id: 'punch', label: 'Punch', value: 0.5, targets: [{ path: 'tracks.air.gain', mode: 'set', from: -20, to: 0 }] },
    { id: 'pitch', label: 'Pitch', value: 1, targets: [{ path: 'tracks.tone.source.freq', mode: 'mul', from: 0.5, to: 2 }] },
    { id: 'kind', label: 'Kind', value: 1, widget: 'select', options: [{ label: 'a', set: { 'tracks.tone.source.wave': 'sine' } }, { label: 'b', set: { 'tracks.tone.source.wave': 'triangle' } }] },
  ],
});

describe('syncControlBases', () => {
  it('writes set targets and chosen options into the base, and leaves relative targets alone', () => {
    const p = patch();
    const { patch: synced, changes } = syncControlBases(p);
    expect(changes.map((c) => c.path).sort()).toEqual(['tracks.air.gain', 'tracks.tone.source.wave']);
    expect(synced.tracks[1].gain).toBe(-10);
    expect(synced.tracks[0].source.wave).toBe('triangle');
    expect(synced.tracks[0].source.freq).toBe(300);
    // The input is untouched, and the controls stay.
    expect(p.tracks[1].gain).toBe(-6);
    expect(synced.controls).toEqual(p.controls);
  });

  it('is idempotent and does not change what renders', () => {
    const { patch: once } = syncControlBases(patch());
    const again = syncControlBases(once);
    expect(again.changes).toEqual([]);
    expect(JSON.stringify(again.patch)).toBe(JSON.stringify(once));
    const a = render(patch());
    const b = render(once);
    expect(Buffer.from(b.channels[0].buffer).equals(Buffer.from(a.channels[0].buffer))).toBe(true);
  });

  it('rounds long floats and still reports in sync afterwards', () => {
    const p = patch();
    p.controls![0].value = 1 / 3;
    const { patch: synced, changes } = syncControlBases(p);
    expect(String(changes[0].after).length).toBeLessThan(12);
    expect(syncControlBases(synced).changes).toEqual([]);
  });

  it('knows which control owns a path', () => {
    expect(controlsSetting(patch()).get('tracks.air.gain')).toBe('punch');
    expect(applyControls(patch(), metaAt).patch.tracks[1].gain).toBe(-10);
  });
});

describe('relativeOffsets', () => {
  it('names the relative targets that move a value away from the file, and not the ones that keep it', () => {
    // Pitch at 1 doubles the frequency: the file says 300, 600 plays.
    expect(relativeOffsets(patch())).toEqual([{ path: 'tracks.tone.source.freq', control: 'pitch', mode: 'mul', by: 2 }]);
    const p = patch();
    p.controls![1].value = 0.5; // 0.5 to 2 is x1 in the middle (exponential), so nothing to say
    expect(relativeOffsets(p)).toEqual([]);
    // Ends that do not multiply to 1 drift at the middle, unless `via` pins it.
    p.controls![1].targets![0] = { path: 'tracks.tone.source.freq', mode: 'mul', from: 1.5, to: 0.84 };
    expect(relativeOffsets(p)[0].by).toBeCloseTo(1.122, 3);
    p.controls![1].targets![0].via = 1;
    expect(relativeOffsets(p)).toEqual([]);
    // add: an amount, against its range.
    p.controls![1].targets![0] = { path: 'tracks.tone.gain', mode: 'add', from: -2, to: 10 };
    expect(relativeOffsets(p)[0]).toMatchObject({ mode: 'add', by: 4 });
  });
});

describe('anchorRelativeTargets', () => {
  // A knob's ends that don't meet at x1 (or +0) move the value at rest: the file says 300 Hz, 237 Hz plays.
  const patch = (): Patch => ({
    format: 'sfxgen/1',
    name: 'anchor',
    duration: 0.3,
    seed: 3,
    tracks: [
      {
        id: 'tone',
        gain: -3,
        source: { type: 'osc', wave: 'saw', freq: 300, env: { attack: 0.002, decay: 0.2 }, filter: { mode: 'lowpass', cutoff: [[0, 3000], [0.2, 800]] } },
      },
    ],
    controls: [
      { id: 'pitch', label: 'Pitch', value: 0.5, targets: [{ path: 'tracks.tone.source.freq', mode: 'mul', from: 0.25, to: 2.5 }] },
      { id: 'level', label: 'Level', value: 0.5, targets: [{ path: 'tracks.tone.gain', mode: 'add', from: -12, to: 4 }] },
      {
        id: 'length',
        label: 'Length',
        value: 0.5,
        targets: [
          { path: 'tracks.tone.source.env', mode: 'stretch', from: 0.6, to: 1.8 },
          { path: 'tracks.tone.source.filter.cutoff', mode: 'stretch', from: 0.6, to: 1.8 },
        ],
      },
    ],
  });
  const at = (p: Patch, value: number): Float32Array => {
    const q = deepClone(p);
    for (const c of q.controls ?? []) c.value = value;
    return render(q).channels[0];
  };
  const maxDiff = (a: Float32Array, b: Float32Array): number => {
    expect(b.length).toBe(a.length);
    let d = 0;
    for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
    return d;
  };

  it('writes what each relative target applies at rest into the file, and every knob position sounds the same', () => {
    const p = patch();
    expect(relativeOffsets(p).map((o) => o.control)).toEqual(['pitch', 'level']);
    const { patch: anchored, anchored: list, skipped } = anchorRelativeTargets(p);
    expect(skipped).toEqual([]);
    expect(list.map((o) => `${o.control} ${o.mode}`)).toEqual(['pitch mul', 'level add', 'length stretch', 'length stretch']);
    expect(anchored.tracks[0].source.freq).toBeCloseTo(300 * Math.sqrt(0.625), 2);
    expect(anchored.tracks[0].gain).toBeCloseTo(-7, 6);
    expect((anchored.tracks[0].source.env as { decay: number }).decay).toBeCloseTo(0.2 * Math.sqrt(1.08), 5);
    expect(anchored.controls![0].targets![0]).toMatchObject({ via: 1 });
    expect(anchored.controls![1].targets![0]).toMatchObject({ from: -8, via: 0, to: 8 });
    // Nothing moves the file's values at rest any more, and the input is untouched.
    expect(relativeOffsets(anchored)).toEqual([]);
    expect(p.tracks[0].source.freq).toBe(300);
    for (const v of [0, 0.2, 0.5, 0.85, 1]) expect(maxDiff(at(p, v), at(anchored, v))).toBeLessThan(1e-3);
  });

  it('is idempotent', () => {
    const once = anchorRelativeTargets(patch()).patch;
    const again = anchorRelativeTargets(once);
    expect(again.anchored).toEqual([]);
    expect(JSON.stringify(again.patch)).toBe(JSON.stringify(once));
  });

  it('leaves a value a control sets, and a value scaled by one knob and offset by another, as they are', () => {
    const p = patch();
    p.controls!.push({ id: 'start', label: 'Start', value: 0.5, targets: [{ path: 'tracks.tone.source.filter.cutoff.0.1', from: 6000, via: 3000, to: 1000 }] });
    p.controls!.push({ id: 'shift', label: 'Shift', value: 0.5, targets: [{ path: 'tracks.tone.source.freq', mode: 'add', from: -20, to: 60 }] });
    const { patch: anchored, anchored: list, skipped } = anchorRelativeTargets(p);
    expect(list.map((o) => o.path)).toEqual(['tracks.tone.gain', 'tracks.tone.source.env']);
    expect(skipped.map((s) => `${s.control} ${s.path}`)).toEqual([
      'pitch tracks.tone.source.freq',
      'length tracks.tone.source.filter.cutoff',
      'shift tracks.tone.source.freq',
    ]);
    expect(skipped[1].reason).toContain('control "start" sets tracks.tone.source.filter.cutoff.0.1');
    expect(skipped[0].reason).toContain('order matters');
    expect(maxDiff(at(p, 0.5), at(anchored, 0.5))).toBeLessThan(1e-3);
  });
});

describe('loop-aware describe', () => {
  const sr = 48000;
  const tone = (phase: number, wave: 'sine' | 'saw'): Float32Array[] => {
    const x = new Float32Array(sr);
    for (let i = 0; i < sr; i++) {
      const t = (i / sr) * 100 + phase;
      x[i] = 0.5 * (wave === 'sine' ? Math.sin(2 * Math.PI * t) : 2 * (t - Math.floor(t)) - 1);
    }
    return [x];
  };

  it('drops the start and end warnings for a loop, and reports a clean seam', () => {
    const a = analyze(tone(0.2, 'sine'), sr);
    expect(describeAnalysis(a)).toContain('starts at');
    const loop = describeAnalysis(a, { loop: true });
    expect(loop).not.toContain('starts at');
    expect(loop).not.toContain('still sounding');
    expect(loop).toContain('seamless');
  });

  it('warns about a seam that jumps more than the sound does inside', () => {
    const x = tone(0.0, 'sine')[0];
    // A sine that does not close its last cycle: the end is far from the start.
    const cut = new Float32Array(x.subarray(0, Math.floor(sr * 0.9975)));
    const a = analyze([cut], sr);
    const text = describeAnalysis(a, { loop: true });
    expect(text).toContain('loop seam');
    expect(a.seamDb).toBeGreaterThan(a.maxStepDb);
  });
});
