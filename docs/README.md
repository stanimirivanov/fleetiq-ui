# Documentation map

## TL;DR

Use the short entry point for the question at hand. Put product design,
architecture decisions, execution state, and reference material in their own
homes rather than growing the root README.

- [Architecture](../ARCHITECTURE.md): dependency and trust boundaries.
- [Frontend](FRONTEND.md): selected stack and state ownership.
- [Frontend structure](development/frontend-structure.md): component, Effect,
  reactivity, and presentation review rules.
- [Pinned HTTP contract](../contracts/http/README.md): backend revision,
  validation, and update process.
- [Connected browser identity decision](design-docs/0004-browser-safe-semantic-metadata.md):
  session ownership, managed transport, and temporal metadata limits.
- [Testing](development/testing.md): component and browser gates, page objects, and executable guides.
- [Compare and share readings](development/investigation-links.md#compare-and-share-readings)
  covers the optional connected inspector controls and how to interpret gaps.
- [Verification](development/verification.md): canonical inventory, scoped context,
  sensor qualification, evidence and external CI administration.
- [Plans](PLANS.md): reviewable work and milestone mapping.
- [Design decisions](design-docs/README.md): durable choices and trade-offs.
- [Active execution plans](exec-plans/active/README.md): work in progress.
- [Completed execution plans](exec-plans/completed/README.md): verified slices.
- [Technical debt tracker](exec-plans/tech-debt-tracker.md): known debt with a
  trigger for action.

- [Browser trust and delivery](development/security-delivery.md): model/transport sensors, scans, capture and exact-source publication.

- [Measured browser quality](development/measured-browser-quality.md): critical obligations, output budgets, rendered checks and calibrated workloads.
- [Harness control register](development/harness-controls.md): owners, review triggers and unqualified areas.

- [Dependency upgrade review](development/dependency-upgrades.md): reviewed pins, read-only proposals, early qualification and recovery.

- [Immutable UX image delivery](development/image-publication.md): runtime routing, actual artifact qualification and maintainer publication.

- [Connected property evidence decision](design-docs/0006-connected-property-evidence.md): current snapshots, exact values, bounded hot history, provenance and coverage limits.

- [Local security preflight](development/image-security.md): source/npm review and
  exact production-runtime scanning before CI.

- [Live inspector delivery](design-docs/0007-inspector-live-delivery.md): bounded SSE state, continuity and operator recovery.

- [Connected geodetic map](design-docs/0008-connected-geodetic-map.md) and [map resources](development/map-resources.md): current fleet coordinates, lifecycle and deployment inputs.

- [Connected fleet overview](design-docs/0009-connected-fleet-overview.md): inventory/coverage scopes, navigation and owned preview.

- [Registry commissioning](design-docs/0010-registry-commissioning.md): command boundaries, exact versions, temporal corrections and ambiguous-outcome recovery.

- [Binding authoring and attribution review](design-docs/0011-binding-authoring.md): exact source discovery, target membership, revision commands and immutable facts.

- [Connected alerts](design-docs/0013-connected-alerts.md): bounded lifecycle triage and exact calculator evidence with separate permissions.

Workflow configuration: [issue tracker](agents/issue-tracker.md),
[triage labels](agents/triage-labels.md), [domain docs](agents/domain.md).
