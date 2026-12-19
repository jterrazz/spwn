# install

The script that puts the program on a Mac, and checks the release it fetched before it runs anything of it.

## Owns

- [The installer](install.sh) downloads one channel and verifies it in a temporary
  directory under the user's Applications folder.
- It places one app and one link to `Contents/Resources/bin/spwn` inside that app.
  See [Install](../../README.md#install) for the commands and destinations.

## Never

- Runs as root or installs for another account.
- Replaces an app or command that already exists, including a dangling link.
- Uses an update manifest to choose a download.

## How does it choose the build?

Both channels read `checksums.txt` and their [archive](../../docs/guides/release.md#what-should-the-archive-contain)
from `https://github.com/jterrazz/spwn/releases/latest/download`.
The script checks SHA-256 before extraction and runs the staged command with
`--version` before placing the app.

If a destination is occupied, check which app or link owns it.
Keep it in place until you have decided what to do with that installation.
If a sum is missing or differs, stop and check the release assets.

## How do I recover an interrupted install?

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
and refusal paths with a temporary home and a local stand-in for the download.
