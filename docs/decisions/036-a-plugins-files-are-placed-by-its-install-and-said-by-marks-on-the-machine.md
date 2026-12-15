# ADR-036: A plugin's files are placed by its install, and said by marks on the machine

**Status:** Proposed
**Date:** 2026-12-15

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The owner accepted, on 2026-12-13, that Spwn writes one managed block in four files of his (`~/.zshrc`, `~/.zprofile`, `~/.gitconfig`, `~/.ssh/config`), between standard begin and end markers, shown in the plan (`rework/DECISIONS.md`, "the owner's answers to the setup-architecture college"; the estate's record of it is the spwn wiki's ADR-024), and the repo design v7, whose plugins say `files:` with `to`, `include-in`, `merge-into` and `mode` (change K4, "placed, recorded and taken back by the setting brick"). Lot SETUP-L4 builds it, and met four calls the plan does not make.

## Decision

1. **The plugin brick places a plugin's files, not the setting brick.** A file has no name and no value a person sets: it comes with its plugin's install and goes with its removal, its bytes are already in the sum the owner consents to there, and the plan that installs the plugin is the one that shows it. The setting brick still has no door to the home of a machine of the fleet (`settings.no-home`), so a file placed through it would be placed nowhere. `files:` is a key of the plugin, and `settings[].files` is gone.
2. **What Spwn placed is said by marks in the machine's home, not by a record of the engine**, as the skills and MCP servers of a plugin are: one small file per placed file or block in Spwn's own folder of `~/.config`, named by the sha256 of what it marks, holding the plugin, its sum, the sha256 of what was written and the path. A plugin of files alone keeps no install record, and the mark is what lets a step check, on the machine and when it runs, that the bytes it replaces or removes are still Spwn's.
3. **Nothing is written through a link.** A step refuses a symbolic link at the file and at every folder on its way from the home. A `.zshrc` his dotfiles link is therefore left, with a failed step that says so. The other choice, following the link as the agents' configurations do, writes a path that is none of the four.
4. **The closed list stays closed on the whole-file side too.** A whole file still never lands in a folder named `bin`, whatever `mode:` it says, and never in a folder Spwn keeps its own files in. So the v7 tree's `gate-host-user`, which places three programs in `~/.local/bin` with `mode: '0755'`, stays refused: opening `bin` to a plugin's file is a new record of his, not a consequence of `mode:`.

A file merged into a JSON file (`merge-into`) is read and refused as unfit until a lot carries it: a key that fits and places nothing would let a plugin validate and do nothing. Lot L4b carries it, into `~/.claude/settings.json` alone ([ADR-037](037-a-plugins-defaults-and-merges-are-its-own-values-said-by-marks-and-given-back.md), Proposed).

5. **The plan shows a placed file by its lines, in the words of its step.** The words a person approves are what both digests read, the call's and the Machinefile's, so the whole sha256 of the file and every line that comes or goes ride there, and the text itself, the step's last word, is data the guard of a user step does not read. The lines drawn over a file Spwn placed before are Spwn's own, held to the mark's sha256: no byte of the owner's is drawn.

6. **The marks are the record of a plugin of files alone, for consent too.** Once a mark of the plugin names another sum than its file has now, every step of its plan is a change: a file written again, a file or a block taken back, and a file or an include line it adds. Such a plan runs only on the word given to the day's apply, and the night answers `plugins.source-changed` with nothing written. A first placing of a plugin no mark names is not a change; whether the night may carry one is the Machinefile's own consent, not this record's.
7. **The line end Spwn adds before a block is taken back only under a sum.** The mark of a block written after a file with no final line end holds, on a second line, the sha256 of every byte then before the block. The take-back strips that line end only while those bytes still sum to it and nothing follows the block; otherwise it cuts the block alone.

## Consequences

- His four files change only between `# >>> spwn files <plugin> >>>` and `# <<< spwn files <plugin> <<<`; the step proves it to itself before it renames the new text over his file (`core/machine/plugin/README.md`, item 10; `specs/plugin/files/border.test.ts`).
- A machine whose marks folder is removed forgets what Spwn placed: every placed file is then the owner's, and left.
- Point 3 is the one he may want reversed: his real `.zshrc` on a Mac whose dotfiles are links gets no block until he says a link may be followed.
- Point 4 leaves `gate-host-user` to a ruling.
