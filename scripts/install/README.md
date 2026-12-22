# install

The script that puts the program on a Mac, and checks the release it fetched before it runs anything of it.

## Owns

- [The installer](install.sh) downloads one channel and verifies it in a temporary
  directory under the user's Applications folder.
- It places one app and one link to `Contents/Resources/bin/spwn` inside that app.
  See [Install](../../README.md#install) for the commands and destinations.

## Never

- Requests `sudo` or accepts a root user.
- Offers to upgrade or uninstall an existing copy.
- Uses an update manifest to choose a download.

## Before you run it

Read the script first. Run it as yourself on an Apple silicon Mac. It
requires Darwin, `arm64` or `aarch64` and an absolute `HOME`. Check that
`HOME` is yours and its destination folders are safe. The script follows
links in parent folders, which can lead outside your home.

The first argument selects `release` (the default) or `next`. The script
can create `~/Applications` and `~/.local/bin` before it checks both
destinations. An existing app or command, even a dangling link at either
name, stops the install **before any download**. For removal, review
`spwn uninstall --plan` or `spwn-next uninstall --plan`. An app you moved
to `/Applications` stays: move it to the Trash yourself. Read the
[limits of uninstall](../../app/engine/README.md).

## How does it choose the build?

Both channels read `checksums.txt` and their [archive](../../docs/guides/release.md#what-should-the-archive-contain)
from `https://github.com/jterrazz/spwn/releases/latest/download`.
Each HTTPS download has a 600-second limit. The script checks SHA-256
before extraction and runs the staged command with `--version` before
placing the app. The checksum list comes from the same release. It has
no independent signature check here.

If a destination is occupied, check which app or link owns it.
Keep it in place until you have decided what to do with that installation.
If a sum is missing or differs, stop and check the release assets.

## How do I recover an interrupted install?

The script reserves the app folder and creates the link before it moves
`Contents` into place. Exit and handled signals trigger an attempt to
remove the temporary files, lock and unfinished installation. Cleanup
can fail or be interrupted. A link can point at an incomplete app.

1. Look at the terminal that ran the installer. Check `ps -ax` for a running install.
   If one is running or you are unsure, wait.
2. Use the exact lock path from the failure. Inspect its owner and contents.

    ```sh
    lock="$HOME/Applications/.Spwn.app.install-lock"
    ls -ld "$lock"
    ls -la "$lock"
    ```

    For Next, set `lock="$HOME/Applications/.Spwn Next.app.install-lock"` instead.

3. Only after the process has stopped, and only for an empty lock directory you own,
   use `rmdir "$lock"`. Leave a link, a nonempty directory or another user's lock alone.
   Recheck the two destinations before retrying.

[Installer specs](../../specs/shipped/install/install.test.ts) exercise both channels
and refusal paths with a temporary home, the release packer and stand-ins
for `uname`, `id` and `curl`. They fetch no public release.
