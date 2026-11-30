# link

Two engines talking: the door, the hello, the verdict per channel, and the far Macs this Mac dialed.

Two Macs on different builds keep talking where they still agree: each says hello with the mark of each of its channels, both reach the same verdict, and a call passes only on a channel that is on, never translated. A guard that differs refuses the whole link.

## Read it in five minutes

1. `contract/link.go`: how a link refuses: `link.refused`, `link.unopened`, `link.local`, `link.off`, `link.bad-frame`, and `link.answered` for a refusal the far Mac said.
2. `internal/application/link.go`: `Greet` and `Serve`, the door a far Mac knocks at; `Dial` and `Ask`, the way to one.
3. `internal/application/gateway/transport.go`: the transport, which proves the key that answers and says nothing else.
4. `composition.go`: what the engine hands it, its build, its channels, its calls behind the book, and the book's answer to a key.
5. `specs/linktest/`: two fake builds in one process, joined by an in-memory wire; `specs/link_test.go` holds the matrix on them.

## Contract

- Owns: the door another engine knocks at; the hello, where each side says the mark of each of its channels; the verdict per channel, on or off, and its trip when a mark lied; the Macs this Mac dialed.
- Imports: `core/kernel`, for `call` and `channel`, and `device` through its contract.
- Imported by: `engine`, which composes it on the program's channels and hands what a far Mac reports to `findings`.
- For an extension: nothing; its calls are a family like any other, and a far Mac reaches only the ones its commands mark far.

## Owns

- Who asks: the key the transport proved, recognized by the book at every hello and every frame, and known by the name this Mac's book gave it. No word of a frame names a device, an owner or a place: a frame that says one is refused whole.
- What a far Mac reaches: a call marked far, on a channel that is on, of a family the device was paired for; every other is refused before its handler runs, a local call as `link.local` and one on a channel off as `link.off`, with the sentence that says what differs.
- What comes back: read strictly as the document the channel's mark promised; one that does not read so trips that channel off, with every channel that needs it, until the next hello.
- Forgetting: a device the book no longer recognizes keeps nothing here, its hello and its peer dropped at its first frame; a device paired again says hello again before any call passes.

## Never

- A call translated for an older build: a channel off refuses it, both ways.
- A branch on a build: the build names which Mac to update in the sentence, and nothing reads it.
- A relay: a far Mac reaches this Mac's calls alone, never a third Mac through it.
- The address of a machine from a frame: what a far Mac reports is that Mac's, by the book's name of it.

## What is a seed here

- No transport is real yet: the door and the dial are proved on the in-memory wire of `specs/linktest`, and nothing listens or dials on a real network, so no Mac is linked before the swap (S5).
- What a far Mac reports is read again at each listing, never kept: a mirror kept between readings comes with the window's need of it.
- `link.describe` is owed: the sentence names a channel that differs from this side's description alone.
- The lock's revision does not cross the wire: each Mac resolves a name with its own lock, and the Library channel's mark says when the two differ.
- The bound on a far Mac's answer in a fan-out is unknown until it is measured on two real Macs.
