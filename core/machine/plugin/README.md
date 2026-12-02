# plugin

What a plugin brings to a machine: the order plugins are installed in, the method each app is installed by, and the record of what an install added.

A plugin is a file of the Library, read as `core/plugin` describes it. This brick decides, for one machine, in what order the plugins asked and those they require go on it, by which method each app is installed on its system, which plugin a method needs when the machine lacks its way, and what an install may take back: the record of the names it asked its manager for that the machine did not hold, begun from what the machine held before its manager runs.

## Read it in five minutes

1. `contract/errors.go`: every way an install or a removal is refused, each with its code.
2. `internal/domain/order.go`: the order of an install: each plugin after what it requires, each once; a plugin no source holds and a ring of `requires` refuse the whole order before anything is installed.
3. `internal/domain/method.go`: the method chosen for the system of the machine, its way, and the plugin that gives that way when the machine lacks it.
4. `internal/domain/record.go`: the install record: every name the method asks of its manager and those the machine did not hold, kept unless the run failed whole uninterrupted; a removal takes only what was added and no other record holds.
5. `internal/domain/steps.go`: the steps of an install, an update and a removal, each saying what it may change; a script says it cannot, and the plan that holds it asks the owner. A script fetched from its address runs the very bytes it fetched, never piped.
6. `internal/application/plugins.go`: the calls `plugins.*`. An install runs only once the owner types the plugins it names again after `--confirm`, never on `--yes` alone, since a script among them runs what it alone says. Every record of the machine is read first, and one empty or cut short refuses the act before anything runs as root; the record is written before the manager runs and the machine is read again after it ran; a removal reads its simulation first and takes only what was recorded.
7. `internal/application/key.go`: the key `plugins` of a Machinefile, a list of Library names. It prepares the very acts `plugins install` plans, with `--confirm` naming nothing: a recorded plugin whose app or fetched body changed refuses the whole plan, and is named again by the owner with `plugins install --confirm`, never by the file. Its admin steps run through the one authorization the Machinefile holds for the plan. Asked to take back, it takes back a plugin only where a record of the machine holds it, only what that record says its install added, and never one a plugin the file still wants requires.
8. `specs/`: the order, the method and the record, the record read on the Ubuntu of `__legacy__/go/specs/systems` through `dpkg-query`, and every act through its command, over a shelf and a port of root held in memory.

The records are a store of the engine's memory, `plugins.installs`, declared here and kept by the engine: a record is written whole in one step over the one it replaces, which is what [ADR-005](../../../docs/decisions/005-a-removal-by-a-system-manager-takes-back-only-what-it-recorded-adding.md)'s file renamed over the old one gives. Extending ADR-005, by the orchestrator's ruling of 2026-11-30, a record also keeps the sha256 digest of the app its install ran, and a plugin whose app changed since is refused by a later install or update until the owner names it again with `--confirm`. A script install keeps a record too, of the way `script`: its one name is the address it fetched, or the words it ran, it added nothing a removal may take, and it is kept only once the script ran to its end. A script fetched from its address is fetched once per act, as the user, into the engine, which hashes those bytes and hands the same bytes whole to `sh -c`: no file is written, so nothing between the hash and the run can be swapped. A machine's run takes words and no input, so the body is a word, bounded by the machine's limit on one (128 KiB on Linux), and the guard reads it as data, not as the step's words. The record keeps the digest of that body, and a body that changed since is refused by a later install or update until the owner names the plugin again with `--confirm`, as a changed app is.

Every admin step runs through the one port of root of `core/engine/system`, and every other step is judged by the guard that judges the engine's own: one whose words call a program that reaches root by itself refuses its whole plan before anything runs. On this Mac that port refuses every plan with one, for now. Every step runs in a session of its own with no controlling terminal, so none can ask a password through the engine's. On a Mac, every script that is no admin step, free shell from a manifest or a fetched body, also runs confined by macOS's own sandbox, `/usr/bin/sandbox-exec` with the profile `core/engine/system` gives (`Confined`): a program it starts by itself, at any depth, that reaches root (`osascript`, `sudo`, `su`, by any path) or hands work to a program started outside the sandbox (`launchctl`, `open`), a request for a right to the authorization daemon of macOS, which is what draws its password dialog, and an Apple event or a Launch Services open are all refused by the kernel. On macOS 27.2.1 (2026-11-30) a script confined that called `osascript` or `/usr/bin/sudo` exited 126, "Operation not permitted", and a copy of `osascript` elsewhere was killed. With no confinement handed, a plan with a script is refused on a Mac before anything runs. A step of a manager, `brew` or `apt`, runs the program its words name and is not confined: Homebrew starts a sandbox of its own to unpack what it downloads, and macOS refuses a sandbox inside another (`sandbox_apply: Operation not permitted`, exit 71, measured on macOS 27.2.1, 2026-11-30). The confinement holds on a Mac alone: a Linux machine is a guest, which is its own wall.

A guest Spwn made is the plugin's own wall (A-022, now `core/agent/agent`, a draft ([its outline](../../../__drafts__/outline/core/agent/agent/README.md)): an agent's machine is its wall): its user holds sudo with no password, so a step that is no admin step may still reach root there, and that is accepted. The host stays guarded.

## Still false

- A plugin the key `plugins` installed is taken back alone when the file no longer lists it: what it required stays, even when nothing else requires it.
- A script install's record says that it ran and what it ran, never what it wrote: a removal forgets the record and takes nothing back, since a script's writes are not declared.
- A confined script may still leave a file that launchd reads at the next login, a property list under `~/Library/LaunchAgents`, whose job then runs outside the sandbox: the profile refuses starting `launchctl` and `open`, not that write.
- A script that starts a sandbox of its own, as a Homebrew build from source does, fails confined. `sandbox-exec` is marked deprecated by Apple, and is still what macOS 27.2.1 ships.

## Owns

- The order plugins are installed in, and the refusals of a plugin no source holds and of a ring of `requires`.
- The method an app is installed by on a system, and what that method requires.
- The install record, and what a removal may take.
- The calls `plugins.*`, the key `plugins` of a Machinefile, and the store `plugins.installs`, keyed `<plugin> on <machine>`, whose records a machine renamed takes to its new name by `Carried`, in the step that renames it.
- Every error code that starts with `plugins.`.

## Never

- A name the machine held before the install, the owner's or another app's: a removal never takes it.
- A file of the Library rewritten: it reads plugins and names them, and writes none.
- A setting's value or its effect: `core/machine/setting` owns them.
- An install, an update, a move or a removal on a machine the released Spwn still holds, This Mac or one it runs: each asks a word or says it acts (`Acts`), so the core refuses it there before this brick is called (`extension.released`).
