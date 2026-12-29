import { createMemoryHistory, MemoryRouter, Route } from '@solidjs/router';
import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { RequestFailure } from '#shared/model';
import {
  type ComparisonDraft,
  readComparison,
} from '../../../model/comparison-query';
import type { MetadataReader } from '../../../model/metadata';
import { MetadataReaderProvider } from '../MetadataReaderProvider';
import { ComparisonEditor } from './ComparisonEditor';
import { ComparisonLauncher } from './ComparisonLauncher';

afterEach(cleanup);
const initial: ComparisonDraft = {
  tenantId: 'rail',
  rootAssetId: '417',
  effectiveAtMs: 1791280800000,
  knownAtMs: 1791280800100,
  start: '1791279420000',
  end: '1791279780000',
  series: [['motor-a', 'temperature', 1]],
};
function mount(draft = initial) {
  const reader: MetadataReader = {
    listPage: vi.fn(),
    listRelationships: vi.fn(),
    getRelationshipType: vi.fn(),
    listSourceBindings: vi.fn(),
    listTargetBindings: vi.fn(),
    getAsset: vi.fn(async (q) => ({
      id: q.assetId,
      tenantId: q.tenantId,
      name: 'Battery',
      assetType: { id: 'bms', version: 2 },
      externalIdentifiers: [],
    })),
    getAssetType: vi.fn(async (q) => ({
      ...q,
      name: 'BMS',
      supportedProperties: [
        { id: 'voltage', version: 2 },
        { id: 'state', version: 3 },
      ],
    })),
    getProperty: vi.fn(async (q) => ({
      ...q,
      name: q.id,
      valueKind: q.id === 'state' ? ('text' as const) : ('decimal' as const),
      canonicalUnit: 'V',
    })),
  };
  const apply = vi.fn(),
    close = vi.fn(),
    deny = vi.fn();
  render(() => (
    <MetadataReaderProvider reader={reader}>
      <ComparisonEditor
        initial={draft}
        apply={apply}
        cancel={close}
        deny={deny}
      />
    </MetadataReaderProvider>
  ));
  return { reader, apply, close, deny, user: userEvent.setup() };
}
test('explicit same-tenant lookup adds a supported version, reorders, removes and commits just the validated selection', async () => {
  const { reader, apply, user } = mount();
  const button = screen.getByRole('button', { name: 'Apply comparison' });
  expect(button.hasAttribute('disabled')).toBe(true);
  const asset = screen.getByLabelText('Asset ID');
  await user.clear(asset);
  await user.type(asset, 'bms');
  expect(reader.getAsset).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Look up asset' }));
  expect(reader.getAsset).toHaveBeenCalledWith(
    { tenantId: 'rail', assetId: 'bms' },
    expect.anything(),
  );
  await screen.findByText(/decimal · V/);
  await user.click(screen.getByRole('button', { name: 'Add signal' }));
  await user.click(
    screen.getByRole('button', { name: /Move bms voltage v2 up/ }),
  );
  await user.click(button);
  const url = new URL(apply.mock.calls[0]?.[0], 'https://test.invalid');
  expect(readComparison(url.pathname, url.search)).toEqual({
    kind: 'ready',
    query: { ...initial, series: [['bms', 'voltage', 2], ...initial.series] },
  });
  await user.click(
    screen.getByRole('button', { name: 'Remove motor-a temperature v1' }),
  );
  expect(button.hasAttribute('disabled')).toBe(true);
});

test('accepts exact UTC or epoch, freezes presets and never navigates the draft on invalid time', async () => {
  const { user, apply } = mount({
    ...initial,
    series: [...initial.series, ['bms', 'voltage', 2]],
  });
  const start = screen.getByLabelText('Start (inclusive)') as HTMLInputElement;
  const end = screen.getByLabelText('End (exclusive)') as HTMLInputElement;
  const button = screen.getByRole('button', { name: 'Apply comparison' });
  await user.clear(start);
  await user.type(start, '2026-02-31T09:37:00.000Z');
  expect(button.hasAttribute('disabled')).toBe(true);
  await user.clear(start);
  await user.type(start, '2026-10-06T09:37:00.000Z');
  await user.click(button);
  expect(apply.mock.calls[0]?.[0]).toContain('history_start=1791279420000');
  await user.click(screen.getByRole('button', { name: '6 hours' }));
  expect(BigInt(end.value) - BigInt(start.value)).toBe(21600000n);
  await user.clear(end);
  await user.type(end, '9223372036854775808');
  expect(button.hasAttribute('disabled')).toBe(true);
});

test('rejects duplicate, text and fifth signals and clears the lookup on denial', async () => {
  const { user, reader, deny } = mount({
    ...initial,
    series: [...initial.series, ['bms', 'voltage', 2], ['motor-b', 'speed', 1]],
  });

  async function lookup(id: string) {
    const input = screen.getByLabelText('Asset ID');
    await user.clear(input);
    await user.type(input, id);
    await user.click(screen.getByRole('button', { name: 'Look up asset' }));
  }
  await lookup('bms');
  await user.click(await screen.findByText('Add signal'));
  expect(screen.getByRole('alert').textContent).toContain('different');
  await user.selectOptions(
    screen.getByLabelText('Property and definition version'),
    '["state",3]',
  );
  await screen.findByText('Choose a numeric property.');
  expect(screen.queryByText('Add signal')).toBeNull();
  await lookup('other');
  await user.click(await screen.findByText('Add signal'));
  expect(screen.queryByText('Add signal')).toBeNull();
  await user.click(
    screen.getByRole('button', { name: 'Remove other voltage v2' }),
  );
  vi.mocked(reader.getAsset).mockRejectedValue(new RequestFailure('forbidden'));
  await lookup('denied');
  await waitFor(() => expect(deny).toHaveBeenCalled());
});

test('leaving archive review requires an explicit switch and cancellation keeps the original query', async () => {
  const user = userEvent.setup();
  const history = createMemoryHistory();
  const path = '/assets/417?tenant=rail&history_manifest=1';
  history.set({ value: path });
  render(() => (
    <MemoryRouter history={history}>
      <Route
        path="/assets/:id"
        component={() => (
          <ComparisonLauncher
            initial={initial}
            switchRequired
            label="Compare signals"
            deny={vi.fn()}
          />
        )}
      />
    </MemoryRouter>
  ));
  const trigger = screen.getByRole('button', { name: 'Compare signals' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  await user.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  expect(screen.queryByLabelText('Start (inclusive)')).toBeNull();
  await user.click(screen.getByText('Switch to hot history'));
  expect(
    (screen.getByLabelText('Start (inclusive)') as HTMLInputElement).value,
  ).toBe(initial.start);
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(document.activeElement).toBe(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(history.get()).toBe(path);
  await user.click(trigger);
  expect(screen.queryByLabelText('Start (inclusive)')).toBeNull();
  expect(screen.getByText('Switch to hot history')).toBeTruthy();
});
