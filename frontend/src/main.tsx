import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity,
  ArrowRight,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  CircleHelp,
  CloudUpload,
  CodeXml,
  FileText,
  HardDrive,
  LayoutGrid,
  ListChecks,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Workflow as FlowIcon,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  pageIds,
  readWorkspaceState,
  steps,
  views,
  type WorkspaceState,
} from '@stateflow/statesync-sdk';
import {
  Analytics,
  Editor,
  ScratchCalculator,
  Workflow,
  stepLabels,
} from './panels';
import { capturePaused, restoreHandoff, update, useSession } from './session';
import { captureFocus, useWorkspaceContext } from './workspace-context';
import { CloudControls } from './cloud-controls';
import './style.css';

const saveLabels = {
  opening: 'Opening workspace',
  blocked: 'Close older StateFlow tabs to continue',
  restoring: 'Restoring workspace…',
  ready: 'Ready to save',
  recovered: 'Workspace recovered',
  saving: 'Saving locally…',
  saved: 'Saved on this device',
  conflict: 'Another tab saved a newer version',
  error: 'Local storage unavailable',
};

const nav = [
  { view: views[0], icon: LayoutGrid },
  { view: views[1], icon: FileText },
  { view: views[2], icon: ListChecks },
  { view: views[3], icon: ChartNoAxesColumn },
];

function Inspector({ onHandoff }: { onHandoff: () => void }) {
  const {
    state,
    status,
    revision,
    deviceId,
    workspaceId,
    savedAt,
    recovery,
    cloud,
    activity,
  } = useSession();
  const [showJson, setShowJson] = useState(false);
  const activePage = pageIds[state.view];
  const activeTab =
    state.view === 'Report'
      ? state.step
      : state.view === 'Analytics'
        ? state.chart.toLowerCase()
        : activePage;
  return (
    <section className="panel" data-workspace-region="state-inspector">
      <div className="panel-heading">
        <span className="feature-icon lavender">
          <CodeXml size={19} />
        </span>
        <div>
          <h2>State Inspector</h2>
          <p>Saved state and recent activity</p>
        </div>
        <button
          className="icon-button push"
          aria-label="Hide State Inspector"
          onClick={() => update({ inspector: false })}
        >
          <PanelRightClose size={17} />
        </button>
      </div>
      <div className="panel-body">
        <div className="storage">
          <HardDrive size={17} />
          <div>
            <strong>Local storage</strong>
            <p>{saveLabels[status]}</p>
          </div>
          <span
            className={
              'dot push ' +
              (status === 'conflict' || status === 'error' ? 'red' : '')
            }
          />
        </div>
        <dl className="state-list">
          <div>
            <dt>Active view</dt>
            <dd>{state.view}</dd>
          </div>
          <div>
            <dt>Report stage</dt>
            <dd>{stepLabels[steps.indexOf(state.step)]}</dd>
          </div>
          <div>
            <dt>Chart</dt>
            <dd>{state.chart}</dd>
          </div>
          <div>
            <dt>Filters</dt>
            <dd>
              {state.group} · {state.range}
            </dd>
          </div>
          <div>
            <dt>Draft selection</dt>
            <dd>
              {state.editor.start}–{state.editor.end}
            </dd>
          </div>
          <div>
            <dt>Local revision</dt>
            <dd>{revision}</dd>
          </div>
          <div>
            <dt>Cloud revision</dt>
            <dd>{cloud ? cloud.revision : 'Local only'}</dd>
          </div>
          <div>
            <dt>Unresolved conflicts</dt>
            <dd>{cloud?.conflicts?.length ?? 0}</dd>
          </div>
          {recovery.duration !== null && (
            <div>
              <dt>Recovery duration</dt>
              <dd>{recovery.duration.toFixed(1)} ms</dd>
            </div>
          )}
          {savedAt !== null && (
            <div>
              <dt>Last local save</dt>
              <dd>{new Date(savedAt).toLocaleTimeString()}</dd>
            </div>
          )}
        </dl>
        <button
          className="secondary w-full justify-center"
          aria-expanded={showJson}
          onClick={() => setShowJson(!showJson)}
        >
          <CodeXml size={16} />{' '}
          {showJson ? 'Hide snapshot JSON' : 'View snapshot JSON'}
        </button>
        {showJson && (
          <pre className="json">
            {JSON.stringify(
              {
                deviceId,
                workspaceId,
                revision,
                savedAt,
                activePage,
                activeTab,
                state,
                cloudRevision: cloud?.revision,
                conflicts: cloud?.conflicts,
              },
              null,
              2,
            )}
          </pre>
        )}
        <details className="recovery-events">
          <summary>Recovery events</summary>
          <ol aria-label="Recovery events">
            {recovery.events.map(({ at, message }) => (
              <li key={message}>
                <time dateTime={new Date(at).toISOString()}>
                  {new Date(at).toLocaleTimeString()}
                </time>{' '}
                {message}
              </li>
            ))}
          </ol>
        </details>
        <details className="recovery-events">
          <summary>Sync and conflict events</summary>
          {activity.length > 0 && (
            <p className="inspector-latest">
              Latest event {activity.at(-1)?.message}
            </p>
          )}
          {activity.length ? (
            <ol aria-label="Sync and conflict events" className="activity-list">
              {activity
                .slice()
                .reverse()
                .map(({ at, kind, message }, index) => (
                  <li key={at + '-' + index}>
                    <time dateTime={new Date(at).toISOString()}>
                      {new Date(at).toLocaleTimeString()}
                    </time>
                    <strong>
                      {kind.charAt(0).toUpperCase() + kind.slice(1)}
                    </strong>{' '}
                    {message}
                  </li>
                ))}
            </ol>
          ) : (
            <p>No workspace events recorded yet.</p>
          )}
        </details>
        <button className="quiet handoff-link" onClick={onHandoff}>
          <CloudUpload size={16} /> Continue on another device{' '}
          <ArrowRight size={14} />
        </button>
      </div>
    </section>
  );
}

function Handoff({ close }: { close: () => void }) {
  const { online, status } = useSession();
  const [code, setCode] = useState('');
  const [input, setInput] = useState('');
  const [message, setMessage] = useState('');
  const [reading, setReading] = useState(false);
  const [candidate, setCandidate] = useState<WorkspaceState>();
  const isBusy = reading || !online;

  async function exchange(create: boolean) {
    setReading(true);
    setMessage('');
    setCandidate(undefined);
    if (create) setCode('');
    try {
      const response = await fetch(
        '/api/handoff',
        create
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(useSession.getState().state),
            }
          : { headers: { Authorization: 'Bearer ' + input.trim() } },
      );
      if (response.status === 413)
        throw new Error('This snapshot exceeds the 256 KB handoff limit.');
      if (!response.ok && response.status !== 401 && response.status !== 404)
        throw new Error(
          'The handoff server is unavailable. Try again when connected.',
        );
      const received: unknown = await response.json();
      if (response.status === 401 || response.status === 404)
        throw new Error('The handoff code is invalid, expired or unavailable.');
      if (
        create &&
        received &&
        typeof received === 'object' &&
        'code' in received &&
        typeof received.code === 'string'
      ) {
        setCode(received.code);
        setMessage(
          'Checkpoint stored on the server. Code expires in 24 hours.',
        );
      } else {
        const checkpoint = !create ? readWorkspaceState(received) : undefined;
        if (!checkpoint)
          throw new Error('The server returned an incompatible checkpoint.');
        setCandidate(checkpoint);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Handoff failed.');
    } finally {
      setReading(false);
    }
  }

  return (
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal();
      }}
      onClose={close}
    >
      <div className="dialog-content">
        <div className="flex items-center gap-3">
          <span className="feature-icon lavender">
            <CloudUpload size={20} />
          </span>
          <h2>Device handoff</h2>
        </div>
        <p className="muted">
          Create a point-in-time checkpoint, then enter its code on another
          device connected to this server. Anyone with the code can read that
          checkpoint.
        </p>
        <button
          className="primary"
          disabled={isBusy || capturePaused(status)}
          onClick={() => void exchange(true)}
        >
          <CloudUpload size={16} /> Create handoff code
        </button>
        {code && (
          <div className="field-stack">
            <label>
              Handoff code
              <input
                readOnly
                value={code}
                onFocus={(e) => e.currentTarget.select()}
              />
            </label>
            {navigator.clipboard && (
              <button
                className="secondary self-start"
                onClick={() => {
                  void navigator.clipboard.writeText(code).then(
                    () => setMessage('Handoff code copied.'),
                    () => setMessage('Select the code and copy it manually.'),
                  );
                }}
              >
                Copy code
              </button>
            )}
          </div>
        )}
        <form
          className="field-stack resume-form"
          onSubmit={(event) => {
            event.preventDefault();
            void exchange(false);
          }}
        >
          <label>
            Code from another device
            <input
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setCandidate(undefined);
              }}
              autoComplete="off"
            />
          </label>
          <button
            className="secondary self-start"
            disabled={isBusy || !input.trim()}
          >
            Preview checkpoint <ArrowRight size={15} />
          </button>
        </form>
        {candidate && (
          <div className="resume-preview">
            <strong>{candidate.title || 'Untitled report'}</strong>
            <p>
              {candidate.view} · {stepLabels[steps.indexOf(candidate.step)]}
            </p>
            <p>
              Restoring replaces the workspace on this device. Create a handoff
              code for your current work first if you want to keep it.
            </p>
            <button
              className="primary"
              disabled={
                capturePaused(status) ||
                status === 'conflict' ||
                status === 'error'
              }
              onClick={() => {
                restoreHandoff(candidate);
                close();
              }}
            >
              Restore checkpoint
            </button>
          </div>
        )}
        {(message || !online || reading) && (
          <p role="status" className="muted">
            {!online
              ? 'Offline. Reconnect to use device handoff.'
              : reading
                ? 'Contacting the server…'
                : message}
          </p>
        )}
        <button className="quiet self-start" onClick={close}>
          Close
        </button>
      </div>
    </dialog>
  );
}

const titles = {
  Overview: [
    'Workspace overview',
    'Your device changes. Your workflow doesn’t.',
  ],
  Document: ['Document', 'Pick up your working draft where you left off.'],
  Report: ['Report creation', 'Build and review a report in five steps.'],
  Analytics: [
    'Analytics dashboard',
    'Explore sample report activity and completion.',
  ],
};

function App() {
  const { state, status, online, revision, recovery } = useSession();
  const [handoff, setHandoff] = useState(false);
  useWorkspaceContext();
  const Network = online ? Wifi : WifiOff;
  const warning = status === 'conflict' || status === 'error';
  const stage = steps.indexOf(state.step) + 1;
  const words = state.draft.trim() ? state.draft.trim().split(/\s+/).length : 0;
  const SaveIcon = status === 'saving' ? RefreshCw : HardDrive;
  const [dismissedRecovery, setDismissedRecovery] = useState<number>();
  const showRecovery =
    (status === 'restoring' || recovery.duration !== null) &&
    dismissedRecovery !== recovery.start;
  const recoveryLabel = {
    IndexedDB: 'Workspace restored from this device',
    Cloud: 'Synced workspace restored',
    Handoff: 'Handoff checkpoint restored',
  }[recovery.source];

  return (
    <div className="layout" onFocus={captureFocus}>
      <aside className="sidebar">
        <button className="brand" onClick={() => update({ view: 'Overview' })}>
          <span className="brand-symbol">
            <FlowIcon size={23} strokeWidth={2.1} />
          </span>
          <span>
            StateFlow<small>WORKSPACE</small>
          </span>
        </button>
        <nav aria-label="Workspace">
          {nav.map(({ view, icon: Icon }) => (
            <button
              key={view}
              aria-current={state.view === view ? 'page' : undefined}
              onClick={() => update({ view })}
            >
              <Icon size={18} /> <span>{view}</span>
              {state.view === view && (
                <ChevronRight size={15} className="nav-arrow" />
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button onClick={() => setHandoff(true)}>
            <CloudUpload size={18} /> Device handoff
          </button>
          <div className="sidebar-note">
            <CircleHelp size={16} />
            <span>
              SNH-WD-01
              <br />
              <small>StateSync Web</small>
            </span>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{state.view}</strong>
          </div>
          <div className="top-actions">
            <span className={online ? 'network online' : 'network offline'}>
              <Network size={15} /> {online ? 'Online' : 'Offline'}
            </span>
            <span className="save-state" role="status">
              <SaveIcon size={15} /> {saveLabels[status]}
            </span>
            <button
              className="icon-button inspector-toggle"
              aria-label={
                state.inspector
                  ? 'Hide inspector and calculator'
                  : 'Show inspector and calculator'
              }
              aria-expanded={state.inspector}
              onClick={() => update({ inspector: !state.inspector })}
            >
              {state.inspector ? (
                <PanelRightClose size={19} />
              ) : (
                <PanelRightOpen size={19} />
              )}
            </button>
          </div>
        </header>
        <main className="page" data-workspace-page={pageIds[state.view]}>
          {warning && (
            <div className="notice" role="alert">
              {saveLabels[status]}. Your current edits are still here. Copy them
              before reloading or create a handoff checkpoint if connected.
            </div>
          )}
          <div className="page-title" data-workspace-region="workspace-intro">
            <div>
              <h1>{titles[state.view][0]}</h1>
              <p>{titles[state.view][1]}</p>
            </div>
            <button className="primary" onClick={() => setHandoff(true)}>
              <CloudUpload size={17} /> Device handoff
            </button>
          </div>
          <CloudControls />
          {showRecovery && (
            <div className="recovery-notice">
              <p role="status">
                <Check size={16} aria-hidden="true" />
                {recovery.duration === null
                  ? 'Restoring workspace…'
                  : recoveryLabel}
              </p>
              <button
                className="quiet"
                aria-label="Dismiss recovery notification"
                onClick={() => setDismissedRecovery(recovery.start)}
              >
                Dismiss
              </button>
            </div>
          )}
          {state.view === 'Overview' && (
            <>
              <section className="hero" data-workspace-region="overview-banner">
                <div className="hero-content">
                  <div className="hero-label">
                    <span className="hero-dot" /> Your workspace
                  </div>
                  <h2>Pick up where you left off.</h2>
                  <p>
                    Your draft, report progress and dashboard preferences stay
                    together.
                  </p>
                  <button onClick={() => update({ view: 'Report' })}>
                    Continue report <ArrowRight size={16} />
                  </button>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="orbit orbit-outer" />
                  <div className="orbit orbit-inner" />
                  <span className="art-center">
                    <FlowIcon size={38} />
                  </span>
                  <span className="art-node node-one">
                    <FileText size={20} />
                  </span>
                  <span className="art-node node-two">
                    <Activity size={20} />
                  </span>
                  <span className="art-node node-three">
                    <Check size={18} />
                  </span>
                </div>
              </section>
              <section
                className="summary"
                aria-label="Workspace summary"
                data-workspace-region="workspace-summary"
              >
                <div>
                  <span className="feature-icon lavender">
                    <FileText size={19} />
                  </span>
                  <div>
                    <p>Draft words</p>
                    <strong>{words}</strong>
                  </div>
                </div>
                <div>
                  <span className="feature-icon mint">
                    <ListChecks size={19} />
                  </span>
                  <div>
                    <p>Report stage</p>
                    <strong>
                      {stage} <small>/ 5</small>
                    </strong>
                  </div>
                </div>
                <div>
                  <span className="feature-icon amber">
                    <HardDrive size={18} />
                  </span>
                  <div>
                    <p>Local revision</p>
                    <strong>{revision}</strong>
                  </div>
                </div>
              </section>
            </>
          )}
          <div
            className={'workspace-grid ' + (state.inspector ? '' : 'single')}
          >
            <div className="panel-stack">
              {state.view === 'Overview' && (
                <>
                  <Editor onOpen={() => update({ view: 'Document' })} />
                  <Workflow compact />
                  <Analytics />
                </>
              )}
              {state.view === 'Document' && <Editor />}
              {state.view === 'Report' && <Workflow />}
              {state.view === 'Analytics' && <Analytics />}
            </div>
            {state.inspector && (
              <aside className="panel-stack" aria-label="Workspace tools">
                <Inspector onHandoff={() => setHandoff(true)} />
                <ScratchCalculator />
              </aside>
            )}
          </div>
        </main>
      </div>
      {handoff && <Handoff close={() => setHandoff(false)} />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.warn('Offline startup is unavailable', error);
    });
  });
}
