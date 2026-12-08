import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { expect, it } from 'vitest';
import {
  initialState,
  openWorkspace,
  readWorkspaceState,
  RevisionConflict,
  type WorkspaceState,
} from '@stateflow/statesync-sdk';

it('restores operational state with a stable browser identifier and rejects competing writers', async () => {
  const a = openWorkspace('test'),
    b = openWorkspace('test');
  const data: WorkspaceState = {
    ...initialState,
    draft: 'unfinished',
    title: 'Work in progress',
    owner: 'Operations',
    notes: 'Follow up tomorrow',
    step: 'analysis',
    view: 'Analytics',
    chart: 'Completion',
    range: 'Last 14 days',
    group: 'Research',
    calculator: { left: '42', right: '5', operator: '×' },
    editor: {
      start: 0,
      end: 4,
      scroll: 20,
      focused: false,
      scrollProgress: 0.5,
      direction: 'backward',
    },
    pagePosition: { region: 'analytics-chart', progress: 0.25 },
    focusedControl: 'chart-team',
    inspector: false,
  };
  const results = await Promise.allSettled([
    a.commit('one', data, 0),
    b.commit('one', { ...data, draft: 'other tab' }, 0),
  ]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  expect(fulfilled).toHaveLength(1);
  expect(results.find((r) => r.status === 'rejected')?.reason).toBeInstanceOf(
    RevisionConflict,
  );
  const deviceId = await a.getDeviceId();
  expect(deviceId).toMatch(/^[a-f\d]{32}$/);
  expect(await b.getDeviceId()).toBe(deviceId);
  expect(await openWorkspace('different-profile').getDeviceId()).not.toBe(
    deviceId,
  );
  expect(await b.read('one')).toEqual(fulfilled[0].value);
  expect(await b.read('one')).toMatchObject({
    version: 5,
    revision: 1,
    deviceId,
    state: data,
  });
});

it('migrates a version-one snapshot without dropping its revision', async () => {
  const legacy = await openDB('legacy-stateflow', 1, {
    upgrade(db) {
      db.createObjectStore('snapshots');
    },
  });
  await legacy.put(
    'snapshots',
    { version: 1, draft: 'preserve', step: 'review', revision: 6 },
    'local',
  );
  legacy.close();
  const workspace = openWorkspace('legacy-stateflow');
  expect(await workspace.read('local')).toEqual({
    version: 5,
    state: { ...initialState, draft: 'preserve', step: 'review' },
    revision: 6,
    savedAt: null,
    deviceId: await workspace.getDeviceId(),
  });
});

it('migrates version-two workspace context with a fresh local identifier', async () => {
  const legacy = await openDB('legacy-context', 2, {
    upgrade(db) {
      db.createObjectStore('snapshots');
    },
  });
  const content: Partial<WorkspaceState> = { ...initialState };
  delete content.pagePosition;
  delete content.focusedControl;
  const state = {
    ...content,
    draft: 'draft content',
    view: 'Document',
    editor: { start: 2, end: 5, scroll: 123, focused: true },
  };
  await legacy.put(
    'snapshots',
    { version: 2, state, revision: 12, savedAt: 1 },
    'local',
  );
  legacy.close();
  const workspace = openWorkspace('legacy-context');
  expect(await workspace.read('local')).toEqual({
    version: 5,
    state: {
      ...state,
      editor: { ...state.editor, scrollProgress: null, direction: 'none' },
      pagePosition: initialState.pagePosition,
      focusedControl: 'draft-content',
    },
    revision: 12,
    savedAt: 1,
    deviceId: await workspace.getDeviceId(),
  });
});

it('only stores allowed fields and safely handles unavailable interaction targets', async () => {
  const received = {
    ...initialState,
    draft: 'hello',
    editor: { ...initialState.editor, start: 2, end: 400 },
    pagePosition: { region: 'removed-panel', progress: 0.65 },
    focusedControl: 'removed-input',
    calculator: { ...initialState.calculator, token: 'nested-token' },
    authorization: 'handoff-code',
    deviceId: 'remote-profile',
  };
  const state = readWorkspaceState(received);
  expect(state).toEqual({
    ...initialState,
    draft: 'hello',
    editor: { ...initialState.editor, start: 2, end: 5 },
  });
  expect(readWorkspaceState({ ...received, step: 'unknown' })).toBeUndefined();

  const workspace = openWorkspace('allowlist');
  const withCredentials = { ...initialState, authorization: 'handoff-code' };
  await workspace.commit('local', withCredentials, 0);
  expect((await workspace.read('local'))?.state).toEqual(initialState);
});

it('keeps cloud outbox metadata scoped to its cached workspace across reopening', async () => {
  const cache = openWorkspace('cloud-outbox');
  const local = { ...initialState, draft: 'local draft' };
  const shared = { ...initialState, draft: 'offline shared draft' };
  const cloud = {
    revision: 8,
    sharedPending: true,
    resumePending: false,
    code: 'secret',
  };
  await cache.commit('local', local, 0);
  await cache.commit('cloud:example', shared, 0, cloud);

  const reopened = openWorkspace('cloud-outbox');
  expect(await reopened.read('local')).toMatchObject({ state: local });
  expect((await reopened.read('local'))?.cloud).toBeUndefined();
  expect(await reopened.read('cloud:example')).toMatchObject({
    state: shared,
    cloud: { revision: 8, sharedPending: true, resumePending: false },
  });
  expect((await reopened.read('cloud:example'))?.cloud).not.toHaveProperty(
    'code',
  );
  expect(await reopened.read('cloud:another')).toBeUndefined();
});

it('preserves version-three installation identity and revisions during the outbox upgrade', async () => {
  const legacy = await openDB('legacy-identity', 3, {
    upgrade(db) {
      db.createObjectStore('snapshots');
      db.createObjectStore('metadata');
    },
  });
  const deviceId = 'existing-installation';
  const state = { ...initialState, draft: 'existing installation draft' };
  await legacy.put('metadata', deviceId, 'deviceId');
  await legacy.put(
    'snapshots',
    { version: 3, state, revision: 3, savedAt: 5, deviceId },
    'local',
  );
  legacy.close();
  const cache = openWorkspace('legacy-identity');
  expect(await cache.getDeviceId()).toBe(deviceId);
  expect(await cache.read('local')).toEqual({
    version: 5,
    state,
    revision: 3,
    savedAt: 5,
    deviceId,
  });
});

it('upgrades a pending v4 cache conservatively and durably keeps both conflict values', async () => {
  const legacy = await openDB('legacy-outbox', 4, {
    upgrade(db) {
      db.createObjectStore('snapshots');
      db.createObjectStore('metadata');
    },
  });
  const state = { ...initialState, draft: 'offline version' };
  const pending = { revision: 8, sharedPending: true, resumePending: false };
  await legacy.put('metadata', 'v4-device', 'deviceId');
  await legacy.put(
    'snapshots',
    { version: 4, state, revision: 4, savedAt: 12, cloud: pending },
    'cloud:old',
  );
  legacy.close();
  const cache = openWorkspace('legacy-outbox');
  const migrated = await cache.read('cloud:old');
  expect(migrated?.cloud).toEqual(pending);
  const baseShared = {
    draft: 'cloud version',
    title: '',
    owner: '',
    notes: '',
    step: 'details' as const,
    calculator: initialState.calculator,
  };
  await cache.commit('cloud:old', state, 4, {
    ...pending,
    revision: 9,
    conflicts: ['draft'],
    baseShared,
  });
  await cache.appendActivity('cloud:old', {
    at: 25,
    kind: 'conflict',
    message: 'Concurrent edits to Working draft',
  });
  const reopened = openWorkspace('legacy-outbox');
  expect(await reopened.read('cloud:old')).toMatchObject({
    state,
    cloud: { baseShared, conflicts: ['draft'], revision: 9 },
  });
  expect(await reopened.readActivity('cloud:old')).toEqual([
    { at: 25, kind: 'conflict', message: 'Concurrent edits to Working draft' },
  ]);
  expect(await reopened.readActivity('local')).toEqual([]);
});
