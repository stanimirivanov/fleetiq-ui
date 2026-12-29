import { RequestFailure } from '#shared/model';
import type {
  ComparisonQuery,
  SignalRef,
} from '../../../model/comparison-query';
import type {
  AssetTypeDefinition,
  MetadataReader,
  PropertyDefinition,
} from '../../../model/metadata';
import type { TelemetryReader } from '../../../model/property-evidence';
import { readQueue, shared } from './readQueue';

type Ports = MetadataReader & { telemetry?: TelemetryReader };

export function comparisonReads(
  reader: Ports,
  query: ComparisonQuery,
  deny: Parameters<typeof readQueue>[0],
) {
  const run = readQueue(deny);
  const { tenantId, rootAssetId, start, end } = query;
  const assets = shared<AssetTypeDefinition>(),
    types = shared<AssetTypeDefinition>(),
    properties = shared<PropertyDefinition>();
  const typeFor = (assetId: string, signal: AbortSignal) =>
    assets(assetId, signal, async (signal) => {
      const { assetType } = await run(signal, () =>
        reader.getAsset({ tenantId, assetId }, { signal }),
      );
      return types(
        JSON.stringify([assetType.id, assetType.version]),
        signal,
        (signal) =>
          run(signal, () =>
            reader.getAssetType({ tenantId, ...assetType }, { signal }),
          ),
      );
    });
  return {
    root: (signal: AbortSignal) => typeFor(rootAssetId, signal),
    async read(
      [assetId, id, version]: SignalRef,
      signal: AbortSignal,
      after?: string,
    ) {
      const type = await typeFor(assetId, signal);
      if (
        !type.supportedProperties.some(
          (p) => p.id === id && p.version === version,
        )
      )
        throw new RequestFailure('not-found');
      const property = await properties(
        JSON.stringify([id, version]),
        signal,
        (signal) =>
          run(signal, () =>
            reader.getProperty({ tenantId, id, version }, { signal }),
          ),
      );
      if (property.valueKind !== 'decimal' && property.valueKind !== 'integer')
        throw new RequestFailure('invalid-request');
      if (!reader.telemetry) throw new RequestFailure('unavailable');
      const telemetry = reader.telemetry;
      return run(signal, () =>
        telemetry.history(
          {
            tenantId,
            assetId,
            property,
            start,
            end,
            limit: 50,
            ...(after ? { after } : {}),
          },
          { signal },
        ),
      );
    },
  };
}
