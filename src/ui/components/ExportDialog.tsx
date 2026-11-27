/**
 * Export: the open sound as WAV (bit depth, channels, sample rate, varied takes), or the whole set at once. A sheet
 * centred over the desk, its one main action filled.
 */
import { useEffect, useRef, useState } from 'react';
import { soundExportPath, soundName } from '../../core';
import { exportJson, exportSet, exportWav, type ExportOptions } from '../controller';
import { dbText } from '../lib/projectOps';
import { useEditor } from '../store';
import { Icon } from './Icon';
import { Power, Segmented } from './Widgets';

export function ExportDialog() {
  const open = useEditor((s) => s.exportOpen);
  // A string, so the selector's result is stable between renders.
  const outputKey = useEditor((s) => JSON.stringify({ ...(s.patch.output ?? {}), ...(s.project.output ?? {}) }));
  const canVary = useEditor((s) => (s.patch.controls ?? []).some((c) => c.vary));
  const served = useEditor((s) => !!s.serve.info);
  const count = useEditor((s) => s.project.sounds.filter((x) => !x.skip).length);
  const target = useEditor((s) => (s.project.sounds[s.current] ? soundExportPath(s.project, s.project.sounds[s.current]) : ''));
  const name = useEditor((s) => (s.project.sounds[s.current] ? soundName(s.project.sounds[s.current]) : ''));
  const [opts, setOpts] = useState<ExportOptions>({ bitDepth: 16, channels: 1, sampleRate: 48000, takes: 1, toFolder: false });
  const [busy, setBusy] = useState(false);
  const first = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const o = JSON.parse(outputKey) as { bitDepth?: 16 | 24 | 32; channels?: 1 | 2; sampleRate?: number };
    setOpts((prev) => ({ ...prev, bitDepth: o.bitDepth ?? 16, channels: o.channels ?? 1, sampleRate: o.sampleRate ?? 48000, toFolder: served }));
    first.current?.querySelector<HTMLElement>('button')?.focus();
  }, [open, outputKey, served]);

  if (!open) return null;
  const close = () => useEditor.setState({ exportOpen: false });
  const set = <K extends keyof ExportOptions>(key: K, value: ExportOptions[K]) => setOpts((o) => ({ ...o, [key]: value }));
  const rates = [...new Set([22050, 44100, 48000, 96000, opts.sampleRate])].sort((a, b) => a - b);
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    await job();
    setBusy(false);
    close();
  };

  return (
    <div className="modal-layer">
      <div className="scrim" onClick={close} />
      <div className="modal sheet" role="dialog" aria-modal="true" aria-label="Export">
        <header className="sheet-head">
          <h2 className="sheet-title">Export</h2>
          <button type="button" className="btn btn-icon" onClick={close} aria-label="Close">
            <Icon name="close" size={15} />
          </button>
        </header>
        <h3 className="form-head">
          This sound <span>{name}</span>
        </h3>
        <div className="form" ref={first}>
          <div className="form-row">
            <span>Bit depth</span>
            <Segmented label="Bit depth" size="md" value={opts.bitDepth} onChange={(v) => set('bitDepth', v)} options={[{ value: 16, label: '16' }, { value: 24, label: '24' }, { value: 32, label: '32 float' }]} />
          </div>
          <div className="form-row">
            <span>Channels</span>
            <Segmented label="Channels" size="md" value={opts.channels} onChange={(v) => set('channels', v)} options={[{ value: 1, label: 'Mono' }, { value: 2, label: 'Stereo' }]} />
          </div>
          <div className="form-row">
            <span>Sample rate</span>
            <Segmented label="Sample rate" size="md" value={opts.sampleRate} onChange={(v) => set('sampleRate', v)} options={rates.map((r) => ({ value: r, label: `${r / 1000}k` }))} />
          </div>
          <div
            className="form-row"
            title={
              canVary
                ? 'Export more versions, each a little different'
                : 'Export more versions, each with a new random seed'
            }
          >
            <span>Takes</span>
            <Segmented label="Takes" size="md" value={opts.takes} onChange={(v) => set('takes', v)} options={[1, 3, 5, 8].map((n) => ({ value: n, label: n === 1 ? 'Just this' : `${n}` }))} />
          </div>
          {served && (
            <div className="form-row">
              <span>Where</span>
              <Power label={`Write to ${target}`} on={opts.toFolder} onChange={(on) => set('toFolder', on)} />
            </div>
          )}
          <div className="form-actions">
            <button type="button" className="btn" onClick={exportJson}>
              <Icon name="save" size={14} /> <span>.sfx.json</span>
            </button>
            <span className="spacer" />
            <button type="button" className="btn btn-primary btn-wide" disabled={busy} onClick={() => void run(() => exportWav(opts))}>
              <Icon name="export" size={14} /> <span>{busy ? 'Rendering…' : opts.takes > 1 ? `Export ${opts.takes} WAVs` : 'Export WAV'}</span>
            </button>
          </div>
        </div>
        <div className="form form-set">
          <h3 className="form-head">
            The whole set{' '}
            <span>
              {count} sound{count === 1 ? '' : 's'}
            </span>
          </h3>
          <span className="spacer" />
          <button
            type="button"
            className="btn btn-soft"
            disabled={busy}
            title={served ? 'Write every sound to the export folder' : 'Download every sound in one zip'}
            onClick={() => void run(exportSet)}
          >
            <Icon name="export" size={14} /> <span>Export the set</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** What an export of the set wrote: one row per sound, with its measurements and anything worth knowing. */
export function BuildReport() {
  const rows = useEditor((s) => s.buildRows);
  if (!rows) return null;
  const close = () => useEditor.setState({ buildRows: null });
  const failed = rows.filter((r) => (r as { error?: string }).error).length;
  return (
    <div className="modal-layer">
      <div className="scrim" onClick={close} />
      <div className="modal modal-wide sheet" role="dialog" aria-modal="true" aria-label="Export report">
        <header className="sheet-head">
          <h2 className="sheet-title">
            {rows.length - failed} exported{failed ? <span className="report-failed"> · {failed} failed</span> : ''}
          </h2>
          <button type="button" className="btn btn-icon" onClick={close} aria-label="Close">
            <Icon name="close" size={15} />
          </button>
        </header>
        <div className="report">
          <div className="report-row report-head">
            <span>Sound</span>
            <span>To</span>
            <span>Length</span>
            <span>Peak</span>
            <span>LUFS</span>
          </div>
          {rows.map((r) => {
            const error = (r as { error?: string }).error;
            return (
              <div key={r.name} className={`report-row${error ? ' is-error' : ''}`}>
                <b>{r.name}</b>
                <span className="report-to mono">{r.export}</span>
                <span className="num">{error ? '–' : `${r.duration.toFixed(2)} s`}</span>
                <span className={`num${r.peakDb > -0.05 && !error ? ' is-hot' : ''}`}>{error ? '–' : dbText(r.peakDb)}</span>
                <span className="num">{error ? '–' : dbText(r.lufs)}</span>
                {(error || r.warnings.length > 0) && <p>{error ?? r.warnings.join(' · ')}</p>}
              </div>
            );
          })}
        </div>
        <footer className="sheet-foot">
          <button type="button" className="btn btn-primary btn-wide" onClick={close}>
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
