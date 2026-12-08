import { share, type SharedData } from '@stateflow/statesync-sdk';
import { useState } from 'react';
import { Cloud, RefreshCw } from 'lucide-react';
import {
  createCloud,
  joinCloud,
  leaveCloud,
  resolveCloudConflict,
  resumeCloudWorkspace,
  useCloud,
} from './cloud';
import { capturePaused, useSession } from './session';
import { fieldLabels } from './cloud-state';

const labels = {
  local: 'Local only',
  creating: 'Creating cloud workspace…',
  connecting: 'Connecting to cloud…',
  connected: 'Cloud connected',
  offline: 'Cloud connection interrupted',
  error: 'Cloud connection error',
};

export function CloudControls() {
  const { phase, record } = useCloud();
  const { cloud, status, state, online } = useSession();
  const [open, setOpen] = useState(false);
  const pending = Boolean(cloud?.sharedPending || cloud?.resumePending);
  const conflicts = cloud?.conflicts ?? [];
  const local = share(state);
  const remote = cloud?.baseShared;
  const cloudSynced =
    phase === 'connected' &&
    !!record &&
    cloud?.revision === record.revision &&
    !pending &&
    !conflicts.length &&
    status !== 'conflict' &&
    status !== 'error';
  return (
    <>
      <div className="cloud-strip" aria-label="Cloud synchronization">
        <span role="status">
          <span
            className={
              'sync-badge ' +
              (cloudSynced
                ? 'sync-good'
                : pending || phase === 'offline'
                  ? 'sync-wait'
                  : '')
            }
          >
            <Cloud size={15} aria-hidden="true" />
            {cloudSynced ? 'Cloud synced' : labels[phase]}
          </span>
          {pending &&
            (phase === 'offline' || !online
              ? ' · Pending on this device'
              : ' · Pending update')}
          {record && ' · Last acknowledged r' + record.revision}
        </span>
        {record && (
          <button
            className="secondary"
            onClick={resumeCloudWorkspace}
            disabled={capturePaused(status)}
          >
            <RefreshCw size={14} /> Resume Workspace
          </button>
        )}
        <button className="secondary" onClick={() => setOpen(true)}>
          Cloud workspace
        </button>
      </div>
      {conflicts.length > 0 && cloud && remote && (
        <section className="notice" aria-label="Resolve conflicting edits">
          <p role="alert">
            Both devices changed the same field. Your edits are still here.
            Choose a version for each conflict.
          </p>
          {conflicts.map((field) => (
            <details key={field} open className="conflict-field">
              <summary>{fieldLabels[field]}</summary>
              <div className="conflict-versions">
                <div>
                  <strong>On this device</strong>
                  <ConflictValue value={local[field]} />
                </div>
                <div>
                  <strong>From the cloud</strong>
                  <ConflictValue value={remote[field]} />
                </div>
              </div>
              <div className="cloud-conflict-actions">
                <button
                  className="secondary"
                  disabled={
                    capturePaused(status) ||
                    status === 'saving' ||
                    status === 'conflict' ||
                    status === 'error'
                  }
                  aria-label={'Use cloud version of ' + fieldLabels[field]}
                  onClick={() =>
                    resolveCloudConflict(field, false, cloud.revision)
                  }
                >
                  Use cloud version
                </button>
                <button
                  className="primary"
                  disabled={
                    capturePaused(status) ||
                    status === 'saving' ||
                    status === 'conflict' ||
                    status === 'error'
                  }
                  aria-label={'Keep my version of ' + fieldLabels[field]}
                  onClick={() =>
                    resolveCloudConflict(field, true, cloud.revision)
                  }
                >
                  Keep my version
                </button>
              </div>
            </details>
          ))}
        </section>
      )}
      {open && <CloudDialog close={() => setOpen(false)} />}
    </>
  );
}

function ConflictValue({ value }: { value: SharedData[keyof SharedData] }) {
  return (
    <pre>
      {typeof value === 'object'
        ? [value.left || '-', value.operator, value.right || '-'].join(' ')
        : value || '(empty)'}
    </pre>
  );
}

function CloudDialog({ close }: { close: () => void }) {
  const { phase, message, accessCode, record } = useCloud();
  const { status, online } = useSession();
  const [input, setInput] = useState('');
  const [copied, setCopied] = useState('');
  const canJoin =
    online &&
    !capturePaused(status) &&
    (phase === 'local' || phase === 'error');
  return (
    <dialog
      aria-label="Cloud workspace"
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal();
      }}
      onClose={close}
    >
      <div className="dialog-content">
        <div className="flex items-center gap-3">
          <span className="feature-icon lavender">
            <Cloud size={20} />
          </span>
          <h2>Cloud workspace</h2>
        </div>
        <p role="status">{message || labels[phase]}</p>
        {accessCode ? (
          <div className="field-stack">
            <label>
              Workspace access code
              <input
                readOnly
                value={accessCode}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
            <p className="muted">
              This code grants editing access for 24 hours. Share it with the
              devices you authorize.
            </p>
            {navigator.clipboard && (
              <button
                className="secondary self-start"
                onClick={() => {
                  void navigator.clipboard.writeText(accessCode).then(
                    () => setCopied('Access code copied.'),
                    () =>
                      setCopied('Select the access code and copy it manually.'),
                  );
                }}
              >
                Copy access code
              </button>
            )}
            {copied && <p role="status">{copied}</p>}
            {record && (
              <p className="muted">
                Last server save{' '}
                {new Date(record.acknowledgedAt).toLocaleTimeString()}
              </p>
            )}
          </div>
        ) : (
          <>
            <button
              className="primary"
              disabled={!canJoin}
              onClick={() => void createCloud()}
            >
              Create cloud workspace
            </button>
            <form
              className="field-stack resume-form"
              onSubmit={(event) => {
                event.preventDefault();
                joinCloud(input);
              }}
            >
              <label>
                Join with workspace access code
                <input
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  autoComplete="off"
                />
              </label>
              <button
                className="secondary self-start"
                disabled={!canJoin || !input.trim()}
              >
                Join workspace
              </button>
            </form>
          </>
        )}
        <div className="cloud-conflict-actions">
          {(accessCode || phase === 'error' || phase === 'offline') && (
            <button
              className="secondary"
              onClick={() => {
                void leaveCloud().then(close);
              }}
            >
              Return to local workspace
            </button>
          )}
          <button className="quiet" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}
