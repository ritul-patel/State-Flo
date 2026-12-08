import type { WorkspaceState } from '@stateflow/statesync-sdk';

export function resumePoint(state: WorkspaceState) {
  const {
    view,
    chart,
    range,
    group,
    editor,
    inspector,
    pagePosition,
    focusedControl,
  } = state;
  return {
    view,
    chart,
    range,
    group,
    editor,
    inspector,
    pagePosition,
    focusedControl,
  };
}

export type ResumePoint = ReturnType<typeof resumePoint>;

export function sameResume(a: ResumePoint, b: ResumePoint) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export const fieldLabels = {
  draft: 'Working draft',
  title: 'Report title',
  owner: 'Prepared by',
  notes: 'Analysis notes',
  step: 'Report stage',
  calculator: 'Calculator expression',
};
