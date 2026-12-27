# ADR-008: An image fetched from a third party is pinned by digest

**Status:** Proposed
**Date:** 2026-11-30

## Context

The base image of a macOS machine is not built here: it is fetched from a public registry, because it already carries the developer tools. What such an image runs first is whatever its publisher put in it, and a tag can move under a machine that names it.

## Decision

An image fetched from a third party names its source as `<repository>@sha256:<digest>`. Any other name is refused before anything is fetched. The digest changes only by a commit, after someone reads what changed, and the version the image reports moves in the same commit.

A fetched image is kept and recorded as a built image is, with its pin as its upstream, so the same gesture lists it and clones it. A machine made from it is locked down before it reaches the network, a proof [the hypervisor](../../packages/core/machine/hypervisor/README.md) asks for.

## Consequences

- The digest makes the content fixed and checkable, and nobody here reviews it: trusting the image is trusting its publisher.
- A new pin at the same version does not refetch on a Mac that holds that version until its image is deleted.
- The first fetch costs tens of gigabytes of download and of disk.
- A recipe that builds the base here, as for the other systems, would replace this record.
