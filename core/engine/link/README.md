# link

Two engines talking: the door, the hello, the verdict per channel, and the far Macs this Mac dialed.

Two Macs on different builds keep talking where they still agree: each says hello with the mark of each of its channels, both reach the same verdict, and a call passes only on a channel that is on, never translated. A guard that differs refuses the whole link.

## Read it in five minutes

1. `contract/link.ts`: how a link refuses: `link.refused`, `link.unopened`, `link.unproved`, `link.replayed`, `link.local`, `link.off`, `link.bad-frame`, `link.undescribed`, and `link.answered` for a refusal the far Mac said.
2. `internal/application/answering.ts`: `challenge`, `greet` and `serve`, the door a far Mac knocks at; `internal/application/link.ts`: `dial` and `ask`, the way to one, with `peers.ts` the Macs dialed and `proof.ts` the proof of a hello.
3. `internal/application/gateway/transport.ts`: the transport, which proves the key that answers and says nothing else.
4. `internal/infrastructure/door/`: that transport, ssh with each Mac's device key on both ends: `door.ts`, which lets in a key its book trusts and nothing else, and `dial.ts`, which accepts only the key paired under the name it dials. `guest.ts` is the one other dial: a guest's own sshd, under the print of the host key pinned for it. `agent.ts` is the ssh agent the owner's own ssh signs a login to a guest through.
5. `composition.ts`: what the engine hands it, its build, its channels, its calls behind the book, the book's answer to a key, and who is told a device tried a call answered here alone; the door and the dial over one connection or over the network.
6. `specs/link/__setup__/`: two fake builds in one process, joined by an in-memory wire (`transport.adapter.ts`) or by ssh over an in-process pipe; `specs/link/channels/`, `specs/link/frames/` and `specs/link/hello/` hold the matrix on them, `specs/link/door/` the transport, `specs/link/guest/` the dial of a guest refused before anything is signed, `specs/link/agent/` every login the agent refuses. That dial, and the owner's OpenSSH through the agent, against a real OpenSSH is `make port-ssh` (`specs/port/ssh-settle/story.guest.test.ts`).

## Contract

- Owns: the door another engine knocks at; the hello, where each side says the mark of each of its channels; the verdict per channel, on or off, and its trip when a mark lied; the Macs this Mac dialed; the dial of a guest's own sshd.
- Imports: `core/kernel`, for `call` and `channel`, and `device` through its contract.
- Imported by: `engine`, which composes it on the program's channels and hands what a far Mac reports to `findings`.
- For an extension: nothing; its calls are a family like any other, and a far Mac reaches only the ones its commands mark far.

## Owns

- The transport: ssh on ssh2, one key exchange (Curve25519, and the strict mode of it asked of the peer), AES-GCM, the SHA-2 MACs, and no library default, each Mac's device key on both ends (the Go link's ML-KEM exchange and ChaCha20 are not spoken, `specs/port/divergences.md`, "The link's transport"). The door lets in, within ten seconds, a P-256 key its book trusts at that moment; the dial is answered only by the key whose fingerprint the book holds under the name dialed, or nothing of this Mac is signed. The door listens on one address it is given, never on every address of the Mac. A panic while the door answers a connection, the device key's while it signs the key exchange included, ends that connection alone and is told to the engine; the door answers the next.
- A guest's sshd, as [ADR-017](../../../docs/decisions/017-a-guests-own-program-is-written-beside-its-place-held-to-its-sum-there-and-kept-with-one-copy-before.md) decides: `Guest` over one connection and `ReachGuest` at an address; `guestDial` is the same dial at port 22 of an address with this Mac's device key alone and no book of devices, as the Machine composition hands it to the machines, a command's output in bytes. The dial is answered only by an ed25519 host key whose SHA-256 print is the one pinned for that guest, or nothing of this Mac is signed. With no print pinned, nothing connects. The login is the device key alone, as the user named. A command is sent as its words, each quoted whole for the shell sshd hands it to; a word that holds a NUL, or no word at all, is refused before anything is sent. What it prints is kept up to the bound it is given.
- The agent of the owner's own ssh, as [ADR-026](../../../docs/decisions/026-the-owners-ssh-reaches-a-machine-through-an-agent-that-signs-logins-to-pinned-guests-alone.md) decides: `Agent` serves one connection with this Mac's device key alone and relays nothing, so no other key is listed, added, removed or locked, and the owner's own agent is never dialed. It signs only the RFC 4252 publickey login of that key, and the login OpenSSH binds to the host, which must name the host key the session was bound by, for a session the connection was bound to by `session-bind@openssh.com`, whose host key signed the binding, is an ed25519 key pinned for a machine of this Mac and is not forwarded. A binding refused leaves the connection signing nothing more.
- Who asks: the key the transport proved, recognized by the book at every hello and every frame, and known by the name this Mac's book gave it. No word of a frame names a device, an owner or a place: a frame that says one is refused whole.
- The proof of a hello: the door draws a challenge for a key its book trusts, and the dialer's device key signs it with the hello, the format, its own key and the door's. A hello with no challenge, one answering a challenge already answered, one naming another key than the one the transport proved, one signed by any other key, or one signed for another door or another format is `link.unproved`, read no further, and drops what that key held. A Mac with no device key dials none.
- Replay: each frame carries the challenge of the hello it follows and a count one above the last; the door answers a frame once, so one received before, or one of an earlier hello, is `link.replayed`. A frame of the format before, uncounted, is `link.bad-frame`, and a hello of the format before is refused by its format.
- What a far Mac reaches: a call marked far, on a channel that is on, of a family the device was paired for; every other is refused before its handler runs, a local call as `link.local` and one on a channel off as `link.off`, with the sentence that says what differs. A far call whose declaration says its input names a path of the Mac that answers (`Here`) is refused as `link.local` too when it does, whatever channels the device was paired for and whatever word it gives: a path of a Mac is reached from that Mac alone, and the far call is served only with inputs that name none. The book's door refuses it again behind the link, as `device.here-only`. Rule L-19 holds every far call whose input is a path, a folder, a project, a file, a workspace or a URL to declare `Here`, or to be exempted in the rule with its reason.
- `link.describe`, the one call of the link itself: where a mark differs, the dialer asks the other build's description of that channel at the hello, and the sentence names the first place the two part; the door answers it on a link a guard refused too, and refuses a channel its build does not describe as `link.undescribed`.
- What comes back: read strictly as the document the channel's mark promised; one that does not read so trips that channel off, with every channel that needs it, until the next hello.
- Who tried what is not its own: a frame read whole that names a call this Mac answers to itself alone is refused and told to the engine, as the device the proved key is; the engine hands it to `findings`. No build asks such a call through the link, so no honest Mac is told; a frame that reaches nothing this Mac holds (a call it does not have, a far call on a channel off or not paired for, a frame refused whole) accuses nobody.
- Forgetting: a device the book no longer recognizes keeps nothing here, its hello and its peer dropped at its first frame; a device paired again says hello again before any call passes.

## Never

- A call translated for an older build: a channel off refuses it, both ways.
- A branch on a build: the build names which Mac to update in the sentence, and nothing reads it.
- A relay: a far Mac reaches this Mac's calls alone, never a third Mac through it.
- The address of a machine from a frame: what a far Mac reports is that Mac's, by the book's name of it.

## What is a seed here

- Nothing opens the door yet: `Open` and `Reach` listen and dial on the network, proved between two throwaway guests, but no configuration names the address this Mac listens on or the one each paired Mac is reached at, and nothing of the engine calls either, so the device-key transport stays closed.
- What a far Mac reports is read again at each listing, never kept: a mirror kept between readings comes with the window's need of it.
- The lock's revision does not cross the wire: a reference crosses as the name the owner wrote, and the Mac that holds the machine resolves it with its own sources and its own lock. The Library channel's mark does not differ for it, since a mark is derived from descriptions and two Macs on one build at two commits of a source have the same mark; a line computed from the two Macs' source rows says where one name stands at two commits.
- The bound on a far Mac's answer in a fan-out is unknown until it is measured on two real Macs.

## The owner’s SSH connection

A local link or Try now uses the system SSH client in batch mode, with strict host checking and forwarding disabled. The user’s SSH configuration must work without interactive prompts or an inherited agent environment. The command runs the matching app’s bundled engine with `connect` in the other account. It accepts one build request on stdin and checks the existing engine socket’s owner and folder. Only a successful local `engine.judge` for that helper’s surface mark returns the mark on stdout. A failed exit or extra output fails the probe. No general engine request crosses this bridge.

This route never calls the network door, adds a daemon or changes SSH or Tailscale. Each attempt is bounded and closes its socket. Remote diagnostics stay out of device answers.
