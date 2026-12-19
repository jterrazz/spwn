# ADR-008: An image fetched from a third party is pinned by digest

**Status:** Proposed
**Date:** 2026-11-30

## Context

The base image of a macOS machine is not built here: it is fetched from a public registry of a third party, because the development machines start from an image that already carries the developer tools (a ruling of the owner of 2026-11-23, recorded as ADR-084 of the code now replaced). What such an image runs first is whatever its publisher put in it, and a floating tag can change under a machine that names it.

## Decision

An image fetched from a third party names its source by digest, never by a tag that moves. The digest changes only by a commit, after someone reads what changed, and the version the image reports moves in the same commit.

A fetched image is kept and recorded as a built image is, with its pin as its upstream, so the same gesture lists it and clones it. A machine made from it is locked down before it reaches the network, which is the proof [the hypervisor](../../core/machine/hypervisor/README.md) takes.

## Consequences

- The digest makes the content fixed and checkable, and nobody here reviews it: trusting the image is trusting its publisher.
- A tag may move at the publisher while the pin stays, so a Mac fetches the same bytes until a commit re-pins them. A re-pin at the same version does not refetch on a Mac that holds that version until its image is deleted.
- The first fetch costs tens of gigabytes of download and of disk.
- Building the base here, as for the other systems, supersedes this record when a recipe for it exists.
