import { create } from 'zustand';
import {
  readWorkspaceState,
  copySharedField,
  mergeShared,
  sameShared,
  share,
  type SharedData,
  type SharedField,
  type CloudProgress,
  type WorkspaceState,
} from '@stateflow/statesync-sdk';
import {
  fieldLabels,
  resumePoint,
  sameResume,
  type ResumePoint,
} from './cloud-state';
import {
  capturePaused,
  localReady,
  recordActivity,
  restoreCloudContext,
  setCloudState,
  switchWorkspace,
  useSession,
} from './session';

interface CloudRecord {
  revision: number;
  shared: SharedData;
  resume: ResumePoint;
  acknowledgedAt: number;
}

interface Binding {
  code: string;
  workspace: string | null;
}

interface Update {
  request: number;
  shared?: SharedData;
  resume?: ResumePoint;
}

type Phase =
  'local' | 'creating' | 'connecting' | 'connected' | 'offline' | 'error';

export const useCloud = create(() => ({
  phase: 'local' as Phase,
  message: '',
  record: null as CloudRecord | null,
  accessCode: '',
}));

const credentialKey = 'stateflow:live-access';
let binding: Binding | undefined;
let starter: WorkspaceState | undefined;
let socket: WebSocket | undefined;
let inFlight: Update | undefined;
let request = 0;
let reconnectTimer = 0;
let sendTimer = 0;
let acknowledgementTimer = 0;
let reconnectDelay = 500;

function saveBinding(value: Binding) {
  try {
    sessionStorage.setItem(credentialKey, JSON.stringify(value));
  } catch {
    // The authorized connection can still run in this tab.
  }
}

function clearBinding() {
  try {
    sessionStorage.removeItem(credentialKey);
  } catch {
    // The in-memory binding is already cleared.
  }
}

function readRecord(raw: unknown): CloudRecord | undefined {
  if (!raw || typeof raw !== 'object') return;
  const record = raw as CloudRecord;
  if (
    !Number.isSafeInteger(record.revision) ||
    record.revision < 1 ||
    !Number.isFinite(record.acknowledgedAt)
  )
    return;
  const state = readWorkspaceState({ ...record.shared, ...record.resume });
  if (state)
    return {
      revision: record.revision,
      acknowledgedAt: record.acknowledgedAt,
      shared: share(state),
      resume: resumePoint(state),
    };
}

function settleLocal() {
  if (!capturePaused(useSession.getState().status)) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const unsubscribe = useSession.subscribe(({ status }) => {
      if (!capturePaused(status)) {
        unsubscribe();
        resolve();
      }
    });
  });
}

function receive(record: CloudRecord, sent?: Update) {
  const local = useSession.getState();
  const progress = local.cloud;
  const localShared = share(local.state);
  // An acknowledged payload is the base for any input typed while it was in flight.
  const baseline =
    sent?.shared ??
    progress?.baseShared ??
    (progress?.sharedPending
      ? progress.revision === record.revision
        ? record.shared
        : undefined
      : localShared);
  const { merged, conflicts, pulled } = mergeShared(
    localShared,
    record.shared,
    baseline,
    progress?.conflicts,
  );
  const next: CloudProgress = {
    revision: record.revision,
    baseShared: record.shared,
    conflicts,
    sharedPending: !sameShared(merged, record.shared),
    resumePending: Boolean(
      progress?.resumePending &&
      !(sent?.resume && sameResume(resumePoint(local.state), sent.resume)),
    ),
  };
  const state = { ...local.state, ...merged };
  if (state.step !== local.state.step && state.view === 'Report')
    state.focusedControl = null;
  const newConflicts = conflicts.filter(
    (field) => !progress?.conflicts?.includes(field),
  );
  const converged =
    progress?.conflicts?.filter((field) => !conflicts.includes(field)) ?? [];
  const names = (fields: SharedField[]) =>
    fields.map((field) => fieldLabels[field]).join(', ');

  useCloud.setState({ record, message: '' });
  if (sent) {
    recordActivity(
      'sync',
      'Server acknowledged update at revision ' + record.revision,
    );
  } else if (progress?.revision !== record.revision) {
    recordActivity('sync', 'Received cloud revision ' + record.revision);
  }
  if (progress?.sharedPending && pulled.length) {
    recordActivity('sync', 'Merged independent changes to ' + names(pulled));
  }
  if (newConflicts.length) {
    recordActivity('conflict', 'Concurrent edits to ' + names(newConflicts));
  }
  if (converged.length) {
    recordActivity(
      'conflict',
      'Both versions now match for ' + names(converged),
    );
  }
  if (
    local.status === 'conflict' ||
    !sameShared(merged, localShared) ||
    !progress?.baseShared ||
    !sameShared(record.shared, progress.baseShared) ||
    next.revision !== progress.revision ||
    next.sharedPending !== progress.sharedPending ||
    next.resumePending !== progress.resumePending ||
    conflicts.join(',') !== (progress.conflicts ?? []).join(',')
  ) {
    setCloudState(state, next);
  }
  scheduleSend();
}

function sharedForUpload(state: WorkspaceState, cloud: CloudProgress) {
  if (!cloud.sharedPending) return undefined;
  const shared = share(state);
  if (!cloud.baseShared) return shared;
  for (const field of cloud.conflicts ?? [])
    copySharedField(shared, cloud.baseShared, field);
  return sameShared(shared, cloud.baseShared) ? undefined : shared;
}

function scheduleSend() {
  window.clearTimeout(sendTimer);
  const local = useSession.getState();
  if (
    useCloud.getState().phase !== 'connected' ||
    inFlight ||
    !local.cloud ||
    (!local.cloud.sharedPending && !local.cloud.resumePending) ||
    !['saved', 'recovered', 'ready'].includes(local.status)
  )
    return;

  sendTimer = window.setTimeout(() => {
    const { state, cloud } = useSession.getState();
    if (socket?.readyState !== WebSocket.OPEN || !cloud || inFlight) return;
    const shared = sharedForUpload(state, cloud);
    if (!shared && !cloud.resumePending) return;
    const update: Update = {
      request: ++request,
      ...(shared && { shared }),
      ...(cloud.resumePending && { resume: resumePoint(state) }),
    };
    const payload = JSON.stringify({
      type: 'update',
      base: cloud.revision,
      ...update,
    });
    if (new TextEncoder().encode(payload).length > 256 * 1024) {
      useCloud.setState({
        message: 'This update exceeds 256 KB. Reduce the draft size to sync.',
      });
      return;
    }
    inFlight = update;
    const connection = socket;
    connection.send(payload);
    acknowledgementTimer = window.setTimeout(() => {
      if (socket !== connection || inFlight !== update) return;
      socket = undefined;
      inFlight = undefined;
      connection.close();
      recordActivity(
        'sync',
        'Cloud acknowledgment timed out; update remains pending',
      );
      useCloud.setState({
        phase: 'offline',
        message: 'Cloud acknowledgment timed out. Retrying…',
      });
      if (navigator.onLine) retry();
    }, 10000);
  }, 160);
}

function retry() {
  window.clearTimeout(reconnectTimer);
  reconnectTimer = window.setTimeout(connect, reconnectDelay);
  reconnectDelay = Math.min(8000, reconnectDelay * 2);
}

function connect() {
  if (!binding || socket) return;
  const active = binding;
  if (!navigator.onLine) {
    useCloud.setState({ phase: 'offline' });
    return;
  }
  useCloud.setState({ phase: 'connecting' });
  const endpoint = new URL('/api/live', location.href);
  endpoint.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const connection = new WebSocket(endpoint);
  socket = connection;
  let inbox = Promise.resolve();
  let healthy = false;
  const connectTimeout = window.setTimeout(() => connection.close(), 10000);
  connection.onopen = () =>
    connection.send(JSON.stringify({ type: 'open', code: active.code }));
  connection.onmessage = (event) => {
    inbox = inbox
      .then(async () => {
        if (socket !== connection) return;
        const message = JSON.parse(event.data) as {
          type: string;
          workspace?: string;
          record?: unknown;
          request?: number;
        };
        if (
          message.type === 'failed' &&
          message.request === inFlight?.request
        ) {
          connection.close(4000, 'Server write failed');
          return;
        }
        const record = readRecord(message.record);
        if (!record) throw new Error('Invalid cloud response');
        if (message.type === 'welcome') {
          const workspace = message.workspace;
          if (
            !workspace ||
            !/^[\w-]{24}$/.test(workspace) ||
            (active.workspace && active.workspace !== workspace)
          ) {
            connection.close(4403, 'Workspace mismatch');
            return;
          }
          if (!(await switchWorkspace(workspace)))
            throw new Error('Local workspace cache is unavailable');
          await settleLocal();
          if (socket !== connection) return;
          window.clearTimeout(connectTimeout);
          healthy = true;
          reconnectDelay = 500;
          const reconnected = Boolean(active.workspace);
          active.workspace = workspace;
          recordActivity(
            'sync',
            reconnected
              ? 'Reconnected to the cloud workspace'
              : 'Connected to the cloud workspace',
          );
          saveBinding(active);
          useCloud.setState({ phase: 'connected', accessCode: active.code });
          if (starter) {
            const state = { ...starter, ...record.shared };
            starter = undefined;
            setCloudState(state, {
              revision: record.revision,
              baseShared: record.shared,
              sharedPending: false,
              resumePending: false,
            });
            restoreCloudContext(state);
          }
          receive(record);
        } else if (message.type === 'state' && healthy) {
          await settleLocal();
          if (socket !== connection) return;
          receive(record);
        } else if (
          healthy &&
          inFlight &&
          message.request === inFlight.request
        ) {
          await settleLocal();
          if (socket !== connection || !inFlight) return;
          window.clearTimeout(acknowledgementTimer);
          const sent = inFlight;
          inFlight = undefined;
          receive(record, message.type === 'ack' ? sent : undefined);
        }
      })
      .catch(() => {
        if (socket === connection)
          connection.close(4400, 'Could not load synchronized data');
      });
  };
  connection.onclose = (event) => {
    window.clearTimeout(connectTimeout);
    if (socket !== connection) return;
    window.clearTimeout(acknowledgementTimer);
    socket = undefined;
    inFlight = undefined;
    if (!binding) return;
    if (healthy && useCloud.getState().phase !== 'offline')
      recordActivity('sync', 'Cloud connection closed');
    if ([4400, 4401, 4403, 1009].includes(event.code)) {
      useCloud.setState({
        phase: 'error',
        message: event.reason || 'Server rejected the connection',
      });
    } else {
      useCloud.setState({
        phase: 'offline',
        message:
          event.code === 4000
            ? 'Server could not save the update. Retrying…'
            : '',
      });
      if (navigator.onLine) retry();
    }
  };
}

export function joinCloud(code: string) {
  const phase = useCloud.getState().phase;
  if (
    binding?.workspace ||
    (phase !== 'local' && phase !== 'error' && phase !== 'creating')
  )
    return;
  binding = { code: code.trim(), workspace: null };
  connect();
}

export async function createCloud() {
  const phase = useCloud.getState().phase;
  if (binding?.workspace || (phase !== 'local' && phase !== 'error')) return;
  useCloud.setState({ phase: 'creating', message: '' });
  try {
    await localReady;
    const { state } = useSession.getState();
    const response = await fetch('/api/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shared: share(state),
        resume: resumePoint(state),
      }),
    });
    if (!response.ok)
      throw new Error(
        response.status === 413
          ? 'This workspace exceeds 256 KB.'
          : 'Could not create the cloud workspace.',
      );
    const { code } = await response.json();
    if (typeof code !== 'string') throw new Error('Invalid workspace code');
    starter = state;
    joinCloud(code);
  } catch (error) {
    useCloud.setState({
      phase: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Could not create the cloud workspace.',
    });
  }
}

export async function leaveCloud() {
  window.clearTimeout(reconnectTimer);
  window.clearTimeout(sendTimer);
  window.clearTimeout(acknowledgementTimer);
  const previous = socket;
  socket = undefined;
  binding = undefined;
  starter = undefined;
  inFlight = undefined;
  previous?.close();
  clearBinding();
  await switchWorkspace(null);
  useCloud.setState({
    phase: 'local',
    record: null,
    accessCode: '',

    message: '',
  });
}

export function resolveCloudConflict(
  field: SharedField,
  keepLocal: boolean,
  revision: number,
) {
  const { state, cloud, status } = useSession.getState();
  if (
    capturePaused(status) ||
    !cloud?.baseShared ||
    cloud.revision !== revision ||
    !cloud.conflicts?.includes(field)
  )
    return;
  const shared = share(state);
  if (!keepLocal) copySharedField(shared, cloud.baseShared, field);
  setCloudState(
    { ...state, ...shared },
    {
      ...cloud,
      conflicts: cloud.conflicts.filter((candidate) => candidate !== field),
      sharedPending: !sameShared(shared, cloud.baseShared),
    },
  );
  recordActivity(
    'conflict',
    'Chose the ' +
      (keepLocal ? 'local' : 'cloud') +
      ' version of ' +
      fieldLabels[field],
  );
}
export function resumeCloudWorkspace() {
  const { record } = useCloud.getState();
  const { state } = useSession.getState();
  if (!record) return;
  const restored = readWorkspaceState({ ...state, ...record.resume });
  if (restored) restoreCloudContext(restored);
}

useSession.subscribe((session, previous) => {
  if (
    session.state !== previous.state ||
    session.cloud !== previous.cloud ||
    session.status !== previous.status
  ) {
    scheduleSend();
  }
});
window.addEventListener('online', () => {
  if (useCloud.getState().phase === 'offline') connect();
});
window.addEventListener('offline', () => {
  if (useCloud.getState().phase !== 'offline')
    recordActivity('sync', 'Browser went offline');
  if (!binding) return;
  useCloud.setState({ phase: 'offline' });
  socket?.close();
});

void (async () => {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem(credentialKey) ?? 'null',
    ) as Binding | null;
    if (
      !saved?.workspace ||
      !/^[\w-]{24}$/.test(saved.workspace) ||
      typeof saved.code !== 'string'
    )
      return;
    binding = saved;
    useCloud.setState({ phase: 'connecting', accessCode: saved.code });
    if (await switchWorkspace(saved.workspace)) connect();
  } catch {
    clearBinding();
  }
})();
