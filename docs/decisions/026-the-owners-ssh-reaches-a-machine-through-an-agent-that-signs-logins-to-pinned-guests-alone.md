# ADR-026: The owner's ssh reaches a machine through an agent that signs logins to pinned guests alone

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

ADR-025 has a guest trust one key, this Mac's device key, which lives in the Secure Enclave. The engine's own dial signs with it through the device brick's port and asks no agent. But the owner's own `ssh build`, his editor's remote mode, `scp` and `git` are OpenSSH, and OpenSSH cannot reach an enclave key except through an agent.

Three ways were weighed (`s4-04c-plan.md`):

- (a) The engine opens every session itself and the CLI relays a pty. It still needs an agent for his own ssh, since a guest trusts the enclave key alone, and it adds a byte-stream wire the kernel does not have.
- (b) The engine serves an agent holding the device key alone.
- (c) Today's way: the released engine's agent relays every key of the owner's own agent, signs for an unbound session, and writes one `accept-new` block per machine in his file.

The owner ruled (b), narrowed, on 2026-11-30 ("tout ok" to the four questions of that plan). Apple's `/usr/bin/ssh`, OpenSSH_10.3p1, sends `session-bind@openssh.com` before it asks a signature (probe of 2026-11-30 on a throwaway macOS guest).

## Decision

- The engine serves an ssh agent on `agent.sock`, in its own state folder beside `engine.sock`, made 0600 in that 0700 folder, while it runs. Beside that mode, each connection's peer is read from the kernel (`LOCAL_PEERCRED` on macOS, `SO_PEERCRED` on Linux, through the system door), and a peer of another user, or one whose user cannot be read, is closed unanswered.
- The agent holds the device key alone. It never reads `SSH_AUTH_SOCK` and relays no other agent. Adding, removing, locking and listing signers are refused.
- It signs only the RFC 4252 publickey login of that key, and the login OpenSSH 8.9 and later binds to the host (`publickey-hostbound-v00@openssh.com`, which must name the host key the session was bound by), for a session the connection was bound to. The binding must verify under its host key, that key must be an ed25519 key pinned in the record of a machine of this Mac, and the binding must not be forwarded. A binding refused leaves the connection signing nothing more.
- Spwn writes its own `ssh/config` and `ssh/known_hosts` in that state folder, one `Host` block per pinned machine of this Mac, by its bare name. The block reaches the machine through `spwn internal pipe`, offers the device key through the agent alone, and holds the host key to the pin with `StrictHostKeyChecking yes`. A name ssh would read as an option gets no block.
- Beside it Spwn writes `ssh/included`, the same blocks less those whose name the owner's own file already declares, so his own `ssh <name>` keeps his settings for a name he declared, while `machines ssh` and `machines exec`, on `ssh/config`, always dial under the pin.
- The owner's `~/.ssh/config` gets one marked block at its top, an `Include` of `ssh/included`, written at the first machine pinned and taken back at uninstall. Every byte outside the block stays his.
- `machines ssh` and `machines exec` run `/usr/bin/ssh -F` on Spwn's own file, so his own configuration never adds a forwarding to them.

## Consequences

- A process of the owner's user can make the agent sign a login to a guest of this Mac, which it could already do through `machines exec`. It cannot make it sign anything else, nor sign for a guest's forwarded agent.
- A machine of another Mac is reached from that Mac until the link carries a session: its guests trust that Mac's key alone.
- A client that does not bind its session signs nothing.
