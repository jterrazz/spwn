# ADR-050: A folder is read as it is

**Status:** Proposed
**Date:** 2026-12-31

## Context

A person keeps Machinefiles and plugins in a folder of their own. Spwn could
follow it only as a git repository, at the commit it had recorded. An edit
showed nowhere until it was committed and then accepted with
`sources update`. People forgot one of the two steps and planned old files.

The pin protected little there. The person who edits the folder is the person
who applies the plan, and the plan's digest already names every byte it read.

The choices were to update by itself at each commit, to copy the folder at
each change, or to read it where it stands.

## Decision

- An opened folder is a name and a path. `sources open` records them, and every read takes the files as they are on disk.
- Spwn runs no git in it and reads nothing of `.git`. `sources add --clone` is gone.
- The folder, its kind folders and each file read must be the person's, written by nobody else, reached by no link and held under one name. Its real path is recorded when it is opened, and compared at each read: a path that leads elsewhere since is refused. Nothing holds the folder between two reads, so its disk can be ejected.
- The plan's digest is the pin. A file that changed between the plan and the apply refuses the apply (`machinefile.plan-changed`), and a plugin that changed since its install needs the day's yes ([ADR-032](032-a-changed-plugin-is-consented-to-by-the-days-apply-of-the-plan-that-shows-it.md)).
- One file with a fault hides no other, and one folder that cannot be read hides no other source.
- Spwn writes in the folder only when asked, by `library new` and `library copy`.
- While somebody watches the Library, the program looks at the folders every two seconds. With nobody watching, it never looks. No file watcher is used ([ADR-047](047-one-table-of-facts.md)).
- A source at an address is still a copy, pinned by its commit.
- The memory carries each followed clone forward as a folder under the same name, even when the folder is gone. Version 0.2.0 kept the path as it was typed, so the record says it is still that path. The first read that reaches the folder follows its links once, as 0.2.0 did at every read, and records the real path in its place. From then on it is held to the rule above. A link changed after that read is never followed.

## Consequences

- An edit is in the next plan, with no other command.
- A digest read before this version is refused once, since a plan no longer names a commit.
- Nothing records which version of the folder was applied. Use git there for that history.
- A folder shared by a group is refused. `chmod -R go-w <path>` is the repair.
- The person's own source, `yours`, is not held to the check on who may write, since some systems create every file writable by the group.
- A folder on a disk that answers slowly makes each look slow.
