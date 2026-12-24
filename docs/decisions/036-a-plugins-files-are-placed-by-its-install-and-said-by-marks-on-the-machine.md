# ADR-036: A plugin's files are placed by its install, and said by marks on the machine

**Status:** Proposed
**Date:** 2026-12-15

## Context

A plugin may place a file, or one managed block in four files of yours (`~/.zshrc`, `~/.zprofile`, `~/.gitconfig`, `~/.ssh/config`), between begin and end markers. Whoever writes there must know later which bytes are Spwn's, on the machine, at the moment it replaces or removes them.

## Decision

1. **The plugin brick places a plugin's files.** A file has no name and no value a person sets: it comes with its plugin's install and goes with its removal, its bytes are in the sum you consent to there, and the plan that installs the plugin shows it.
2. **What Spwn placed is said by marks in the machine's home.** One small file per placed file or block, in Spwn's own folder of `~/.config`, holds the plugin, its sum, the sha256 of what was written and the path. A step checks it, on the machine and when it runs, so the bytes it replaces or removes are still Spwn's.
3. **Nothing is written through a link.** A step refuses a symbolic link at the file and at every folder on its way from the home. A `.zshrc` your dotfiles link is therefore left, with a failed step that says so.
4. **A whole file never lands in a folder named `bin`**, whatever `mode:` it says, and never in a folder Spwn keeps its own files in.
5. **The plan shows a placed file by its lines.** The whole sha256 of the file and every line that comes or goes are in the words of its step, so both digests read them. The lines drawn over a file Spwn placed before are Spwn's own, held to the mark's sha256: no byte of yours is drawn.
6. **The marks are the record of a plugin of files alone, for consent too.** Once a mark names another sum than the plugin's file has now, every step of its plan is a change: it runs only on the word given to the day's apply, and the night answers `plugins.source-changed` with nothing written. A first placing is not a change.
7. **The line end Spwn adds before a block is taken back only under a sum.** The mark of a block written after a file with no final line end holds the sha256 of every byte then before the block. The take-back strips that line end only while those bytes still sum to it and nothing follows the block.

A fragment merged into a JSON file is [ADR-037](037-a-plugins-defaults-and-merges-are-its-own-values-said-by-marks-and-given-back.md)'s.

## Consequences

- Your four files change only between the markers of the block. The step proves it before it renames the new text over your file.
- A machine whose marks folder is removed forgets what Spwn placed: every placed file is then yours, and left.
- A Mac whose dotfiles are links gets no block. Following a link would write a path that is none of the four.
