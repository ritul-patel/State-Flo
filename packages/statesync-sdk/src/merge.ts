import type { WorkspaceState } from './index.js';

export const sharedFields = [
  'draft',
  'title',
  'owner',
  'notes',
  'step',
  'calculator',
] as const;
export type SharedField = (typeof sharedFields)[number];
export type SharedData = Pick<WorkspaceState, SharedField>;

export function share(state: SharedData): SharedData {
  const { draft, title, owner, notes, step, calculator } = state;
  return {
    draft,
    title,
    owner,
    notes,
    step,
    calculator: {
      left: calculator.left,
      right: calculator.right,
      operator: calculator.operator,
    },
  };
}

export function sameField(a: SharedData, b: SharedData, field: SharedField) {
  if (field !== 'calculator') return a[field] === b[field];
  return (
    a.calculator.left === b.calculator.left &&
    a.calculator.right === b.calculator.right &&
    a.calculator.operator === b.calculator.operator
  );
}

export function sameShared(a: SharedData, b: SharedData) {
  return sharedFields.every((field) => sameField(a, b, field));
}

export function copySharedField<K extends SharedField>(
  target: SharedData,
  source: SharedData,
  field: K,
) {
  target[field] = source[field];
}

export function mergeShared(
  local: SharedData,
  remote: SharedData,
  base: SharedData | undefined,
  unresolved: readonly SharedField[] = [],
) {
  const merged = { ...local };
  const conflicts: SharedField[] = [];
  const pulled: SharedField[] = [];
  for (const field of sharedFields) {
    if (sameField(local, remote, field)) continue;
    if (unresolved.includes(field) || !base) {
      conflicts.push(field);
    } else if (sameField(local, base, field)) {
      copySharedField(merged, remote, field);
      pulled.push(field);
    } else if (!sameField(remote, base, field)) {
      conflicts.push(field);
    }
  }
  return { merged, conflicts, pulled };
}
