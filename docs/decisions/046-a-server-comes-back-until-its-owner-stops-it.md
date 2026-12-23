# ADR-046: A server comes back until its owner stops it

**Status:** Proposed
**Date:** 2026-12-22

## Context

A machine marked as a server was a mark and a check. Nothing started it when
Spwn opened or after a crash. Starting a machine with nobody watching must
never undo a stop its owner made, wear out a Mac on its battery or take the
memory the owner works with. Apple's Virtualization gives no reason for a
guest's end, so a shutdown from inside looks like a crash.

## Decision

The engine keeps a machine running, in its own beat, for an extension that
declares the grant `keep-running`. Nothing is added to launchd: with the Mac
means when Spwn opens, which its login item decides.

- The machine's record keeps the last word of its owner, written before the
  act: `running` by a start or a restart, `stopped` by a stop. Only `running`
  is ever started. A record with no word is started by nobody.
- Only a person's yes to `servers enable`, for that one machine, has it started. The
  person may give it on this Mac or on a Mac paired with it, by the machine's name.
  A Machinefile, a repository, a choice for every machine or a switch turned with no
  question never can: they only mark the machine. An agent answers the question only
  with a person's yes. Spwn cannot tell the two apart in one shell.
- The yes is a row of its own. `servers disable` takes it back whatever the file
  says. It ends when its switch is turned off, when the engine sees `off` in its file,
  and when the machine is deleted. On again needs a new yes. An `off` that
  came and went while Spwn was closed was not seen, and ends nothing.
- A machine that does not stay up is tried at once, then after 1, 5, 15 and 30 minutes, then every
  hour. Its owner is told once and the need stands. Ten minutes up clear it.
- A low battery or too little memory is waited out without spending a try.
- One start is made at a time, under the turn an owner's act takes, and every
  fact is read again inside it. A start applies no waiting setting (ADR-041).

## Consequences

- A server is back after a crash, a power cut or a restart of Spwn.
- A shutdown from inside the machine is undone. The question says so, and names Stop as the word that holds.
- Nothing comes back while Spwn is closed. The Servers page says so and offers Open at login.
- An owner's act asked during an automatic start waits for the engine's turn,
  and is refused as busy when it does not come in time.
- Spwn and Spwn Next each count only their own machines in the memory they leave to the Mac.
- A hypervisor that says why a guest ended would let a shutdown from inside count as a stop.
