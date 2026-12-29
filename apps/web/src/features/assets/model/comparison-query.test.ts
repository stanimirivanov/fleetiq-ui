import { expect, test } from 'vitest';
import {
  type ComparisonDraft,
  comparisonHref,
  editComparison,
  readComparison,
} from './comparison-query';

const draft: ComparisonDraft = {
  tenantId: 'demo',
  rootAssetId: 'loco-417',
  effectiveAtMs: 1791280800000,
  knownAtMs: 1791280800000,
  start: '1791279420000',
  end: '1791279780000',
  series: [
    ['motor-a', 'temperature', 1],
    ['bms', 'voltage', 2],
  ],
};
const path = '/assets/loco-417';
const search =
  '?tenant=demo&effective_at_ms=1791280800000&known_at_ms=1791280800000&compare=v1&history_start=1791279420000&history_end=1791279780000&series=%5B%22motor-a%22%2C%22temperature%22%2C1%5D&series=%5B%22bms%22%2C%22voltage%22%2C2%5D';

test('copies the six-minute investigation in selection order without carrying other state', () => {
  const view = {
    ...draft,
    after: 'v1.aa',
    interpretation: 'v1.22',
    notes: 'local',
  };
  expect(comparisonHref(view)).toBe(path + search);
  expect(readComparison(path, search)).toEqual({ kind: 'ready', query: draft });
});

const motor = ['motor-a', 'temperature', 1] as const;
const voltage = ['bms', 'voltage', 2] as const;
const four = [
  motor,
  voltage,
  ['bms', 'current', 1],
  ['motor-a', 'temperature', 2],
] as const;

test('only two to four unique and exact property versions can leave the draft', () => {
  for (const series of [
    [],
    [motor],
    [motor, motor],
    [...four, ['device', 'power', 1] as const],
  ]) {
    expect(comparisonHref({ ...draft, series })).toBeNull();
  }
  for (const raw of [
    'null',
    '[]',
    '{}',
    '["a","b",1,2]',
    '["a","b","1"]',
    '["a","b",0]',
    '["a","b",4294967296]',
    '["a","b",1.0]',
    '["a", "b",1]',
    '["a","",1]',
    '[" a","b",1]',
    '["a","b",1e0]',
    '["a",{},1]',
    '["a","b",-1]',
    '["a","b",1.5]',
    '["motor-a","temperature",1]',
    '["a","b",',
  ]) {
    const p = new URLSearchParams(search);
    p.append('series', raw);
    expect(readComparison(path, p.toString()).kind, raw).toBe('invalid');
  }
  const link = comparisonHref({ ...draft, series: four });
  expect(link).toBeTruthy();
  expect(
    readComparison(path, new URL(String(link), 'https://fleet.example').search),
  ).toEqual({ kind: 'ready', query: { ...draft, series: four } });
});

test('keeps canonical i64 event times separate from safe-integer metadata cutoffs', () => {
  for (const [start, end] of [
    ['-9223372036854775808', '-9223372036854775807'],
    ['9223372036854775806', '9223372036854775807'],
    ['-604800000', '0'],
  ] as const) {
    const view = {
      ...draft,
      start,
      end,
      effectiveAtMs: Number.MAX_SAFE_INTEGER,
      knownAtMs: -2,
    };
    const link = comparisonHref(view);
    expect(link).toBeTruthy();
    expect(
      readComparison(
        path,
        new URL(String(link), 'https://fleet.example').search,
      ),
    ).toEqual({ kind: 'ready', query: view });
  }
  for (const [start, end] of [
    ['0', '0'],
    ['1', '0'],
    ['0', '604800001'],
    ['-9223372036854775809', '-9223372036854775808'],
    ['9223372036854775807', '9223372036854775808'],
    ['-0', '1'],
    ['-1', '-0'],
    ['0', '01'],
    [' 0', '1'],
    ['0', '1e3'],
    ['0', '+1'],
  ] as const) {
    expect(comparisonHref({ ...draft, start, end })).toBeNull();
    const p = new URLSearchParams(search);
    p.set('history_start', start);
    p.set('history_end', end);
    expect(readComparison(path, p.toString()).kind).toBe('invalid');
  }
  for (const bad of [NaN, Number.MAX_SAFE_INTEGER + 1, 0.1, -0]) {
    expect(comparisonHref({ ...draft, knownAtMs: bad })).toBeNull();
    expect(comparisonHref({ ...draft, effectiveAtMs: bad })).toBeNull();
  }
  for (const bad of ['-0', '9007199254740992', '001', '1e3']) {
    expect(
      readComparison(path, search.replace('1791280800000', bad)).kind,
    ).toBe('invalid');
  }
});

test('fails closed on ambiguous or mixed comparison scope and leaves ordinary inspector links alone', () => {
  const ordinary =
    '?tenant=demo&effective_at_ms=1&known_at_ms=2&property=temperature&property_version=1';
  expect(readComparison(path, ordinary)).toEqual({ kind: 'absent' });
  expect(readComparison(path, '?preview=sample').kind).toBe('absent');
  for (const key of [
    'tenant',
    'effective_at_ms',
    'known_at_ms',
    'compare',
    'history_start',
    'history_end',
  ]) {
    const p = new URLSearchParams(search);
    p.append(key, p.get(key) ?? '');
    expect(readComparison(path, p.toString()).kind, key).toBe('invalid');
    p.delete(key);
    expect(readComparison(path, p.toString()).kind, key).toBe('invalid');
  }
  for (const extra of [
    'property=temperature',
    'history_after=v1.aa',
    'interpretation=v1.ab',
    'preview=sample',
    'history_resolution=1',
    'history_manifest=3',
    'tenant=other',
    'unknown=1',
    'trial=K5',
    'variant=A',
    'investigate=start',
  ]) {
    expect(readComparison(path, `${search}&${extra}`).kind, extra).toBe(
      'invalid',
    );
  }
  for (const bad of [
    '?investigate=v1',
    '?trial=K4',
    '?variant=A',
    search.replace('v1', 'v2'),
    search.replace('demo', '%D0'),
    search.replace('demo', 'foo%bar%'),
  ]) {
    expect(readComparison(path, bad).kind, bad).toBe('invalid');
  }
  const one = search.slice(0, search.lastIndexOf('&series='));
  expect(readComparison(path, one).kind).toBe('invalid');
  expect(readComparison(path, one.slice(0, one.indexOf('&series='))).kind).toBe(
    'invalid',
  );
});

test('round trips encoded identifiers once and rejects paths or Unicode that change meaning', () => {
  const view: ComparisonDraft = {
    ...draft,
    tenantId: 'A + B',
    rootAssetId: '417 %2F ⚙',
    series: [
      ['bms / 2', 'v+c?&', 4294967295],
      ['é', 'temp.%41', 1],
    ],
  };
  const link = comparisonHref(view);
  expect(link).toContain('/assets/417%20%252F%20%E2%9A%99?tenant=A+%2B+B');
  const url = new URL(String(link), 'https://fleet.example');
  expect(readComparison(url.pathname, url.search)).toEqual({
    kind: 'ready',
    query: view,
  });
  for (const root of ['', '.', '..', ' a', 'a\nb', 'x'.repeat(129), '\ud800']) {
    expect(comparisonHref({ ...draft, rootAssetId: root })).toBeNull();
  }
  for (const bad of [
    '/assets/%ZZ',
    '/assets/%2e%2e',
    '/assets/',
    '/assets/one/two',
    '/assets/a%0A',
    '/other/a',
  ]) {
    expect(readComparison(bad, search).kind, bad).toBe('invalid');
  }
  expect(comparisonHref({ ...draft, tenantId: '\ud800' })).toBeNull();
  expect(
    comparisonHref({ ...draft, series: [motor, ['bms', '\udfff', 1]] }),
  ).toBeNull();
});

test('rejects oversized links on both write and read without truncation', () => {
  const id = '🚂'.repeat(128);
  const scope: ComparisonDraft = {
    ...draft,
    tenantId: id,
    rootAssetId: id,
    series: [[id, id, 1], voltage],
  };
  expect(comparisonHref(scope)).toBeNull();
  const long = search
    .replace('demo', encodeURIComponent(id))
    .replace('motor-a', encodeURIComponent(id));
  expect(readComparison(`/assets/${encodeURIComponent(id)}`, long).kind).toBe(
    'invalid',
  );
});

test('edits an ordered draft without mutating its source or mixing tenants and signal kinds', () => {
  const signal = {
    tenantId: 'demo',
    assetId: 'motor-a',
    property: {
      id: 'temperature',
      version: 2,
      name: 'Temperature',
      canonicalUnit: 'Cel',
      valueKind: 'decimal' as const,
    },
  };
  const add = { kind: 'add' as const, signal };
  const added = editComparison(draft, add);
  if (!added) throw new Error('Second property version must be selectable');
  expect(added.series).toEqual([motor, voltage, ['motor-a', 'temperature', 2]]);
  expect(editComparison(added, add)).toBeNull();
  expect(
    editComparison(
      { ...draft, series: four },
      { kind: 'add', signal: { ...signal, assetId: 'other' } },
    ),
  ).toBeNull();
  expect(
    editComparison(draft, {
      kind: 'add',
      signal: { ...signal, tenantId: 'other' },
    }),
  ).toBeNull();
  for (const valueKind of ['text', 'boolean'] as const) {
    expect(
      editComparison(draft, {
        kind: 'add',
        signal: { ...signal, property: { ...signal.property, valueKind } },
      }),
    ).toBeNull();
  }
  expect(
    editComparison(draft, { kind: 'move', index: 1, to: 0 })?.series,
  ).toEqual([voltage, motor]);
  expect(editComparison(draft, { kind: 'move', index: 0, to: 2 })).toBeNull();
  expect(editComparison(draft, { kind: 'remove', index: -1 })).toBeNull();
  expect(editComparison(draft, { kind: 'remove', index: 0.1 })).toBeNull();
  const single = editComparison(draft, { kind: 'remove', index: 0 });
  expect(single?.series).toEqual([voltage]);
  expect(single && comparisonHref(single)).toBeNull();
  expect(draft.series).toEqual([motor, voltage]);
});
