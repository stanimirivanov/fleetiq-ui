import { createMemo, For, Show } from 'solid-js';
import type { ComparisonQuery } from '../../../model/comparison-query';
import { comparisonPoints } from '../../../model/evidence-chart';
import type { PropertyEvidence } from '../../../model/property-evidence';
import { MetadataPanel, metadataButtonClass } from '../MetadataPanel';
import { EvidenceReadContent } from '../telemetry/EvidenceReadContent';
import type { Lane } from './useLane';

export function Summary(props: { lane: Lane; query: ComparisonQuery }) {
  const {
    ref: [asset, id, version],
    state,
    retry,
    next,
    more,
  } = props.lane;
  const notice = () => {
    const result = state();
    if (result.kind !== 'error') return;
    if (result.reason === 'throttled')
      return 'Too many requests. Wait before retrying.';
    if (result.reason === 'timeout')
      return 'The request timed out. Retry when the service recovers.';
    if (result.failure === 'unavailable' && !navigator.onLine)
      return 'You are offline. Reconnect before retrying.';
  };
  const title = `${asset} ${id} v${version}`;
  return (
    <MetadataPanel title={title}>
      <Show
        when={!notice()}
        fallback={
          <div role="alert">
            <p>{notice()}</p>
            <button class={metadataButtonClass} type="button" onClick={retry}>
              Retry series
            </button>
          </div>
        }
      >
        <EvidenceReadContent state={state()} label="series" retry={retry}>
          {(page) => (
            <div class="grid gap-2 text-sm">
              <p>
                {page.changes.length === 1
                  ? '1 reading'
                  : `${page.changes.length} readings`}
              </p>
              <Plot query={props.query} changes={page.changes} name={title} />
              <p class="text-xs text-muted">Read at {page.retrieved}</p>
              <Show when={page.nextAfter}>
                <p>
                  Partial results. More readings may share the last event time.
                </p>
                <Show
                  when={more()}
                  fallback={
                    <p>
                      Page limit reached. Narrow the interval or inspect this
                      signal separately.
                    </p>
                  }
                >
                  <button
                    type="button"
                    class={metadataButtonClass}
                    onClick={next}
                    aria-label={`Load more for ${title}`}
                  >
                    Load more
                  </button>
                </Show>
              </Show>
            </div>
          )}
        </EvidenceReadContent>
      </Show>
    </MetadataPanel>
  );
}

function Plot(props: {
  changes: readonly PropertyEvidence[];
  query: ComparisonQuery;
  name: string;
}) {
  const points = createMemo(() =>
    comparisonPoints(props.changes, props.query.start, props.query.end),
  );
  return (
    <>
      <Show when={points().length}>
        <svg
          role="img"
          aria-label={`${props.name} · ${props.changes[0]?.unit ?? 'no unit'} · exact readings in the table`}
          viewBox="-10 0 1020 200"
          class="w-full text-accent"
        >
          <title>{props.name} by event time</title>
          <For each={points()}>
            {(p) => (
              <circle
                cx={p.x}
                cy={p.y}
                r="7"
                stroke="currentColor"
                stroke-width="3"
                fill={p.item.quality === 'good' ? 'currentColor' : 'none'}
              />
            )}
          </For>
        </svg>
        <p class="text-xs text-muted">
          {props.changes[0]?.unit ?? 'No unit'} · Hollow points mark uncertain
          or invalid quality. Coincident points share a position.
        </p>
      </Show>
      <Show when={points().length < props.changes.length}>
        <p>Values outside the drawing range remain in the table.</p>
      </Show>
    </>
  );
}
