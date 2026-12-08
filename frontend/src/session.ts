import { create } from 'zustand';
import {
  initialState,
  openWorkspace,
  readWorkspaceState,
  RevisionConflict,
  type CloudProgress,
  type Snapshot,
  type WorkspaceState,
  type WorkspaceEvent,
  share,
  sameShared,
  sameField,
} from '@stateflow/statesync-sdk';
import { resumePoint, sameResume } from './cloud-state';

type SaveStatus =
  | 'opening'
  | 'blocked'
  | 'restoring'
  | 'ready'
  | 'recovered'
  | 'saving'
  | 'saved'
  | 'conflict'
  | 'error';

type RecoverySource = 'IndexedDB' | 'Handoff' | 'Cloud';

interface RecoveryEvent {
  at: number;
  message: string;
}

interface Recovery {
  source: RecoverySource;
  start: number;
  duration: number | null;
  events: RecoveryEvent[];
}

function startRecovery(source: RecoverySource, message: string): Recovery {
  return {
    source,
    start: performance.now(),
    duration: null,
    events: [{ at: Date.now(), message }],
  };
}

function appendEvent(recovery: Recovery, message: string): Recovery {
  return {
    ...recovery,
    events: [...recovery.events, { at: Date.now(), message }],
  };
}

export const useSession = create(() => ({
  state: initialState,
  status: 'opening' as SaveStatus,
  revision: 0,
  deviceId: null as string | null,
  savedAt: null as number | null,
  online: navigator.onLine,
  recovery: startRecovery('IndexedDB', 'Opening local workspace'),
  workspaceId: null as string | null,
  cloud: undefined as CloudProgress | undefined,
  activity: [] as WorkspaceEvent[],
}));

const workspace = openWorkspace(undefined, () => {
  const { recovery } = useSession.getState();
  useSession.setState({
    status: 'blocked',
    recovery: appendEvent(
      recovery,
      'Waiting for another tab to close the older storage version',
    ),
  });
});
interface LocalSave {
  state: WorkspaceState;
  cloud?: CloudProgress;
}

let pending: LocalSave | undefined;
let writing: Promise<void> | undefined;
let canWrite = false;
let switching = false;
let savedPending = false;

function connectivity() {
  useSession.setState({ online: navigator.onLine });
}
window.addEventListener('online', connectivity);
window.addEventListener('offline', connectivity);

function keyFor(workspaceId: string | null) {
  return workspaceId ? 'cloud:' + workspaceId : 'local';
}

export function recordActivity(kind: WorkspaceEvent['kind'], message: string) {
  const { workspaceId, activity } = useSession.getState();
  const event = { at: Date.now(), kind, message };
  useSession.setState({ activity: [...activity.slice(-49), event] });
  void workspace
    .appendActivity(keyFor(workspaceId), event)
    .catch(() => undefined);
}

async function loadWorkspace(workspaceId: string | null) {
  try {
    const [saved, deviceId, activity] = await Promise.all([
      workspace.read(keyFor(workspaceId)),
      workspace.getDeviceId(),
      workspace.readActivity(keyFor(workspaceId)),
    ]);
    canWrite = true;
    savedPending = Boolean(
      saved?.cloud?.sharedPending || saved?.cloud?.resumePending,
    );
    const { recovery } = useSession.getState();
    useSession.setState({
      state: saved?.state ?? initialState,
      deviceId,
      revision: saved?.revision ?? 0,
      savedAt: saved?.savedAt ?? null,
      workspaceId,
      activity,
      cloud: saved?.cloud,
      status: saved ? 'restoring' : 'ready',
      recovery: appendEvent(
        recovery,
        saved
          ? 'Loaded local revision ' + saved.revision
          : 'No local snapshot to restore',
      ),
    });
    return true;
  } catch {
    canWrite = false;
    const { recovery } = useSession.getState();
    useSession.setState({
      status: 'error',
      recovery: appendEvent(recovery, 'Could not read the local workspace'),
    });
    return false;
  }
}

export const localReady = loadWorkspace(null);

export async function switchWorkspace(workspaceId: string | null) {
  await localReady;
  if (switching) return false;
  if (workspaceId === useSession.getState().workspaceId)
    return workspaceId !== null || canWrite;
  switching = true;
  try {
    await writing;
    pending = undefined;
    useSession.setState({
      status: 'opening',
      recovery: startRecovery('IndexedDB', 'Opening local workspace cache'),
    });
    return await loadWorkspace(workspaceId);
  } finally {
    switching = false;
  }
}

export function capturePaused(status: SaveStatus) {
  return status === 'opening' || status === 'blocked' || status === 'restoring';
}

function canRebaseCloudSave(cached: Snapshot, save: LocalSave) {
  const disk = cached.cloud;
  const next = save.cloud;
  if (!disk || !next || disk.revision > next.revision) return false;
  if (
    disk.resumePending &&
    (!next.resumePending ||
      !sameResume(resumePoint(cached.state), resumePoint(save.state)))
  )
    return false;

  const diskShared = share(cached.state);
  const nextShared = share(save.state);
  if (
    disk.sharedPending &&
    !sameShared(diskShared, nextShared) &&
    !(next.baseShared && sameShared(diskShared, next.baseShared))
  )
    return false;

  return (disk.conflicts ?? []).every(
    (field) =>
      next.conflicts?.includes(field) ||
      (next.baseShared && sameField(diskShared, next.baseShared, field)),
  );
}

async function commitLocal(key: string, save: LocalSave) {
  let revision = useSession.getState().revision;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await workspace.commit(key, save.state, revision, save.cloud);
    } catch (error) {
      if (!(error instanceof RevisionConflict) || !save.cloud || attempt >= 2)
        throw error;
      const cached = await workspace.read(key);
      if (!cached || !canRebaseCloudSave(cached, save)) throw error;
      revision = cached.revision;
    }
  }
}

function writePending() {
  if (writing || !canWrite) return;
  const workspaceKey = keyFor(useSession.getState().workspaceId);
  writing = (async () => {
    try {
      while (pending && useSession.getState().status !== 'restoring') {
        const save = pending;
        pending = undefined;
        const saved = await commitLocal(workspaceKey, save);
        const { cloud } = save;
        useSession.setState((session) => ({
          revision: saved.revision,
          savedAt: saved.savedAt,
          status:
            session.status === 'restoring'
              ? 'restoring'
              : pending
                ? 'saving'
                : 'saved',
        }));
        const hasPending = Boolean(
          cloud?.sharedPending || cloud?.resumePending,
        );
        if (hasPending && !savedPending)
          recordActivity('sync', 'Saved a pending update in IndexedDB');
        savedPending = hasPending;
      }
    } catch (error) {
      canWrite = false;
      useSession.setState({
        status: error instanceof RevisionConflict ? 'conflict' : 'error',
      });
    }
  })().finally(() => {
    writing = undefined;
    if (pending && useSession.getState().status !== 'restoring') writePending();
  });
}

function queueSave(state: WorkspaceState, cloud = useSession.getState().cloud) {
  const { status } = useSession.getState();
  pending = { state, cloud };
  useSession.setState({ state, cloud, status: canWrite ? 'saving' : status });
  writePending();
}

export function update(fields: Partial<WorkspaceState>) {
  const session = useSession.getState();
  if (capturePaused(session.status)) return;
  const next = { ...session.state, ...fields };
  if (next.view !== session.state.view)
    next.pagePosition = initialState.pagePosition;
  if (next.view !== session.state.view || next.step !== session.state.step)
    next.focusedControl = null;
  if (next.editor.focused !== (next.focusedControl === 'draft-content')) {
    next.editor = {
      ...next.editor,
      focused: next.focusedControl === 'draft-content',
    };
  }
  const cloud = session.cloud && {
    ...session.cloud,
    sharedPending: session.cloud.baseShared
      ? !sameShared(share(next), session.cloud.baseShared)
      : session.cloud.sharedPending ||
        !sameShared(share(next), share(session.state)),
    conflicts: session.cloud.conflicts?.filter(
      (field) =>
        !session.cloud?.baseShared ||
        !sameField(share(next), session.cloud.baseShared, field),
    ),
    resumePending:
      session.cloud.resumePending ||
      !sameResume(resumePoint(next), resumePoint(session.state)),
  };
  queueSave(next, cloud);
}

export function setCloudState(state: WorkspaceState, cloud: CloudProgress) {
  const normalized = readWorkspaceState(state) ?? state;
  if (useSession.getState().status === 'conflict') {
    // Reconciliation still runs after a competing tab writes. The next commit
    // must pass the guarded rebase before replacing anything in IndexedDB.
    canWrite = true;
  }
  if (canWrite) queueSave(normalized, cloud);
  else useSession.setState({ state: normalized, cloud });
}

export function restoreHandoff(state: WorkspaceState) {
  if (!canWrite || capturePaused(useSession.getState().status)) return;
  pending = undefined;
  const { cloud } = useSession.getState();
  useSession.setState({
    state,
    cloud: cloud && { ...cloud, sharedPending: true, resumePending: true },
    status: 'restoring',
    recovery: startRecovery(
      'Handoff',
      'Loaded the confirmed handoff checkpoint',
    ),
  });
}

export function restoreCloudContext(state: WorkspaceState) {
  if (!canWrite || capturePaused(useSession.getState().status)) return;
  useSession.setState({
    state,
    status: 'restoring',
    recovery: startRecovery('Cloud', 'Loaded the synchronized resume point'),
  });
}

export function finishRecovery(context: string) {
  const { status, state, recovery, cloud } = useSession.getState();
  if (status !== 'restoring') return;
  const persistent = recovery.source !== 'IndexedDB';
  if (persistent) pending = { state, cloud };
  useSession.setState({
    status: persistent ? 'saving' : 'recovered',
    recovery: {
      ...appendEvent(recovery, context),
      duration: performance.now() - recovery.start,
    },
  });
  recordActivity(
    'recovery',
    recovery.source === 'IndexedDB'
      ? 'Recovered workspace from IndexedDB'
      : 'Restored workspace context from ' + recovery.source,
  );
  if (persistent) writePending();
}
