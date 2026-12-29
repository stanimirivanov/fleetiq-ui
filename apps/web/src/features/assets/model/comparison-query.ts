import { isValidAssetIdentifier } from './asset-catalogue';
import { isDefinitionVersion } from './metadata';
import { readMetadataQuery } from './metadata-query';
import { type PropertyRequest, validHistoryWindow } from './property-evidence';

export type SignalRef = readonly [
  assetId: string,
  propertyId: string,
  version: number,
];
export interface ComparisonDraft {
  readonly tenantId: string;
  readonly rootAssetId: string;
  readonly effectiveAtMs: number;
  readonly knownAtMs: number;
  readonly start: string;
  readonly end: string;
  readonly series: readonly SignalRef[];
}
export type ComparisonSelection =
  | { readonly kind: 'absent' | 'invalid' }
  | { readonly kind: 'ready'; readonly query: ComparisonQuery };

export interface ComparisonQuery extends ComparisonDraft {
  readonly series: readonly [SignalRef, SignalRef, ...SignalRef[]];
}

const linkLimit = 4096;

function portableId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    isValidAssetIdentifier(value) &&
    !/[\uD800-\uDFFF]/u.test(value)
  );
}

function isSignal(ref: unknown): ref is SignalRef {
  if (!Array.isArray(ref) || ref.length !== 3) return false;
  const [asset, property, version] = ref;
  return (
    portableId(asset) &&
    portableId(property) &&
    typeof version === 'number' &&
    isDefinitionVersion(version)
  );
}

function validSeries(series: readonly SignalRef[]) {
  return (
    series.length <= 4 &&
    series.every(isSignal) &&
    new Set(series.map((ref) => JSON.stringify(ref))).size === series.length
  );
}

type SelectionEdit =
  | { kind: 'add'; signal: PropertyRequest }
  | { kind: 'move'; index: number; to: number }
  | { kind: 'remove'; index: number };

/** Drafts can be incomplete. Metadata and telemetry still require independent reads. */
export function editComparison(
  draft: ComparisonDraft,
  edit: SelectionEdit,
): ComparisonDraft | null {
  const series = [...draft.series];
  if (edit.kind === 'add') {
    const { tenantId, assetId, property } = edit.signal;
    if (
      tenantId !== draft.tenantId ||
      (property.valueKind !== 'decimal' && property.valueKind !== 'integer')
    )
      return null;
    series.push([assetId, property.id, property.version]);
  } else {
    const selected = series[edit.index];
    if (!selected || !Number.isInteger(edit.index)) return null;
    series.splice(edit.index, 1);
    if (edit.kind === 'move') {
      if (!Number.isInteger(edit.to) || edit.to < 0 || edit.to > series.length)
        return null;
      series.splice(edit.to, 0, selected);
    }
  }
  return validSeries(series) ? { ...draft, series } : null;
}

function validSelection(query: ComparisonDraft): query is ComparisonQuery {
  const { series, effectiveAtMs, knownAtMs, start, end } = query;
  if (
    !portableId(query.tenantId) ||
    !portableId(query.rootAssetId) ||
    query.rootAssetId === '.' ||
    query.rootAssetId === '..'
  )
    return false;
  if (
    ![effectiveAtMs, knownAtMs].every(
      (ms) => Number.isSafeInteger(ms) && !Object.is(ms, -0),
    ) ||
    start === '-0' ||
    end === '-0' ||
    !validHistoryWindow(start, end)
  )
    return false;
  return series.length >= 2 && validSeries(series);
}

export function comparisonHref(query: ComparisonDraft): string | null {
  if (!validSelection(query)) return null;
  return encodeComparison(query);
}
function encodeComparison(query: ComparisonQuery): string | null {
  const params = new URLSearchParams({
    tenant: query.tenantId,
    effective_at_ms: String(query.effectiveAtMs),
    known_at_ms: String(query.knownAtMs),
    compare: 'v1',
    history_start: query.start,
    history_end: query.end,
  });
  for (const ref of query.series) params.append('series', JSON.stringify(ref));
  const href = `/assets/${encodeURIComponent(query.rootAssetId)}?${params}`;
  return href.length <= linkLimit ? href : null;
}

const singletons = new Set([
  'tenant',
  'effective_at_ms',
  'known_at_ms',
  'compare',
  'history_start',
  'history_end',
]);

export function readComparison(
  pathname: string,
  search: string,
): ComparisonSelection {
  const params = new URLSearchParams(search);
  if (
    !['compare', 'series', 'investigate', 'trial', 'variant'].some((key) =>
      params.has(key),
    )
  )
    return { kind: 'absent' };
  if (new TextEncoder().encode(pathname + search).length > linkLimit)
    return { kind: 'invalid' };
  if (params.get('compare') !== 'v1') return { kind: 'invalid' };
  for (const key of params.keys()) {
    if (
      key !== 'series' &&
      (!singletons.has(key) || params.getAll(key).length !== 1)
    )
      return { kind: 'invalid' };
  }
  const scope = readMetadataQuery(search);
  const start = params.get('history_start'),
    end = params.get('history_end');
  const root = /^\/assets\/([^/]+)$/.exec(pathname)?.[1];
  if (!root || scope.kind !== 'ready' || !start || !end)
    return { kind: 'invalid' };
  try {
    // URLSearchParams alone replaces malformed UTF-8, changing the requested identity.
    decodeURIComponent(search);
    const { tenantId, effectiveAtMs, knownAtMs } = scope.query;
    const series: SignalRef[] = [];
    for (const raw of params.getAll('series')) {
      const ref: unknown = JSON.parse(raw);
      if (!isSignal(ref) || JSON.stringify(ref) !== raw)
        return { kind: 'invalid' };
      series.push(ref);
    }
    const query = {
      tenantId,
      rootAssetId: decodeURIComponent(root),
      effectiveAtMs,
      knownAtMs,
      start,
      end,
      series,
    };
    return validSelection(query) && encodeComparison(query)
      ? { kind: 'ready', query }
      : { kind: 'invalid' };
  } catch {
    return { kind: 'invalid' };
  }
}
