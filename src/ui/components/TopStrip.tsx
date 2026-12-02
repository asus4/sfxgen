/**
 * The menu across the top: the wordmark with the file actions beside it, the agent's status at the end. The project is
 * named over the sounds, and Export is their key too (Pads.tsx).
 */
import { useRef } from 'react';
import { copyShareLink, exportJson, importFile } from '../controller';
import { useEditor } from '../store';
import { GitHubMark, Icon } from './Icon';
import { AgentStatus } from './WebMcpStatus';

const REPO = 'https://github.com/asus4/sfxgen';

export function TopStrip() {
  const file = useRef<HTMLInputElement>(null);
  const canUndo = useEditor((s) => s.history.past.length > 0);
  const canRedo = useEditor((s) => s.history.future.length > 0);
  const theme = useEditor((s) => s.theme);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const setSettings = useEditor((s) => s.setSettings);
  return (
    <header className="strip">
      {/* The wordmark, then the file actions beside it. */}
      <div className="strip-start">
        <a className="logo" href="./" aria-label="sfxgen">
          sfx<b>gen</b>
        </a>
      </div>
      <nav className="strip-keys" aria-label="File">
        <button type="button" className="btn" onClick={() => useEditor.setState({ gallery: { open: true, mode: 'replace' } })} aria-keyshortcuts="G" title="Browse sounds (G)">
          <Icon name="grid" size={15} /> <span>Gallery</span>
        </button>
        <button type="button" className="btn" onClick={() => file.current?.click()} title="Open a sound or project file. You can also drop or paste one">
          <Icon name="open" size={15} /> <span>Open</span>
        </button>
        <button type="button" className="btn" onClick={exportJson} title="Download this sound as a file">
          <Icon name="save" size={15} /> <span>Save</span>
        </button>
        <button type="button" className="btn" onClick={() => void copyShareLink()} title="Copy a link to this sound">
          <Icon name="link" size={15} /> <span>Share</span>
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importFile(f);
            e.target.value = '';
          }}
        />
      </nav>
      <div className="strip-end">
        <button type="button" className="btn btn-icon" onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo (⌘Z)">
          <Icon name="undo" size={15} />
        </button>
        <button type="button" className="btn btn-icon" onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo (⇧⌘Z)">
          <Icon name="redo" size={15} />
        </button>
        <AgentStatus />
        <button type="button" className="btn btn-icon" onClick={() => setSettings({ theme: theme === 'dark' ? 'light' : 'dark' })} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
        </button>
        <a className="btn btn-icon" href={REPO} target="_blank" rel="noopener" aria-label="sfxgen on GitHub" title="Open the GitHub repository">
          <GitHubMark size={16} />
        </a>
      </div>
    </header>
  );
}
