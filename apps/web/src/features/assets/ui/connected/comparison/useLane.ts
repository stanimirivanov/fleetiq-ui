import { createMemo, createSignal } from 'solid-js';
import { RequestFailure } from '#shared/model';
import type { SignalRef } from '../../../model/comparison-query';
import { evidenceOrder } from '../../../model/evidence-order';
import type { PropertyHistory } from '../../../model/property-evidence';
import { useTelemetryRead } from '../telemetry/useTelemetryRead';
import type { comparisonReads } from './reads';

/** Each page is validated by the HTTP adapter. Verify the seam across pages here. */
function append(first: PropertyHistory | undefined, page: PropertyHistory) {
  if (!first) return page;
  const last = first.changes.at(-1),
    next = page.changes[0];
  const seen = new Set(first.changes.map((c) => c.interpretation));
  if (
    !last ||
    first.nextAfter === page.nextAfter ||
    (next && evidenceOrder(last, next) >= 0) ||
    page.changes.some((c) => seen.has(c.interpretation))
  )
    throw new RequestFailure('invalid-response');
  return { ...page, changes: [...first.changes, ...page.changes] };
}

export function useLane(
  reads: ReturnType<typeof comparisonReads>,
  ref: SignalRef,
) {
  const [after, setAfter] = createSignal<string>();
  let buffer: PropertyHistory | undefined;
  const result = useTelemetryRead(
    () => ({ ref, after: after() }),
    async (_reader, query, { signal }) => {
      const prior = buffer;
      buffer = undefined;
      const page = await reads.read(
        query.ref,
        signal ?? AbortSignal.abort(),
        query.after,
      );
      return { ...append(prior, page), retrieved: new Date().toISOString() };
    },
  );
  const page = createMemo(() => {
    const state = result.state();
    return state.kind === 'ready' ? state.value : undefined;
  });
  return {
    ref,
    page,
    state: result.state,
    next: () => {
      const first = page();
      if (!after() && first?.nextAfter) {
        buffer = first;
        setAfter(first.nextAfter);
      }
    },
    more: () => !after() && page()?.nextAfter,
    retry: () => (after() ? setAfter(undefined) : result.retry()),
  };
}
export type Lane = ReturnType<typeof useLane>;
