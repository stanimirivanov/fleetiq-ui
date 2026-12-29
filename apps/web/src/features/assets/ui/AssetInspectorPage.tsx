import { useLocation, useParams } from '@solidjs/router';
import { createMemo, lazy, Show, Suspense } from 'solid-js';
import { isAssetInspectorSamplePreview } from '../model/asset-preview-url';
import { readComparison } from '../model/comparison-query';
import { ConnectedInspectorView } from './connected/ConnectedInspectorView';

const DevelopmentInspectorContent = import.meta.env.DEV
  ? lazy(() => import('./DevelopmentInspectorContent'))
  : undefined;
const Comparison =
  import.meta.env.VITE_FLEETIQ_COMPARISON === 'true'
    ? lazy(() =>
        import('./connected/comparison/investigation').then((workspace) => ({
          default: workspace.View,
        })),
      )
    : undefined;
const SampleContent = DevelopmentInspectorContent ?? (() => null);

/** Route boundary for an authenticated tenant-scoped inspector or explicit dev preview. */
export function AssetInspectorPage() {
  const params = useParams<{ assetId: string }>();
  const location = useLocation();
  const comparison = createMemo(() =>
    readComparison(location.pathname, location.search),
  );
  const selected = () => {
    const result = comparison();
    return result.kind === 'ready' ? result.query : null;
  };
  const showingSample = () =>
    Boolean(DevelopmentInspectorContent) &&
    isAssetInspectorSamplePreview(location.pathname, location.search);
  return (
    <Show
      when={comparison().kind === 'absent'}
      fallback={
        <Show
          when={Comparison && selected()}
          fallback={
            <section class="grid gap-3">
              <h1 id="page-title" class="text-xl font-semibold">
                {comparison().kind === 'invalid'
                  ? 'Invalid investigation'
                  : 'Comparison unavailable'}
              </h1>
              <p role="status">
                {comparison().kind === 'invalid'
                  ? 'Check the tenant, review times, history interval and selected signals.'
                  : 'Comparison is disabled in this build.'}
              </p>
              <a href="/assets" class="text-accent underline">
                Browse assets
              </a>
            </section>
          }
        >
          {(query) =>
            Comparison && (
              <Suspense fallback={<p role="status">Opening comparison…</p>}>
                <Comparison query={query()} />
              </Suspense>
            )
          }
        </Show>
      }
    >
      <Show
        when={showingSample()}
        fallback={<ConnectedInspectorView assetId={params.assetId} />}
      >
        <Suspense fallback={<p role="status">Opening sample inspector…</p>}>
          <SampleContent assetId={params.assetId} />
        </Suspense>
      </Show>
    </Show>
  );
}
