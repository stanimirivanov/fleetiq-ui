import { createMemo, createSignal, onCleanup } from 'solid-js';
import type { ComparisonQuery } from '../../../model/comparison-query';
import { useMetadataReader } from '../MetadataReaderProvider';

/** One generation per authenticated review. Reordering only moves keyed lanes. */
export function useReviewOwner(props: { query: ComparisonQuery }) {
  const context = useMetadataReader();
  const [generation, refresh] = createSignal(0);
  const [suspended, suspend] = createSignal(false);
  const hide = () => suspend(true);
  const show = (event: PageTransitionEvent) => {
    if (event.persisted && !suspended()) refresh((n) => n + 1);
    suspend(false);
  };
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', show);
  onCleanup(() => {
    window.removeEventListener('pagehide', hide);
    window.removeEventListener('pageshow', show);
  });
  const scope = createMemo(() => {
    const { tenantId, rootAssetId, effectiveAtMs, knownAtMs, start, end } =
      props.query;
    return JSON.stringify([
      tenantId,
      rootAssetId,
      effectiveAtMs,
      knownAtMs,
      start,
      end,
    ]);
  });
  const allowed = createMemo(() => {
    const actions = context.actions?.();
    return (
      !suspended() &&
      !!context.reader?.telemetry &&
      !context.accessBlock?.() &&
      actions?.includes('metadata.read') &&
      actions.includes('telemetry.read')
    );
  });
  const owner = createMemo(
    () =>
      allowed() && {
        reader: context.reader,
        scope: scope(),
        generation: generation(),
        access: context.accessRevision?.(),
      },
  );
  return { owner, refresh: () => refresh((n) => n + 1) };
}
