# store

The built-in source of what a machine or an agent can have, in four sizes that nest: an image, a plugin, a plugin pack, a template.

It is one source of the Library, the one that ships with the program. An entry is one file, `store/<kind>/<name>.yaml`: its name is its file's, and it says its `kind:` and no `name:`. A folder of the same name beside it only carries its files, as `plugins/git-signing/` carries its effect. Adding one changes no code: `make generate` writes the folders of a kind into `app/engine/stored.generated.ts`, which the engine carries as the Go embedded them, refusing a link, and a test holds that module to this folder byte for byte. Each size is read alone, and names only what is below it, as `'@spwn/<name>'`: a bare name is always a file of the owner, so what ships names what ships ([the Library](../primitives/library/README.md) reads the names).

| Size     | Folder       | An entry of it is                                                 | It names                | Shown here                                                                     |
| -------- | ------------ | ----------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------ |
| image    | `images/`    | what a machine starts from: a system, and what is cooked in it    | nothing                 | `ubuntu-24.04`, `macos`                                                        |
| plugin   | `plugins/`   | ONE installable thing: an app, settings, skills, or a mix of them | the plugins it requires | `git`, `zed`, `agent-browser`, `git-signing`, `system`, `bun`, `homebrew`, `x` |
| pack     | `packs/`     | a plugin pack: a set of plugins grouped by what they are for      | plugins                 | `agent-base`, `agent-ready`                                                    |
| template | `templates/` | a whole machine to start from                                     | one image, and packs    | `agent-workspace`                                                              |

Two more kinds belong to the Agent space, and are outlines: `agents/` and `teams/`.

What an image is, and how a machine boots from one, is the concept of `core/machine/image`; `images/` holds the items. The Machinefile is no kind of the store: it is the own file of a project, and a template is what it starts from. An extension is no entry either: it adds a capability to the program, and lives in `extensions/`.

## What a plugin holds

A plugin is one document, and that document is a manifest of the plugin API, `core/plugin`: a closed list of contribution points, each a key; the document says its kind and no number. A key the API does not have is refused by a rule, and every key is written by at least one plugin here. The whole list, generated from the code, is [the manifest of a plugin](../docs/reference/plugin-manifest.md).

Its contents are of three sorts. It holds zero or one `app`, with the methods that install it on each system; any number of `settings`, each a named value of a machine; any number of `skills`, each a file an agent reads.

A plugin may also declare one `service`: a service of the host that an agent is shown as an ordinary command. The manifest says the command the host starts it with and which cookies of a browser session sign it in; the values of those cookies stay on the host and are never data of the store. The feature that relays the call is an extension, and so is the one that keeps the cookies.

| Plugin          | App | Settings               | Skills          | Shows                                                   |
| --------------- | --- | ---------------------- | --------------- | ------------------------------------------------------- |
| `git`           | yes |                        |                 | an app alone                                            |
| `zed`           | yes | `zed-dotfiles`         |                 | an app with its settings                                |
| `agent-browser` | yes |                        | `agent-browser` | an app with a skill                                     |
| `git-signing`   |     | `git-signing`          |                 | settings alone, with an effect in code                  |
| `firewall`      |     | `firewall`             |                 | settings alone, with an admin effect (`sudo: true`)     |
| `system`        |     | `hostname`, `timezone` |                 | settings alone, as data                                 |
| `bun`           | yes |                        |                 | plumbing: `internal`, required by `agent-browser`       |
| `homebrew`      | yes |                        |                 | plumbing: `internal`, what installs the others on macOS |
| `x`             |     |                        |                 | illustrative: a `service` of the host, with its cookies |

These are a handful, to show the shape. Beside them ship the generic tools of a Linux bench, so a fleet names `@spwn/<tool>` and keeps only what is one person's (`specs/plugins/generic/`): `ripgrep`, `fd`, `bat`, `eza`, `tmux`, `zstd`, `gh`, `jq`, `hyperfine`, `build-essential`, `docker` and `rustup`, installed on Debian by apt as root, and `mise` and `uv`, installed in the home by the script of their makers, fetched over https from the address each maker serves it at (`specs/plugins/official/`); none has a method for macOS until Homebrew installs a formula, but `mise` and `rustup`, which a Mac's gates need (plan amendment 210): each installs in the home on macOS by the script of its maker. Beside those ship the plugins the owner's own fleet and the Library's five launch jobs name (lot SETUP-L9): the apps of his Macs, by Homebrew's casks; the tools of his VMs, by Homebrew on a Mac and apt on Debian, or by mise where apt carries none (each then requires `mise`); the tools written for Bun or uv, which require them; his prompt (`zsh`, `ohmyzsh`, `starship`, `zoxide`, `hushlogin`); Claude Code, HyperFrames and the skills of each trade. Each installs by a package manager or by what its maker publishes, and none by a sum (`app/engine/specs/whole/fleet/held.test.ts` names what his files and the jobs name that the store does not hold yet, and the lot that owes each). The pack and the template shown are illustrative too: their contents decide nothing. Every other one comes the same way, from the documents of the catalogue: [the map](../docs/reference/map.md) says where each family of them is before it moves.

## A setting that needs code: its effect

Most settings are data. A few need a procedure a manifest cannot say: `plugins/git-signing/` is the example. Its manifest says so, by `effect: true` on the setting, and its code is one file in the folder beside the manifest, `plugins/git-signing/effect.ts`, which answers one value, an `Effect` of `core/plugin`: the steps a value takes and the steps that take it back, or, for a setting that is lines of a file, the blocks a value keeps (`plugins/authorized-key/effect.ts`). It imports `core/plugin` and the standard library and nothing else, runs nothing itself, is proved by a case of the manifest that claims `settings.effect effect`, which the gate runs through `effecttest.Run` on the fake systems of `__legacy__/go/specs/systems` (each value set then taken back leaves the machine as it was, a fresh one and one that already held the keys), and by the tests of `specs/`, which run `proves`, `reads` and `withholds` of `@spwn/core/plugin/effecttest`; `git-signing` writes its keys to a file of its own that git includes, and its undo removes the include and the file, so a key the user already had is never touched (`docs/decisions/001-an-effect-writes-a-file-of-its-own.md`), and is listed by one line of `store.ts`, the only file that names a plugin in code, which also names, by `carried`, the one kind of path the program may read of the store: a clean path below a folder of a kind, never absolute, never climbing, never hidden, which the engine then reads from the store it carries. Delete the folder and the line, and the effect is gone with no other code changed; a pack that names the plugin drops its name. An effect whose steps run as root (`firewall`, `never-sleeps`, `restart-after-power-cut`) says `admin: true`, and its setting `sudo: true` (rule S-08 holds the two equal): each step an admin step a Machinefile's plan names before its one authorization, by day (`docs/decisions/038-an-admin-setting-is-an-effect-of-admin-steps-named-in-the-plan-and-run-by-day-through-its-one-authorization.md`).

## Owns

- The entries, by size: what each one is called, what it holds and what it names.
- The list of kinds, in `zone.yaml`, and the list of effects, in `store.ts`.

## Never

- A feature of the program: a page, a call, a key of a Machinefile is given by an extension, or by the core.
- A name upward or sideways: a plugin names no pack, a pack no template; a plugin names only the plugins it requires.
- An import but the plugin API, `core/plugin`, and the standard library, in an effect; never the kernel, never the API of extensions.
- A key the plugin API does not have: what a plugin may declare is added there first, on its one description.
- The way an entry is found, validated or applied: it goes to the unit that owns its kind.
- A value that belongs to one machine or one project: it is kept by the brick that owns that noun.
