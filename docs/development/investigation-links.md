# Investigation links

## TL;DR

The connected inspector reserves `compare=v1` for one ordered set of two to
four numeric signals. This release implements selection and link validation.
It shows **Comparison unavailable** on a valid link until the comparison
reader and view are delivered. A malformed investigation gets an explicit
error. Neither state triggers the ordinary property's reads or sample mode.
Existing single-property inspector links keep their behavior.

## Use the model

The [pure selection model](../../apps/web/src/features/assets/model/comparison-query.ts)
owns these operations.

1. Keep a `ComparisonDraft` with the root asset, one tenant, explicit review
   cutoffs and history interval. Use `editComparison` with an exact numeric
   property from the same tenant, or a zero-based remove or move action.
   The result is a new draft or null on rejection. Empty and one-signal
   drafts are editable. A move uses the final display index.
2. Use `comparisonHref` to build a root-relative link from the draft. A
   null result means the selection is incomplete, invalid or too long.
   Do not truncate it. The URL exposes identifiers in history. Keep links
   within the approved audience and redact paths and queries in telemetry.
3. Give `readComparison` the encoded pathname and search before mounting
   metadata controls. Only `absent` selects the ordinary inspector. On a
   tenant or asset change or on leaving for Inspect, use
   [clearSnapshotSelection](../../apps/web/src/features/assets/model/metadata-query.ts)
   to remove both `compare` and every `series`.

## Portable scope

For example, the following synthetic link selects 09:37 inclusive through
09:43 exclusive UTC on 6 October 2026. Graph review uses 10:00 for both
cutoffs. No deployment needs to contain these example IDs.

```text
/assets/loco-417?tenant=demo&effective_at_ms=1791280800000&known_at_ms=1791280800000&compare=v1&history_start=1791279420000&history_end=1791279780000&series=%5B%22motor-a%22%2C%22temperature%22%2C1%5D&series=%5B%22bms%22%2C%22voltage%22%2C2%5D
```

The limit is 4096 encoded bytes including the path and query. Each
`series` is one compact JSON tuple `[assetId,propertyId,version]` encoded
as a form parameter. Order matters. Versions are positive u32 integers.
Review cutoffs are safe integers. Event bounds are canonical signed i64
milliseconds with a maximum width of seven days. Only `series` repeats.
Unknown fields, preview switches, interpretation tokens, page cursors and
mixed single-property selections invalidate the investigation.

The [model tests](../../apps/web/src/features/assets/model/comparison-query.test.ts)
cover the wire format. The [route tests](../../apps/web/src/features/assets/ui/connected/MetadataWorkspace.test.tsx)
ensure comparison URLs cannot initialize missing cutoffs or load another
property. The next reader must recheck the recipient's access, root, every
asset type, declared version, kind and unit before requesting history.
Begin at page one. A query can pick up later interpretations on reread.
No link is a permission, archived snapshot or proof of component membership.
