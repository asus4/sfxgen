import { useEffect, useState } from 'react';
import { importFile, onGlobalKey, onPaste, start } from './controller';
import { EasyStrip, Surface } from './components/ControlsPanel';
import { Display } from './components/Display';
import { BuildReport, ExportDialog } from './components/ExportDialog';
import { Gallery } from './components/Gallery';
import { Pads } from './components/Pads';
import { TopStrip } from './components/TopStrip';
import { useEditor } from './store';

function Toasts() {
  const toasts = useEditor((s) => s.toasts);
  const dismiss = useEditor((s) => s.dismissToast);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} type="button" className={`toast toast-${t.tone}`} onClick={() => dismiss(t.id)}>
          {t.text}
        </button>
      ))}
    </div>
  );
}

export function App() {
  const [dropping, setDropping] = useState(false);
  const fullOpen = useEditor((s) => s.fullOpen);

  useEffect(() => {
    void start();
    const onKeyUp = (e: KeyboardEvent) => {
      // Space is "play" everywhere; stop a focused button from also being pressed by it.
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement) e.preventDefault();
    };
    window.addEventListener('keydown', onGlobalKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onGlobalKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('paste', onPaste);
    };
  }, []);

  return (
    <div
      className={`app${dropping ? ' is-dropping' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDropping(false);
        const files = [...e.dataTransfer.files].filter((f) => f.name.endsWith('.json'));
        if (files.length === 0) useEditor.getState().toast('Drop .sfx.json files, or a .sfxproj.json bundle', 'error');
        // One after another, so each new pad gets its own unique name.
        void (async () => {
          for (const f of files) await importFile(f);
        })();
      }}
    >
      {/* The light on every knob's cap, drawn over the cap's own colour: a catch-light high up, shade low down. */}
      <svg className="paint" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id="knob-sheen" cx="0.42" cy="0.28" r="0.8">
            <stop offset="0" className="sheen-hi" />
            <stop offset="0.55" className="sheen-mid" />
            <stop offset="1" className="sheen-lo" />
          </radialGradient>
        </defs>
      </svg>
      {/* Two materials: the desk (the menu and the sounds) and the instrument on it (the display and the controls). */}
      <div className="device">
        <TopStrip />
        <Pads />
        <main className={`instrument${fullOpen ? '' : ' is-full-closed'}`}>
          <Display />
          <EasyStrip />
          <Surface />
        </main>
      </div>
      <Gallery />
      <ExportDialog />
      <BuildReport />
      <Toasts />
      {dropping && <div className="drop-hint">Drop to add to the set</div>}
    </div>
  );
}
