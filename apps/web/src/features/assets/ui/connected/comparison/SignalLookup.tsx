import { createEffect, createSignal, Show } from 'solid-js';
import { isValidAssetIdentifier } from '../../../model/asset-catalogue';
import type { DefinitionRef } from '../../../model/metadata';
import type { PropertyRequest } from '../../../model/property-evidence';
import { metadataButtonClass, metadataInputClass } from '../MetadataPanel';
import { MetadataReadContent } from '../MetadataReadContent';
import { PropertyChooser } from '../telemetry/PropertyChooser';
import { useMetadataRead } from '../useMetadataRead';

export function SignalLookup(props: {
  tenantId: string;
  root: string;
  add: (signal: PropertyRequest) => void;
  deny: () => void;
}) {
  const [id, setId] = createSignal(props.root);
  const [asset, setAsset] = createSignal<string>();
  const [choice, choose] = createSignal<DefinitionRef>();
  const type = useMetadataRead(
    () => {
      const assetId = asset();
      return assetId ? { tenantId: props.tenantId, assetId } : null;
    },
    async (reader, request, options) => {
      const detail = await reader.getAsset(request, options);
      options.signal?.throwIfAborted();
      return reader.getAssetType(
        { tenantId: request.tenantId, ...detail.assetType },
        options,
      );
    },
  );
  const selection = () => {
    const state = type.state();
    return state.kind === 'ready'
      ? (choice() ?? state.value.supportedProperties[0])
      : undefined;
  };
  const property = useMetadataRead(
    () => {
      const ref = selection();
      return ref
        ? { id: ref.id, version: ref.version, tenantId: props.tenantId }
        : null;
    },
    (reader, ref, options) => reader.getProperty(ref, options),
  );
  createEffect(() => {
    for (const state of [type.state(), property.state()]) {
      if (
        state.kind === 'error' &&
        (state.failure === 'forbidden' || state.failure === 'unauthorized')
      )
        props.deny();
    }
  });
  return (
    <div class="grid min-w-0 gap-3">
      <form
        class="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (isValidAssetIdentifier(id())) setAsset(id());
        }}
      >
        <label class="grid min-w-0 flex-1 gap-1 text-xs">
          Asset ID
          <input
            class={metadataInputClass}
            value={id()}
            onInput={(e) => {
              setAsset(undefined);
              choose(undefined);
              setId(e.currentTarget.value);
            }}
          />
        </label>
        <button
          class={metadataButtonClass}
          disabled={!isValidAssetIdentifier(id())}
          type="submit"
        >
          Look up asset
        </button>
      </form>
      <Show when={asset()}>
        {(assetId) => (
          <MetadataReadContent
            state={type.state()}
            label="asset type"
            retry={type.retry}
          >
            {(definition) => (
              <Show
                when={definition.supportedProperties.length}
                fallback={<p role="status">No declared properties.</p>}
              >
                <PropertyChooser
                  properties={definition.supportedProperties}
                  selected={selection() ?? null}
                  choose={choose}
                />
                <MetadataReadContent
                  state={property.state()}
                  label="property definition"
                  retry={property.retry}
                >
                  {(value) => (
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="break-all text-sm">
                        {assetId()} · {value.id} v{value.version} ·{' '}
                        {value.valueKind} · {value.canonicalUnit ?? 'no unit'}
                      </p>
                      <Show
                        when={
                          value.valueKind === 'decimal' ||
                          value.valueKind === 'integer'
                        }
                        fallback={
                          <p role="status">Choose a numeric property.</p>
                        }
                      >
                        <button
                          type="button"
                          class={metadataButtonClass}
                          onClick={() =>
                            props.add({
                              tenantId: props.tenantId,
                              assetId: assetId(),
                              property: value,
                            })
                          }
                        >
                          Add signal
                        </button>
                      </Show>
                    </div>
                  )}
                </MetadataReadContent>
              </Show>
            )}
          </MetadataReadContent>
        )}
      </Show>
    </div>
  );
}
