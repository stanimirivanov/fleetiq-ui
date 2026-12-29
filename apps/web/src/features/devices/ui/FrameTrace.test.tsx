import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, expect, test, vi } from 'vitest';
import { RequestFailure } from '#shared/model';
import { diagnosticsEvidence } from '../fixtures/evidence';
import type { DeviceGateway } from '../model/devices';
import { DeviceProvider } from './DeviceProvider';
import { FrameTrace } from './FrameTrace';

afterEach(cleanup);
const source = {
  deviceId: 'logger',
  messageId: 'frame-064',
  packageId: 'teltonika.avl',
  packageVersion: '1',
  receivedAt: '1700000000000',
};
function mount(overrides: Partial<typeof source> = {}) {
  const [actions, setActions] = createSignal(['telemetry.read']);
  const diagnostics = vi
    .fn<DeviceGateway['diagnostics']>()
    .mockResolvedValue(diagnosticsEvidence(true));
  render(() => (
    <DeviceProvider
      gateway={{ diagnostics } as unknown as DeviceGateway}
      actions={actions}
      onUnauthorized={() => {}}
      tenantControl={() => null}
    >
      <FrameTrace tenant="rail" source={{ ...source, ...overrides }} />
    </DeviceProvider>
  ));
  return { diagnostics, setActions };
}
function load() {
  fireEvent.click(screen.getByRole('button', { name: 'Check recent frames' }));
}
test('only an authorized explicit check reads the device, and revoked evidence disappears', async () => {
  const { diagnostics, setActions } = mount();
  expect(screen.getByText(/protocol.manage/)).toBeTruthy();
  setActions(['protocol.manage', 'telemetry.read']);
  expect(diagnostics).not.toHaveBeenCalled();
  load();
  expect(await screen.findByText(/Matched frame · decoded/)).toBeTruthy();
  expect(diagnostics).toHaveBeenCalledWith(
    { tenant: 'rail', device: 'logger' },
    expect.objectContaining({ signal: expect.anything() }),
  );
  setActions(['telemetry.read']);
  expect(screen.queryByText(/Matched frame/)).toBeNull();
});
test.each([
  { messageId: 'old' },
  { packageId: 'wrong' },
  { packageVersion: '2' },
  { receivedAt: '1700000000001' },
])('never matches a different identity or receipt %o', async (overrides) => {
  const { setActions } = mount(overrides);
  setActions(['protocol.manage', 'telemetry.read']);
  load();
  expect(await screen.findByText(/Older frames omitted/)).toBeTruthy();
  expect(screen.queryByText(/Matched frame/)).toBeNull();
});
test('distinguishes denial from empty evidence and allows an explicit retry', async () => {
  const { setActions, diagnostics } = mount();
  diagnostics
    .mockRejectedValueOnce(new RequestFailure('forbidden'))
    .mockResolvedValueOnce(diagnosticsEvidence());
  setActions(['protocol.manage', 'telemetry.read']);
  load();
  expect(await screen.findByText(/Access denied/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh evidence' }));
  expect(await screen.findByText(/No exact frame/)).toBeTruthy();
});

test('withdrawing the grant cancels an active lookup and drops late evidence', async () => {
  const { setActions, diagnostics } = mount();
  type Snapshot = ReturnType<typeof diagnosticsEvidence>;
  let finish!: (value: Snapshot) => void;
  const late = new Promise<Snapshot>((resolve) => {
    finish = resolve;
  });
  diagnostics.mockReturnValueOnce(late);
  setActions(['protocol.manage', 'telemetry.read']);
  load();
  const signal = diagnostics.mock.calls[0]?.[1]?.signal;
  expect(signal?.aborted).toBe(false);
  setActions(['telemetry.read']);
  expect(signal?.aborted).toBe(true);
  finish(diagnosticsEvidence(true));
  await late;
  setActions(['protocol.manage', 'telemetry.read']);
  expect(screen.queryByText(/Matched frame/)).toBeNull();
  expect(diagnostics).toHaveBeenCalledTimes(1);
});
