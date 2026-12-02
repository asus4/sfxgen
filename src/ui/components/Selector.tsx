/**
 * The rotary selector: a knob that clicks between the options of an enum, each position marked around it with a
 * small icon or a short text mark, like the waveform switch of a synth. It behaves like the Knob: drag up and down,
 * wheel while focused, arrow keys, Home and End, double-click to reset; and a click on a mark (or anywhere between it
 * and the cap) jumps to it.
 *
 * The dial is drawn with the Knob's own classes (knob-cap, knob-sheen, knob-mark), so it follows the knob's style; the
 * chosen mark takes the ink. It has no ring: a choice has no amount to fill one. Dots mark the positions just outside
 * the cap, and the marks sit as close round them as they fit, so the dial is little bigger than a knob.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { optionMarks, type OptionMark } from './optionIcons';

// ---- The math: pure, so it is tested without a DOM ------------------------------------------------

/** Pixels of drag per position. */
export const STEP_PX = 14;
/** Wheel travel per position: one notch of a mouse wheel. */
export const WHEEL_STEP = 100;
/**
 * More positions than this are too many to mark round the dial: ticks mark them instead, each named in its tooltip,
 * and the reading under the dial names the chosen one.
 */
export const MOST_MARKS = 10;
/** The longest word a text mark spells out. */
export const MARK_CHARS = 4;

const clampIndex = (i: number, count: number) => Math.min(Math.max(0, count - 1), Math.max(0, i));

/**
 * The arc the positions spread over, in degrees clockwise from 3 o'clock: the knob's travel, wider when crowded. From
 * ten positions on, two marks sit side by side at the top and need the wider spacing.
 */
export function selectorSweep(count: number): { start: number; sweep: number } {
  const sweep = count >= MOST_MARKS ? 300 : 270;
  return { start: 270 - sweep / 2, sweep };
}

/** The angle of a position: the first at the start of the travel, the last at its end. */
export function selectorAngle(index: number, count: number): number {
  const { start, sweep } = selectorSweep(count);
  if (count <= 1) return start + sweep / 2;
  return start + (sweep * clampIndex(index, count)) / (count - 1);
}

/** The position nearest to an angle. */
export function angleToIndex(angle: number, count: number): number {
  const { start, sweep } = selectorSweep(count);
  if (count <= 1) return 0;
  // Angles in the gap at the bottom belong to the nearer end.
  const rel = ((((angle - start + (360 - sweep) / 2) % 360) + 360) % 360) - (360 - sweep) / 2;
  return clampIndex(Math.round((rel / sweep) * (count - 1)), count);
}

/** Where a drag that started at `start` and moved `dy` pixels (down is positive) has got to. */
export function dragToIndex(start: number, dy: number, count: number): number {
  return clampIndex(start + Math.round(-dy / STEP_PX), count);
}

/** The position after a key press, or null when the key is not the selector's. */
export function keyToIndex(index: number, key: string, count: number): number | null {
  // Nothing selected (a value that is not an option): the first step lands on an end.
  const from = index < 0 ? null : index;
  switch (key) {
    case 'ArrowUp':
    case 'ArrowRight':
    case 'PageUp':
      return from === null ? 0 : clampIndex(from + 1, count);
    case 'ArrowDown':
    case 'ArrowLeft':
    case 'PageDown':
      return from === null ? 0 : clampIndex(from - 1, count);
    case 'Home':
      return 0;
    case 'End':
      return clampIndex(count - 1, count);
    default:
      return null;
  }
}

/** The point `r` out from (cx, cy) at an angle in degrees, clockwise from 3 o'clock. */
export function polar(cx: number, cy: number, angleDeg: number, r: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

/** The marks for a list of options: an icon or a short word each, or none on a crowded dial (ticks mark it). */
export function selectorMarks(options: readonly string[]): OptionMark[] {
  return options.length > MOST_MARKS ? [] : optionMarks(options, MARK_CHARS);
}

// The drawing, in pixels.
/** The knob in the middle: the Knob's 100-unit drawing at the size of a module's knobs. */
const DIAL = 46;
/** The cap's edge: its 35 units and half its 1.5-unit hairline. */
const CAP_EDGE = (DIAL / 100) * 35.75;
/** The dots that mark the positions, just outside the cap: where a knob's groove would be. */
export const DOT = 20;
export const DOT_SIZE = 1.1;
/** How far a mark's ink keeps from the dots, and from any other mark. */
export const CLEAR = 3;
export const GAP = 2;
/**
 * An icon is drawn 16 pixels square on Icon.tsx's 24-unit grid. Its ink (the grid's 3 to 21, and the stroke) counts as
 * round, as the corners of the pictures are mostly empty.
 */
export const ICON_SIZE = 16;
const ICON_INK = 7.5;
/**
 * A word is in Geist Mono: every character 0.6 em wide, the capitals 0.73 em tall. A four-letter word on a dial sets
 * all its words smaller.
 */
const MONO_ADVANCE = 0.6;
const CAP_HEIGHT = 0.73;
const TEXT_SIZE = 8.5;
const LONG_TEXT_SIZE = 7.5;
/** A crowded dial's ticks, from the dots outwards. */
export const TICK_IN = 19.5;
export const TICK_OUT = 25.5;

/** A mark's ink round its centre: half its width, half its height, and the radius its corners are rounded by. */
export interface MarkInk {
  w: number;
  h: number;
  round: number;
}

function markInk(mark: OptionMark, textSize: number): MarkInk {
  if (mark.kind === 'icon') return { w: ICON_INK, h: ICON_INK, round: ICON_INK };
  return { w: (mark.text.length * MONO_ADVANCE * textSize) / 2, h: (CAP_HEIGHT * textSize) / 2, round: 0 };
}

/** The space between two inks at two points: between their boxes, less what their rounded corners take off. */
export function inkGap([ax, ay]: [number, number], a: MarkInk, [bx, by]: [number, number], b: MarkInk): number {
  const dx = Math.max(0, Math.abs(ax - bx) - (a.w - a.round) - (b.w - b.round));
  const dy = Math.max(0, Math.abs(ay - by) - (a.h - a.round) - (b.h - b.round));
  return Math.hypot(dx, dy) - a.round - b.round;
}

/** The smallest radius (to a hundredth of a pixel) at which a test holds that, once it holds, holds further out. */
function smallestRadius(holds: (r: number) => boolean): number {
  let lo = 0;
  let hi = 100;
  while (hi - lo > 0.01) {
    const mid = (lo + hi) / 2;
    if (holds(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/**
 * The radius the marks' centres lie on: the smallest at which every mark's ink keeps CLEAR of the dots and GAP from
 * every other mark. Icons and short words come in close round the cap; a dial of long words spreads as far as it must.
 */
function markRing(inks: MarkInk[], angles: number[]): number {
  const dots: MarkInk = { w: DOT + DOT_SIZE, h: DOT + DOT_SIZE, round: DOT + DOT_SIZE };
  let ring = 0;
  inks.forEach((ink, i) => {
    ring = Math.max(ring, smallestRadius((r) => inkGap(polar(0, 0, angles[i], r), ink, [0, 0], dots) >= CLEAR));
    for (let j = i + 1; j < inks.length; j++) {
      ring = Math.max(ring, smallestRadius((r) => inkGap(polar(0, 0, angles[i], r), ink, polar(0, 0, angles[j], r), inks[j]) >= GAP));
    }
  });
  return ring;
}

/**
 * The drawing for a number of positions and their marks, in pixels, centred on the knob at (cx, cy). The marks lie on
 * a ring as close round the cap as they fit; a crowded dial has ticks there instead. Each position owns a slice of the
 * ring, `slice` degrees wide, from the cap's edge out past its mark, so a click anywhere in it picks that position.
 */
export function selectorLayout(count: number, marks: readonly OptionMark[] = []) {
  const ticks = count > MOST_MARKS;
  const { sweep } = selectorSweep(count);
  const angles = Array.from({ length: count }, (_, i) => selectorAngle(i, count));
  // One type size for the whole dial: the small one as soon as one word is long.
  const textSize = marks.some((m) => m.kind === 'text' && m.text.length > 3) ? LONG_TEXT_SIZE : TEXT_SIZE;
  const inks = ticks ? [] : marks.map((m) => markInk(m, textSize));
  const ring = ticks ? TICK_OUT : markRing(inks, angles);
  // How far each mark reaches across, up, down and out from the centre (a tick, to the round end of its stroke).
  const reach = angles.map((a, i) => {
    const [x, y] = polar(0, 0, a, ring);
    const ink = inks[i] ?? { w: 1.3, h: 1.3, round: 1.3 };
    const out = Math.hypot(Math.abs(x) + ink.w - ink.round, Math.abs(y) + ink.h - ink.round) + ink.round;
    return { side: Math.abs(x) + ink.w, up: ink.h - y, down: y + ink.h, out };
  });
  // The box holds the cap and every mark with a pixel to spare, as wide on either side of the knob.
  const most = (side: 'side' | 'up' | 'down') => Math.max(CAP_EDGE, ...reach.map((r) => r[side])) + 1;
  const cx = Math.ceil(most('side'));
  const cy = Math.ceil(most('up'));
  return {
    dial: DIAL,
    ticks,
    angles,
    ring,
    dot: DOT,
    textSize,
    inks,
    slice: count > 1 ? sweep / (count - 1) : sweep,
    inner: CAP_EDGE,
    outer: Math.max(CAP_EDGE, ...reach.map((r) => r.out)) + 1,
    cx,
    cy,
    width: cx * 2,
    height: Math.ceil(cy + most('down')),
  };
}

/** The path of a slice of a ring: between two angles, from radius r0 out to r1. */
function slicePath(cx: number, cy: number, a0: number, a1: number, r0: number, r1: number): string {
  const p = (a: number, r: number) => polar(cx, cy, a, r).map((v) => v.toFixed(2)).join(' ');
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${p(a0, r1)}A${r1.toFixed(2)} ${r1.toFixed(2)} 0 ${large} 1 ${p(a1, r1)}L${p(a1, r0)}A${r0.toFixed(2)} ${r0.toFixed(2)} 0 ${large} 0 ${p(a0, r0)}Z`;
}

// ---- The component -------------------------------------------------------------------------------

export interface RotarySelectorProps {
  label: string;
  options: readonly string[];
  value: string;
  /** Double-click goes here. */
  defaultValue?: string;
  /** Double-click calls this instead, for parameters that reset by being removed. */
  onReset?: () => void;
  onChange: (option: string) => void;
  /** The gesture ended: a drag was released, a mark was clicked, a key came up, the wheel stopped. */
  onCommit?: () => void;
  disabled?: boolean;
  describedBy?: string;
  /** The colour of the chosen mark. */
  ink?: string;
}

/**
 * A mark's name as its `title` attribute, which the editor's tooltip reads on any element (React's SVG types don't
 * list it).
 */
function markTitle(option: string): Record<string, string> {
  return { title: option };
}

export function RotarySelector(props: RotarySelectorProps) {
  const { label, options, value, disabled = false } = props;
  const count = options.length;
  const index = options.indexOf(value);
  const unset = index < 0;
  const marks = selectorMarks(options);
  const L = selectorLayout(count, marks);
  const angle = selectorAngle(unset ? 0 : index, count);
  const defaultIndex = props.defaultValue !== undefined ? options.indexOf(props.defaultValue) : -1;

  const dial = useRef<HTMLDivElement>(null);
  // The mark the press landed on (null for the knob itself), and whether the press has become a drag.
  const drag = useRef<{ y: number; from: number; hit: number | null; moved: boolean; changed: boolean } | null>(null);
  const lastHit = useRef<number | null>(null);
  const wheel = useRef({ travel: 0, timer: null as ReturnType<typeof setTimeout> | null });
  const [pressed, setPressed] = useState(false);
  // The latest props for listeners that are attached once.
  const live = useRef(props);
  live.current = props;

  /** Go to a position. True when that changed the value. */
  const moveTo = (i: number): boolean => {
    const p = live.current;
    const next = p.options[i];
    if (next === undefined || next === p.value) return false;
    p.onChange(next);
    return true;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    const mark = (e.target as Element).closest?.('[data-index]');
    const hit = mark ? Number(mark.getAttribute('data-index')) : null;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    drag.current = { y: e.clientY, from: unset ? 0 : index, hit, moved: false, changed: false };
    lastHit.current = hit;
    setPressed(true);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dy) < 4) return;
    d.moved = true;
    if (moveTo(dragToIndex(d.from, dy, live.current.options.length))) d.changed = true;
  };
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setPressed(false);
    // A press on a mark that never became a drag is a click on it.
    if (!d.moved && d.hit !== null && e.type === 'pointerup' && moveTo(d.hit)) d.changed = true;
    if (d.changed) live.current.onCommit?.();
  };

  const reset = () => {
    const p = live.current;
    if (p.disabled) return;
    if (p.onReset) p.onReset();
    else if (p.defaultValue !== undefined && p.defaultValue !== p.value) p.onChange(p.defaultValue);
    else return;
    p.onCommit?.();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      reset();
      return;
    }
    const next = keyToIndex(index, e.key, count);
    if (next === null) return;
    e.preventDefault();
    moveTo(next);
  };
  const onKeyUp = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!disabled && /^(Arrow|Page|Home|End)/.test(e.key)) props.onCommit?.();
  };

  // Wheel: only on the focused selector, so scrolling the page never turns it by accident. One notch, one position.
  useEffect(() => {
    const el = dial.current;
    if (!el) return;
    const w = wheel.current;
    const onWheel = (e: WheelEvent) => {
      const p = live.current;
      if (p.disabled || document.activeElement !== el) return;
      e.preventDefault();
      // A wheel that counts in lines or pages sends one event per notch; a trackpad sends pixels to add up.
      w.travel += e.deltaMode === 0 ? e.deltaY : Math.sign(e.deltaY) * WHEEL_STEP;
      const steps = Math.trunc(w.travel / WHEEL_STEP);
      if (steps !== 0) {
        w.travel -= steps * WHEEL_STEP;
        const at = p.options.indexOf(p.value);
        moveTo(clampIndex((at < 0 ? 0 : at) - steps, p.options.length));
      }
      if (w.timer) clearTimeout(w.timer);
      w.timer = setTimeout(() => {
        w.travel = 0;
        live.current.onCommit?.();
      }, 350);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      if (w.timer) clearTimeout(w.timer);
    };
  }, []);

  const k = L.dial / 100;
  const [mx0, my0] = polar(50, 50, angle, 14);
  const [mx1, my1] = polar(50, 50, angle, 31);

  return (
    <div className={`knob selector${disabled ? ' is-disabled' : ''}${pressed ? ' is-pressed' : ''}${unset ? ' is-unset' : ''}`} style={{ '--knob-ink': props.ink ?? 'var(--ink)' } as React.CSSProperties}>
      <div
        ref={dial}
        className="knob-dial selector-dial"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-orientation="vertical"
        aria-valuemin={1}
        aria-valuemax={Math.max(1, count)}
        aria-valuenow={unset ? undefined : index + 1}
        aria-valuetext={unset ? `${value || 'not set'}` : value}
        aria-disabled={disabled || undefined}
        aria-describedby={props.describedBy}
        style={{ width: L.width, height: L.height }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => {
          // Two quick clicks on a mark choose it twice; only the knob itself resets.
          if (lastHit.current === null) reset();
        }}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      >
        <svg viewBox={`0 0 ${L.width} ${L.height}`} width={L.width} height={L.height} aria-hidden="true">
          {/* The knob, in the Knob's own 100-unit drawing. */}
          <g transform={`translate(${L.cx - L.dial / 2} ${L.cy - L.dial / 2}) scale(${k})`}>
            <circle className="knob-cap" cx="50" cy="50" r="35" />
            <circle className="knob-sheen" cx="50" cy="50" r="34.25" />
            <line className="knob-mark" x1={mx0} y1={my0} x2={mx1} y2={my1} />
          </g>
          {options.map((o, i) => {
            const a = L.angles[i];
            // The position's slice of the ring, under its mark: a click anywhere in it picks the position.
            const hit = <path className="selector-hit" d={slicePath(L.cx, L.cy, a - L.slice / 2, a + L.slice / 2, L.inner, L.outer)} />;
            if (L.ticks) {
              const [ax, ay] = polar(L.cx, L.cy, a, TICK_IN);
              const [bx, by] = polar(L.cx, L.cy, a, TICK_OUT);
              return (
                <g key={o} className={`selector-mark selector-mark-tick${i === index ? ' is-on' : ''}${i === defaultIndex ? ' is-default' : ''}`} data-index={i} data-option={o} {...markTitle(o)}>
                  {hit}
                  <line className="selector-line" x1={ax.toFixed(2)} y1={ay.toFixed(2)} x2={bx.toFixed(2)} y2={by.toFixed(2)} />
                </g>
              );
            }
            const [tx, ty] = polar(L.cx, L.cy, a, L.dot);
            const [x, y] = polar(L.cx, L.cy, a, L.ring);
            const mark = marks[i];
            return (
              <g key={o} className={`selector-mark${i === index ? ' is-on' : ''}${i === defaultIndex ? ' is-default' : ''}`} data-index={i} data-option={o} {...markTitle(o)}>
                {hit}
                <circle className="selector-tick" cx={tx.toFixed(2)} cy={ty.toFixed(2)} r={DOT_SIZE} />
                {mark.kind === 'icon' ? (
                  <svg x={(x - ICON_SIZE / 2).toFixed(2)} y={(y - ICON_SIZE / 2).toFixed(2)} width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
                    <path className="selector-icon" d={mark.path} />
                  </svg>
                ) : (
                  <text className="selector-text" x={x.toFixed(2)} y={y.toFixed(2)} style={{ fontSize: L.textSize }}>
                    {mark.text}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <output className="knob-value selector-value" aria-hidden="true">
        {value}
      </output>
    </div>
  );
}
