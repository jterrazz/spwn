# ADR-044: Opt in to upkeep and admission checks

**Status:** Accepted
**Date:** 2026-12-16

The owner accepted this decision on 2026-12-19.

> Accepter — sans remarque

## Context

The owner permits unattended deletion. A machine may be asleep at the scheduled hour and an engine may restart during a run. A rule must never turn itself on or reuse permission intended for a different machine.

## Decision

Start every rule off. Use the existing throwaway mark for a bench. Preserve its claim as the creation id and stamp completion after resize. Require over a day by both completion time and a monotonic observation. Restart loses the observation. Older records have no completion proof. Neither case permits guessing. Reject ambiguous records and guest states and recheck the same creation under the cleanup locks. Even a pending image owns its guest name. Withdraw the optional completion timestamp on loss of identity or before deletion, preserving the original creation id. This prevents a different guest inheriting the old observation after a restart. Take one run during a five-minute local window, with a claim keyed by the machine creation and rule. Keep the latest scheduled date atomically. Defer that date and earlier dates after a clock correction. Prefer a missed run over replaying a deletion. A reset can refill this schedule. The switches and hour survive. Keep the existing confirmation requirement for every user-requested deletion.

Use `machine.low-space` for a projected shortfall or unreadable capacity and `vault.bench-denied` for bench grants and delivery. Keep automatic installs within the rights the manager already has. Limit automatic image removal to fetched system images.

At completion or successful fetch, the engine writes a random marker beside the guest configuration and records its digest with the device and inode of the guest folder and disk. Cloning the marker alone cannot transfer permission. Automatic deletion requires a unique stopped guest with this identity at inspection and again immediately before removal. A missing or mismatched identity leaves the guest for manual review and reports the failed rule. Removal first withdraws permission from the record so an interruption cannot authorize a later deletion. Older records gain no identity on migration.

## Consequences

The journal can count evaluations without storing a machine identifier. A busy host may miss its window. Enabling security updates alone grants no administrator rights.
