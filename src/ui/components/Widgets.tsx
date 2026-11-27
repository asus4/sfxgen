/**
 * Small shared widgets. One component per job, so the same job looks the same everywhere: the play key (every play
 * and stop), the power key (every on and off), segmented choices, the highlighter flash.
 */
import type { ReactNode } from 'react';
import { useEditor } from '../store';
import { Icon } from './Icon';

const PLAY_ICON = { sm: 9, md: 11, lg: 15 } as const;

/** The disc of the play key alone, for a surface that is itself the button (a gallery card). */
export function PlayDisc({ playing = false, size = 'md' }: { playing?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`play-disc play-${size}${playing ? ' is-playing' : ''}`} aria-hidden="true">
      <Icon name={playing ? 'stop' : 'play'} size={PLAY_ICON[size]} fill />
    </span>
  );
}

/**
 * The play key: a round disc that plays and, while playing, stops. Every play in the editor is this key, in three
 * sizes; a label, when there is one, sits beside the disc.
 */
export function PlayKey(props: {
  playing: boolean;
  onClick: () => void;
  size?: 'sm' | 'md' | 'lg';
  /** Words beside the disc ("Play the set"); without them the key is named by `name`. */
  label?: ReactNode;
  /** What the key plays, for its accessible name when it has no label: "Play Laser zap". */
  name?: string;
  title?: string;
  shortcut?: string;
  disabled?: boolean;
}) {
  const { playing, size = 'md', label } = props;
  const verb = playing ? 'Stop' : 'Play';
  return (
    <button
      type="button"
      className={`play play-key-${size}${playing ? ' is-playing' : ''}${label ? ' has-label' : ''}`}
      aria-label={label ? undefined : props.name ? `${verb} ${props.name}` : verb}
      aria-keyshortcuts={props.shortcut}
      title={props.title}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      <PlayDisc playing={playing} size={size} />
      {label && <span className="play-label">{label}</span>}
    </button>
  );
}

/**
 * The power key (⏻): every on and off in the editor. Off, it is quiet; on, it lights in the colour of where it sits
 * (`--c`: a layer's, a control's), else in ink.
 */
export function Power(props: { label: string; on: boolean; onChange: (on: boolean) => void; hideLabel?: boolean; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.on}
      aria-label={props.hideLabel ? props.label : undefined}
      title={props.title}
      className={`power${props.on ? ' is-on' : ''}${props.hideLabel ? '' : ' has-label'}`}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.on)}
    >
      <span className="power-key" aria-hidden="true">
        <Icon name="power" size={11} />
      </span>
      {!props.hideLabel && <span className="power-label">{props.label}</span>}
    </button>
  );
}

export function Segmented<T extends string | number>(props: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (value: T) => void;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
}) {
  return (
    <div className={`seg seg-${props.size ?? 'md'}`} role="radiogroup" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === props.value}
          className={o.value === props.value ? 'is-on' : ''}
          title={o.title}
          disabled={props.disabled}
          onClick={() => props.onChange(o.value)}
        >
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** A highlighter swipe that replays whenever the store flashes this key. */
export function Flash({ id }: { id: string }) {
  const nonce = useEditor((s) => s.flash[id]);
  if (!nonce) return null;
  return <span key={nonce} className="flash" aria-hidden="true" />;
}
