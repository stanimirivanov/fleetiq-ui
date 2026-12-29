import assert from 'node:assert/strict';
import test from 'node:test';
import { validateComparisonGraph } from '../bundle.mjs';
import { inspectLayout } from '../oci.mjs';
import { validateQualification } from '../policy.mjs';
import { qualifyPair } from '../qualify.mjs';
import { qualificationMode } from '../security-mode.mjs';
import { layoutFixture } from './fixtures.mjs';

test('OCI inspection and publication require the selected compiled variant', () => {
  for (const comparison of ['true', 'false', '', 'yes']) {
    const f = layoutFixture({ comparison });
    try {
      if (comparison === 'false') inspectLayout(f.layout, f.revision);
      else
        assert.throws(() => inspectLayout(f.layout, f.revision), /comparison/u);
      if (comparison === 'true') inspectLayout(f.layout, f.revision, true);
      else
        assert.throws(
          () => inspectLayout(f.layout, f.revision, true),
          /comparison/u,
        );
    } finally {
      f.cleanup();
    }
  }
  const plan = qualificationMode('comparison');
  assert.equal(plan.securityOnly, false);
  assert.throws(
    () =>
      validateQualification(
        { format: plan.format, outcome: 'passed' },
        'a'.repeat(40),
      ),
    /qualification incomplete/u,
  );
});

test('the served graph must contain the complete comparison workspace or none of it', () => {
  const ordinary = ['apps/web/src/app/index.ts'];
  const prefix = 'apps/web/src/features/assets/ui/connected/comparison/';
  const enabled = [
    ...ordinary,
    prefix + 'ComparisonView.tsx',
    prefix + 'ShareInvestigation.tsx',
  ];
  validateComparisonGraph(ordinary, false);
  validateComparisonGraph(enabled, true);
  assert.throws(() => validateComparisonGraph(enabled, false));
  assert.throws(() => validateComparisonGraph(ordinary, true));
  assert.throws(() => validateComparisonGraph(enabled.slice(0, -1), true));
  assert.throws(() => validateComparisonGraph(enabled.slice(0, -1), false));
});

test('both builds must pass from identical sources before returning only the disabled directory', async () => {
  const build = async ({ mode }) => ({
    directory: mode,
    record: {
      source: {
        revision: 'a'.repeat(40),
        digest: 'b'.repeat(64),
        dirty: false,
        files: 41,
      },
      image: { digest: mode, config: mode, manifest: mode },
      bundle: { digest: mode },
    },
  });
  const calls = [];
  assert.equal(
    await qualifyPair(async (options) => {
      calls.push(options.mode);
      return build(options);
    }),
    'full',
  );
  assert.deepEqual(calls, ['comparison', 'full']);
  for (const bad of [
    (r) => {
      r.source.revision = 'c'.repeat(40);
    },
    (r) => {
      r.source.digest = 'd'.repeat(64);
    },
    (r) => {
      r.image.digest = 'comparison';
    },
    (r) => {
      r.image.config = 'comparison';
    },
    (r) => {
      r.bundle.digest = 'comparison';
    },
  ]) {
    await assert.rejects(
      qualifyPair(async (options) => {
        const result = await build(options);
        if (options.mode === 'full') bad(result.record);
        return result;
      }),
      /image pair/u,
    );
  }
  for (const failed of ['comparison', 'full']) {
    await assert.rejects(
      qualifyPair(async (options) => {
        if (options.mode === failed)
          throw new Error('incomplete qualification');
        return build(options);
      }),
      /incomplete qualification/u,
    );
  }
});
