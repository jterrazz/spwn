# ADR-039: A picked plan approves whole keys for one apply

**Status:** Accepted
**Date:** 2026-12-16

The owner accepted this decision without comment on 2026-12-19.

## Context

A step exposes its key. Several steps can share one carry function and a single record for the key. Splitting those steps could approve an action the plan did not show.

## Decision

One row comprises every step under one key. Count distinct keys with work. Accept each exact key once and preserve execution order. Refuse missing or repeated names. Bind the ordered list, row count and original digest input for the selected steps in a JSON array. Prefix the resulting hash with the count so confirmation can display it before planning. Recompute the entire value at apply time.

## Consequences

- A caller can omit a whole key once. A program inside a shared key cannot be selected separately.
- A different order requires a fresh plan. A prerequisite outside the selection requires a new selection.
- Omitting the flag retains the whole plan and its digest. An empty selection calls for no apply.
