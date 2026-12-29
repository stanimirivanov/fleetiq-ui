import type { Page } from '@playwright/test';

const asset =
  '/assets/asset-1?tenant=tenant-a&effective_at_ms=3000&known_at_ms=3000&history_start=0&history_end=3000';
const series = ['asset-1', 'assembly-a'].map((id) =>
  encodeURIComponent(JSON.stringify([id, 'electrical.voltage', 3])),
);

export class InvestigationPage {
  constructor(private readonly page: Page) {}

  get table() {
    return this.page.getByRole('table', { name: 'Exact event times in UTC' });
  }

  get link() {
    return this.page.getByLabel('Investigation link', { exact: true });
  }

  get compare() {
    return this.button('Compare signals');
  }

  button(name: string | RegExp) {
    return this.page.getByRole('button', {
      name,
      exact: typeof name === 'string',
    });
  }

  openProperty() {
    return this.page.goto(
      `${asset}&property=electrical.voltage&property_version=3`,
    );
  }

  openLink(extra = '') {
    return this.page.goto(
      `${asset}&compare=v1&series=${series.join('&series=')}${extra}`,
    );
  }

  async addAssembly() {
    await this.compare.press('Enter');
    const settings = this.page.getByRole('region', {
      name: 'Comparison settings',
    });
    await settings.getByLabel('Asset ID').fill('assembly-a');
    await this.button('Look up asset').click();
    await settings
      .getByLabel('Property and definition version')
      .selectOption(JSON.stringify(['electrical.voltage', 3]));
    await this.button('Add signal').click();
    await this.button('Apply comparison').click();
  }
}
