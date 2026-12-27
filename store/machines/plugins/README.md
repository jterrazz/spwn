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
[ignored by this build](../../../packages/core/machine/plugin/README.md#can-a-probe-skip-an-install).
Prefer a path or command when one proves installation.

If the installer writes as an administrator, add `scripts/remove.sh`, name it with
`removed-by: scripts/remove.sh` and have it take back everything the installer
wrote. The install records its words and its rights, and a removal runs what was
recorded. Only a plugin of this folder may name one: it ships inside Spwn and is
signed with the app. See [the browser of the jobs](browser-sandbox.yaml).

## What may a script call?

**Name every program a new Ubuntu 24.04 lacks in `requires`.** The image has
neither `unzip` nor Node, for instance. A plugin that is there only for others,
such as [unzip](unzip.yaml), has a `why` and `internal: true`.
[A spec](../../specs/plugins/bare/bare.test.ts) reads every script, sample and
check, and names the program that nothing brings. An installer of another maker
is read by a person first, then written there with what it calls.

## Why does qmd have a script of its own?

One package it needs, `stdout-update` 4.1.2, was published on 2026-12-22 without the
proof of origin its versions had before. mise refuses it, and that check
stays on. [The script](qmd/scripts/install.sh) asks mise for the packages as they stood the
day before, so an update brings nothing newer and says why. Bun makes no such check. When
`stdout-update` or qmd publishes a version mise accepts, delete the script and its
preference in [the plugin](qmd.yaml).
