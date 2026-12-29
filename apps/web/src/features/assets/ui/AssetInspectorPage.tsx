import { useLocation, useParams } from '@solidjs/router';
import { createMemo, lazy, Show, Suspense } from 'solid-js';
import { isAssetInspectorSamplePreview } from '../model/asset-preview-url';
import { readComparison } from '../model/comparison-query';
import { ConnectedInspectorView } from './connected/ConnectedInspectorView';

const DevelopmentInspectorContent = import.meta.env.DEV
  ? lazy(() => import('./DevelopmentInspectorContent'))
  : undefined;
const SampleContent = DevelopmentInspectorContent ?? (() => null);

/** Route boundary for an authenticated tenant-scoped inspector or explicit dev preview. */
export function AssetInspectorPage() {
  const params = useParams<{ assetId: string }>();
  const location = useLocation();
  const comparison = createMemo(() =>
    readComparison(location.pathname, location.search),
  );
  const showingSample = () =>
    Boolean(DevelopmentInspectorContent) &&
    isAssetInspectorSamplePreview(location.pathname, location.search);
  return (
    <Show
      when={comparison().kind === 'absent'}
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
              : 'This version of FleetIQ cannot display multi-signal investigations yet.'}
          </p>
          <a href="/assets" class="text-accent underline">
            Browse assets
          </a>
        </section>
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
