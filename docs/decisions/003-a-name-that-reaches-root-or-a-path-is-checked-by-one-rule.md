# ADR-003: A name that reaches root or a path is checked by one rule

**Status:** Proposed
**Date:** 2026-11-30

## Context

An app is installed by a system manager that runs as root, or by a release fetched from the internet. A program name, a version, a command, a repository, a release tag and a skill name each end up in an argument list or a path. A name opening with `-` can be read as an option, and a `..` in a tag can climb out of a route. A name read by two rules is a name that one of them lets through.

## Decision

Each kind of name has one rule, owned by the library that names and resolves entries, `packages/primitives/library`. The rule is checked where the document is read, and again by every installer where it builds an argument list or a path, since a name also arrives from a peer and a record is read back from a disk. A name never opens with `-`, and an argument list ends its options with `--` before a name.

## Consequences

- The installers of the system managers and of releases are internal plugins of the store. Each proves the rule with a contract case.
- A name that breaks its rule is refused by the reading of the document, before any installer is asked.
