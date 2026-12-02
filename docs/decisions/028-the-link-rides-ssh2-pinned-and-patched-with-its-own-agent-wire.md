# ADR-028: The link rides ssh2, pinned and patched, with its own agent wire

**Status:** Proposed
**Date:** 2026-12-02

An agent leaves the status `Proposed`; only the owner writes `Accepted`. The owner accepted it on 2026-12-02, in amendment 12 of `PLAN-TS-2026-12-01.md`, with the seven conditions below, and writing the word is his.

## Conditions

T1-LINK carries these seven, from amendment 12:

1. `ssh2` is pinned at 1.17.0 with its patch, and an install where the patch does not apply fails.
2. The harness becomes a permanent, lint-clean gate on every change of `ssh2` or of Bun: 17 door cases, 17 dial cases and 18 agent cases on the production agent, and the Go oracle while it lives. `specs/port/ssh-settle/` stays as evidence until T1-LINK-1 lands, and `make port-ssh` runs it.
3. `link@spwn` opened before login is refused, and `judged.line` is never empty when carried.
4. The link ships `curve25519-sha256` alone, or `curve25519-sha256@libssh.org` is tested first.
5. A throwing or slow enclave signature closes that connection, never the engine, within a bound.
6. Every link asserts its negotiated tuple.
7. The lost exchange `mlkem768x25519-sha256` is a row of `specs/port/divergences.md`, with a dated lot PQ-KEX to try ML-KEM on Bun.

## Context

The port to TypeScript on Bun keeps the link's wire: a door and a dial that prove both device keys over ssh, one channel `link@spwn`, a guest dial pinned to an ed25519 host key, and the agent of ADR-026. In Go they ride `x/crypto/ssh` and `x/crypto/ssh/agent` (`core/engine/link/internal/infrastructure/door/`). `PLAN-TS-2026-12-01.md` section 2.1 takes the npm library `ssh2`, pinned, if it passes on the pinned Bun (a) the real sshd story and (b) a link whose other end is the Go oracle, with the Go link's algorithms and no others; otherwise `russh` inside `native/door`, which is a stop for the owner.

Lot T0-SSH ran a harness for it, `specs/port/ssh-settle/`, on bench 2 (Linux arm64, OpenSSH 9.6p1 in a container) and in `tmp-desktop1-build` (macOS 26.6.2, its own OpenSSH 10.3p1), with Bun 1.4.5 running the harness as it is and as `bun build --compile` built it. What it saw is in the `evidence-*.txt` files beside it.

1. **The algorithms.** Of the Go lists (`key.go:23-33`, `guest.go:18`), ssh2 1.17.0 on Bun has `curve25519-sha256`, both AES-GCM ciphers, both ETM MACs, `ecdsa-sha2-nistp256` and `ssh-ed25519`. It has neither `mlkem768x25519-sha256` (ssh2 has no such exchange; an outside pull request adds one, mscdex/ssh2#1471, open since 2025-10-29) nor `chacha20-poly1305@openssh.com` (ssh2 drops it because Bun's `node:crypto` has no `chacha20` cipher). Bun's `node:crypto` does make ML-KEM-768 keys. With the remaining lists set, each algorithm of the Go list is seen alone and each one outside it is refused. The Go door gives the same verdict on 16 of the 17 door cases on both systems (`evidence-linux-link.txt:3-22`, `evidence-macos-link-compiled.txt:3-22`); the one that differs is `curve25519-sha256@libssh.org`, which x/crypto offers and accepts beside `curve25519-sha256` although `key.go` names only the latter (its offer is printed at `evidence-linux-link.txt:36`). It is the same exchange under its older name.
2. **The real sshd.** The guest dial, its pin, the word quoting, the bounded output, the cut command, a MiB and more through stdin, and the owner's `/usr/bin/ssh` through the agent passed on both systems, 11 of 11 each time.
3. **The Go oracle.** The Go dial proves the TypeScript door and reads its refusal word for word. The TypeScript dial proves the Go door, gets a challenge and a frame back, sees six other channel types refused as unknown, and is refused before signing when pinned to another print. This needed one patch: ssh2 as published cannot open a channel of a type it does not name, and its server refuses such a type before its caller sees it (`lib/client.js` `openChannel`, `lib/server.js` `CHANNEL_OPEN`). `ssh2@1.17.0.patch` adds a client's `channel(type)` and a connection's `channel` event (119 lines of diff).
4. **The agent.** ssh2's `AgentProtocol` answers every extension, `session-bind@openssh.com` among them, with a failure its caller never sees (`lib/agent.js`), so an agent written on it signs no login. A port of `agent.go` on the agent's own wire, about 190 lines, passed the Go test's 18 cases asked by x/crypto's own client, and the owner's ssh on both systems.
5. **The program.** ssh2's dependencies are `asn1` 0.2.6, `bcrypt-pbkdf` 1.0.2 with `tweetnacl` 0.14.5, and `safer-buffer` 2.1.2; its optional native addons (`sshcrypto.node`, `cpu-features` 0.0.10 with `nan`) are not built by pnpm, since neither is in `onlyBuiltDependencies`, and ssh2 runs its JavaScript path (`binding loaded: false`). `bun build --compile` fails on `cpu-features`' native `require` unless it is marked `--external cpu-features`; marked, the program builds for both systems from Linux and runs on both.
6. **The limits.** The door's ten-second handshake limit and the dial's are met (a silent peer is cut at 10.0 s, a mute door given up at 10.0 s, as by the Go on both systems). x/crypto's `MaxAuthTries` 2 is not an ssh2 option: the door counts the tries in its authentication handler, and both doors refuse three keys and hang up at the fourth.
7. **The project.** One maintainer; the last release, 1.17.0, is from 2025-08-20, with commits to 2026-11-29 not released; its maintainer wrote of Bun "This project only supports node.js" (mscdex/ssh2#1416, 2024-08-27). The one advisory recorded for it, GHSA-652h-xwhf-q4h6, affects versions before 1.4.0.

## Decision

The link's ssh transport is `ssh2` at exactly 1.17.0, with these terms:

- Every list is set and none is left to the library: key exchange `curve25519-sha256` alone, which is what the harness ran, and `curve25519-sha256@libssh.org`, which the oracle also speaks, only once a test of it is written (condition 4); ciphers `aes256-gcm@openssh.com`, `aes128-gcm@openssh.com`; MACs `hmac-sha2-256-etm@openssh.com`, `hmac-sha2-512-etm@openssh.com`; compression `none`; host key `ecdsa-sha2-nistp256` for a door, `ssh-ed25519` for a guest. The door's identification is `ident: 'spwn'`.
- The door and both dials give the handshake ten seconds: the dial by `readyTimeout: 10000`, the door by a timer armed when the socket is handed to `injectSocket` and cleared at `ready`. The door counts the tries as x/crypto does and accepts a login by `ecdsa-sha2-nistp256` alone, judging the key when it is offered, when its signature verifies and at `ready`.
- A dial verifies the host key in `hostVerifier` against the print the book holds, its type included, and logs in through an agent object of one key (`BaseAgent`), so the enclave signs through a callback. The door's host key is the public key with `sign` replaced by the enclave's and a placeholder for `getPrivatePEM`, since ssh2 signs the exchange synchronously with a key it believes it holds (`lib/protocol/kex.js:731`).
- `ssh2@1.17.0.patch` is kept, under `patchedDependencies`, for the channel `link@spwn`; every other channel type is refused as unknown and every global request is refused.
- The agent of ADR-026 is written on the agent's wire in the link brick, not on ssh2's `AgentProtocol`.
- The programs are built with `--external cpu-features`; ssh2's install script stays unbuilt.
- The two algorithms the TypeScript end cannot speak are a line of `specs/port/divergences.md`. That line needs the owner's word before T1-LINK starts: it is a choice the plan did not make.

## Consequences

- The strongest argument against: the link's cryptography would rest on a library its maintainer supports on Node alone, at a release fifteen months old, held in place by a patch and by a shim over ssh2's internals for the host key, and its key exchange would lose the post-quantum hybrid the Go link negotiates today. A version change of ssh2 or of Bun can break the shim or the patch silently, and only the harness's cases would see it.
- Terrapin (CVE-2023-48795): ssh2 1.17.0 speaks the strict key exchange of OpenSSH, read in its source on 2026-12-02 and not run. `lib/protocol/Protocol.js:218-229` adds `kex-strict-c-v00@openssh.com` (client) or `kex-strict-s-v00@openssh.com` (server) to a custom `kex` list as it does to its defaults, so the list this record sets keeps it; `lib/protocol/kex.js:235-257` turns strict mode on when the peer offers its marker and refuses a handshake whose KEXINIT is not the first packet; `kex.js:1263` and `:1864` reset the sequence numbers at NEWKEYS; `kex.js:1786` keeps the tolerance of IGNORE, UNIMPLEMENTED and DEBUG packets to the non-strict branch. x/crypto offers its marker too (`evidence-linux-link.txt:36` prints the offer of the Go dial). No test of the harness asserts the negotiation (HYPOTHESIS 2026-12-02: both ends negotiate it; the read that settles it is the debug line `Handshake: strict KEX mode enabled` in a run), so condition 6's negotiated tuple is where it is asserted, for a link that must refuse a peer with no marker.
- Between two Macs both running the TypeScript link, the exchange is `curve25519-sha256` alone, where two Go links negotiate `mlkem768x25519-sha256`: recorded traffic loses its protection against a future quantum adversary. Restoring it means a second patch to ssh2, after #1471, on Bun's ML-KEM-768 (a HYPOTHESIS of 2026-12-02: it was not tried). The other way back is `russh` in `native/door`, which has both missing algorithms but takes `native/door` past its 1,000-line budget and is a stop for the owner.
- An enclave behind the door must sign synchronously, or the door cannot answer an exchange; the Swift helper of the device key has to be reached in a way that blocks, or the host key moves to another design.
- The agent and the frame reader are the port's own code, about 190 and 60 lines, proved by the Go test's cases.
- `bun build --compile` depends on `--external cpu-features`; a build without it fails, so the flag belongs to the Makefile's build bodies.
