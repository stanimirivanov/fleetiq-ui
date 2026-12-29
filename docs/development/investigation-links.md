# Investigation links

## TL;DR

The connected inspector reserves `compare=v1` for one ordered set of two to
four numeric signals. The comparison reader is off by default. A valid link
then shows **Comparison unavailable**. A malformed investigation gets an
explicit error. Neither state triggers ordinary property reads or sample
mode. Existing single-property links keep their behavior.

## Compare and share readings

These controls are available in the enabled evaluation build. Use synthetic
equipment. Stay within one tenant and check the component IDs independently.

1. Open a locomotive in **Assets**. Check both graph review times and choose
   a property in **Property readings**. Choose **Compare signals**. A numeric
   property starts the list. When reviewing a summary or restore, choose
   **Switch to hot history** to work with individual hot readings.
2. Enter a component **Asset ID**, then **Look up asset**. Select the property
   and version and choose **Add signal**. Repeat until two to four different
   numeric signals are selected. Use **Up**, **Down** and **Remove** to order
   them. Removing a locomotive signal keeps the locomotive as the review root.
3. Check the event window. Without an explicit window it starts six hours
   before the effective time. Presets keep the selected end fixed. For an
   exact six minutes use `2026-10-06T09:37:00.000Z` and
   `2026-10-06T09:43:00.000Z`. The start counts and the end is excluded.
   **Apply comparison** opens the results. **Edit signals** changes the
   selection. **Cancel** discards unfinished edits.
4. Read the UTC table across the row. Scroll the table horizontally on
   narrow screens. A missing reading tells you only what the loaded pages
   returned. Check partial results before drawing conclusions. Expand
   **Evidence** to see the original source and binding. **Inspect** opens
   that interpretation in its component inspector. Use **Back** to return.
5. Choose **Copy investigation link**. If the browser blocks copying, focus
   the link field and copy its selected text. Share only with authorized
   recipients. The address reveals identifiers and review times. It grants
   no access. Each recipient opens the first pages using their own access.
   A correction can change the results of a later read.

## Check timing and trace a recent frame

**Event age** is measured at the fixed window end. **Receipt offset** is
receipt time minus event time. For an event at 08:32 received at 09:01,
a window ending at 10:00 shows 88 minutes of age and a 29 minute offset.
A negative offset means the event time is later than receipt. Check the
time basis and quality before comparing clocks. Neither duration tells
you how long the gateway held the message or how the asset is doing now.

Open **Evidence** on one reading. If your role already includes
`protocol.manage`, choose **Check recent frames** for a separate authorized
lookup on the original device. FleetIQ looks for a matching message ID,
decoder package and version, and receipt time within that tenant and
device. A match reports the frame's processing state. Individual output
timings remain unknown. The sample contains at most 64 frames. Older
frames may be absent, and a denied request gives no evidence about them.
Closing **Evidence** discards the lookup. Sharing the comparison carries
neither the result nor any extra permission.

## Qualify the connected reader

For a local synthetic exercise, set `VITE_FLEETIQ_COMPARISON=true` when
starting Vite or building the web app. Use a valid investigation URL in
the authenticated workspace. Rebuild without the flag to disable it.
A URL cannot change the switch. Keep release builds disabled pending
installed qualification.

### Packaging handoff

For [deployment qualification](https://github.com/stanimirivanov/fleetiq-deploy/issues/239),
build both variants from the same reviewed UI revision and frozen lockfile.
Set the flag explicitly to `false` and then `true`. For each variant run
`pnpm --filter @fleetiq/web exec vite build` and
`node tools/quality/bundle.mjs` before replacing its output. Retain the
checker report with that variant. All deferred non-map code counts.

The local qualification for [UI #158](https://github.com/stanimirivanov/fleetiq-ui/issues/158)
measured the following sizes in bytes. Repeat on the exact release inputs.

| Comparison | Non-map JS | Gzip JS |   CSS | Gzip CSS |
| ---------- | ---------: | ------: | ----: | -------: |
| Disabled   |     475051 |  135951 | 39880 |     8225 |
| Enabled    |     499697 |  144483 | 39880 |     8225 |

The UI owner must provide distinct signed image digests with provenance
binding each compiled setting to its source revision. The deployment owner
must verify both against the signed platform revision and HTTP contract.
Exercise authorized comparison, access loss and rollback over installed
HTTPS with synthetic tenants. Select the disabled digest for rollback and
verify ordinary history still works. A runtime environment variable cannot
change a compiled artifact.

### Browser checks

To exercise the enabled flow with the repository's synthetic browser
fixtures, run these commands from the UI repository root.

```sh
VITE_FLEETIQ_COMPARISON=true pnpm --filter @fleetiq/web exec vite build
VITE_FLEETIQ_COMPARISON=true pnpm exec playwright test \
  --config apps/web-e2e/playwright.config.ts investigation.spec.ts
```

The first command builds the viewer. The second selects the matching
assertions and starts a local preview. It checks keyboard entry, the
manual copy fallback, loss of access during paging and a second account
without telemetry access. Run `pnpm check` and `pnpm e2e` with the flag
unset to rebuild and test the default behavior.

The [comparison view](../../apps/web/src/features/assets/ui/connected/comparison/ComparisonView.tsx)
checks the root and every selected asset against the connected metadata
reader. The server authorizes each lookup. Subjects need both
`metadata.read` and `telemetry.read`. Version and unit come from the
exact definition. These ID lookups cannot prove component membership.

- At most two metadata or history reads run concurrently. Identical
  definitions share a read. Each signal loads 50 hot rows at most.
  **Load more** requests one further page for that signal only.
- Each plot uses the same fixed interval and an independent vertical scale.
  The UTC matrix keeps exact values, equal-time interpretations, quality,
  time basis and receipt time. The last timestamp and later cells can
  be incomplete when a cursor remains. For deeper paging, open the
  single-property inspector separately.
- A failed continuation discards its lane. Retry starts on page one.
  Denial clears the entire comparison. Changing tenant, review times,
  access or interval starts a new review. **Refresh comparison** and
  browser restoration discard all cursors. Reordering retains the reads.

See the [connected fixture tests](../../apps/web/src/features/assets/ui/connected/comparison/ComparisonView.test.tsx)
for request counts, delayed responses, cancellation and authorization.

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
property. A query can pick up later interpretations on reread.
No link is a permission, archived snapshot or proof of component membership.
