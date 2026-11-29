# store

The shelf of what a machine or an agent can have, in four sizes that nest: an image, a plugin, a kit, a template.

An entry is a folder, `store/<shelf>/<name>/`, and its document, `entry.yaml`. Adding one changes no code. Each size is read alone, and names only what is below it.

| Size     | Shelf        | An entry of it is                                                 | It names                | Shown here                                                                |
| -------- | ------------ | ----------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------- |
| image    | `images/`    | what a machine starts from: a system, and what is cooked in it    | nothing                 | `ubuntu-24.04`, `macos`                                                   |
| plugin   | `plugins/`   | ONE installable thing: an app, settings, skills, or a mix of them | the plugins it requires | `git`, `zed`, `agent-browser`, `git-signing`, `system`, `bun`, `homebrew` |
| kit      | `kits/`      | a set of plugins for a use                                        | plugins                 | `agent-ready`                                                             |
| template | `templates/` | a whole machine to start from                                     | one image, and kits     | `agent-workspace`                                                         |

Two more shelves belong to the Agent space, and are outlines: `agents/` and `teams/`.

What an image is, and how a machine boots from one, is the concept of `core/machine/image`; `images/` holds the items. The Machinefile is no shelf: it is the own file of a project, and a template is what it starts from. An extension is no entry either: it adds a capability to the program, and lives in `extensions/`.

## What a plugin holds

A plugin is one document, and that document is a manifest of the plugin API, `core/plugin`: a closed list of contribution points, each a key, with the number of the API on its first line. A key the API does not have is refused by a rule, and every key is written by at least one plugin here. The whole list, generated from the code, is [the manifest of a plugin](../docs/reference/plugin-manifest.md).

Its contents are of three sorts. It holds zero or one `app`, with the methods that install it on each system; any number of `settings`, each a named value of a machine; any number of `skills`, each a file an agent reads.

| Plugin          | App | Settings               | Skills          | Shows                                                   |
| --------------- | --- | ---------------------- | --------------- | ------------------------------------------------------- |
| `git`           | yes |                        |                 | an app alone                                            |
| `zed`           | yes | `zed-dotfiles`         |                 | an app with its settings                                |
| `agent-browser` | yes |                        | `agent-browser` | an app with a skill                                     |
| `git-signing`   |     | `git-signing`          |                 | settings alone, with an effect in code                  |
| `system`        |     | `hostname`, `timezone` |                 | settings alone, as data                                 |
| `bun`           | yes |                        |                 | plumbing: `internal`, required by `agent-browser`       |
| `homebrew`      | yes |                        |                 | plumbing: `internal`, what installs the others on macOS |

These are a handful, to show the shape. The kit and the template shown are illustrative too: their contents decide nothing. Every other one comes the same way, from the documents of the catalogue: [the map](../docs/reference/map.md) says where each family of them is before it moves.

## A setting that needs code: its effect

Most settings are data. A few need a procedure a manifest cannot say: `plugins/git-signing/` is the example. Its manifest says so, by `effect: true` on the setting, and its code is one file in the folder of the plugin, `effect.go`, which answers one value, a `plugin.Effect`: the steps a value takes and the steps that take it back. It imports `core/plugin` and the standard library and nothing else, runs nothing itself, and is listed by one line of `store.go`, the only file that names a plugin in code. Delete the folder and the line, and the effect is gone with no other code changed; a kit that names the plugin drops its name.

## Owns

- The entries, by size: what each one is called, what it holds and what it names.
- The list of shelves, in `zone.yaml`, and the list of effects, in `store.go`.

## Never

- A feature of the program: a tab, a call, a key of a Machinefile is given by an extension, or by the core.
- A name upward or sideways: a plugin names no kit, a kit no template; a plugin names only the plugins it requires.
- An import but the plugin API, `core/plugin`, and the standard library, in an effect; never the kernel, never the API of extensions.
- A key the plugin API does not have: what a plugin may declare is added there first, with its number raised.
- The way an entry is found, validated or applied: it goes to the unit that reads its shelf.
- A value that belongs to one machine or one project: it is kept by the brick that owns that noun.
