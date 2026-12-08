import {
  share,
  sharedFields,
  type SharedData,
  type SharedField,
} from './merge.js';
export {
  share,
  sameField,
  sameShared,
  mergeShared,
  copySharedField,
  sharedFields,
  type SharedData,
  type SharedField,
} from './merge.js';
import { openDB, type DBSchema } from 'idb';

export const steps = [
  'details',
  'draft',
  'analysis',
  'review',
  'complete',
] as const;
export const views = ['Overview', 'Document', 'Report', 'Analytics'] as const;
export const charts = ['Activity', 'Completion'] as const;
export const ranges = ['Last 7 days', 'Last 14 days'] as const;
export const groups = ['All teams', 'Research', 'Operations'] as const;
export const pageIds = {
  Overview: 'overview',
  Document: 'document',
  Report: 'report',
  Analytics: 'analytics',
} as const;
export const regionIds = [
  'workspace-intro',
  'overview-banner',
  'workspace-summary',
  'working-draft',
  'report-workflow',
  'analytics-chart',
  'state-inspector',
  'scratch-calculator',
] as const;
export const controlIds = [
  'draft-content',
  'report-title',
  'report-owner',
  'report-notes',
  'chart-team',
  'chart-range',
  'calculator-left',
  'calculator-operator',
  'calculator-right',
] as const;

export type RegionId = (typeof regionIds)[number];
export type ControlId = (typeof controlIds)[number];

interface EditorState {
  start: number;
  end: number;
  scroll: number;
  focused: boolean;
}

interface WorkspaceContent {
  draft: string;
  step: (typeof steps)[number];
  title: string;
  owner: string;
  notes: string;
  view: (typeof views)[number];
  chart: (typeof charts)[number];
  range: (typeof ranges)[number];
  group: (typeof groups)[number];
  calculator: { left: string; right: string; operator: '+' | '-' | '×' | '÷' };
  editor: EditorState;
  inspector: boolean;
}

export interface PagePosition {
  region: RegionId | null;
  progress: number;
}

export interface WorkspaceState extends WorkspaceContent {
  editor: EditorState & {
    scrollProgress: number | null;
    direction: 'forward' | 'backward' | 'none';
  };
  pagePosition: PagePosition;
  focusedControl: ControlId | null;
}

export const initialState: WorkspaceState = {
  draft: '',
  step: 'details',
  title: '',
  owner: '',
  notes: '',
  view: 'Overview',
  chart: 'Activity',
  range: 'Last 7 days',
  group: 'All teams',
  calculator: { left: '', right: '', operator: '+' },
  editor: {
    start: 0,
    end: 0,
    scroll: 0,
    focused: false,
    scrollProgress: null,
    direction: 'none',
  },
  inspector: true,
  pagePosition: { region: null, progress: 0 },
  focusedControl: null,
};

interface LegacySnapshot {
  version: 1;
  draft: string;
  step: 'draft' | 'review';
  revision: number;
}

interface SnapshotV2 {
  version: 2;
  state: WorkspaceContent;
  revision: number;
  savedAt: number | null;
}

interface SnapshotV3 extends Omit<SnapshotV2, 'version' | 'state'> {
  version: 3;
  state: WorkspaceState;
  deviceId: string;
}

export interface CloudProgress {
  revision: number;
  sharedPending: boolean;
  resumePending: boolean;
  baseShared?: SharedData;
  conflicts?: SharedField[];
}

export interface WorkspaceEvent {
  at: number;
  kind: 'sync' | 'conflict' | 'recovery';
  message: string;
}

interface SnapshotV4 extends Omit<SnapshotV3, 'version'> {
  version: 4;
  cloud?: CloudProgress;
}

export interface Snapshot extends Omit<SnapshotV4, 'version'> {
  version: 5;
}

interface LocalDB extends DBSchema {
  snapshots: {
    key: string;
    value: LegacySnapshot | SnapshotV2 | SnapshotV3 | SnapshotV4 | Snapshot;
  };
  metadata: { key: 'deviceId'; value: string };
  activity: { key: string; value: WorkspaceEvent[] };
}

export class RevisionConflict extends Error {}

function isProgress(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1;
}

export function readWorkspaceState(value: unknown): WorkspaceState | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const s = value as WorkspaceState;
  if (
    typeof s.draft !== 'string' ||
    typeof s.title !== 'string' ||
    typeof s.owner !== 'string' ||
    typeof s.notes !== 'string' ||
    !steps.includes(s.step) ||
    !views.includes(s.view) ||
    !charts.includes(s.chart) ||
    !ranges.includes(s.range) ||
    !groups.includes(s.group) ||
    typeof s.calculator?.left !== 'string' ||
    typeof s.calculator?.right !== 'string' ||
    !['+', '-', '×', '÷'].includes(s.calculator?.operator) ||
    !Number.isSafeInteger(s.editor?.start) ||
    !Number.isSafeInteger(s.editor?.end) ||
    !Number.isFinite(s.editor?.scroll) ||
    typeof s.editor?.focused !== 'boolean' ||
    typeof s.inspector !== 'boolean'
  )
    return undefined;

  const start = Math.max(0, Math.min(s.draft.length, s.editor.start));
  const end = Math.max(start, Math.min(s.draft.length, s.editor.end));
  const region = s.pagePosition?.region;
  const focus =
    s.focusedControl === undefined && s.editor.focused
      ? 'draft-content'
      : s.focusedControl;
  const focusedControl = focus && controlIds.includes(focus) ? focus : null;
  return {
    draft: s.draft,
    step: s.step,
    title: s.title,
    owner: s.owner,
    notes: s.notes,
    view: s.view,
    chart: s.chart,
    range: s.range,
    group: s.group,
    calculator: {
      left: s.calculator.left,
      right: s.calculator.right,
      operator: s.calculator.operator,
    },
    editor: {
      start,
      end,
      scroll: Math.max(0, s.editor.scroll),
      direction:
        s.editor.direction === 'forward' || s.editor.direction === 'backward'
          ? s.editor.direction
          : 'none',
      focused: focusedControl === 'draft-content',
      scrollProgress: isProgress(s.editor.scrollProgress)
        ? s.editor.scrollProgress
        : null,
    },
    inspector: s.inspector,
    pagePosition:
      region &&
      regionIds.includes(region) &&
      isProgress(s.pagePosition.progress)
        ? { region, progress: s.pagePosition.progress }
        : initialState.pagePosition,
    focusedControl,
  };
}

export function openWorkspace(
  database = 'stateflow-local',
  onBlocked?: () => void,
) {
  const db = openDB<LocalDB>(database, 5, {
    async upgrade(db, oldVersion, _newVersion, transaction) {
      if (oldVersion === 0) db.createObjectStore('snapshots');
      if (oldVersion < 5) db.createObjectStore('activity');

      const metadata =
        oldVersion < 3
          ? db.createObjectStore('metadata')
          : transaction.objectStore('metadata');
      let deviceId = await metadata.get('deviceId');
      if (!deviceId) {
        deviceId = Array.from(
          crypto.getRandomValues(new Uint8Array(16)),
          (byte) => byte.toString(16).padStart(2, '0'),
        ).join('');
        await metadata.put(deviceId, 'deviceId');
      }

      const store = transaction.objectStore('snapshots');
      for await (const cursor of store) {
        const saved = cursor.value;
        if (saved.version === 5) continue;
        const state =
          saved.version === 1
            ? { ...initialState, draft: saved.draft, step: saved.step }
            : readWorkspaceState(saved.state);
        if (!state) {
          transaction.abort();
          return;
        }
        await cursor.update({
          version: 5,
          state,
          revision: saved.revision,
          savedAt: saved.version === 1 ? null : saved.savedAt,
          ...(saved.version === 4 &&
            saved.cloud && {
              cloud: {
                ...saved.cloud,
                ...(!saved.cloud.sharedPending && { baseShared: share(state) }),
              },
            }),
          deviceId,
        });
      }
    },
    blocked: onBlocked,
    blocking(_current, _next, event) {
      (event.target as IDBDatabase).close();
    },
  });

  async function getDeviceId() {
    const deviceId = await (await db).get('metadata', 'deviceId');
    if (!deviceId) throw new Error('Local device identifier unavailable');
    return deviceId;
  }

  return {
    getDeviceId,
    async read(key: string) {
      const snapshot = await (await db).get('snapshots', key);
      if (snapshot?.version === 5) return snapshot;
    },
    async readActivity(key: string) {
      return (await (await db).get('activity', key)) ?? [];
    },
    async appendActivity(key: string, event: WorkspaceEvent) {
      const tx = (await db).transaction('activity', 'readwrite');
      const previous = (await tx.store.get(key)) ?? [];
      await tx.store.put([...previous.slice(-49), event], key);
      await tx.done;
    },
    async commit(
      key: string,
      state: WorkspaceState,
      expected: number,
      cloud?: CloudProgress,
    ) {
      const safeState = readWorkspaceState(state);
      if (!safeState) throw new Error('Invalid workspace state');
      const deviceId = await getDeviceId();
      const tx = (await db).transaction('snapshots', 'readwrite', {
        durability: 'strict',
      });
      const previous = await tx.store.get(key);
      if ((previous?.revision ?? 0) !== expected) {
        await tx.done;
        throw new RevisionConflict('Another tab updated this workspace');
      }
      const next: Snapshot = {
        version: 5,
        state: safeState,
        revision: expected + 1,
        savedAt: Date.now(),
        ...(cloud && {
          cloud: {
            revision: cloud.revision,
            sharedPending: cloud.sharedPending,
            resumePending: cloud.resumePending,
            ...(cloud.baseShared && { baseShared: share(cloud.baseShared) }),
            ...(cloud.conflicts?.length && {
              conflicts: sharedFields.filter((field) =>
                cloud.conflicts?.includes(field),
              ),
            }),
          },
        }),
        deviceId,
      };
      await tx.store.put(next, key);
      await tx.done;
      return next;
    },
  };
}
