# core/plugin

The one API a plugin of the store is: the manifest its document is read as, and what its code is written with.

A plugin is a document, described once, by `plugin.Document`, with the schema of the kernel, and read as one value, `plugin.Manifest`. Each key of it is a contribution point; an absent key is an absent contribution, and a key the description does not have is refused, with its line, its column and the nearest key. The document says `kind: plugin` and carries no number. The few plugins that need code hold one effect, written with this folder and the standard library alone.

| Contribution point | What a plugin declares                                                    | Who in the core reads it          |
| ------------------ | ------------------------------------------------------------------------- | --------------------------------- |
| `app`              | the one app it installs, named once per manager under `from`; `present`   | the brick that owns apps          |
| `manager`          | the manager it brings: the keys of `from` the machine then answers to     | the brick that owns apps          |
| `settings`         | named values of a machine, and the values each takes                      | the brick that owns settings      |
| `files`            | files of its folder put in the home: whole, loaded by a block, or merged  | the brick that owns apps          |
| `defaults`         | defaults of macOS it writes in the user's domains, each value its own     | the brick that owns apps          |
| `settings.effect`  | that a setting needs a procedure: the `effect.ts` of its folder           | the brick that owns settings      |
| `skills`           | files read to use what the plugin installs                                | the brick that owns skills        |
| `service`          | one service of the host shown as a command on a machine: what starts it   | the extension that relays it      |
| `service.cookies`  | the cookies of a browser session the host keeps for it: domains and names | the extension that keeps secrets  |
| `permissions`      | what it needs granted in the machine, asked for when it is installed      | the brick that installs a plugin  |
| `requires`         | the plugins put on the machine before it                                  | the brick that owns apps          |
| `provides`         | the commands a machine has once it is there                               | the rule of the names, the checks |
| `internal`         | that it is plumbing, which nobody picks                                   | the store                         |

Every key, with what it holds, is [the manifest of a plugin](../../docs/reference/plugin-manifest.md), generated from the description by `make generate`, beside `manifest.schema.json`: `specs/architecture/surface/documents.test.ts` refuses either when it is not what the description writes. Which plugin of the store uses which key is [the coverage](../../docs/reference/api-coverage.md), generated: a key no plugin writes fails a test. Which proofs each key owes, and which still wait, is [what each document supports](../../docs/reference/schema-coverage.md), generated.

## Read it in five minutes

1. `manifest.ts`: the value a manifest is read as, and `document`, its one description: every key, the two rules across keys, and the words of the refusals it keeps. Its parts are `words.ts` (the closed lists of words), `app.ts` (the app: `from`, `present`, the scripts, and `manager`), `contents.ts` (settings, files, skills and the service) and `check.ts` (a check and the rules of its `read`).
2. `manifest.schema.json`: the JSON Schema an editor completes a manifest with, generated from the description.
3. `specs/schema/`: the cases, each a small document with the exact refusals it is read with and the proofs it claims, and `pending.txt`, the proofs still owed, which only shrinks.
4. `plugin.ts` and `block.ts`, the port of `plugin.go` (T1-EXTENSION): what an effect is written with: `Effect`, `Step` and `writes`, or `Block` for a setting that is lines of a file, which the core writes between markers of its own through the door of the files. `quote.ts` writes a text as Go's `%q` does, for the sentences that name one. Each step of an effect says the files it may change; `specs/effecttest/` runs a manifest's effects on the held systems of `@spwn/test/double` and refuses one that changes any other, one that cannot say them, and a set that, stopped after any step, the next set does not finish.
5. `api.txt`: the surface the two faces emit (`specs/architecture/surface/`), written by `make generate`: a change of the surface shows in it, and fails until it is written again; the Go's is frozen in `specs/port/api/plugin.txt`.

## Its own surface, not a part of the API of extensions

decided-by: chair, to confirm.

A plugin has an API of its own, this folder, instead of a named part of `core/extension`. The two things are kept apart by a rule the owner set: an extension adds a capability to the program, in code, with a handle on a machine and grants; a plugin is something a machine can have, as data, and its code answers steps and runs none. A part of the other API would be one import for both, so the rule "a plugin never imports the API of extensions" could no longer be read from an import, and a plugin would see a handle it must never hold. Two surfaces also move apart: a new contribution point changes the description of the manifest and leaves every extension untouched. What the two share is the kernel's `Step`, which each gives under its own import.

## Owns

- The one description of a manifest, and everything derived from it: its reading, its refusals, its page, its JSON Schema, the proofs it owes.
- The rules across the keys of a manifest: it holds something, and a service provides its command.
- The one rule across manifests, `held.ts`: of several plugins of the Library that declare one name, a setting or the way an app is installed by, the first by name holds it, whatever source holds each (plan amendment 202). The brick that owns settings and the brick that owns apps both ask it; it is no part of the surface `api.txt` says.
- The types an effect is written with.

## Never

- A plugin: the store holds them, and this folder names none.
- A way to run a step: an effect answers steps, and the core shows and runs them.
- A handle on a machine, a grant, a call or a page: they belong to the API of extensions.
- A cookie or a secret: a service declares which cookies sign it in, and their values stay on the host, with the extension that keeps them.
- A key no plugin of the store uses: one is added when a plugin needs it.
- A number in a manifest, a conversion or a rewrite of a file: a manifest that no longer fits is told what to change.
- A grant given: a manifest says the permissions a plugin needs, and the brick that installs it asks for them in that machine; they are never what the program asks of its own Mac, `core/engine/permissions`.
- A second way to say what a plugin holds: a plugin pack and a template name plugins, and say nothing of their contents.
