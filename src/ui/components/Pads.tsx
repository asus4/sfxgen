/**
 * The sounds: one card per sound in the project, stacked down the side of the desk. A press opens the sound and plays
 * it; number keys do the same. The LED at the end of a card shows the first state that applies: playing (moving
 * bars, green), touched by an agent since you last opened it (a spark, pink), approved (a quiet check, unlit), flagged
 * as needing work (a red flag), changed by you and not yet decided (a half-lit amber lamp), not reviewed (a red lamp).
 * Each mark has its own shape as well as its colour, and every lit one glows. A sound with takes opens them like a
 * folder under its card. Under the open sound's card, two buttons approve it or flag it, then open the next one.
 */
import { useEffect, useMemo, useRef } from 'react';
import { giveVerdict, openNextUnreviewed, pickTake, pressPad, toggleTakes } from '../controller';
import { groupInk, patchOf, soundKey } from '../lib/projectOps';
import { reviewCounts, statusOf, takeInUse } from '../lib/review';
import { useEditor, versionIn, type Take } from '../store';
import { Icon } from './Icon';
import { ProjectKey } from './ProjectKey';

function MiniWave({ peaks }: { peaks?: Float32Array }) {
  const d = useMemo(() => {
    if (!peaks) return '';
    const bins = peaks.length / 2;
    let top = '';
    let bottom = '';
    for (let i = 0; i < bins; i++) {
      const x = ((i + 0.5) / bins) * 100;
      top += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${(12 - Math.min(1, Math.max(0, peaks[i * 2 + 1])) * 11 - 0.4).toFixed(1)}`;
      bottom = `L${x.toFixed(1)} ${(12 - Math.max(-1, Math.min(0, peaks[i * 2])) * 11 + 0.4).toFixed(1)}${bottom}`;
    }
    return `${top}${bottom}Z`;
  }, [peaks]);
  return (
    <svg className="pad-wave" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
      <path d={d || 'M0 12H100'} />
    </svg>
  );
}

type PadState = 'playing' | 'agent' | 'idle' | 'needs-work' | 'edited' | 'unreviewed';

/** A small flag: a sound flagged as needing work, in its row and on the button that flags it. */
function Flag({ size = 12 }: { size?: number }) {
  return (
    <svg className="icon flag-glyph" width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M3 11V1.6M3 2h6.6L8.1 4.35 9.6 6.7H3" />
    </svg>
  );
}

/** The mark at the end of a row: one state, told by its shape as well as its colour. */
function StateMark({ state }: { state: PadState }) {
  if (state === 'needs-work') return <Flag />;
  return (
    <svg className="pad-mark" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      {state === 'playing' ? (
        <>
          <rect className="pad-bar" x="1" y="1.5" width="2.4" height="9" rx="1.2" />
          <rect className="pad-bar" x="4.8" y="1.5" width="2.4" height="9" rx="1.2" />
          <rect className="pad-bar" x="8.6" y="1.5" width="2.4" height="9" rx="1.2" />
        </>
      ) : state === 'agent' ? (
        <path d="M6 .9 7.35 4.65 11.1 6 7.35 7.35 6 11.1 4.65 7.35.9 6 4.65 4.65z" />
      ) : state === 'idle' ? (
        <path className="pad-check" d="M2.6 6.2 4.9 8.5 9.4 3.6" />
      ) : state === 'edited' ? (
        <>
          <circle className="pad-lamp" cx="6" cy="6" r="4" />
          <path className="pad-lamp-half" d="M6 2a4 4 0 0 0 0 8z" />
        </>
      ) : (
        <circle className="pad-lamp" cx="6" cy="6" r="4" />
      )}
    </svg>
  );
}

const REVIEW_SAYS = { unreviewed: 'not reviewed', 'needs-work': 'needs work', approved: 'approved' } as const;

function Pad({ index }: { index: number }) {
  const sound = useEditor((s) => s.project.sounds[index]);
  const selected = useEditor((s) => s.current === index);
  const key = sound ? soundKey(sound) : '';
  const playing = useEditor((s) => s.playingKey === key);
  const touched = useEditor((s) => key in s.padTouched);
  const peaks = useEditor((s) => s.measured[key]?.peaks);
  const ink = useEditor((s) => groupInk(s.project, sound?.group));
  const review = useEditor((s) => statusOf(s, s.project.sounds[index]));
  const takes = useEditor((s) => (sound?.file ? s.takes[sound.file] : undefined));
  // Edited: a person changed it since an agent last wrote it (or since it was opened).
  const edited = useEditor((s) => {
    const before = versionIn(s.baseline, sound);
    return !!sound && !!before && (before.patch !== sound.patch || (before.gain ?? 0) !== (sound.gain ?? 0));
  });
  const item = useRef<HTMLDivElement>(null);
  // The open sound (and its review buttons) stays in view as Approve and Needs work move down the list.
  useEffect(() => {
    if (selected) item.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);
  if (!sound) return null;
  const name = patchOf(sound).name || key;
  // The mark shows one state; the words name every state, for the tooltip and screen readers.
  const state: PadState = playing ? 'playing' : touched ? 'agent' : review === 'approved' ? 'idle' : review === 'needs-work' ? 'needs-work' : edited ? 'edited' : 'unreviewed';
  const says = [playing && 'playing', touched && 'changed by an agent', edited && 'changed by you', REVIEW_SAYS[review]].filter(Boolean).join(', ');
  return (
    <div className={`pad-item${selected ? ' is-open' : ''}`} ref={item}>
      <button
        type="button"
        className={`pad${selected ? ' is-selected' : ''}${sound.skip ? ' is-skipped' : ''}${ink ? ' has-group' : ''}`}
        data-state={state}
        data-review={review}
        aria-pressed={selected}
        aria-label={`Pad ${index + 1}: ${name}, ${says}`}
        aria-keyshortcuts={index < 10 ? String((index + 1) % 10) : undefined}
        title={`${name} · ${says}`}
        style={{ '--c': ink } as React.CSSProperties}
        onClick={() => pressPad(index)}
      >
        <span className="pad-num">{index + 1}</span>
        <span className="pad-name">{name}</span>
        <span className="pad-state">
          <StateMark state={state} />
        </span>
        <MiniWave peaks={peaks} />
      </button>
      {takes && takes.length > 0 && <Takes index={index} name={name} soundKey={key} takes={takes} />}
      {selected && <ReviewKeys />}
    </div>
  );
}

/** A sound's takes, like a folder under its row: the one in use is marked, and a click uses another. */
function Takes({ index, name, soundKey: key, takes }: { index: number; name: string; soundKey: string; takes: Take[] }) {
  const open = useEditor((s) => !!s.takesOpen[key]);
  const inUse = useEditor((s) => {
    const t = takeInUse(s, s.project.sounds[index]);
    return t ? `${t.changed ? '*' : ''}${t.take.path}` : '';
  });
  const changed = inUse.startsWith('*');
  const inUsePath = changed ? inUse.slice(1) : inUse;
  const label = takes.find((t) => t.path === inUsePath)?.label;
  return (
    <>
      <button type="button" className="pad-takes-toggle" aria-expanded={open} title={open ? 'Hide the takes' : 'Show other takes of this sound'} onClick={() => toggleTakes(index)}>
        <Icon name="down" size={10} />
        <span>
          {takes.length} take{takes.length === 1 ? '' : 's'}
          {label ? ` · ${label}${changed ? ', changed' : ''}` : ''}
        </span>
      </button>
      {open && (
        <div className="pad-takes" role="group" aria-label={`Takes of ${name}`}>
          {takes.map((t) => {
            const on = t.path === inUsePath;
            return (
              <button
                key={t.path}
                type="button"
                className="take"
                aria-pressed={on}
                title={on ? `In use${changed ? ', with your changes' : ''}` : 'Use this take ([ and ] step through them)'}
                onClick={() => void pickTake(index, t.path)}
              >
                <i className="take-radio" aria-hidden="true" />
                <span className="take-name">{t.label}</span>
                {on && changed && <i className="led led-edited" aria-label="changed by you" />}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

/**
 * Approve the open sound or flag it as needing work; either one opens the next sound to review. Before a verdict,
 * Approve is the filled one (the usual next step); after one, the verdict given stays pressed.
 */
function ReviewKeys() {
  const status = useEditor((s) => statusOf(s, s.project.sounds[s.current]));
  return (
    <div className={`review-keys is-${status}`} role="group" aria-label="Review the open sound">
      <button
        type="button"
        className={`btn btn-sm verdict verdict-approve${status === 'unreviewed' ? ' btn-primary' : ''}`}
        aria-pressed={status === 'approved'}
        aria-keyshortcuts="A"
        title={status === 'approved' ? 'Approved. Click to undo' : 'Approve and open the next sound (A)'}
        onClick={() => giveVerdict('approved')}
      >
        <Icon name="check" size={13} />
        <span>{status === 'approved' ? 'Approved' : 'Approve'}</span>
      </button>
      <button
        type="button"
        className="btn btn-sm verdict verdict-flag"
        aria-pressed={status === 'needs-work'}
        aria-keyshortcuts="N"
        title={status === 'needs-work' ? 'Flagged. Click to undo' : 'Flag it, then tell your agent what to change (N)'}
        onClick={() => giveVerdict('needs-work')}
      >
        <Flag size={13} />
        <span>Needs work</span>
      </button>
    </div>
  );
}

/** How many sounds wait for a verdict; a click opens the next one. */
function ReviewCount() {
  const left = useEditor((s) => reviewCounts(s).unreviewed);
  if (left === 0)
    return (
      <span className="sounds-reviewed">
        <Icon name="check" size={12} />
        all reviewed
      </span>
    );
  return (
    <button type="button" className="btn btn-sm sounds-review" title="Play the next sound to review" onClick={openNextUnreviewed}>
      <i className="led" aria-hidden="true" />
      {left} to review
    </button>
  );
}

/**
 * The row after the last sound. Most people add a sound by picking one, so it opens the gallery (which also offers a
 * blank sound or a file).
 */
function AddSlot() {
  return (
    <button
      type="button"
      className="pad-add"
      aria-label="Add a sound"
      title="Add a sound"
      onClick={() => useEditor.setState({ gallery: { open: true, mode: 'add' } })}
    >
      <Icon name="plus" size={22} />
    </button>
  );
}

/** The sidebar: the project's sounds as a list (a row of them on a narrow screen). */
export function Pads() {
  const count = useEditor((s) => s.project.sounds.length);
  return (
    <aside className="zone zone-pads" aria-label="Sounds">
      {/* The project heads its sounds: its name (a menu of the projects) and how many sounds it holds. */}
      <header className="sounds-head">
        <h2 className="sr-only">Sounds</h2>
        <ProjectKey />
        <ReviewCount />
      </header>
      <div className="pads-body">
        <div className="pad-list" role="group" aria-label="Pads">
          {Array.from({ length: count }, (_, i) => (
            <Pad key={i} index={i} />
          ))}
        </div>
        <div className="pad-add-row">
          <AddSlot />
        </div>
      </div>
      <footer className="pads-foot">
        <button type="button" className="export-set" title="Export audio" onClick={() => useEditor.setState({ exportOpen: true })}>
          <Icon name="export" size={20} />
          <span>Export</span>
        </button>
      </footer>
    </aside>
  );
}
