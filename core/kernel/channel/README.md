# channel

The contract of one channel between two computers, compared when they meet, so that only a channel that differs is switched off.

Two Macs on different builds keep talking where they still agree. A channel whose two marks are equal is on. A channel whose marks differ is off in both directions, with every channel that needs it, and nothing else is: a call on it is refused, never translated.

What the owner reads when it happens, said here of the specimen:

```text
Mac mini: Example is off between these two Macs (`example.read` answers `to` there, not here); everything else works.
```

A channel of security is the exception: when a guard differs (the hello itself, the identity, the grants, the permissions or the vault), the whole link is refused.

## Read it in five minutes

1. `describe.go`: `Of`, one channel per family of the calls a program composed, each described by what its JSON carries, and what it needs.
2. `mark.go`: `Canonical`, the bytes two builds exchange, `Mark`, their hash, and `Verify`, which refuses a description that does not hash to the mark it was announced with.
3. `hello.go`: `Hello`, the first document two builds exchange, `Greet`, and `ReadHello`, which reads its format first.
4. `compare.go`: `Compare`, the verdict of two hellos, the same from either side, and `Trip`, for a mark that lied.
5. `sentence.go`: `Sentence`, what the owner reads of a link.

## Contract

- Owns: what a channel is, one family of calls with the documents it carries; the mark of a channel, taken from the descriptions of those documents and never written by hand; the hello and its format; the comparison of two hellos when two computers meet; the sentence that says what differs.
- Imports: `call`, for the families, and `schema`, for the descriptions and their difference.
- Imported by: `link`, the brick of the engine that links two computers, and `engine`, which names the guards.
- For an extension: nothing; its calls are a family like any other, so its channel has a mark without a line written.

## Owns

- The description of a channel: each call's name, the shape of what it reads and answers (each key by its JSON name, absent when it may be), the codes it may fail with, whether it asks before it runs and whether it answers again. Never a summary, an example or the words of a failure: a reworded sentence switches nothing off.
- What a channel needs: a channel needs another when one of its documents holds a document that one other family alone reads or answers. The kernel's documents are words every channel shares.
- The mark: the hash of the canonical description, under the format of marks; the same channel is the same bytes on any build.
- The hello: its frozen prefix, `spwn` (its format) and `link` (the mark of the hello's own shape), read first; a hello of another format or another link mark refuses the link.
- The verdict: on, differs, off with a channel it needs, absent on one side, tripped; the link refused by its format, its link mark or a guard.

## Never

- A link opened: `core/engine/link` opens one, exchanges the descriptions and trips a channel whose messages its mark did not promise.
- A branch on a build: the build names which Mac to update in the sentence, and nothing reads it.
- A call translated for an older build: a channel off refuses it.
- A guard tolerated: a guard that differs, or that one side lacks, refuses the whole link.

## What is a seed here

- A document is described by reflection on its Go type until the wire's calls are on `schema`: the variants of a closed list a document holds (a page's blocks) are its interface's name alone, so a variant that changes moves no mark yet.
- The mark of the link is the hello's own shape; the frame of a call joins it when `link` is written.
