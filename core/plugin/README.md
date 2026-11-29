# core/plugin

The one API a plugin of the store is: the manifest its document is read as, and what its code is written with.

A plugin is a document, and that document is one value, `plugin.Manifest`. Each key of it is a contribution point; an absent key is an absent contribution, and a key that is not in the manifest is refused. The few plugins that need code hold one effect, written with this folder and the standard library alone.

| Contribution point | What a plugin declares                                                     | Who in the core reads it          |
| ------------------ | -------------------------------------------------------------------------- | --------------------------------- |
| `app`              | the one app it installs, with one method per system and one way per method | the brick that owns apps          |
| `settings`         | named values of a machine: the values each takes, the files it puts there  | the brick that owns settings      |
| `settings.effect`  | that a setting needs a procedure: the `effect.go` of its folder            | the brick that owns settings      |
| `skills`           | files an agent reads to use what the plugin installs                       | the brick that owns skills        |
| `requires`         | the plugins put on the machine before it                                   | the brick that owns apps          |
| `provides`         | the commands a machine has once it is there                                | the rule of the names, the checks |
| `internal`         | that it is plumbing, which nobody picks                                    | the store                         |

Every key, with its type and what it holds, is [the manifest of a plugin](../../docs/reference/plugin-manifest.md), generated from this folder. Which plugin of the store uses which key is [the coverage](../../docs/reference/api-coverage.md), generated: a key no plugin writes fails a test.

## Read it in five minutes

1. `manifest.go`: the whole manifest, key by key, and `Sound`, what makes one the store can shelve.
2. `plugin.go`: the number `API`, and the two types an effect is written with, `Effect` and `Step`.
3. `api.txt`: the exported surface, generated and committed. A diff of it without `API` raised fails the gate.

## Its own surface, not a part of the API of extensions

decided-by: chair, to confirm.

A plugin has an API of its own, this folder, instead of a named part of `core/extension`. The two things are kept apart by a rule the owner set: an extension adds a capability to the program, in code, with a handle on a machine and grants; a plugin is something a machine can have, as data, and its code answers steps and runs none. A part of the other API would be one import for both, so the rule "a plugin never imports the API of extensions" could no longer be read from an import, and a plugin would see a handle it must never hold. Two surfaces also move apart: a new contribution point raises the number of the manifests and leaves every extension untouched. What the two share is the kernel's `Step`, which each gives under its own import.

## Owns

- The shape of a manifest, and the number `API` every manifest carries.
- What makes a manifest sound, said once, before the store shelves it.
- The types an effect is written with.

## Never

- A plugin: the store holds them, and this folder names none.
- A way to run a step: an effect answers steps, and the core shows and runs them.
- A handle on a machine, a grant, a call or a tab: they belong to the API of extensions.
- A key no plugin of the store uses: one is added when a plugin needs it, with `API` raised.
- A second way to say what a plugin holds: a kit and a template name plugins, and say nothing of their contents.
