# store

The built-in Library of images, plugins, packs, templates and Machinefiles for specific jobs.

| To provide             | Write                                            | Example                                                    |
| ---------------------- | ------------------------------------------------ | ---------------------------------------------------------- |
| A computer for a job   | A [Machinefile](machines/machinefiles/README.md) | [Video editor](machines/machinefiles/video-editor.yaml)    |
| A starting system      | An [image](machines/images/README.md)            | [Ubuntu](machines/images/ubuntu-24.04.yaml)                |
| One installable item   | A [plugin](machines/plugins/README.md)           | [Git](machines/plugins/git.yaml)                           |
| A group of plugins     | A [pack](machines/packs/README.md)               | [Agent base](machines/packs/agent-base.yaml)               |
| An example combination | A [template](machines/templates/README.md)       | [Agent workspace](machines/templates/agent-workspace.yaml) |

## Owns

- Built-in data read by the [Library](../packages/primitives/library/README.md).
  The [zone](zone.yaml) defines the five kinds. A kind's declaration and an individual
  file's availability answer different questions.
- Extra files carried with a plugin and the [registered effects](store.ts) that need code.

## Never

- Runs the install on a machine. The [plugin brick](../packages/core/machine/plugin/README.md)
  selects the method and plans the work.
- Implements a feature such as a page, call or Machinefile key. Those
  belong to the core or an extension. Each kind's owner resolves, checks
  and applies its entries.
- Stores one person's settings, project data or credentials. Keep a
  project's Machinefile with the project. Only reusable job Machinefiles ship in the store.
  Extensions live separately.

## How do I add an item?

Read a file of the same kind and its owner's contract. Each kind is in the
folder of its domain, `machines/` or `agents/`. Each entry is
`<kind>/<name>.yaml`, the address a machine records, which never says the domain. Declare `kind` and omit `name`. The filename
supplies the name. A folder beside it with that name holds extra files.

Give it the name a person reads. A pack says it under `title`, a job in its
`job.yaml`. Name a plugin in [titles](titles.yaml), never in its own file, and
there too each check it ships under another name than its own. A machine's
record holds every byte of a plugin's file, so a new name there would mark the
plugin changed on each machine that has it.

A job can name an image, packs and individual plugins.
A template can name an image and packs. A pack names plugins. A plugin
can name only the plugins it requires. Images name no other entries.
Do not reference a pack from a plugin or a template from a pack.
[Built-in references](../specs/architecture/__setup__/rules/store.ts) must
use `'@spwn/<name>'`. A bare name selects the owner's Library.
For example, the workspace template names an [Ubuntu image](machines/images/ubuntu-24.04.yaml)
and the [agent-ready pack](machines/packs/agent-ready.yaml). It illustrates the format.
The [agents](agents/agents/README.md) and [teams](agents/teams/README.md) folders reserve space for drafts.

### Which jobs can I start?

Run `spwn library list --source spwn --kind machinefile`. The [job guide](machines/machinefiles/README.md)
walks through creating a computer, reviewing the plan and checking the tools.
The [original targets](../apps/engine/specs/whole/fleet/target/library/README.md)
remain as historical inputs to a separate diagnostic.

### What can a plugin include?

Use one [manifest](../docs/reference/plugin-manifest.md) without a
version field. The reader rejects unknown keys. Add new contributions
to the [API](../packages/core/plugin/README.md) first. Check [actual use](../docs/reference/api-coverage.md#plugins)
separately from schema support.

A plugin can provide one app, multiple settings and skills, and one
service among other contributions. [Agent Browser](machines/plugins/agent-browser.yaml)
requires [Bun](machines/plugins/bun.yaml), an internal dependency like [Homebrew](machines/plugins/homebrew.yaml).
The [service example](machines/plugins/x.yaml) declares a host command and cookie
selectors. **Never store cookie values.** This build provides no relay
or browser session for it. Omitted cookie names describe all cookies
on the selected domains. A declaration gives no privacy guarantee.

### How will the machine install it?

Check each target. On Debian the [generic tool cases](specs/plugins/generic/generic.test.ts)
expect `bat`, `build-essential`, `docker`, `eza`, `fd`, `gh`, `hyperfine`,
`jq`, `ripgrep`, `rustup`, `tmux` and `zstd` to install through APT as
root. Some tools, including [ripgrep](machines/plugins/ripgrep.yaml), also have
Homebrew methods. [Docker](machines/plugins/docker.yaml) lists only APT.

The publisher's script installs [mise](machines/plugins/mise.yaml) in the home on Linux and Mac,
[uv](machines/plugins/uv.yaml) on Linux and [rustup](machines/plugins/rustup.yaml) on Mac.
The [fleet check](../apps/engine/specs/whole/fleet/held.test.ts) allows
named gaps. It cannot establish that an entry works on a given system.

For a script, [check what the plan covers](../packages/core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover).
The publisher can change a download at the same URL after review.
[Download checks](specs/plugins/official/official.test.ts) cover HTTPS and
failure handling. An HTTPS address or a version pin alone cannot prove
which bytes the publisher will serve.

## Which effect should I read?

For a procedure, mark the setting `effect: true` and register the
adjacent `effect.ts` in [store.ts](store.ts). Import only the plugin API
and standard library. The effect returns steps and their undo, or
managed blocks. The core performs the changes. When removing a procedure,
update the registration and manifest together. Remove dependent references
including pack entries before deleting a plugin.

| Procedure                                  | Example                                                                                                                            | What to check on undo                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Manage a block                             | [Authorized key](machines/plugins/authorized-key/effect.ts)                                                                        | [An edited block stays with the user.](specs/authorized-key/held/)                |
| Include a file after existing Git settings | [Identity](machines/plugins/git-identity/effect.ts) and [signing](machines/plugins/git-signing/effect.ts)                          | [The user's own entries survive.](specs/git-identity/after/)                      |
| Change Mac preferences                     | [Dock](machines/plugins/dock/effect.ts)                                                                                            | Check the list of apps and automatic hiding independently.                        |
| Change a system setting                    | [Firewall](machines/plugins/firewall/effect.ts) and [restart after power loss](machines/plugins/restart-after-power-cut/effect.ts) | [Keep the original choice across repeated applications.](specs/admin/given-back/) |
| Change a value per power source            | [System sleep](machines/plugins/never-sleeps/effect.ts)                                                                            | Restore only waits that still have the value Spwn left.                           |

[Git signing](specs/git-signing/after/) writes a separate file and adds
a conditional include after existing settings. Undo targets that include
and the entire managed file, leaving the folder. Keep personal edits out
of that file. A failed undo can leave changes behind.

Exercise the procedure in [a manifest case](../packages/core/plugin/specs/schema/manifest.cases.yaml)
and the [store specs](specs/). The [admin proofs](specs/admin/rooted/) check which
steps need authorization. Keep the [two admin declarations](../packages/core/plugin/README.md#does-the-effect-need-admin-rights)
together when you change a setting. Pair `sudo: true` with `admin: true`.
[S-08](../specs/architecture/__setup__/rules/manifests.ts) checks for the
two declarations at plugin level. Inspect each step yourself. Host admin
steps require an attended [plan authorization](../packages/core/engine/system/README.md#who-can-run-an-administrator-step).
Test set and undo on fresh and populated systems. Model tests cover the
values and starting states they exercise.

## What goes into a build?

The [store generator](../apps/engine/__tests__/__setup__/stored.ts) embeds files below the
carried folders, including their READMEs. This top-level page stays outside that payload.
[Carried paths](store.ts) must start with a recognized folder and name a
file below it. The check rejects absolute paths, empty components, `.`,
`..`, backslashes, NUL and names beginning with a dot or underscore.
The generator skips excluded names and refuses links and other nonregular
files it encounters among the included paths. It can also reject quotes
and control characters in a path.

After a data change run `make generate` and check the [embedded store](../apps/engine/__tests__/stored.test.ts)
against the source bytes.
