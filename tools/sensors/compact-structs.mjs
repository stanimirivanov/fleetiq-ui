import ts from 'typescript-parser';

const rest =
  '[Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]';

/** Share the pinned generator's two exact named object constructors. Keep
 * field expressions intact, including their order, checks and nested schemas.
 */
export function compactStructs(source) {
  const file = ts.createSourceFile(
    'generated.ts',
    source,
    ts.ScriptTarget.Latest,
  );
  if (file.parseDiagnostics.length)
    throw Error('Cannot parse generated contract.');
  const used = new Map();
  let output = '',
    cursor = 0;
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const declaration = statement.declarationList.declarations[0];
    const value = declaration?.initializer;
    if (
      !value ||
      !ts.isCallExpression(value) ||
      !ts.isPropertyAccessExpression(value.expression)
    )
      continue;
    const body = value.expression.expression;
    if (!ts.isCallExpression(body)) continue;
    const open = body.expression.getText(file) === 'Schema.StructWithRest';
    const struct = open ? body.arguments[0] : body;
    if (!struct || !ts.isCallExpression(struct)) continue;
    const fields = struct.arguments[0];
    if (!fields || !ts.isObjectLiteralExpression(fields)) continue;
    const name = declaration.name.getText(file);
    const id = JSON.stringify(name);
    const buildStruct = (arg) =>
      open
        ? `Schema.StructWithRest(Schema.Struct(${arg}), ${rest})`
        : `Schema.Struct(${arg})`;
    const args = fields.getText(file);
    const expected = `export const ${name} = ${buildStruct(args)}.annotate({ "identifier": ${id} })`;
    if (statement.getText(file) !== expected) continue;
    const helper = open ? 'namedJsonStruct' : 'namedStruct';
    if (!used.has(helper)) {
      if (source.includes(helper))
        throw Error('Generated schema helper collision.');
      used.set(
        helper,
        `function ${helper}<const Fields extends Schema.Struct.Fields>(identifier: string, fields: Fields) {
  return ${buildStruct('fields')}.annotate({ identifier })
}
`,
      );
    }
    output +=
      source.slice(cursor, value.getStart(file)) + `${helper}(${id}, ${args})`;
    cursor = value.end;
  }
  return (
    output +
    source.slice(cursor) +
    [...used.values()].map((helper) => `\n${helper}`).join('')
  );
}
