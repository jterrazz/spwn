# install

The script that puts the program on a Mac, and checks the release it fetched before it runs anything of it.

## Contract

- Owns: the one script a person runs to get the program, `install.sh`, read before it is run; the check of the release it downloads against the sums its release page names; and the two places it writes in the home of whoever runs it: the app in `~/Applications`, and one link, `~/.local/bin/spwn-next`, to the program inside it.
- Imports: nothing; it is a script of the root, no part of the program.
- Imported by: nothing; the page of a release points to it.

## Never

- Runs with sudo, or writes anything outside the home of whoever runs it.
- Replaces a name already taken: an app of its name, or anything at its link's name, the released Spwn's `station` and `tart` beside it included, refuses the run before anything is fetched.
- Upgrades or uninstalls: once installed, `spwn-next upgrade` and `spwn-next uninstall` are the program's own.

## Proved

`install_test.go` runs the script on a home of its own, with stand-ins for `uname`, `id` and `curl`, so nothing is fetched and no real home is reached.
