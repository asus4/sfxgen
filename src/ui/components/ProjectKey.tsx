/**
 * The project: its name heads the list of sounds, with how many there are, and behind it the list of projects kept in
 * this browser (or, under `sfxgen serve`, the served folder's state).
 */
import { useEffect, useState } from 'react';
import { createProject, deleteProject, exportBundle, saveProjectFile, switchProject } from '../controller';
import { useEditor } from '../store';
import { Icon } from './Icon';

/** The project's name, and behind it the list of projects in this browser (or the served folder's state). */
export function ProjectKey() {
  const name = useEditor((s) => s.project.name);
  const count = useEditor((s) => s.project.sounds.length);
  const serve = useEditor((s) => s.serve);
  const library = useEditor((s) => s.library);
  const open = useEditor((s) => s.projectsOpen);
  const [confirm, setConfirm] = useState<string | null>(null);
  // However the list closes (a click outside, Escape), a delete waiting for its confirmation is dropped.
  useEffect(() => {
    if (!open) setConfirm(null);
  }, [open]);
  const close = () => {
    setConfirm(null);
    useEditor.setState({ projectsOpen: false });
  };
  const state = serve.info ? (serve.save === 'saving' ? 'saving…' : serve.save === 'error' ? 'not saved' : serve.projectSaved ? 'saved to disk' : 'no project file yet') : 'saved in this browser';
  return (
    <div className="project-key">
      <button
        type="button"
        className={`btn project-btn save-${serve.info ? serve.save : 'local'}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`${count} sound${count === 1 ? '' : 's'} · ${state}`}
        onClick={() => useEditor.setState({ projectsOpen: !open })}
      >
        <span className="project-name">{name || 'Untitled set'}</span>
        <span className="project-count">{count}</span>
        {serve.info && serve.save === 'error' && <small>not saved</small>}
        <Icon name="down" size={13} />
      </button>
      {open && (
        <>
          <div className="scrim scrim-clear" onClick={close} />
          <div className="popover" role="dialog" aria-label="Projects">
            {serve.info ? (
              <>
                <p className="pop-title">Served folder</p>
                <p className="pop-text pop-path mono" title="Changes here and on disk stay in sync">
                  {serve.info.root ?? ''}
                  {serve.projectSaved && (
                    <>
                      <br />
                      {serve.projectPath ?? 'sfxgen.project.json'}
                    </>
                  )}
                </p>
                {!serve.projectSaved && (
                  <div className="pop-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      title="Keep levels, groups and settings for this folder"
                      onClick={() => {
                        void saveProjectFile();
                        close();
                      }}
                    >
                      <Icon name="save" size={14} /> <span>Save project file</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="pop-title">Projects in this browser</p>
                <ul className="project-list">
                  {library.items.map((item) => {
                    const current = item.id === library.current;
                    return (
                      <li key={item.id} className={`${current ? 'is-current' : ''}${confirm === item.id ? ' is-confirming' : ''}`}>
                        <button
                          type="button"
                          className="project-item"
                          aria-current={current ? 'true' : undefined}
                          onClick={() => {
                            switchProject(item.id);
                            close();
                          }}
                        >
                          <span className="project-check" aria-hidden="true">
                            {current && <Icon name="check" size={13} />}
                          </span>
                          <span className="project-item-name">{item.name || 'Untitled set'}</span>
                        </button>
                        {confirm === item.id ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-danger project-delete"
                            onClick={() => {
                              deleteProject(item.id);
                              setConfirm(null);
                            }}
                          >
                            Delete for good
                          </button>
                        ) : (
                          <button type="button" className="tool project-trash" aria-label={`Delete project ${item.name}`} title="Delete this project" onClick={() => setConfirm(item.id)}>
                            <Icon name="trash" size={13} />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <div className="pop-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    title="Start an empty project"
                    onClick={() => {
                      createProject();
                      close();
                    }}
                  >
                    <Icon name="plus" size={13} /> <span>New project</span>
                  </button>
                  <button type="button" className="btn btn-sm" onClick={exportBundle} title="Download the whole project as one file">
                    <Icon name="save" size={13} /> <span>Bundle</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
