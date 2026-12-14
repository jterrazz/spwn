# studio-fleet

What his machines are made of, as files [spwn](https://github.com/jterrazz/spwn) reads. No file here is named after one machine: a machine is created from a file, and spwn keeps its name and its size.

```text
machinefiles/   what a machine is, 14 files
    layer-*         what machines share: base (all), host and vm (a side), ubuntu (an image)
    keep-*          a machine he keeps: it follows the file, night after night
    spawn-*         a machine he spawns for one use and throws away: agent, bench, sandbox, clean
packs/          one list two files share: agent-tools
plugins/        what only he installs and that owns files, scripts or a pinned build: 15 folders
    shell-*  agent-*  dev-*  vm-*  gate-*
```

A file exists only when two Machinefiles share it, or when a plugin owns something to isolate. Every other group is a commented section of the Machinefile that uses it.

## The machines he keeps

| Machine                  | Follows               | Said at its creation     |
| ------------------------ | --------------------- | ------------------------ |
| `jterrazz-macbook-pro`   | `keep-workstation`    | nothing: it is this Mac  |
| `jterrazz-mac-mini`      | `keep-always-on-host` | nothing: it is this Mac  |
| `development-linux`      | `keep-linux-dev`      | nothing: the file's size |
| `development-linux-mini` | `keep-linux-dev`      | `--memory 32G`           |
| `development-macos`      | `keep-macos-build`    | nothing: the file's size |

A Mac follows its file with `spwn machinefile follow @fleet/keep-workstation`. A VM is made from one with `spwn machines create development-linux-mini --from @fleet/keep-linux-dev --memory 32G`. `spwn machines list` is the list of what exists; this table is a reminder, not a source.

## The machines he spawns

Each is one command, `spwn machines create --ephemeral --from @fleet/<file>`, and none updates at night.

| File                    | Spawn it to                                                           | It has of his                        |
| ----------------------- | --------------------------------------------------------------------- | ------------------------------------ |
| `spawn-agent-developer` | hand an agent a ticket or a pull request to review, overnight         | his setup, GitHub and Claude         |
| `spawn-agent-qa`        | have an agent click through an app he shipped                         | his setup and Claude, no GitHub      |
| `spawn-sandbox`         | try a repository or a tool he does not trust                          | nothing: no name, no key, no account |
| `spawn-clean-macos`     | test that an app installs and opens on a Mac that has nothing         | nothing: the bare image              |
| `spawn-bench-linux`     | run the gates of the spwn port on a clean Linux                       | his setup, no account                |
| `spawn-bench-macos`     | run the gates of the spwn port on a clean macOS with Xcode            | his setup, no account                |

A job spwn already ships needs no file here: `spwn machines create --ephemeral --from @spwn/video-editor` is the video agent, and the same goes for `@spwn/data-analyst`, `@spwn/bookkeeper` and `@spwn/customer-support`.

## Where a line lives

One question places every line: who shares it?

| Shared by                         | Lives in                                             |
| --------------------------------- | ---------------------------------------------------- |
| every machine                     | `machinefiles/layer-base.yaml`                       |
| a side: host, or VM               | `machinefiles/layer-host.yaml`, `layer-vm.yaml`      |
| the Ubuntu image                  | `machinefiles/layer-ubuntu.yaml`                     |
| a use, kept or spawned            | `machinefiles/keep-<use>.yaml`, `spawn-<use>.yaml`   |
| one machine: its name, its size   | spwn's own record of the machine, never a file here  |
| one system, for one item          | the plugin: `install:` per manager, per target       |
| what an item needs                | the plugin: `requires:`                              |

Down a chain, lists unite (`packs`, `plugins`, `folders`), the nearest file wins a leaf of a map (`settings`, `checks`, `accounts`, `size`, `managers`), and a scalar is replaced. Two files side by side (`extends: [layer-vm, layer-ubuntu]`) may never give one leaf differently: spwn refuses, so no axis overrides another in silence. `spwn machinefile explain` names the file each value came from.

## A plugin is one folder

```text
plugins/<prefix>-<name>/
    plugin.yaml     the manifest: what it requires, installs, places and checks; never a line of shell
    files/          what it places, in the format of the tool that reads it, named for what it is
    scripts/        what must stay a program, one file per moment:
                    install.sh (install.linux.sh, install.macos.sh when the systems differ),
                    installed.sh, update.sh, remove.sh
    bin/            the programs it puts on the machine
```

Keys are written in one order everywhere. A Machinefile: `kind`, `summary`, `tags`, `extends`, `image`, `size`, `managers`, `packs`, `plugins`, `folders`, `settings`, `checks`, `accounts`, `update-at`. A plugin: `kind`, `summary`, `requires`, `provides`, `path`, `env`, `app`, `files`, `settings`, `checks`, `skills`, `mcp`.

A name is bare inside this repository (`shell-prompt`); what ships with spwn is `'@spwn/<name>'`; an app with nothing to configure is named straight by its manager (`{ cask: tailscale-app }`).

## What spwn writes in a file of his

Between `# >>> spwn: <plugin> >>>` and `# <<< spwn: <plugin> <<<`, the markers `conda init` made known: `grep '>>> spwn:'` shows all of it. The format, the trusted files and every key of these files are spwn's to document, in its own reference.

No secret lives here: an account is a sign-in or a `vault:` name, and a machine's keys never leave it.
