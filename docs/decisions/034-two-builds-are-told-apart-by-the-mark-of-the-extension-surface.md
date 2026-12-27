# ADR-034: Two builds are told apart by the mark of the extension surface

**Status:** Proposed
**Date:** 2026-12-15

Supersedes [ADR-033](033-one-shape-is-written-and-read.md).

## Context

The window must know first whether it can read the engine that answers. A number raised by hand with each change of the surface is forgotten once, and then two builds say the same one. The product version tells nothing either: every development build says the same.

## Decision

A build carries the mark of the extension surface it is written against: the sha256 of `packages/core/extension/api.txt`. `make generate` writes it into `packages/core/extension/mark.generated.ts` right after the surface, and `specs/architecture/surface` fails while the committed mark is not the hash of the surface.

The window hands its mark to `engine.judge` in its first call. The same word, to the letter, is compatible. Any other is not, and the engine answers one sentence, which the window draws as given: nothing is read until the two match, quit Spwn and open it again. No mark is older or newer than another.

Nothing else carries a version of the extension API. A changed surface needs no number and no ruling line: it shows in the diff of `api.txt`, and the check fails until `make generate` writes it again.

## Consequences

- The engine and the window of two surfaces never read each other, and nobody raises anything.
- Two builds of one surface and two behaviours are judged compatible. The link's own marks guard the documents its channels carry.
- The two differ when the app was replaced while its engine still runs. Quitting and opening Spwn repairs it.
- An `extension.yaml` says nothing of the API it was written for. A store that lists extensions of other builds would need a word for it, and that word would be the mark.
