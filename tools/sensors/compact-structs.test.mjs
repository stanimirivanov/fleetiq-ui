import assert from 'node:assert/strict';
import test from 'node:test';
import { compactStructs } from './compact-structs.mjs';

const fields =
  '{ "nested": Schema.Struct({ "id": Schema.Int }), "values": Schema.Array(Schema.String) }';
const record =
  'Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))';
const base = `Schema.Struct(${fields})`;
const schema = (body) =>
  `export const Sample = ${body}.annotate({ "identifier": "Sample" })`;
const open = schema(`Schema.StructWithRest(${base}, [${record}])`);

test('shares only canonical named structures and preserves fields, identifiers and rest validation', () => {
  const ordinary = compactStructs(schema(base));
  assert.ok(
    ordinary.includes(`export const Sample = namedStruct("Sample", ${fields})`),
  );
  assert.ok(!ordinary.includes('StructWithRest'));
  const extra = compactStructs(open);
  assert.ok(
    extra.includes(
      `export const Sample = namedJsonStruct("Sample", ${fields})`,
    ),
  );
  assert.ok(
    extra.includes(`Schema.StructWithRest(Schema.Struct(fields), [${record}])`),
  );
  assert.equal(compactStructs(extra), extra);
});

test('preserves extra checks, different rest schemas, additional annotations and non-code verbatim', () => {
  for (const other of [
    schema(`${base}.check(rule)`),
    open.replace('Schema.Json', 'Schema.Int'),
    open.replace('"Sample"', '"Alternate"'),
    schema(base).replace('"identifier"', '"example": 1, "identifier"'),
    `/*\n${open}\n*/`,
    schema(`${base}.pipe(f)`),
  ])
    assert.equal(compactStructs(other), other);
});

test('fails on malformed input or helper collisions', () => {
  assert.throws(() => compactStructs(`${open}(`));
  assert.throws(
    () => compactStructs(`const namedJsonStruct = 1\n${open}`),
    /collision/,
  );
});
