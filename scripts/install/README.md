# install

The script that puts the program on a Mac, and checks the release it fetched before it runs anything of it.

## Contract

- Owns: the one script a person runs to get the program, `install.sh`, read before it is run; the check of the release it downloads against the sums its release page names; and the two places it writes in the home of whoever runs it, as one channel, the release unless its first word is `next`: the app in `~/Applications` (`Spwn.app` or `Spwn Next.app`), and one link, `~/.local/bin/spwn` or `~/.local/bin/spwn-next`, to the command line inside it, `Contents/Resources/bin/spwn`.
- Imports: nothing; it is a script of the root, no part of the program.
- Imported by: nothing; the page of a release points to it.

## Never

- Runs with sudo, or writes anything outside the home of whoever runs it.
- Replaces a name already taken: an app of its name, or anything at its link's name, refuses the run before anything is fetched.
- Uninstalls: once installed, `spwn uninstall` (or `spwn-next uninstall`) is the program's own. No upgrade exists before V1 (plan amendment 72).

## Proved

`specs/shipped/install/install.test.ts` runs the script on a home of its own, for each channel, using the release packer, with stand-ins for `uname`, `id` and `curl`, so nothing is fetched and no real home is reached.
