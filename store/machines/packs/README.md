# packs

A plugin pack: a set of plugins grouped by what they are for, which stays linked to them.

The five Ubuntu jobs use [job-base](job-base.yaml) for Git, search, disk checks
and the [job tools](../machinefiles/README.md) with checksummed downloads.

`agent-base` provides the general tools for agents: git and its identity, the clock, the finders, rtk, Claude Code and the check of the disk; a job adds the tools and the skills of its trade. `agent-ready` is illustrative: it shows the shape of a pack and how it names plugins.
