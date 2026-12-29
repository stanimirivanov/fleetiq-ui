import { createSignal, Show } from 'solid-js';
import { buttonClass, ReadNotice } from './DevicePrimitives';
import { useDevices } from './DeviceProvider';
import { useDeviceRead } from './useDeviceRead';

interface FrameSelection {
  tenant: string;
  source: {
    deviceId: string;
    messageId: string;
    packageId: string;
    packageVersion: string;
    receivedAt: string;
  };
}
export function FrameTrace(props: FrameSelection) {
  const devices = useDevices();
  return (
    <Show
      when={devices.actions()?.includes('protocol.manage')}
      fallback={<p>Frame checks require protocol.manage.</p>}
    >
      <Lookup {...props} />
    </Show>
  );
}
function Lookup(props: FrameSelection) {
  const context = useDevices();
  const [asked, ask] = createSignal(false);
  const read = useDeviceRead(
    () =>
      asked() ? { tenant: props.tenant, device: props.source.deviceId } : null,
    (scope, options) => context.gateway.diagnostics(scope, options),
  );
  function result() {
    const state = read.state();
    if (state.kind !== 'ready') return;
    const source = props.source;
    const frame = state.value.frames.find(
      (f) =>
        f.message_id === source.messageId &&
        f.package_id === source.packageId &&
        f.package_version === source.packageVersion &&
        String(f.received_at_ms) === source.receivedAt,
    );
    return frame
      ? `Matched frame · ${frame.processing}. Gateway residence unknown.`
      : state.value.coverage.frames_truncated
        ? 'No exact frame in this sample. Older frames omitted.'
        : 'No exact frame in this sample.';
  }
  return (
    <div>
      <Show when={!asked()}>
        <button type="button" class={buttonClass} onClick={() => ask(true)}>
          Check recent frames
        </button>
      </Show>
      <ReadNotice state={read.state()} retry={read.refresh} />
      <p role="status">{result()}</p>
    </div>
  );
}
