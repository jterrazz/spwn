# ADR-034: Two builds are told apart by the mark of the extension surface

**Status:** Proposed
**Date:** 2026-12-15

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The window is told first whether it can read the engine that answers: `engine.judge`. Until this lot the window handed a number, the constant `api` of `core/extension` (39), and the engine compared two numbers, naming the older side: "The engine speaks extension API 39, older than the 40 this app speaks". The same number stood in every `extension.yaml` (`api: 39`) and in the answer of `extensions list`.

A number orders builds, and an order is only of use to a program that reads an older shape. The owner ruled on 2026-12-14 that none is kept (`rework/DECISIONS.md`, "answers to the 12 questions", ruling 3): "tu peux supprimer toute ancienne logique ... Et tout mettre sur une version unique." [ADR-033](033-no-path-is-kept-for-a-shape-that-is-no-longer-written.md) removed the number line of `api.txt` and the rule that raised it, and left the constant to this lot. The number also had to be raised by hand with each change of the surface: forgotten once, two builds of two surfaces would have said the same number.

The product version does not tell two builds apart either: every development build says `0.1.0`.

## Decision

A build carries the mark of the extension surface it is written against: the sha256 of `core/extension/api.txt`, written `sha256:<64 hex>` as the link's channels write theirs. `make generate` writes it into `core/extension/mark.generated.ts` right after the surface, and `specs/architecture/surface` fails while the committed mark is not the hash of the surface emitted. The surface declares the mark a text and never writes its literal, so it does not carry its own hash.

The window hands its mark to `engine.judge` in its first call. The engine compares the two words: the same, to the letter, is compatible; any other is answered `{"compatible":false,"says":"The engine and this app are of two builds. Nothing is read until they match: quit Spwn and open it again."}`. No mark is older or newer than another, and no word is refused as "no mark": a number, an empty word, a mark in capitals are each another build's. The window draws the sentence as given and judges nothing, as before.

Nothing else carries a version of the extension API: the constant `api`, the `api:` line of every `extension.yaml`, the field `api` of `extensions list` and the failure `engine.bad-api` are deleted.

## Consequences

- A change of the surface changes the mark with no hand in it: the engine and the window of two surfaces never read each other, and nobody raises anything.
- Two builds of one surface and two behaviours are judged compatible. The mark is of what an extension and a face are written against, not of the whole program; the link's own marks guard the documents its channels carry.
- The sentence no longer says which side to update, since neither is the elder. Spwn is one program that holds its engine: the two meet when the app was replaced while an engine of the build before still answers, and what repairs it is to quit and open Spwn. The sentence says so in its last words, ": quit Spwn and open it again" (lot MINORS-1).
- An `extension.yaml` says nothing of the API it was written for. A store that one day lists extensions of other builds will need a word for it, and that word would be the mark.
- The plugin API keeps its constant `api` (`core/plugin/plugin.ts`) until ORACLE-OUT, as ADR-033 says.
- The oracle's recording (`app/desktop/specs/pages/engine.json`) still asks `engine.judge` with `api`, as the Go wrote it: the port refuses those two lines as an input it does not read, by two rows of `specs/port/divergences.md` (kept in git, retired with the differential on 2026-12-23), until the recording goes with the oracle.
