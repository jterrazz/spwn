# ADR-004: A release installs only what a checksum vouches for

**Status:** Proposed
**Date:** 2026-11-30

## Context

A release is a program downloaded from the internet and run on your machine. Nothing it does not vouch for may be written.

## Decision

Spwn fetches the asset itself, never through a script and never as root, hashes it whole and compares it with every checksum the release gives. A difference refuses it, and so does the absence of any, unless the manifest says why the asset is `unverified`. Nothing is written before that check.

A command lands in your search path by a new file renamed over the old one, so a link left at that name is removed and never followed. A command there that Spwn did not write is yours: never overwritten, never removed. Each command is recorded by the hash of the file written, before it lands and once it did, so the next install mends an interrupted one.

## Consequences

- A checksum proves that the bytes are the release's, not who built them. A release whose author is compromised passes, and signatures are not read.
- An asset is read in memory within the time budget of every request and cut at a bound, so a large asset on a slow link fails.
- The installer of releases is an internal plugin of the store, and one enumeration case covers every path an install takes.
