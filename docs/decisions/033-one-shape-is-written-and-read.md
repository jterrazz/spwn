# ADR-033: One shape is written and read

**Status:** Superseded by [ADR-034](034-two-builds-are-told-apart-by-the-mark-of-the-extension-surface.md)
**Date:** 2026-12-14

## Context

A surface that changes could keep a path for each shape it had.

## Decision

Each surface has one shape. The record of the mark says how two builds with different surfaces are told apart.

## Consequences

- This number stays taken, so every other record keeps its own.
