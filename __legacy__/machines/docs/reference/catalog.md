# The catalog's package format

A package of the catalog is one YAML file in the schema `station.package/v1`: what a thing is, and how it is installed or set on each system. This page is the format, every key of it; what Machines does with an app is [Apps and skills](apps-and-skills.md), with a setting [Settings](settings.md).

| Section                | Answers                                                         |
| ---------------------- | --------------------------------------------------------------- |
| The file               | Where a package lives, how strictly it is read, its schema      |
| Package keys           | Every key of a package, and which kinds read it                 |
| The selector           | Which machines a method or a disk row is for                    |
| Methods                | The manager keys, and the overrides a method may carry          |
| Managers               | What a manager installs by, and each system's priority          |
| Options                | The typed values a package asks, and how a value reads one      |
| One package per method | An example of each manager key, across systems                  |
| What is read today     | The keys declared for later lots, which this station holds only |

## The file

The built-in packages are embedded in the binary, `catalog/packages/<category>/<name>.yaml`: the folder is the package's category (`git`, `ai-agents`, `security`...), the file's name its `name`. Its first key names the schema, `package: station.package/v1`. The owner's own packages, `~/.config/station/catalog/<category>/<name>.yaml`, and a shared source's, `packages/<category>/<name>.yaml` of its repository ([the shared layout](machinefiles.md#the-shared-layout)), stand above them: a same-name package replaces the built-in one whole, never merged ([Machinefiles](machinefiles.md#sources-and-origins)), and an owner's file refused stops every command that reads the catalog at its line ([what is read today](machinefiles.md#what-is-read-today)).

A file is read strictly, so a typo is a refusal with its line, never a silent default:

- the schema first: a file naming a newer one, `station.package/v2`, is refused with `update station` before anything else is judged;
- one YAML 1.2 document, every key known (`line 9: field tint not found`), the hint naming `update station` in case a newer station wrote that key;
- no anchor, alias or merge key: a value is written out;
- no plain scalar that YAML 1.1 reads otherwise (`yes`, `on`, `0755`): write `true`, quote it, or `0o755`;
- every enumerated value one of its list, every check of this page passed.

The JSON Schema an editor checks a file against, [`packages/api/schemas/station.package.v1.json`](../../packages/api/schemas/station.package.v1.json), is projected from the decoder's Go types by `make generate`. It checks the keys, their types, the required ones and the enumerated values. Only Machines checks the rest: a key that belongs to another kind, a method's one manager key, an option's default against its type, a version range, an `${option.<name>}` reference, and what judges the catalog whole (a requirement that names no app, two managers of one method key), whose refusal names the file it is in.

The lists stand by category, in the categories' order (`Package Managers`, `Runtimes`, `Shell & Terminal`... for the apps; `Shell`, `Terminal`, `Security`... for the settings), then by name. A file has no order of its own.

## Package keys

| Key               | Kinds        | Value                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package`         | all          | the schema, `station.package/v1`                                                                                                                                                                                                                                                                                                                                                             |
| `kind`            | all          | `manager` (installs other packages), `app` (run or used), `setting` (a state of the system)                                                                                                                                                                                                                                                                                                  |
| `name`            | all          | the package's name, its file's                                                                                                                                                                                                                                                                                                                                                               |
| `description`     | all          | one line, the owner's words                                                                                                                                                                                                                                                                                                                                                                  |
| `requires`        | all          | packages installed before it, for it, whichever method carries it; a setting requires one app, and a file it writes that another app's `disk` declares (the path itself or a folder above it, matched on names, without case, as a macOS volume opens them; a link is not followed) is written only where that app is installed too; what one method alone needs is that method's `requires` |
| `after`           | all          | packages applied before it when both are, never installed for it                                                                                                                                                                                                                                                                                                                             |
| `phase`           | all          | `image` (baked into a VM image by every Machinefile that lists it, whatever its bake list, and left by every other apply: `linux-kernel`), `boot` (a VM's first start), `apply` (the default)                                                                                                                                                                                                |
| `needs`           | all          | what every method asks of the owner: `sudo`, `terminal`, `license`, `app-store-login`                                                                                                                                                                                                                                                                                                        |
| `after-apply`     | all          | what has to follow for it to take: `restart-dock`, `restart-finder`, `restart-menu-bar`, `logout`, `reboot`                                                                                                                                                                                                                                                                                  |
| `renamed-from`    | all          | the names it had before                                                                                                                                                                                                                                                                                                                                                                      |
| `deprecated`      | all          | `why` it goes (required), and the package to `use` instead                                                                                                                                                                                                                                                                                                                                   |
| `options`         | all          | the values it asks, typed ([Options](#options))                                                                                                                                                                                                                                                                                                                                              |
| `methods`         | all          | the ordered list of ways to install or set it; the first that matches the machine wins                                                                                                                                                                                                                                                                                                       |
| `manages`         | manager      | the method keys it installs by ([Managers](#managers))                                                                                                                                                                                                                                                                                                                                       |
| `priority`        | manager      | where it stands in each system's default priority: `macos`, `ubuntu`, `debian`                                                                                                                                                                                                                                                                                                               |
| `provides`        | manager, app | the commands it puts on the search path, by which its presence is read; each is one file name: no `/`, never `.` nor `..`, never opening with `-`                                                                                                                                                                                                                                            |
| `then`            | manager, app | settings applied once it and every app of its run are installed                                                                                                                                                                                                                                                                                                                              |
| `replaces`        | manager, app | the default it replaces, as the toolbelt says it (`cat (for humans)`)                                                                                                                                                                                                                                                                                                                        |
| `bundle`          | manager, app | its `/Applications` bundle, without `.app`                                                                                                                                                                                                                                                                                                                                                   |
| `version-read`    | manager, app | how its installed version is read: `args`, a `pattern`, or a `path` glob                                                                                                                                                                                                                                                                                                                     |
| `supersedes`      | manager, app | the formula it replaces, uninstalled once it is in                                                                                                                                                                                                                                                                                                                                           |
| `accepts`         | manager, app | another source whose copy stands for its install, never managed: `app-store`                                                                                                                                                                                                                                                                                                                 |
| `updates`         | manager, app | who moves its version: `self`, its own updater (Claude, Ghostty, a browser): Machines checks it is there, never reads it behind, never updates it; its lock line keeps the version it was installed at, for a new Mac to start from                                                                                                                                                          |
| `live`            | manager, app | how it is read running: a `process` name, or a `command`                                                                                                                                                                                                                                                                                                                                     |
| `ports`           | manager, app | the ports it serves on, each a `port` and its `label`, a hint a listening port is shown with ("probably Vite"), and what a shared port sets: `http`, `env`                                                                                                                                                                                                                                   |
| `disk`            | manager, app | its Disk row ([Disk](disk.md)): `paths`, `installed`, `removal`, `size`, `free`, `erase`, `no-erase`, `quit`, `relocate`, `misplaced`                                                                                                                                                                                                                                                        |
| `agent`           | manager, app | its line in the machine's [`spwn` skill](apps-and-skills.md#the-spwn-skill), for an AI agent: when to use it and the one command shape; absent, the skill says its `description`                                                                                                                                                                                                             |
| `help`            | setting      | the hint a form shows                                                                                                                                                                                                                                                                                                                                                                        |
| `requires-one-of` | setting      | apps of which any one serves, never beside `requires`                                                                                                                                                                                                                                                                                                                                        |
| `guided`          | setting      | it opens System Settings for the owner to finish                                                                                                                                                                                                                                                                                                                                             |
| `reversible`      | setting      | `station settings off` takes it back                                                                                                                                                                                                                                                                                                                                                         |
| `run-once`        | setting      | an action, never judged after it ran                                                                                                                                                                                                                                                                                                                                                         |
| `declares`        | setting      | the port it opens to the machine's network: `port`, `via`, `label`                                                                                                                                                                                                                                                                                                                           |
| `sets`            | setting      | the values it sets, as its check reads them back: `key`, `value`                                                                                                                                                                                                                                                                                                                             |
| `writes`          | all          | the files of yours it writes when applied or installed, each a `path`, its `level`, a `note`, a selector, and a `block`: the exact lines it puts in the file, marker lines included, when it writes one block of it                                                                                                                                                                          |

`writes` is what a plan names before anything runs ([Machinefiles](machinefiles.md#plan-apply-drift)). A setting's files are those its method names (each file copied or touched, the git config of its aliases, `~/.zshrc` for its blocks), then its `writes` rows; an app's are its `writes` rows, which are rows of its Disk too, so `disk.paths` never repeats one. An app whose method is a `script` and that declares no row reads `runs a script: its writes are not declared` in the plan and before its install: nothing knows what an installer writes before it runs. A `block` on a `disk` row is refused at decode. In a story's world a setting's apply that writes a file its package does not declare fails as that ([Testing](../guides/test.md#a-use-case-over-a-world)).

An `agent` line is one line of at most 160 bytes, with no control character, no backtick and no blank at either end; any other is refused at decode, as is the key on a setting.

A disk action (`free`, `erase`, a misplaced row's `free`) runs a command, deletes or prunes paths: `run`, `env`, `delete`, `prune`, `uses` (the command it runs with, which must be on the search path), `exists`, and a selector.

No path of a disk row (a path, an install, a misplaced folder, what an action deletes or prunes) may lie inside another app's container, `~/Library/Containers` or `~/Library/Group Containers`, in any letter case or through a wildcard: macOS blocks Machines from reading there, and the package is refused at decode ([Disk](disk.md#the-groups)).

A port's `env` maps a variable name to a template the app's server is started with once the port is shared: `{url}` is the shared URL and `{host}` the name it is reached by, the only two braces a value may hold (any other is refused at decode); `http: true` marks a dev server that speaks HTTP.

## The selector

A selector says which machines a method, or one disk row, is for. Each key narrows; an absent key keeps every machine:

| Key       | Values                                                     |
| --------- | ---------------------------------------------------------- |
| `os`      | `macos`, `ubuntu`, `debian`, `any` (every system)          |
| `family`  | `linux` (every Linux), `debian` (Debian and Ubuntu)        |
| `version` | a range of the os's versions: `>=24.04`, `>=14, <27`, `15` |
| `arch`    | `arm64`, `amd64`                                           |
| `machine` | `computer`, `workspace`, `server`, or a non-empty list     |

A method names its system by `os` or by `family`, one of them; a version range belongs to one os, never to `any` nor to a family. A disk row may carry no selector at all: it is then on every machine.

```yaml
- os: macos
  machine: computer # the Mac itself, not a macOS VM
  cask: tailscale-app
- family: linux
  machine: [workspace, server]
  arch: arm64
  github-release: { repo: jesseduffield/lazygit, asset: 'lazygit_*_linux_arm64.tar.gz' }
```

Machines' computers today are Macs and its VMs run on them, so `os: macos` is a Mac and a macOS VM, `family: linux`, `family: debian`, `os: ubuntu` and `os: debian` a Linux VM. A Linux computer and `arch: amd64` match no machine Machines runs yet, and a version range is not judged before the Machinefile's resolution reads a machine's system.

## Methods

A method is a selector, exactly one manager key, and the overrides that keep inside it.

| Manager key       | Kinds        | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `brew`            | manager, app | the formula                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `cask`            | manager, app | the cask                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `mas`             | manager, app | `id` and `name` in the App Store                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `apt`             | manager, app | its `packages`, a list of package names (lowercase letters, digits and `+.-`, from a letter or digit, an `:arch` at most); on the debian family alone (`family: debian`, `os: ubuntu`, `os: debian`), and its method says `needs: [sudo]`                                                                                                                                                                                                                                                                                                                                       |
| `npm`             | manager, app | the package                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `uv`              | manager, app | the package                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `bun`             | manager, app | the package, or the name of what `package` fetches                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `mise`            | manager, app | `name` and `version`, what `station apps install` hands mise (`lts`, `temurin-21`); a Machinefile's range replaces it: every version is `latest`, or the vendor alone where it names one (`temurin`), and a range keeps that vendor (`temurin-17`)                                                                                                                                                                                                                                                                                                                              |
| `github-release`  | manager, app | `repo` (`owner/name`: letters, digits and `-`, the name `._` too, never `.` nor `..`), `asset` (a pattern, `{os}` and `{arch}` the machine's), `checksums` (the asset of checksums, when the release names it otherwise), `unverified` (why a release with no checksum is installed all the same); the commands it lands are the package's `provides`                                                                                                                                                                                                                           |
| `script`          | manager, app | `check`, then `run` (a shell line) or `url` (an installer, with `args`, `env`, `on-terminal`, `off-terminal`), `undo`; or `hint` alone                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `skill`           | manager, app | `repo` and `name`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `provided-by`     | manager, app | the package whose install brings its commands                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `file`            | setting      | `touch` a path, or `copy` embedded files (`from`, `to`, `permissions`, `earlier`: the embedded forms Machines wrote of a whole file before this one, each replaced as Machines' own), its `mode` (`file`: the whole file; `block`: Machines' delimited block in a text file the owner keeps; `merge`: a JSON fragment merged key by key into a `.json` file the owner keeps), `reload`                                                                                                                                                                                          |
| `builtin`         | setting      | a procedure Machines carries (`dns`, `ssh-key`...); one this station does not carry decodes, and its apply says `update station`                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `macos-defaults`  | setting      | a `domain`, `this-mac` (its keys of this Mac alone), and its `keys`, each `key`, `type` (`string`, `integer`, `float`, `boolean`), `value`                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `git-aliases`     | setting      | the git config `file` and its `aliases`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `authorized-keys` | setting      | the `block` (`station:<package>`) of the `user` option's `~/.ssh/authorized_keys` that holds the public keys of the `key` option, one per line (`type base64 [comment]`, no options); the owner's lines are kept byte for byte, a folder or file open to others is set to 0700 and 0600, a strict one keeps its mode, and what Machines makes is the user's while one already there keeps its owner, and off takes the file and the folder away once they are empty when Machines made them; the user's home must be a real folder of its own, and no link under it is followed |
| `shell`           | setting      | the identified blocks of `~/.zshrc` the setting writes, `id` and `zsh` each (alone, it is the setting's effect; beside an app's manager key it is a modifier, below)                                                                                                                                                                                                                                                                                                                                                                                                            |

A setting, like an app, may carry a method per system.

Every manager type has its own check, upgrade and undo; an override is written only where that does not fit:

| Override   | On                   | Value                                                                              |
| ---------- | -------------------- | ---------------------------------------------------------------------------------- |
| `needs`    | any method           | what this method alone asks of the owner (apt's `sudo`, mas's `app-store-login`)   |
| `requires` | an app's             | apps installed before it where this method is the one chosen, beside the package's |
| `provides` | an app's             | the commands this method lands when they differ from the package's (`fdfind`)      |
| `package`  | a bun's              | the source bun fetches when it differs from the name (`github:tobi/qmd`)           |
| `upgrade`  | an app's             | the shell line that upgrades what it installed                                     |
| `pin`      | an app's             | what it can hold: `none` (only its newest) or `version` (what its install carries) |
| `path`     | an app's             | absolute folders it lands commands in, which station's search adds at once         |
| `trusted`  | a brew's or a cask's | a formula or a cask from a third-party tap the owner trusts                        |
| `shell`    | an app's             | the blocks of `~/.zshrc` this method writes once the app is there                  |

A method's `requires` holds where that method is the one the machine's system, family and kind choose, and nowhere else: an app whose Ubuntu method requires a package and whose macOS method does not plans none of it on a Mac, and on Ubuntu installs it first, `required by` the app in the plan and in `explain`. `station apps install` reads the same choice, by the machine's version and arch, so two methods of one key that differ by version require what the plan says on each. Each name is an app of the catalog, refused at decode otherwise, and a cycle through it is refused by the plan as one through the package's `requires`; a setting's method requires nothing, its package's `requires` does.

```yaml
# what one method alone needs: on Linux, a virtual screen for the release to drive
methods:
    - os: macos
      brew: agent-desktop
    - family: linux
      arch: arm64
      requires: [desktop-session]
      github-release:
          {
              repo: vercel-labs/agent-desktop,
              asset: 'agent-desktop-v*-aarch64-unknown-linux-gnu.tar.gz',
          }
```

A `script` with neither `run` nor `url` is installed by the owner, as its `hint` says; a `run` line takes no `args`, `env` nor `upgrade`. An `env` value that opens with `~/` is given under the home (`HELM_INSTALL_DIR=~/.local/bin`), since an installer reads its variables as they are. A `script`'s `check` is the shell line whose exit 0 says the package is there, run with `~/.local/bin`, the folder a script lands its commands in, as its whole PATH, so it answers for the copy Machines installed and never for one ahead of it on yours (a mise shim); without one, its `provides` are looked up. The check's output is read for a version by the package's `version-read` `pattern` (`pattern: 'Terraform v(\d+\.\d+\.\d+)'` with `check: CHECKPOINT_DISABLE=1 terraform version`), unless the package reads its version by a command of its own (`version-read` `args`). Its `undo` is the shell line that takes the app back: `station apps remove` and `station machinefile apply --remove` run it, and without one station cannot remove the app (`remove it by hand`). Machines runs both as it runs a `run` line, `bash -c <line>` from the home, with no value interpolated into it; a `url` script's `undo` runs with its `env`, and a `check` line still running at its 5 seconds is stopped with everything it started. A `run` line or a `url` installer is also its own update: `station apps update <app>` runs it again. So a `run` line never leaves less than was there: what it unpacks (`tar -x`, `unzip`, `ditto -x`) lands in a folder it made with `mktemp` and is moved in only once it reads, and it removes nothing before it fetched the replacement; a line that does either is refused at decode. Tart's line is the model: it unpacks the release beside the copy it has, reads the new binary's version, keeps the copy it has when the version is the same, and else swaps the folder by one rename. It writes nothing into the bundle it has, so a protection macOS puts on a signed app's files never meets it.

## Managers

A manager package says the method keys it installs by, `manages`, each key one manager's, and where it stands in each system's default priority, `priority`, lowest first, each rank one manager's. The first manager of a system's order that has a method for a package installs it, unless a Machinefile says `prefer:`, and the order is one: `apps install` and a Machinefile's resolution choose by it alike, so the method a machine carries an app by is the one its plan shows; a manager with no priority is chosen by its method alone (mise for a runtime). A `script` method has no manager and no rank: it is always tried after every manager of the system, and a `github-release` method takes the rank of the package that manages it. A `priority` ranks at least one system.

```yaml
package: station.package/v1
kind: manager
name: homebrew
description: macOS package manager
manages: [brew, cask]
priority: { macos: 1 }
provides: [brew]
```

## Options

An option is a value the owner gives a package, a form field in the menu bar. Its `name`, `label`, `help` and `type`, then the keys its type allows:

| Type      | Keys                                               |
| --------- | -------------------------------------------------- |
| `string`  | `default`, `examples`, `secret` (never shown back) |
| `integer` | `default`, `examples`, `min`, `max`                |
| `boolean` | `default` alone: a boolean has no examples         |
| `enum`    | `values` (required), `default`, `examples`         |

Every type takes `required` and `default-env` (the environment variable whose value is the default). A default or an example is a value of its type, within an integer's bounds, one of an enum's values. A form asks a secret string hidden as it is typed, an enum as a choice, a boolean as a yes or no. A secret's default is never drawn nor sent in a form: a form is a page, `page.Check` refuses a secret field that carries one, and the terminal takes the default for a secret answered blank. A setting's catalog entry lists its options as inputs carrying the same `Default` (empty for a secret), an integer's `Min` and `Max`, and an enum's values as `Options`, so a reader sees what a value may be before any form asks.

A method's value reads an option as `${option.<name>}`, in any of its strings: a script's line, an env pair, a copied file's path, a defaults value. A reference that names no option of the package is refused at decode. The braces without a dollar (`{cache}`, `{state}`, `{os}`, `{arch}`) are Machines' own placeholders, never an option, and a shell's `${HOME}` stays the shell's.

## One package per method

Each block is one file, or the methods of one; the first method that matches a machine wins.

```yaml
# brew on macOS, apt on Ubuntu with Debian's own command name, github-release elsewhere on Linux
package: station.package/v1
kind: app
name: fd
description: Fast find alternative
provides: [fd]

methods:
    - os: macos
      brew: fd
    - os: ubuntu
      version: '>=22.04'
      provides: [fdfind]
      needs: [sudo]
      apt: { packages: [fd-find] }
    - family: linux
      arch: arm64
      pin: version
      github-release: { repo: sharkdp/fd, asset: 'fd-*-aarch64-unknown-linux-gnu.tar.gz' }
```

```yaml
# a mas app on the Mac itself, whose install needs the App Store signed in
package: station.package/v1
kind: app
name: speedtest
description: Internet speed test
bundle: Speedtest
methods:
    - os: macos
      machine: computer
      needs: [app-store-login]
      mas: { id: 1153157709, name: Speedtest }
```

```yaml
# a dev server's port: its label, and what it sets once shared
package: station.package/v1
kind: app
name: vite
description: Frontend build tool and dev server
ports:
    - port: 5173
      label: Vite
      http: true
      env: { __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: '{host}' }
methods:
    - os: any
      bun: vite
```

```yaml
# npm and uv on macOS, bun and mise everywhere
- os: macos
  npm: '@playwright/mcp'
- os: macos
  uv: markitdown[all]
- os: any
  package: github:tobi/qmd
  bun: qmd
- os: any
  mise: { name: node, version: lts }
```

```yaml
# a script: an installer fetched and run, its own upgrade; and one the owner installs
- os: any
  upgrade: ZSH="$HOME/.oh-my-zsh" exec sh "$HOME/.oh-my-zsh/tools/upgrade.sh"
  script:
      check: test -d "$HOME/.oh-my-zsh"
      url: https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh
      env: [RUNZSH=no, CHSH=no, KEEP_ZSHRC=yes]
- os: macos
  machine: computer
  script:
      hint: download it from its website
```

```yaml
# a skill, and a command another package's install brings
- os: any
  skill: { repo: shadcn-ui/ui, name: shadcn }
- os: macos
  machine: computer
  provided-by: herdr-app
```

```yaml
# a setting of macOS defaults, grouped by subject, its values read from its options
package: station.package/v1
kind: setting
name: macos-dock
description: The Dock hides itself, at the size and on the side asked
reversible: true
after-apply: [restart-dock]

options:
    - { name: autohide, label: Hide the Dock, type: boolean, default: true }
    - { name: size, label: Tile size, type: integer, min: 16, max: 128, default: 48 }
    - { name: position, label: Position, type: enum, values: [left, right], default: left }

methods:
    - os: macos
      macos-defaults:
          domain: com.apple.dock
          keys:
              - { key: autohide, type: boolean, value: '${option.autohide}' }
              - { key: tilesize, type: integer, value: '${option.size}' }
              - { key: orientation, type: string, value: '${option.position}' }
```

```yaml
# the other setting methods, a file written whole, as station's block or merged
- os: any
  file: { touch: ~/.hushlogin }
- os: any
  file: { copy: [{ from: tmux/mouse.conf, to: ~/.tmux.conf }], mode: block }
- os: any
  file: { copy: [{ from: zed/.oxfmtrc.json, to: ~/.oxfmtrc.json }], mode: merge }
- os: macos
  machine: computer
  builtin: dns

- os: any
  git-aliases: { file: ~/.gitconfig, aliases: [{ name: st, command: status }] }
- family: linux
  authorized-keys: { block: station:authorized-key }
- os: any
  shell: [{ id: station:docker-shortcuts, zsh: 'dclean() { docker rm -vf $(docker ps -aq); }' }]
```

### The shell key

`shell` is a list of `{ id, zsh }`, one per block of `~/.zshrc` a method writes: on an app's method, beside its manager key, the blocks that go with the app; on a setting's method, alone, the setting's effect. The `id` is stable for life and names the block's two marker lines: `station:<package>`, or `station:<package>/<sub>` when a package writes several, never another package's name, written once in a method. The `zsh` is plain text: shell variables stay the shell's (`$HOME`, `$HOMEBREW_PREFIX`, resolved at each shell start), and Machines' variables between double braces are filled once, when apply writes the block, by plain substitution of a fixed set of names and nothing evaluated.

| Variable              | Is                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `{{ brew.prefix }}`   | Homebrew's prefix on this machine: `/opt/homebrew` on Apple silicon, `/usr/local` on Intel |
| `{{ home }}`          | the machine's home folder                                                                  |
| `{{ os }}`            | the machine's system: `macos`, `ubuntu` or `debian`                                        |
| `{{ arch }}`          | the machine's architecture: `arm64` or `amd64`                                             |
| `{{ option.<name> }}` | an app's option, as the Machinefile gives it, else its default; never a secret option      |

A name outside this set, an option the package does not declare or a secret one, a marker line inside `zsh` and a lone `{{` are refused at decode; an option with no value, neither given nor defaulted, is refused when the plan is made, never written as an empty string. A setting's block takes the machine's variables alone, since its values arrive at apply. What the blocks do in the file, their order, their removal and a hand edit are [Dotfiles](dotfiles.md#package-blocks)'s.

## What is read today

The format is whole now, so a file a newer station writes in v1 decodes in this one; some keys are declared for the lots that read them and held, unread, until then:

| Key                                                                                     | Read by                                                                                                             |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `after`, `phase`, `renamed-from`, `deprecated`, `after-apply`                           | the Machinefile's plan and apply                                                                                    |
| `needs: license`, `needs: app-store-login`, a method's `needs`                          | the plan, at its head (a package's `needs` is said at its install today)                                            |
| `ports`                                                                                 | the engine: a reserved port's `http`, a VM's env at each run, a row's label ([Ports](ports.md#what-a-package-sets)) |
| the selector's `version`                                                                | the Machinefile's resolution reads it against the system, `explain`, and `apps install`                             |
| `pin`, `upgrade` on a method other than a `script`'s `url`                              | `pin` by the resolution (a range its method cannot hold is refused); `upgrade` by `station machinefile update`      |
| a version asked of `npm` or `uv`, a `pin: version` on a method Machines runs            | npm's and uv's installs ride brew's bundle, whose lines carry no version: a range asked of them is refused          |
| a method's `provides`                                                                   | presence, which reads the package's today                                                                           |
| a file's `mode`                                                                         | the dotfile writes: whole, as a block or merged ([Dotfiles](dotfiles.md#fragments))                                 |
| an app's `options`, an option's `default`, `min`, `max`, `examples`, `${option.<name>}` | the forms and the apply                                                                                             |
| a setting's methods after its first                                                     | the settings of each system: today it lives where its first method does                                             |
| `macos-defaults`                                                                        | its Applier: until then applying it is refused as unhandled                                                         |
