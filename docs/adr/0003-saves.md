# ADR 0003 · Two generations and a commit barrier

Status — accepted by the repository owner on 2026-12-29 for K01–K12.

## Context

Death, reload, tab conflicts, updates and interrupted writes require a verifiable last committed state. Storage may be denied.

## Decision

Use [versioned immutable snapshots](../architecture/DATA_CONTRACTS.md) and one IndexedDB transaction with expected slot revision. Verify before rotation. Freeze gameplay across an actual write, stage irreversible transitions until receipt. Keep gameplay settings in payload, device options separate. Allow explicit in-memory guest checkpoints with emergency export. Switching the running shell waits for consent and safe persistence. A waiting worker may activate after all tabs close.

## Alternatives

Multiple localStorage keys cannot rotate atomically. An asynchronous write racing death makes checkpoint ordering observable. Event sourcing would require preserving historical rule versions.

## Consequences

Measure write pause p95, display waiting status, handle blocked upgrades and quota. A checksum gives no authorship guarantee. Eviction still requires user backups.

## Validation

SAVE-01 through SAVE-04, migration and PWA cases in the [test plan](../testing/TEST_PLAN.md). Fail if a stale writer wins, either generation is silently lost or rollback changes RNG.
