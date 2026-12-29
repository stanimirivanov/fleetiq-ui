import contract from '../../../../../../../contracts/http/fleetiq-v1-ui-baseline.openapi.json';
import type { PropertyRequest } from '../../model/property-evidence';
export const request: PropertyRequest = {
  tenantId: 'tenant-a',
  assetId: 'asset-a',
  property: {
    id: 'electrical.voltage',
    version: 1,
    name: 'Voltage',
    valueKind: 'integer',
    canonicalUnit: 'volt',
  },
};
export function wireChange() {
  const value =
    contract.components.responses.PropertyHistorySucceeded.content[
      'application/json'
    ].example.changes[0];
  if (!value) throw new Error('Published history example is absent');
  return structuredClone(value);
}
export function wireCurrent() {
  return {
    generation: '1',
    revision: '9',
    processed_count: '12',
    pending: false,
    evaluated_at_ms: '2000',
    stale_after_ms: 30000,
    items: [{ freshness: 'fresh', change: wireChange() }],
  };
}

function acquisition(basis: 'estimated' | 'anchored') {
  const change =
    contract.components.schemas.PropertyHistoryChange.examples.find(
      (row) => row.event_time_basis === basis,
    );
  if (!change) throw new Error('Missing published acquisition example');
  return {
    basis,
    change,
    scope: {
      tenantId: 'tenant-a',
      assetId: 'original',
      property: {
        ...request.property,
        id: 'mode',
        name: 'Mode',
        canonicalUnit: '1',
      },
    },
    window: { start: '1798105600000', end: '1798106400000' },
    snapshot: {
      ...wireCurrent(),
      evaluated_at_ms: '1798106402098',
      items: [{ freshness: basis === 'estimated' ? 'fresh' : 'stale', change }],
    },
    expected: {
      eventTimeBasis: basis,
      eventAt: basis === 'estimated' ? '1798106399010' : '1798105668010',
      source: {
        recordedAt: null,
        receivedAt: '1798106400050',
        outputIndex: basis === 'estimated' ? 0 : 2048,
      },
      interpretation: change.interpretation,
    },
  };
}

function timestamp(basis: 'device_recorded' | 'received_at') {
  const eventAt = basis === 'device_recorded' ? '1000' : '2000';
  const change = {
    ...wireChange(),
    event_time_basis: basis,
    event_at_ms: eventAt,
  };
  return {
    basis,
    change,
    scope: request,
    window: { start: '0', end: '3000' },
    snapshot: { ...wireCurrent(), items: [{ freshness: 'fresh', change }] },
    expected: {
      eventTimeBasis: basis,
      eventAt,
      source: { recordedAt: '1000', receivedAt: '2000' },
    },
  };
}

export const eventCases = [
  timestamp('device_recorded'),
  timestamp('received_at'),
  acquisition('estimated'),
  acquisition('anchored'),
];
