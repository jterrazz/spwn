# git-signing

Whether the machine signs its commits, with its own key, written to a file of spwn's own that git includes (`docs/decisions/001-an-effect-writes-a-file-of-its-own.md`).

- Needs git 2.30 or later: its undo uses `git config --fixed-value`, which git 2.30 added.
- Makes `~/.config/git` when it is missing, and never removes it: the folder may be the user's.
