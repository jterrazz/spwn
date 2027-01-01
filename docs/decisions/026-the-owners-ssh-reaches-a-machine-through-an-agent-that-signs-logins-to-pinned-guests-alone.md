# ADR-026: The owner's ssh reaches a machine through an agent that signs logins to pinned guests alone

**Status:** Proposed
**Date:** 2026-11-30

## Context

A guest trusts one key, this Mac's device key, which lives in the Secure Enclave ([ADR-025](025-a-machine-is-reached-by-this-macs-device-key-under-the-host-key-its-record-pins.md)). Your own `ssh build`, your editor's remote mode, `scp` and `git` are OpenSSH, which cannot reach an enclave key except through an agent. An agent that relayed your own keys, or signed for any session, would sign for more than the guests.

## Decision

- The engine serves an ssh agent on `agent.sock`, in its own state folder, made 0600 in that 0700 folder, while it runs. Each connection's peer is read from the kernel, and a peer of another user, or one whose user cannot be read, is closed unanswered.
- The agent holds the device key alone. It never reads `SSH_AUTH_SOCK` and relays no other agent. Adding, removing, locking and listing signers are refused.
- It signs only the publickey login of that key, for a session the connection was bound to by `session-bind@openssh.com`. The binding must verify under its host key, that key must be an ed25519 key pinned in the record of a machine of this Mac, and the binding must not be forwarded. A binding refused leaves the connection signing nothing more.
- Spwn writes its own `ssh/config` and `ssh/known_hosts` in that state folder, one `Host` block per pinned machine of this Mac, by its bare name. The block reaches the machine through `spwn internal pipe`, offers the device key through the agent alone, and holds the host key to the pin with `StrictHostKeyChecking yes`. A name ssh would read as an option gets no block.
- Beside it Spwn writes `ssh/included`, the same blocks less those whose name your own file already declares, so your own `ssh <name>` keeps your settings.
- Your `~/.ssh/config` gets one marked block at its top, an `Include` of `ssh/included`, written at the first machine pinned and taken back at uninstall. Every byte outside the block stays yours.
- `machines ssh` and `machines exec` run `/usr/bin/ssh -F` on Spwn's own file, so your configuration never adds a forwarding to them.

## Consequences

- A process of your user can make the agent sign a login to a guest of this Mac, which it could already do through `machines exec`. It cannot make it sign for a guest's forwarded agent. A plain publickey login names no host: a process of your user that also holds the host key of a guest, as root there can, may have one signed for the session of another server that trusts this key. A machine that asks gets only logins that name their host ([ADR-055](055-a-machine-enters-another-through-its-own-door.md)).
- A machine of another Mac is reached from that Mac: its guests trust that Mac's key alone.
- A client that does not bind its session signs nothing.
