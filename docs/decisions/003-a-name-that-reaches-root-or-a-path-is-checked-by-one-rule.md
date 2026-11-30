# ADR-003: A name that reaches root or a path is checked by one rule

**Status:** Proposed
**Date:** 2026-11-30

## Context

An app is installed by a system manager that runs as root, or by a release that is a binary fetched from the internet. A program name, a version, a command, a repository, a release tag and a skill name each end up in an argument list or a path. The previous program (record ADR-040 of the code now replaced) found that one name read by two rules is a name that one of them lets through: a name opening with `-` read as an option, a `..` in a tag climbing out of an API route.

## Decision

Each kind of name has one rule, owned by the library that names and resolves entries, `primitives/library`. The rule is checked where the document is read, and again by every installer where it builds an argument list or a path, since a name also arrives from a peer and a record is read back from a disk. A name never opens with `-`, and an argument list ends its options with `--` before a name.

A release installs only what a checksum vouches for. The program fetches the asset itself, never through a script and never as root, hashes it whole and compares it with every checksum the release gives. A difference refuses it, and so does the absence of any, unless the manifest says why the asset is `unverified`. Nothing is written before that check. A command lands in the search path of the owner by a new file renamed over the old one, so a link left at that name is removed and never followed, and a command that is not the program's own is never overwritten or removed.

A system manager that changes the machine as root takes back only the programs it recorded adding, and refuses a removal whose simulation lists any other program. This is the same law as [ADR-001](001-an-effect-writes-a-file-of-its-own.md): an undo takes away what the program wrote, and nothing it would widen to.

## Consequences

- The installers of the system managers and of releases are plugins of the store, flagged internal. Each proves the rule with a contract case on a fake system, and a real run waits for the first real guest.
- A checksum proves that the bytes are the release's, not who built them. A release whose author is compromised passes, and signatures are not read.
- Held programs, the lock timeout of the system manager's database and the rate limit of the release host are not decided here.
