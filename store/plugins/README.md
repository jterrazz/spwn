# plugins

One installable thing, which may mix an app, settings and skills, and says what it requires.

## Where does shell code go?

Put the installer in `<name>/scripts/install.sh` and name it with
`from: scripts/install.sh`. See [Git](git.yaml) and [its installer](git/scripts/install.sh).
For separate systems, use a matching suffix such as `install-linux.sh` or
`install-macos.sh`. Keep the platform, administrator flag and presence check
in the manifest. Use an existing package manager or the publisher's `url`
when that is all the install needs.

Only a single-line `installed-if.script` probe of at most 128 characters
stays inline. That keeps a short condition beside its installer and keeps
every installer available for separate review. These probes are
[ignored by this build](../../core/machine/plugin/README.md#can-a-probe-skip-an-install).
Prefer a path or command when one proves installation.
