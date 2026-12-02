/**
 * Sync: make the patch file say what renders. A control's `set` targets and options override the base value at their
 * path every time the patch renders, so the file's own value there is dead text. `syncControlBases` writes the value
 * the controls currently apply into the base, leaving the controls as they are. Relative targets (`mul`, `add`,
 * `stretch`) are left alone: baking them in would apply them twice.
 */
import type { Patch } from './types';
import { anchorPosition, applyControl, targetRange, targetValue, targetValueAt } from './controls';
import { deepClone, getPath, setPath } from './paths';
import { metaAt } from '../registry';

export interface SyncChange {
  path: string;
  before: unknown;
  after: unknown;
}

/** Equal, allowing the last digits of a float to differ (so syncing twice changes nothing). */
function same(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 2e-5 * Math.max(Math.abs(a), Math.abs(b)) + 1e-12;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Six significant digits: enough to render the same, short enough to read in a file. */
function tidy(v: unknown): unknown {
  return typeof v === 'number' ? Number(v.toPrecision(6)) : v;
}

/** Path -> id of the control that sets it (its last one, as the renderer does), for `set` targets and the chosen option. */
export function controlsSetting(patch: Patch): Map<string, string> {
  const map = new Map<string, string>();
  for (const c of patch.controls ?? []) {
    const idx = c.options && c.options.length > 0 ? Math.max(0, Math.min(c.options.length - 1, Math.round(c.value))) : -1;
    if (idx >= 0) for (const path of Object.keys(c.options?.[idx].set ?? {})) map.set(path, c.id);
    for (const t of c.targets ?? []) if ((t.mode ?? 'set') === 'set') map.set(t.path, c.id);
  }
  return map;
}

export function setPaths(patch: Patch): string[] {
  return [...controlsSetting(patch).keys()];
}

/** A copy of the patch with every `set` target and chosen option written into the base value at its path. */
export function syncControlBases(patch: Patch): { patch: Patch; changes: SyncChange[] } {
  const applied = deepClone(patch);
  const warnings: string[] = [];
  for (const c of patch.controls ?? []) applyControl(applied, c, metaAt, warnings, 'absolute');
  const out = deepClone(patch);
  const changes: SyncChange[] = [];
  for (const path of setPaths(patch)) {
    const after = getPath(applied, path);
    if (after === undefined) continue;
    const before = getPath(patch, path);
    if (same(before, after)) continue;
    const value = tidy(deepClone(after));
    if (!setPath(out, path, value)) continue;
    changes.push({ path, before, after: value });
  }
  return { patch: out, changes };
}

export interface RelativeOffset {
  path: string;
  control: string;
  mode: 'mul' | 'add' | 'stretch';
  /** The factor (`mul`, `stretch`) or amount (`add`) the control applies at its current value. */
  by: number;
}

/**
 * The relative targets that, at the controls' current values, move a parameter clearly away from what the file says
 * (more than 5 %, or for `add` 5 % of the target's range). Sync cannot write these into the file (they would apply
 * twice), so the file's value there is a base, not what plays; a target meant to leave the base as written at the
 * control's default needs `via` (1 for mul and stretch, 0 for add).
 */
export function relativeOffsets(patch: Patch): RelativeOffset[] {
  const out: RelativeOffset[] = [];
  for (const c of patch.controls ?? []) {
    for (const t of c.targets ?? []) {
      const mode = t.mode ?? 'set';
      if (mode === 'set') continue;
      const by = targetValue(c, t, metaAt(patch, t.path));
      if (!Number.isFinite(by)) continue;
      const off =
        mode === 'add'
          ? Math.abs(by) > 0.05 * Math.max(Math.abs((t.to ?? 1) - (t.from ?? -1)), 1e-9)
          : by <= 0 || Math.abs(Math.log(by)) > Math.log(1.05);
      if (off) out.push({ path: t.path, control: c.id, mode, by: Number(by.toPrecision(4)) });
    }
  }
  return out;
}

export interface AnchorChange {
  path: string;
  control: string;
  mode: 'mul' | 'add' | 'stretch';
  /** What the target applied at its control's default, now written into the base: a factor, or for `add` an amount. */
  by: number;
}

export interface AnchorSkip {
  path: string;
  control: string;
  reason: string;
}

/** Two dot paths that name the same value, or one inside the other. */
function overlaps(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
}

/** `tidy` all the way down (breakpoints, envelopes, signal objects). */
function tidyDeep(v: unknown): unknown {
  if (typeof v === 'number') return tidy(v);
  if (Array.isArray(v)) return v.map(tidyDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidyDeep(x)]));
  return v;
}

/**
 * Makes each relative target rest on the file's own value, without changing what plays. A `mul`, `stretch` or `add`
 * target whose ends don't meet at the neutral value (1, or 0 for `add`) already moves its parameter at the control's
 * default, so the file says one value and the knob at rest plays another. This writes what the target applies at the
 * default into the base at its path, then re-anchors the target: its ends divided by that factor (or less that
 * amount) and `via` set to 1 (or 0). The knob still sweeps the same values end to end: exactly, for the default curves
 * (exponential for `mul` and `stretch`, linear for `add`); with another curve the ends and the default stay and the
 * shape between them changes a little. Values are kept to six significant digits.
 *
 * Left alone, with a reason: a target at a path a control also sets (a `set` target or option at it, inside it or
 * around it overrides the base, so the factor would be lost), and a path one control scales while another offsets it
 * (their order matters).
 */
export function anchorRelativeTargets(patch: Patch): { patch: Patch; anchored: AnchorChange[]; skipped: AnchorSkip[] } {
  const out = deepClone(patch);
  const anchored: AnchorChange[] = [];
  const skipped: AnchorSkip[] = [];
  const setters = [...controlsSetting(patch)];
  const relative: { path: string; add: boolean }[] = [];
  for (const c of patch.controls ?? []) {
    for (const t of c.targets ?? []) if ((t.mode ?? 'set') !== 'set') relative.push({ path: t.path, add: t.mode === 'add' });
  }
  for (const c of out.controls ?? []) {
    const anchor = anchorPosition(c);
    for (const t of c.targets ?? []) {
      const mode = t.mode ?? 'set';
      if (mode === 'set') continue;
      const add = mode === 'add';
      const meta = metaAt(out, t.path);
      const { from, to, curve } = targetRange(t, meta);
      const by = targetValueAt(c, t, meta, anchor);
      if (!Number.isFinite(by)) continue;
      // Already at rest on the file's value.
      if (add ? Math.abs(by) <= 1e-9 * Math.max(Math.abs(from), Math.abs(to), 1) : Math.abs(by - 1) <= 1e-9) continue;
      const skip = (reason: string) => skipped.push({ path: t.path, control: c.id, reason });
      if (!add && by <= 0) {
        skip(`it multiplies by ${tidy(by)} at the default, which can't be divided out`);
        continue;
      }
      const setter = setters.find(([p]) => overlaps(p, t.path));
      if (setter) {
        skip(`control "${setter[1]}" sets ${setter[0]}, which overrides the base there`);
        continue;
      }
      if (relative.some((r) => r.add !== add && overlaps(r.path, t.path))) {
        skip('one control scales this value and another offsets it, and their order matters');
        continue;
      }
      // Write what the target applies at the default into the base...
      const warnings: string[] = [];
      const probe = deepClone(out);
      applyControl(probe, { id: c.id, label: c.label, value: 0, targets: [{ path: t.path, mode, from: by, to: by, curve: 'linear' }] }, metaAt, warnings, 'relative');
      const baked = getPath(probe, t.path);
      if (warnings.length || baked === undefined || !setPath(out, t.path, tidyDeep(baked))) {
        skip(`there is nothing at ${t.path} to ${mode}`);
        continue;
      }
      // ...and re-anchor the target, so it sweeps the same values around the new base.
      t.from = tidy(add ? from - by : from / by) as number;
      t.to = tidy(add ? to - by : to / by) as number;
      t.via = add ? 0 : 1;
      if (t.curve === undefined && targetRange(t, meta).curve !== curve) t.curve = curve;
      anchored.push({ path: t.path, control: c.id, mode, by: Number(by.toPrecision(4)) });
    }
  }
  return { patch: out, anchored, skipped };
}
