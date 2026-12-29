import { installMetadataApi } from '../fixtures/metadata-api';
import { expect, test } from '../fixtures/production-test';
import { installTelemetryApi } from '../fixtures/telemetry-api';
import { InvestigationPage } from '../pages/investigation.page';
import { PropertyEvidencePage } from '../pages/property-evidence.page';

const enabled = process.env.VITE_FLEETIQ_COMPARISON === 'true';
test('rejects mixed investigation links before tenant reads', async ({
  page,
}) => {
  const api = await installMetadataApi(page, {
    tenants: [
      { tenant_id: 'tenant-a', actions: ['metadata.read', 'telemetry.read'] },
    ],
  });
  const telemetry = await installTelemetryApi(page);
  await new InvestigationPage(page).openLink('&property=electrical.voltage');
  await expect(
    page.getByRole('heading', { name: 'Invalid investigation' }),
  ).toBeVisible();
  expect(api.requests.some((r) => r.path.includes('/tenants/tenant-a/'))).toBe(
    false,
  );
  expect(telemetry.requests).toEqual([]);
});

test('the compiled comparison switch controls access from an ordinary property and a shared link', async ({
  page,
}) => {
  const api = await installMetadataApi(page, {
    tenants: [
      { tenant_id: 'tenant-a', actions: ['metadata.read', 'telemetry.read'] },
    ],
  });
  const telemetry = await installTelemetryApi(page);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined }),
  );
  const view = new InvestigationPage(page);
  const downloads: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/investigation-') && path.endsWith('.js'))
      downloads.push(path);
  });
  await view.openProperty();
  await expect(new PropertyEvidencePage(page).history).toContainText(
    '9007199254740993.000000001',
  );
  expect(downloads).toEqual([]);
  if (!enabled) {
    await expect(view.compare).toHaveCount(0);
    const reads = telemetry.requests.length;
    await view.openLink();
    await expect(
      page.getByRole('heading', { name: 'Comparison unavailable' }),
    ).toBeVisible();
    expect(telemetry.requests).toHaveLength(reads);
    expect(downloads).toEqual([]);
    return;
  }
  await expect(view.compare).toBeVisible();
  await view.addAssembly();
  await expect(
    view.table.getByText('9007199254740993.000000001 V', { exact: true }),
  ).toHaveCount(2);
  expect(downloads).toHaveLength(1);
  await view.button('Copy investigation link').click();
  const address = await view.link.inputValue();
  expect(address).toBe(page.url());
  expect(new URL(address).searchParams.getAll('series')).toEqual([
    '["asset-1","electrical.voltage",3]',
    '["assembly-a","electrical.voltage",3]',
  ]);
  telemetry.setStatus(403);
  await view.button(/^Load more for asset-1/).click();
  await expect(page.getByText('Access denied.', { exact: true })).toBeVisible();
  await expect(view.table).toHaveCount(0);
  await expect(
    page.getByText('9007199254740993.000000001 V', { exact: true }),
  ).toHaveCount(0);
  const reads = telemetry.requests.length;
  api.setActorId('metadata-only');
  api.setTenants([{ tenant_id: 'tenant-a', actions: ['metadata.read'] }]);
  await page.goto(address);
  await expect(
    page.getByText(/Metadata and telemetry access required/),
  ).toBeVisible();
  await expect(view.table).toHaveCount(0);
  expect(telemetry.requests).toHaveLength(reads);
});
