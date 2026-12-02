/**
 * The two control zones. Easy control, titled Control: the few knobs the agent chose for a person to try, in one row,
 * each in its own colour (the display shows that colour where the control acts, and full control outlines what it
 * drives), and under the title the two chance keys: the dice (a new seed) and surprise me.
 * Full control: every parameter of the open sound; its tabs turn it into the mixer, the settings or the notes. It has
 * no title: a chevron before the tabs folds it away and opens it again. It starts closed.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { Control } from '../../core';
import { audition, rollTake, surpriseMe } from '../controller';
import { controlColor } from '../lib/inks';
import { controlDefault, removeControl, setControlValue } from '../lib/patchOps';
import { useEditor, versionIn, type Surface as SurfaceMode } from '../store';
import { Everything } from './Everything';
import { Die, Icon } from './Icon';
import { Knob } from './Knob';
import { Mixer } from './Mixer';
import { ProjectSettings } from './ProjectSettings';
import { Notes } from './Display';
import { RotarySelector } from './Selector';
import { Flash, Power, Segmented } from './Widgets';

function ControlCard({ control, index, size }: { control: Control; index: number; size: number }) {
  const edit = useEditor((s) => s.edit);
  const seal = useEditor((s) => s.seal);
  const saved = useEditor((s) => versionIn(s.saved, s.project.sounds[s.current])?.patch?.controls?.find((c) => c.id === control.id));
  const focus = useEditor((s) => (s.focus?.control === control.id ? s.focus.nonce : 0));
  const active = useEditor((s) => s.activeControl === control.id);
  const card = useRef<HTMLDivElement>(null);
  const color = controlColor(index);
  const hintId = `hint-${control.id}`;

  useEffect(() => {
    if (!focus || !card.current) return;
    card.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    card.current.querySelector<HTMLElement>('[role="slider"],button')?.focus({ preventScroll: true });
  }, [focus]);

  const set = (value: number) => edit((p) => setControlValue(p, control.id, value), `control:${control.id}`);
  const commit = () => {
    seal();
    audition();
  };
  // The display follows the control under the pointer or the keyboard.
  const follow = (on: boolean) => {
    const now = useEditor.getState().activeControl;
    if (on && now !== control.id) useEditor.setState({ activeControl: control.id });
    else if (!on && now === control.id) useEditor.setState({ activeControl: null });
  };

  const options = control.options ?? [];
  const isToggle = control.widget === 'toggle' && options.length === 2;
  const isSelect = !isToggle && options.length > 0;
  const min = control.min ?? 0;
  const max = control.max ?? 1;
  const log = control.scale === 'exp' && min > 0 && max > 0;

  return (
    <div
      ref={card}
      className={`control${isSelect ? ' control-select' : ''}${active ? ' is-active' : ''}`}
      title={control.hint}
      style={{ '--c': color } as React.CSSProperties}
      onPointerEnter={() => follow(true)}
      onPointerLeave={() => follow(false)}
      onFocus={() => follow(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && follow(false)}
    >
      <Flash id={`c:${control.id}`} />
      <div className="control-label silk">
        <span>{control.label}</span>
      </div>
      {isToggle ? (
        <Power
          label={options[Math.round(control.value)]?.label ?? ''}
          on={Math.round(control.value) === 1}
          onChange={(on) => {
            set(on ? 1 : 0);
            commit();
          }}
        />
      ) : isSelect && options.length > 4 ? (
        <RotarySelector
          label={control.label}
          options={options.map((o) => o.label)}
          value={options[Math.round(control.value)]?.label ?? ''}
          ink={color}
          describedBy={control.hint ? hintId : undefined}
          onChange={(label) => set(Math.max(0, options.findIndex((o) => o.label === label)))}
          onCommit={commit}
        />
      ) : isSelect ? (
        <Segmented
          label={control.label}
          size="lg"
          value={Math.round(control.value)}
          options={options.map((o, i) => ({ value: i, label: o.label }))}
          onChange={(i) => {
            set(i);
            commit();
          }}
        />
      ) : (
        <Knob
          label={control.label}
          value={control.value}
          range={{ min, max, scale: log ? 'log' : 'linear', step: control.step }}
          unit={control.unit}
          defaultValue={controlDefault(control, saved)}
          size={size}
          ink={color}
          ticks={11}
          describedBy={control.hint ? hintId : undefined}
          onChange={set}
          onCommit={commit}
        />
      )}
      {control.hint && (
        <p id={hintId} className="sr-only">
          {control.hint}
        </p>
      )}
      <button type="button" className="control-remove" aria-label={`Remove the ${control.label} control`} title="Remove this control" onClick={() => edit((p) => removeControl(p, control.id))}>
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}

const KNOB = 60;

/** The dice (a new seed) and surprise me (every easy control somewhere new, and a new seed): two keys under the title. */
function ChanceKeys({ controls }: { controls: Control[] }) {
  const seed = useEditor((s) => s.patch.seed ?? 1);
  return (
    <div className="chance" role="group" aria-label="Let chance decide">
      <button type="button" className="key key-chance" onClick={rollTake} aria-label="Roll a new seed" title="Roll the dice: try a new random variation">
        <Die seed={seed} size={22} />
      </button>
      <button
        type="button"
        className="key key-chance"
        onClick={surpriseMe}
        aria-label="Surprise me"
        title={controls.length ? 'Surprise me: turn every knob somewhere new' : 'Surprise me: try a new random variation'}
      >
        <Icon name="spark" size={19} />
      </button>
    </div>
  );
}

/** Easy control. The row scrolls sideways when there are many controls. */
export function EasyStrip() {
  const controls = useEditor((s) => s.patch.controls);
  const groups = useMemo(() => {
    const out: { name: string; items: { control: Control; index: number }[] }[] = [];
    (controls ?? []).forEach((control, index) => {
      const name = control.group ?? '';
      let g = out.find((x) => x.name === name);
      if (!g) out.push((g = { name, items: [] }));
      g.items.push({ control, index });
    });
    return out;
  }, [controls]);
  return (
    <section className="zone zone-easy" aria-label="Control">
      <div className="easy-side">
        <h2 className="module-title" title="Drag a knob up or down. Double-click to reset it">
          Control
        </h2>
        <ChanceKeys controls={controls ?? []} />
      </div>
      <div className="easy-row">
        <div className="easy-knobs">
          {groups.length === 0 && <p className="empty">No controls yet: pin a parameter below.</p>}
          {groups.map((g) => (
            <div key={g.name} className={`easy-group${g.name ? ' is-named' : ''}`} role={g.name ? 'group' : undefined} aria-label={g.name || undefined}>
              {g.name && <span className="legend">{g.name}</span>}
              <div className="easy-group-row">
                {g.items.map(({ control, index }) => (
                  <ControlCard key={control.id} control={control} index={index} size={KNOB} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The tabs; `what` names what a tab shows, for the chevron's tooltip. */
const TABS: { id: SurfaceMode; label: string; title: string; what: string }[] = [
  { id: 'sound', label: 'Sound', title: 'Every setting of this sound (E)', what: 'every setting of this sound' },
  { id: 'mixer', label: 'Mix', title: 'Balance the levels of all sounds (M)', what: 'the mix' },
  { id: 'project', label: 'Settings', title: 'Settings for the whole project', what: 'the project settings' },
  { id: 'notes', label: 'Notes', title: 'Notes and history', what: 'the notes' },
];

/** Full control. Closed, only its head shows: the chevron and the tabs. */
export function Surface() {
  const surface = useEditor((s) => s.surface);
  const open = useEditor((s) => s.fullOpen);
  const fresh = useEditor((s) => ((!s.fullOpen || s.surface !== 'notes') && s.activity[0]?.origin === 'agent' ? s.activity[0].id : 0));
  const toggle = () => useEditor.getState().setSettings({ fullOpen: !open });
  const what = TABS.find((t) => t.id === surface)?.what ?? TABS[0].what;
  return (
    <section className={`zone zone-surface surface-${surface}${open ? '' : ' is-closed'}`} aria-label="Full control">
      <header className="zone-head">
        <h2 className="module-title">
          <button
            type="button"
            className="zone-toggle"
            aria-label="Full control"
            aria-expanded={open}
            aria-controls={open ? 'full-control' : undefined}
            title={open ? `Hide ${what}` : `Show ${what}`}
            onClick={toggle}
          >
            <Icon name="down" size={20} />
          </button>
        </h2>
        <div className="seg zone-tabs" role="tablist" aria-label="What full control shows">
          {TABS.map((t) => {
            const on = open && surface === t.id;
            return (
              <button key={t.id} type="button" role="tab" aria-selected={on} aria-controls={open ? 'full-control' : undefined} className={on ? 'is-on' : ''} title={t.title} onClick={() => useEditor.getState().showSurface(t.id)}>
                <span>{t.label}</span>
                {t.id === 'notes' && fresh > 0 && <i key={fresh} className="led led-agent" />}
              </button>
            );
          })}
        </div>
      </header>
      {open && (
        <div className="zone-body" id="full-control">
          {surface === 'sound' && <Everything />}
          {surface === 'mixer' && <Mixer />}
          {surface === 'project' && <ProjectSettings />}
          {surface === 'notes' && <Notes />}
        </div>
      )}
    </section>
  );
}
