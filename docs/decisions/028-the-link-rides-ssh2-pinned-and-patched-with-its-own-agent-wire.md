# ADR-028: The link rides ssh2, pinned and patched, with its own agent wire

**Status:** Proposed
**Date:** 2026-12-02

## Context

The link speaks ssh: a door and a dial that prove both device keys, one channel `link@spwn`, a guest dial pinned to an ed25519 host key, and the agent of [ADR-026](026-the-owners-ssh-reaches-a-machine-through-an-agent-that-signs-logins-to-pinned-guests-alone.md). An ssh transport is not something to write here. Two were weighed: `ssh2` from npm, or `russh` inside `native/door`, which is larger than the rest of the door.

`ssh2` 1.17.0 passes the [harness](../../specs/port/ssh-settle/) on Linux and macOS, against a real sshd and your own `/usr/bin/ssh`. As published it falls short in three ways. It cannot open a channel of a type it does not name, it signs the exchange synchronously where the enclave answers by a promise, and its `AgentProtocol` hides the extension that binds a session.

## Decision

The link's transport is `ssh2` at exactly 1.17.0, with these terms:

- Every algorithm list is set and none is left to the library: key exchange `curve25519-sha256`, ciphers `aes256-gcm@openssh.com` and `aes128-gcm@openssh.com`, MACs `hmac-sha2-256-etm@openssh.com` and `hmac-sha2-512-etm@openssh.com`, no compression, host key `ecdsa-sha2-nistp256` for a door and `ssh-ed25519` for a guest. Each link asserts what it negotiated.
- A peer that does not offer the strict key exchange is refused before it logs in.
- The door and the dials give the handshake ten seconds. The door counts the tries, and accepts a login by `ecdsa-sha2-nistp256` alone, judged when the key is offered, when its signature verifies and when the session is ready.
- A dial verifies the host key against the print the book holds, its type included. A signature that throws or comes late closes that connection, never the engine.
- The patch carries three changes: a channel of a named type, a host key's signature by a promise, and no `require` of the optional native module `cpu-features`, so a program is built with no module left out to be looked up as it runs. It touches no primitive, hash or algorithm list. `specs/architecture/patched.txt` holds its sum, and an install where it does not apply fails.
- `ssh2` is imported in the folder of the link's transport alone, `core/engine/link/internal/infrastructure/door/`. Every channel type but `link@spwn` and every global request is refused.
- The agent is written on the agent's wire in the link brick.
- `make port-ssh` runs the harness on every change of `ssh2` or of Bun.

## Consequences

- The strongest argument against: the link rests on a library with one maintainer, who supports it on Node alone, held in place by a patch. A new version of ssh2 or of Bun can break it silently, and only the harness would see it.
- The exchange is not post-quantum: recorded traffic is not protected against a future quantum adversary. ssh2 has no `mlkem768x25519-sha256`. A second patch, or `russh` in the native door, would bring it.
- A new version of ssh2 must carry all three changes again.
