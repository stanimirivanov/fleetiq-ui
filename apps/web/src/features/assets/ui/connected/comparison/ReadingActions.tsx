import { createSignal, Show } from 'solid-js';
import type { ComparisonQuery } from '../../../model/comparison-query';
import type { PropertyEvidence } from '../../../model/property-evidence';
import { useMetadataReader } from '../MetadataReaderProvider';
import { ProvenanceEvidence } from '../telemetry/ProvenanceEvidence';

function inspection(query: ComparisonQuery, item: PropertyEvidence) {
  if (
    item.assetId === '.' ||
    item.assetId === '..' ||
    item.tenantId !== query.tenantId
  )
    return;
  const params = new URLSearchParams({
    tenant: query.tenantId,
    effective_at_ms: String(query.effectiveAtMs),
    known_at_ms: String(query.knownAtMs),
    property: item.propertyId,
    property_version: String(item.propertyVersion),
    history_start: query.start,
    history_end: query.end,
    interpretation: item.interpretation,
    interpretation_source: 'hot',
  });
  return `/assets/${encodeURIComponent(item.assetId)}?${params}`;
}
export function ReadingActions(props: {
  query: ComparisonQuery;
  item: PropertyEvidence;
}) {
  const context = useMetadataReader();
  const [expanded, expand] = createSignal(false);
  const label = () =>
    `${props.item.assetId} ${props.item.propertyId} v${props.item.propertyVersion} · ${props.item.eventAt} ms · output ${props.item.source.outputIndex}`;
  return (
    <div class="grid gap-1 text-xs">
      <Show when={inspection(props.query, props.item)}>
        {(href) => (
          <a
            class="text-accent underline"
            aria-label={`Inspect ${label()}`}
            href={href()}
          >
            Inspect
          </a>
        )}
      </Show>
      <details onToggle={(event) => expand(event.currentTarget.open)}>
        <summary
          class="cursor-pointer text-accent"
          aria-label={`Evidence for ${label()}`}
        >
          Evidence
        </summary>
        <Show when={expanded()}>
          <ProvenanceEvidence change={props.item} />
          {context.frameTrace?.({
            tenant: props.item.tenantId,
            source: props.item.source,
          })}
        </Show>
      </details>
    </div>
  );
}
