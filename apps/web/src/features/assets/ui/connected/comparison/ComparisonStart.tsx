import {
  type ComparisonDraft,
  editComparison,
} from '../../../model/comparison-query';
import type { PropertyDefinition } from '../../../model/metadata';
import type { MetadataQuery } from '../../../model/metadata-query';
import { ComparisonSettings } from './ComparisonLauncher';

export default function ComparisonStart(props: {
  scope: MetadataQuery;
  rootAssetId: string;
  window: { start: string; end: string } | undefined;
  switchRequired: boolean;
  property: PropertyDefinition;
  deny: () => void;
  cancel: () => void;
}) {
  const { tenantId, effectiveAtMs, knownAtMs } = props.scope;
  const { rootAssetId } = props;
  const empty: ComparisonDraft = {
    tenantId,
    effectiveAtMs,
    knownAtMs,
    rootAssetId,
    series: [],
    start: props.window?.start ?? String(BigInt(effectiveAtMs) - 21600000n),
    end: props.window?.end ?? String(effectiveAtMs),
  };
  const selected = editComparison(empty, {
    kind: 'add',
    signal: { tenantId, assetId: rootAssetId, property: props.property },
  });
  return (
    <ComparisonSettings
      initial={selected ?? empty}
      switchRequired={props.switchRequired}
      deny={props.deny}
      cancel={props.cancel}
    />
  );
}
