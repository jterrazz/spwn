# ADR-004: A release installs only what a checksum vouches for

**Status:** Proposed
**Date:** 2026-11-30

## Context

A release is a binary downloaded from the internet and run on the machine of the owner. The previous program (record ADR-040 of the code now replaced) fetched it through the API of the release host, and decided that nothing the release does not vouch for is written.

## Decision

The program fetches the asset itself, never through a script and never as root, hashes it whole and compares it with every checksum the release gives. A difference refuses it, and so does the absence of any, unless the manifest says why the asset is `unverified`. Nothing is written before that check.

A command lands in the search path of the owner by a new file renamed over the old one, so a link left at that name is removed and never followed. A command there that is not the program's own is the owner's: never overwritten, never removed. Each command is recorded by the hash of the file written, before it lands and once it did, so an interruption between two commands holds no release and the next install mends it.

## Consequences

- A checksum proves that the bytes are the release's, not who built them: a release whose author is compromised passes, and signatures are not read.
- An asset is read in memory within the time budget of every request and cut at a bound, so a large asset on a slow link fails. The small programs of the store fit.
- The installer of releases is a plugin of the store, flagged internal, and the invariant has one enumeration case over every path an install takes.
