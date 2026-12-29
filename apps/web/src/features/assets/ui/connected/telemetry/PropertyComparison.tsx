import { createMemo, createSignal, lazy, Show } from 'solid-js';
import type { AssetDetail, PropertyDefinition } from '../../../model/metadata';
import { useMetadataReader } from '../MetadataReaderProvider';
import { ReviewToggle } from '../ReviewToggle';
import type { MetadataWorkspace } from '../useMetadataWorkspace';
import type { usePropertyTelemetry } from './usePropertyTelemetry';

const Start =
  import.meta.env.VITE_FLEETIQ_COMPARISON === 'true'
    ? lazy(() =>
        import('../comparison/investigation').then(({ Start }) => ({
          default: Start,
        })),
      )
    : undefined;

export function PropertyComparison(props: {
  workspace: MetadataWorkspace;
  asset: AssetDetail;
  property: PropertyDefinition;
  model: ReturnType<typeof usePropertyTelemetry>;
}) {
  const context = useMetadataReader();
  const seed = createMemo(() => {
    const scope = props.workspace.query(),
      selection = props.model.ready(),
      actions = context.actions?.();
    if (
      !scope ||
      !selection ||
      !context.reader?.telemetry ||
      context.accessBlock?.() ||
      !actions?.includes('metadata.read') ||
      !actions.includes('telemetry.read') ||
      scope.tenantId !== props.asset.tenantId
    )
      return;
    return {
      scope,
      rootAssetId: props.asset.id,
      window:
        props.workspace.value('history_start') &&
        props.workspace.value('history_end')
          ? { start: selection.start, end: selection.end }
          : undefined,
      switchRequired: Boolean(selection.restore || selection.resolution),
      property: props.property,
      access: context.accessRevision?.(),
    };
  });
  return (
    <Show when={Start && seed()} keyed>
      {(entry) => {
        const [denied, setDenied] = createSignal(false);
        return (
          <Show
            when={!denied()}
            fallback={<p role="alert">Comparison access denied.</p>}
          >
            <ReviewToggle label="Compare signals">
              {(cancel) =>
                Start && (
                  <Start
                    {...entry}
                    cancel={cancel}
                    deny={() => setDenied(true)}
                  />
                )
              }
            </ReviewToggle>
          </Show>
        );
      }}
    </Show>
  );
}
