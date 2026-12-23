# git-identity

The name and the address the machine's commits are written by, `Name <address>`, written to a file of spwn's own that git reads after the user's own keys (`docs/decisions/001-an-effect-writes-a-file-of-its-own.md`).

- Never reads, writes or unsets a key of the user's: an identity his `.gitconfig` holds, or one a file he includes holds for some repositories, stays his, and git reads Spwn's after it while the setting holds.
- The step that writes them says the keys and never their values, which it reads on its input.
- Needs git 2.30 or later: its undo uses `git config --fixed-value`.
- Makes `~/.config/git` when it is missing, and never removes it: the folder may be the user's.
