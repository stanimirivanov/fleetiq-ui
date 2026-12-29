import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, expect, test, vi } from 'vitest';
import { RequestFailure } from '#shared/model';
import { parsePropertyEvidence } from '../../../api/parse-property-evidence';
import { request, wireChange } from '../../../api/tests/evidence-fixture';
import type { ComparisonQuery } from '../../../model/comparison-query';
import type { MetadataReader } from '../../../model/metadata';
import type {
  HistoryRequest,
  TelemetryReader,
} from '../../../model/property-evidence';
import { MetadataReaderProvider } from '../MetadataReaderProvider';
import ComparisonView from './ComparisonView';

afterEach(cleanup);
function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
const scope: ComparisonQuery = {
  tenantId: 'tenant-a',
  rootAssetId: 'loco',
  effectiveAtMs: 2000,
  knownAtMs: 3000,
  start: '0',
  end: '3000',
  series: [
    ['motor-a', 'electrical.voltage', 1],
    ['motor-b', 'electrical.voltage', 1],
  ],
};
function reading(q: HistoryRequest) {
  return {
    ...parsePropertyEvidence(wireChange(), request),
    assetId: q.assetId,
    tenantId: q.tenantId,
  };
}
function open(
  history: TelemetryReader['history'] = async (q) => ({
    changes: [reading(q)],
    nextAfter: null,
  }),
) {
  const [query, change] = createSignal(scope);
  const telemetry: TelemetryReader = {
    current: vi.fn(),
    interpretation: vi.fn(),
    history: vi.fn(history),
  };
  const reader: MetadataReader & { telemetry: TelemetryReader } = {
    telemetry,
    listPage: vi.fn(),
    getRelationshipType: vi.fn(),
    listRelationships: vi.fn(),
    listSourceBindings: vi.fn(),
    listTargetBindings: vi.fn(),
    getAsset: vi.fn(async (q) => ({
      id: q.assetId,
      tenantId: q.tenantId,
      name: q.assetId,
      assetType: { id: 'machine', version: 2 },
      externalIdentifiers: [],
    })),
    getAssetType: vi.fn(async (q) => ({
      ...q,
      name: 'machine',
      supportedProperties: [{ id: 'electrical.voltage', version: 1 }],
    })),
    getProperty: vi.fn(async () => request.property),
  };
  const expired = vi.fn();
  const [access, setAccess] = createSignal(0);
  const [actions, setActions] = createSignal([
    'metadata.read',
    'telemetry.read',
  ]);
  const view = render(() => (
    <MetadataReaderProvider
      reader={reader}
      actions={actions}
      onUnauthorized={expired}
      accessRevision={access}
    >
      <ComparisonView query={query()} />
    </MetadataReaderProvider>
  ));
  return { reader, change, view, expired, setAccess, setActions };
}
test('checks the root and exact definitions and reads only hot history once per signal', async () => {
  const { reader } = open();
  await waitFor(() => expect(screen.getAllByText('1 reading')).toHaveLength(2));
  expect(vi.mocked(reader.getAsset).mock.calls.map(([r]) => r.assetId)).toEqual(
    ['loco', 'motor-a', 'motor-b'],
  );
  expect(reader.getAssetType).toHaveBeenCalledTimes(1);
  expect(reader.getProperty).toHaveBeenCalledTimes(1);
  expect(
    vi.mocked(reader.telemetry.history).mock.calls.map(([q]) => q),
  ).toEqual(
    ['motor-a', 'motor-b'].map((assetId) => ({
      ...request,
      assetId,
      start: '0',
      end: '3000',
      limit: 50,
    })),
  );
  expect(reader.telemetry.current).not.toHaveBeenCalled();
});

test('limits four simultaneous selections to two active reads and deduplicates common definitions', async () => {
  const gates = Array.from({ length: 4 }, () => gate());
  let started = 0;
  const { reader, change } = open(async (q) => {
    const gate = gates[started++];
    await gate?.promise;
    return { changes: [reading(q)], nextAfter: null };
  });
  change({
    ...scope,
    series: [
      ...scope.series,
      ['motor-c', 'electrical.voltage', 1],
      ['motor-d', 'electrical.voltage', 1],
    ],
  });
  await waitFor(() => expect(started).toBe(2));
  gates[1]?.resolve();
  await waitFor(() => expect(started).toBe(3));
  for (const gate of gates) gate.resolve();
  await waitFor(() => expect(screen.getAllByText('1 reading')).toHaveLength(4));
  expect(reader.getAsset).toHaveBeenCalledTimes(5);
  expect(reader.getProperty).toHaveBeenCalledTimes(1);
  expect(reader.getAssetType).toHaveBeenCalledTimes(1);
});

test('pages one lane, preserves equal-time evidence and caps the continuation', async () => {
  const { reader } = open(async (q) => {
    const first = reading(q);
    const item = q.after
      ? {
          ...first,
          interpretation: 'v1.fed',
          value: { kind: 'integer' as const, value: '654' },
          source: {
            ...first.source,
            outputIndex: first.source.outputIndex + 1,
          },
        }
      : first;
    return {
      changes: [item],
      nextAfter: q.assetId === 'motor-a' ? (q.after ? 'v1.bc' : 'v1.ab') : null,
    };
  });
  (
    await screen.findByRole('button', {
      name: 'Load more for motor-a electrical.voltage v1',
    })
  ).click();
  await screen.findByText('2 readings');
  expect(screen.getByText('654 volt')).toBeTruthy();
  expect(screen.getByRole('table').querySelectorAll('tbody tr')).toHaveLength(
    1,
  );
  expect(screen.getByText(/100 readings|Page limit reached/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull();
  expect(
    vi
      .mocked(reader.telemetry.history)
      .mock.calls.map(([r]) => [r.assetId, r.after]),
  ).toEqual([
    ['motor-a', undefined],
    ['motor-b', undefined],
    ['motor-a', 'v1.ab'],
  ]);
});

test.each(['forbidden', 'unauthorized'] as const)(
  'a %s continuation erases every lane including prior pages',
  async (failure) => {
    const { expired } = open(async (q) => {
      if (q.after) throw new RequestFailure(failure);
      return { changes: [reading(q)], nextAfter: 'v1.aa' };
    });
    const more = await screen.findByRole('button', {
      name: /Load more for motor-a/,
    });
    expect(screen.getAllByText('1 reading')).toHaveLength(2);
    more.click();
    await screen.findByRole('alert');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('1 reading')).toBeNull();
    expect(expired).toHaveBeenCalledTimes(failure === 'unauthorized' ? 1 : 0);
  },
);

test('tenant replacement cancels old work, ignores delayed success and checks metadata again on access changes', async () => {
  const slow = gate();
  const { reader, change, setAccess, setActions } = open(async (q) => {
    if (q.tenantId === 'tenant-a' && q.assetId === 'motor-b')
      await slow.promise;
    const value = {
      kind: 'integer' as const,
      value: q.tenantId === 'tenant-a' ? '999' : '321',
    };
    return { changes: [{ ...reading(q), value }], nextAfter: null };
  });
  await screen.findByText('999 volt');
  const before = vi.mocked(reader.telemetry.history).mock.calls[1]?.[1]?.signal;
  change({ ...scope, tenantId: 'tenant-b' });
  expect(screen.queryByText('999 volt')).toBeNull();
  expect(before?.aborted).toBe(true);
  slow.resolve();
  await waitFor(() => expect(screen.getAllByText('321 volt')).toHaveLength(2));
  expect(screen.queryByText('999 volt')).toBeNull();
  setAccess(2);
  expect(screen.queryByRole('table')).toBeNull();
  await waitFor(() => expect(reader.getAsset).toHaveBeenCalledTimes(9));
  await waitFor(() => expect(screen.getAllByText('321 volt')).toHaveLength(2));
  setActions(['metadata.read']);
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(reader.telemetry.history).toHaveBeenCalledTimes(6);
});

test.each(['duplicate', 'reversed', 'cursor'] as const)(
  'rejects a %s continuation, drops the lane and retries page one only',
  async (kind) => {
    const { reader } = open(async (q) => {
      const item = reading(q);
      const more = {
        ...item,
        interpretation: kind === 'duplicate' ? item.interpretation : 'v1.cc',
        eventAt: kind === 'reversed' ? '500' : '2000',
      };
      return {
        changes: [q.after ? more : item],
        nextAfter: q.after && kind !== 'cursor' ? null : 'v1.ab',
      };
    });
    (
      await screen.findByRole('button', { name: /Load more for motor-a/ })
    ).click();
    await screen.findByRole('alert');
    expect(screen.getAllByText('1 reading')).toHaveLength(1);
    screen.getByRole('button', { name: /Retry/ }).click();
    await waitFor(() =>
      expect(screen.getAllByText('1 reading')).toHaveLength(2),
    );
    const calls = vi.mocked(reader.telemetry.history).mock.calls;
    expect(calls).toHaveLength(4);
    expect(calls[3]?.[0].after).toBeUndefined();
    expect(calls[3]?.[0].assetId).toBe('motor-a');
  },
);

test('removing the originator of a shared definition keeps remaining consumers alive', async () => {
  const pending = gate();
  const { reader, change } = open();
  vi.mocked(reader.getProperty).mockImplementation(
    async (_request, options) => {
      await pending.promise;
      options?.signal?.throwIfAborted();
      return request.property;
    },
  );
  await waitFor(() => expect(reader.getProperty).toHaveBeenCalledTimes(1));
  change({
    ...scope,
    series: [scope.series[1], ['motor-c', 'electrical.voltage', 1]],
  });
  expect(
    vi.mocked(reader.getProperty).mock.calls[0]?.[1]?.signal?.aborted,
  ).toBe(false);
  pending.resolve();
  await waitFor(() => expect(screen.getAllByText('1 reading')).toHaveLength(2));
  expect(reader.getProperty).toHaveBeenCalledTimes(1);
  expect(
    vi.mocked(reader.telemetry.history).mock.calls.map(([r]) => r.assetId),
  ).toEqual(['motor-b', 'motor-c']);
});

test('rejects nonnumeric definitions and reports the affected lane', async () => {
  const { reader } = open();
  vi.mocked(reader.getProperty).mockResolvedValue({
    ...request.property,
    valueKind: 'boolean',
  });
  await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
  expect(reader.telemetry.history).not.toHaveBeenCalled();
});

test('reorders without requests and restarts at page one on refresh or page restoration', async () => {
  const { reader, change } = open(async (q) => ({
    changes: [reading(q)],
    nextAfter: 'v1.ab',
  }));
  await screen.findByRole('table');
  change({ ...scope, series: [scope.series[1], scope.series[0]] });
  expect(screen.getAllByRole('columnheader')[1]?.textContent).toContain(
    'motor-b',
  );
  expect(reader.telemetry.history).toHaveBeenCalledTimes(2);
  screen.getByRole('button', { name: 'Refresh comparison' }).click();
  await waitFor(() =>
    expect(reader.telemetry.history).toHaveBeenCalledTimes(4),
  );
  window.dispatchEvent(
    new PageTransitionEvent('pagehide', { persisted: true }),
  );
  expect(screen.queryByRole('table')).toBeNull();
  window.dispatchEvent(
    new PageTransitionEvent('pageshow', { persisted: true }),
  );
  await waitFor(() =>
    expect(reader.telemetry.history).toHaveBeenCalledTimes(6),
  );
  expect(reader.getAsset).toHaveBeenCalledTimes(9);
});

test('marks unseen times and the last tie as partial while another lane continues', async () => {
  open(async (q) => {
    const first = q.assetId === 'motor-a';
    return {
      changes: [{ ...reading(q), eventAt: first ? '1000' : '2000' }],
      nextAfter: first ? 'v1.aa' : null,
    };
  });
  await waitFor(() => expect(screen.getAllByText('1 reading')).toHaveLength(2));
  expect(screen.getAllByText('Possibly incomplete')).toHaveLength(2);
  expect(screen.getByText('No returned reading')).toBeTruthy();
});

test('unmount aborts active reads and prevents queued requests from reaching the server', async () => {
  const pending = gate();
  const { reader, change, view } = open(async (q) => {
    await pending.promise;
    return { changes: [reading(q)], nextAfter: null };
  });
  change({
    ...scope,
    series: [
      ...scope.series,
      ['motor-c', 'electrical.voltage', 1],
      ['motor-d', 'electrical.voltage', 1],
    ],
  });
  const history = vi.mocked(reader.telemetry.history);
  await waitFor(() => expect(history).toHaveBeenCalledTimes(2));
  view.unmount();
  expect(
    history.mock.calls.every(([, options]) => options?.signal?.aborted),
  ).toBe(true);
  pending.resolve();
  await Promise.all(history.mock.results.map((call) => call.value));
  expect(history).toHaveBeenCalledTimes(2);
});

test('uses the entire UTC interval for independent point plots and preserves an out-of-scale value in text', async () => {
  open(async (q) => {
    const item = reading(q);
    return {
      changes: [
        item,
        {
          ...item,
          interpretation: 'v1.fd',
          eventAt: '2000',
          value: { kind: 'decimal', value: '1e300' },
        },
      ],
      nextAfter: null,
    };
  });
  await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(2));
  for (const chart of screen.getAllByRole('img')) {
    expect(chart.querySelectorAll('circle')).toHaveLength(1);
    expect(chart.querySelector('circle')?.getAttribute('cx')).toBe('333');
    expect(chart.querySelector('polyline')).toBeNull();
  }
  expect(screen.getAllByText('1e300 volt')).toHaveLength(2);
  expect(screen.getAllByText(/outside the drawing range/)).toHaveLength(2);
});

test('keeps 100 distinct ties exact and exposes unseen rows without loading a third page', async () => {
  const { reader } = open(async (q) => {
    if (q.assetId === 'motor-b') return { changes: [], nextAfter: null };
    const item = reading(q);
    const changes = Array.from({ length: 50 }, (_, index) => {
      const i = index + (q.after ? 50 : 0);
      return {
        ...item,
        interpretation: 'v1.' + i.toString(16),
        value: { kind: 'integer' as const, value: '9223372036854775807' },
        source: { ...item.source, outputIndex: i },
      };
    });
    return { changes, nextAfter: q.after ? 'v1.bc' : 'v1.ab' };
  });
  (await screen.findByRole('button', { name: /Load more/ })).click();
  await screen.findByText('100 readings');
  expect(screen.getAllByText('9223372036854775807 volt')).toHaveLength(100);
  expect(screen.getByText('0 readings')).toBeTruthy();
  expect(screen.getByText('Possibly incomplete')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull();
  expect(reader.telemetry.history).toHaveBeenCalledTimes(3);
});

test('missing permission blocks even the root and a rejected root prevents all telemetry', async () => {
  const { setActions, reader } = open();
  setActions(['metadata.read']);
  vi.mocked(reader.getAsset).mockRejectedValue(new RequestFailure('forbidden'));
  expect(screen.getByRole('alert')).toBeTruthy();
  setActions(['metadata.read', 'telemetry.read']);
  await screen.findByText('Access denied.');
  expect(reader.telemetry.history).not.toHaveBeenCalled();
});

test('copies canonical identifiers only and offers a selectable link on clipboard failure', async () => {
  const writeText = vi
    .fn()
    .mockRejectedValueOnce(new Error('blocked'))
    .mockResolvedValue(undefined);
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
  try {
    const { change } = open(async (q) => ({
      changes: [reading(q)],
      nextAfter: 'v1.cc',
    }));
    await screen.findByRole('table');
    const copy = screen.getByRole('button', {
      name: 'Copy investigation link',
    });
    copy.click();
    const fallback = (await screen.findByLabelText(
      'Investigation link',
    )) as HTMLInputElement;
    const url = new URL(fallback.value);
    expect(url.origin).toBe(window.location.origin);
    expect(url.searchParams.getAll('series')).toEqual(
      scope.series.map((ref) => JSON.stringify(ref)),
    );
    expect(url.href).not.toContain('v1.cc');
    expect(url.href).not.toContain('interpretation');
    expect(writeText).toHaveBeenCalledWith(url.href);
    copy.click();
    await screen.findByText('Investigation link copied.');
    change({ ...scope, series: [scope.series[1], scope.series[0]] });
    expect(screen.queryByText('Investigation link copied.')).toBeNull();
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else Reflect.deleteProperty(navigator, 'clipboard');
  }
});

test('Inspect preserves the exact component and hot interpretation while dropping comparison state', async () => {
  const { change } = open();
  change({
    ...scope,
    series: [['motor a+%', 'electrical.voltage', 1], scope.series[1]],
  });
  const link = (await screen.findByRole('link', {
    name: /Inspect motor a\+% electrical.voltage v1/,
  })) as HTMLAnchorElement;
  const target = new URL(link.href);
  expect(decodeURIComponent(target.pathname)).toBe('/assets/motor a+%');
  expect(Object.fromEntries(target.searchParams)).toEqual({
    tenant: 'tenant-a',
    effective_at_ms: '2000',
    known_at_ms: '3000',
    history_start: '0',
    history_end: '3000',
    property: 'electrical.voltage',
    property_version: '1',
    interpretation: reading({ ...request, start: '0', end: '3000', limit: 50 })
      .interpretation,
    interpretation_source: 'hot',
  });
  screen.getAllByText('Evidence')[0]?.click();
  expect(await screen.findByText('Original binding')).toBeTruthy();
  expect(screen.getByText('First knowledge cutoff')).toBeTruthy();
});

test('separates event age at the fixed window end from receipt offset and quality', async () => {
  const end = Date.UTC(2026, 9, 6, 10);
  const event = end - 88 * 60000;
  const { change } = open(async (q) => ({
    changes: [
      {
        ...reading(q),
        eventAt: String(event),
        quality: 'invalid',
        source: {
          ...reading(q).source,
          receivedAt: String(
            event + (q.assetId === 'motor-a' ? 29 * 60000 : -1000),
          ),
        },
      },
    ],
    nextAfter: null,
  }));
  change({ ...scope, start: String(event), end: String(end) });
  expect(
    await screen.findByText(
      'Event age at window end 88 min · Receipt offset 29 min',
    ),
  ).toBeTruthy();
  expect(
    screen.getByText('Event age at window end 88 min · Receipt offset -1 s'),
  ).toBeTruthy();
  expect(screen.getAllByText(/invalid · device_recorded/)).toHaveLength(2);
  expect(
    screen.getByText(/Missing rows cannot establish missed samples/),
  ).toBeTruthy();
});
