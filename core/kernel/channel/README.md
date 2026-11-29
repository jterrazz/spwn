# channel

The contract of one channel between two computers, compared when they meet, so that only a channel that differs is switched off.

## Contract

- Owns: what a channel is, one family of calls with the documents it carries; the mark of a channel, taken from the descriptions of those documents and never written by hand; the comparison of two marks when two computers meet; the sentence that says what differs.
- Imports: `call`, for the families, and `schema`, for the descriptions the mark is taken from.
- Imported by: `link`, the brick of the engine that links two computers, and `engine`, which says which channels are on.
- For an extension: nothing; its calls are a family like any other, so its channel has a mark without a line written.

Two Macs on different builds keep talking where they still agree. A channel whose two marks are equal is on. A channel whose marks differ is off in both directions, with every channel that needs it, and nothing else is: a call on it is refused, never translated.

What the owner reads when it happens, said here of the specimen:

```text
Mac mini: Example is off between these two Macs (`example.read` answers `to` there, not here); everything else works.
```

A channel of security is the exception: when the hello, the identity, the grants, the permissions or the vault differ, the whole link is refused.

Nothing of this is written yet.
