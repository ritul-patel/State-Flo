import { expect, it } from 'vitest';
import { initialState, mergeShared, share } from '@stateflow/statesync-sdk';

const base = share({
  ...initialState,
  draft: 'common draft',
  title: 'common title',
});

it('merges independent edits without resetting the local change', () => {
  const local = { ...base, draft: 'edited offline' };
  const remote = { ...base, title: 'edited online' };
  expect(mergeShared(local, remote, base)).toEqual({
    merged: { ...local, title: 'edited online' },
    pulled: ['title'],
    conflicts: [],
  });
});

it('keeps both conflicting fields identifiable while still pulling an independent field', () => {
  const local = { ...base, draft: 'local draft', title: 'local title' };
  const remote = {
    ...base,
    draft: 'remote draft',
    title: 'remote title',
    notes: 'online note',
  };
  const result = mergeShared(local, remote, base);
  expect(result).toEqual({
    merged: { ...local, notes: 'online note' },
    pulled: ['notes'],
    conflicts: ['draft', 'title'],
  });
  expect(
    mergeShared(result.merged, remote, remote, result.conflicts).conflicts,
  ).toEqual(['draft', 'title']);
  expect(mergeShared(remote, remote, base, result.conflicts).conflicts).toEqual(
    [],
  );
});

it('treats one calculator expression as an atomic field', () => {
  const local = { ...base, calculator: { ...base.calculator, left: '42' } };
  const remote = { ...base, calculator: { ...base.calculator, right: '7' } };
  expect(mergeShared(local, remote, base)).toMatchObject({
    merged: local,
    conflicts: ['calculator'],
  });
});

it('compares new edits against the acknowledged payload and keeps pending edits without an old baseline', () => {
  const sent = { ...base, draft: 'sent' };
  const local = { ...base, draft: 'typed while saving' };
  expect(mergeShared(local, sent, sent)).toMatchObject({
    merged: local,
    conflicts: [],
  });
  expect(mergeShared(local, sent, undefined)).toMatchObject({
    merged: local,
    conflicts: ['draft'],
  });
});
