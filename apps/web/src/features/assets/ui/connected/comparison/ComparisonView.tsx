import { createMemo, createSignal, For, mapArray, Show } from 'solid-js';
import type {
  ComparisonQuery,
  SignalRef,
} from '../../../model/comparison-query';
import { evidenceTime } from '../../../model/property-evidence';
import { metadataButtonClass } from '../MetadataPanel';
import { MetadataReadContent } from '../MetadataReadContent';
import { useMetadataReader } from '../MetadataReaderProvider';
import { useMetadataRead } from '../useMetadataRead';
import { ComparisonLauncher } from './ComparisonLauncher';
import { Matrix } from './Matrix';
import { comparisonReads } from './reads';
import { ShareInvestigation } from './ShareInvestigation';
import { Summary } from './Summary';
import { useLane } from './useLane';
import { useReviewOwner } from './useReviewOwner';

export default function ComparisonView(props: { query: ComparisonQuery }) {
  const context = useMetadataReader();

  const { owner, refresh } = useReviewOwner(props);
  return (
    <section class="grid min-w-0 gap-4">
      <h1 id="page-title" class="text-xl font-semibold">
        Compare signals
      </h1>
      <Show
        when={owner()}
        keyed
        fallback={
          <p role="alert">
            {context.accessBlock?.() ??
              'Metadata and telemetry access required.'}
          </p>
        }
      >
        {(_owner) => <Workspace query={props.query} refresh={refresh} />}
      </Show>
    </section>
  );
}

function Workspace(props: { query: ComparisonQuery; refresh: () => void }) {
  const context = useMetadataReader();
  const [denied, setDenied] = createSignal<'forbidden' | 'unauthorized'>();
  const deny = (failure: 'forbidden' | 'unauthorized') => {
    if (denied()) return;
    setDenied(failure);
    if (failure === 'unauthorized') context.onUnauthorized?.();
  };
  return (
    <Show
      when={!denied()}
      fallback={
        <p role="alert">
          {denied() === 'forbidden' ? 'Access denied.' : 'Sign in again.'}
        </p>
      }
    >
      <Show when={context.reader} keyed>
        {(reader) => {
          const reads = comparisonReads(reader, props.query, deny);
          const root = useMetadataRead(
            () => props.query.rootAssetId,
            (_reader, _id, { signal }) =>
              reads.root(signal ?? AbortSignal.abort()),
          );
          return (
            <MetadataReadContent
              state={root.state()}
              label="root asset"
              retry={root.retry}
            >
              {() => (
                <>
                  <button
                    type="button"
                    class={metadataButtonClass}
                    onClick={props.refresh}
                  >
                    Refresh comparison
                  </button>
                  <ComparisonLauncher
                    label="Edit signals"
                    initial={props.query}
                    deny={() => deny('forbidden')}
                  />
                  <Results reads={reads} query={props.query} />
                </>
              )}
            </MetadataReadContent>
          );
        }}
      </Show>
    </Show>
  );
}

function Results(props: {
  query: ComparisonQuery;
  reads: ReturnType<typeof comparisonReads>;
}) {
  const lanes = createMemo(
    mapArray(
      () => props.query.series.map((ref) => JSON.stringify(ref)),
      (key) => useLane(props.reads, JSON.parse(key) as SignalRef),
    ),
  );
  return (
    <>
      <p class="text-sm">
        {props.query.tenantId} · {props.query.rootAssetId} ·{' '}
        {evidenceTime(props.query.start)} to {evidenceTime(props.query.end)}{' '}
        (exclusive)
      </p>
      <p class="text-xs text-muted">
        Hot history only. Each signal has its own vertical scale. Asset IDs do
        not establish component membership. Later readings can change this
        comparison. Receipt offset is receipt minus event time. Missing rows
        cannot establish missed samples or current condition.
      </p>
      <ShareInvestigation query={props.query} />
      <div class="grid min-w-0 gap-3">
        <For each={lanes()}>
          {(lane) => <Summary query={props.query} lane={lane} />}
        </For>
      </div>
      <Matrix query={props.query} lanes={lanes()} />
    </>
  );
}
