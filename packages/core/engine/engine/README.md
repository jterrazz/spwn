# engine

What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.

## Owns

- [Composition](composition.ts) brings the parts together with the services of this Mac.
- The [active check](internal/application/active.ts) uses machine facts and switches to
  decide where a part applies. The [handle](internal/application/handle.ts) limits
  what the part can ask for.
- [Beats](internal/application/beats.ts) schedule jobs per machine and signal cancellation.

## Never

- Picks the set of extensions. The [program](../../../../apps/engine/README.md) supplies it.
- Reaches into a machine brick to obtain the fleet. Its [machinery](internal/application/machinery.ts)
  supplies those operations. Machine, file and setting policy stays with
  the parts that own those concepts.

## Where should I look first?

| Symptom                                             | Start with                                                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A contribution is missing or conflicts with another | [Parts](internal/application/parts.ts) and [composition specs](specs/engine/composed/)                        |
| A file value appears to be ignored                  | [Configuration](internal/application/configuration.ts) and [configuration specs](specs/engine/configuration/) |
| A protocol test refuses a call across a link        | [Channel groups](internal/application/channels.ts) and [channel specs](specs/engine/channels/)                |

## When can work be refused?

[Composition](internal/application/parts.ts) checks contributions before dispatch.
A duplicate [configuration section](internal/application/configuration.ts)
can prevent startup. Check the engine's [starting directory](../../../../docs/reference/configuration.md)
when a previously working build will no longer open.

A machine's facts and [switches](internal/application/switches.ts) can exclude
a part even after composition succeeds. For jobs, distinguish the interval
from the time allowed to run. A reading gets at most 30 seconds or its shorter
interval. A job that acts supplies its own bound. A tick at or past the deadline
signals cancellation and the engine stops waiting. A handler that ignores
its signal can still be running.

## What can a machine ask?

Each call declares the scope a machine needs, or `never`. A call that says nothing
is refused to every machine. The owner and a paired Mac never meet this check.

The [gate](internal/application/gate.ts) reads the machine's scope from the memory at
each call. It judges before the call waits, again when its turn comes, and for each
call that runs inside another one. A [watch](internal/infrastructure/process/scoped.ts) is judged
before each document, and ends at once when its scope is withdrawn. A call that has
begun runs to its end, but a session or a copy in another machine, which is cut like a watch.

| The machine asks                                          | It is told                                                     |
| --------------------------------------------------------- | -------------------------------------------------------------- |
| A call above its scope                                    | `engine.scope-missing`, the scope, and to ask the owner        |
| A call of the Mac alone, or a word only a person can give | `engine.mac-only`                                              |
| To start, stop, change or delete one it did not make      | `engine.not-its-own`, and to ask the owner                     |
| To change or delete itself, or a protected machine        | `engine.on-itself` or `engine.protected`                       |
| To enter or read a machine that holds a secret            | `engine.holds-secret`                                          |
| To enter, copy or read one with a higher scope, or doubt  | `engine.higher-scope`                                          |
| To make one from what Spwn neither fetched nor built      | `machine.no-image`, even under the name of an image            |
| To start or restart a Mac that root locks down first      | `engine.mac-only`, before anything stops                       |
| Something that fails on the Mac                           | The declared words of the failure. The log of the Mac has all. |

Each declaration [writes the fields](../../machine/machine/contract/opened.ts) a machine
reads, so a field added later reaches none. The [table of every call](../../../../apps/engine/__tests__/asked.test.ts)
must change with a declaration, and with each input added to an open call.

## Which parts can answer?

The engine accepts a build with no machinery. It [validates](internal/application/parts.ts)
the core's parts first in the list, then extensions. Both have the same
declaration and grant checks. [Engine calls](internal/application/listed.ts)
have their own order. Extension names are strings, with no built-in name list
here. `spwn extensions list` and `spwn extensions show` can describe an outline without
a working implementation. Only parts supplied at composition can answer.
This restriction does not prevent a plugin from running a script.

[Judge](internal/application/judge.ts) requires an exact, nonempty match
with the generated SHA-256 of `packages/core/extension/api.txt`. Show the engine's
verdict. The mark gives no version order or guarantee that the rest of the
build matches. [Channel checks](../../../../docs/reference/channels.md) are
separate. Duplicate wire documents and undeclared wire types can prevent
composition. A mismatch in an advertised guard (`device`, `grants`,
`permissions` or `vault`) can refuse the entire link. Vault calls are
local. Neither peer normally announces a vault channel. A local grant alone
does not arrange [delivery](../vault/README.md) at machine start.

## Where do values come from?

- [Configuration](internal/application/configuration.ts) uses defaults and
  at most one file. Each part sees only its section. `configuration.show` requires
  machinery. The socket is `engine.sock` under the channel's state directory.
- [Project files](../../../../apps/engine/shipped.ts) use a directory opened
  at composition. Replacing the path does not redirect that handle. If the
  directory cannot be opened, the program can fall back to the engine alone.
- [Preferences](internal/infrastructure/process/preferences.ts) are read
  afresh under the owner's home, up to 1 MiB. The engine never writes them
  or saves them in memory. `spwn preferences show` gives the path, presence and
  unrecognised names. An invalid mapping can fail the read. The separate
  [device target](../device/README.md) read treats errors as no target.
- Each [history](internal/infrastructure/books/histories.ts) uses a unique
  `<part>.<history>` store. A collision blocks composition. It keeps only the
  declared number of recent documents per machine creation. One that keeps more
  than 64 is written in pages of 32, so a new document rewrites its page alone
  and is on the disk before the call answers. The outer record
  checks a list of JSON texts. The part must interpret each text. A normal
  reset clears them, except a history that keeps one document. Its optional
  `owes` says what a [fresh start](../memory/README.md#before-a-fresh-start) must not forget.

## Why did a part disappear?

[Facts](internal/application/facts.ts) describe role, system, distribution,
related distributions, version and architecture. The first request probes
a guest once or runs three commands on This Mac. A successful answer can
be reused until the engine sees a stop. A failed probe can leave old
`engine.facts` in use, even for a stopped machine. With no saved answer,
only the role and recorded system may be available. A mismatch can hide
both page and switch. A direct [page or call](internal/application/here.ts)
can fail with `engine.not-here`.

The followed Machinefile wins over `extensions.switches`, then the default
is on unless the extension opts in to starting off. Both the owner's command
and a part's `turn` leave the switch alone if the file names it. Edit that
file. A saved switch survives normal reset and follows the creation through a
rename. Without a creation the name is the key. Switching changes no grant.

An off switch normally hides pages, skips jobs and checks, and blocks direct
calls. An opt-in part can still answer while off. A switch that **cannot be
read** starts nothing. Calls and pages answer `engine.switch-unread`, a job
is skipped with a line in the log, and a check becomes a need of its own. The
page stays in the tree so its reason can be opened.

### What if one line of a file is wrong?

Each [line of a followed file](internal/application/entries.ts) is read alone.
A value that is neither `on` nor `off` stops its own extension and no other. A
name of no extension of this build, as a newer one writes, is not read. Both
are a need of the machine that names the ways back: correct the line, or
`spwn machinefile unfollow`.

A plan and an apply by hand refuse both, since a misspelt name would leave
running what its writer wanted off. The refusal names the nearest extension
this build has. A listing leaves the
line unread and reads every other key. A key `extensions` that is a list, or
holds no names, is one such line.

The jobs and checks of an extension whose line cannot be read wait in silence,
since the need of the line already says it.

### What if a file turns an extension off and gives its key?

The switch wins. The key is kept and not applied, nothing it installed is taken
back, and the plan says so in one line: "kept, not applied while poem is off".
Once the file turns the extension on, the next apply applies the key. A switch turned with `spwn extensions off` is no word
of the file, and stops no key of it.

The program lists the few jobs that only let a hold go (`World.releasing`).
They run while the switch is off or unread too, so a kept Mac still ends its
hold on a low battery. An extension cannot claim this for its own job.

### What decided it?

`spwn extensions state --machine <machine>` says for each extension whether it is on,
off, absent on that kind of machine, or not read. A machine whose system nobody
knows is never told absent for that reason. `from` is what decided it: the
file, the owner's choice or the default. `choices` holds each choice made, even
one a file covers. `off` is what turning it off there would do. The text keeps
both for one extension: `spwn extensions state <extension> --machine <machine>`.

It names the file the machine follows and each line of it that is not read. It
says when the machine is stopped, since an extension that is on then runs only
once the machine starts.

It changes no switch and no file. The first time a machine is asked since it
started, one command reads which system it is, and the memory keeps the answer.

### What does turning a switch do?

`spwn extensions on` and `spwn extensions off` take `--plan`. It names the machine
reached and what would change, and writes nothing.

After an off write, [cleanup](internal/application/active.ts) can fail with
`engine.not-let-go`. The switch stays off. The same `spwn extensions off` tries
the cleanup again.

### Which choice wins?

The followed file, then the machine's own choice, then the one for every machine
of this engine (`--all`), This Mac among them, then the default. A choice made
on This Mac alone stays there. `--with-machines` belongs to
[settings](../../machine/setting/README.md#which-choice-wins): here it would
reach the same machines as `--all`.

A choice for several machines is [one row](internal/application/chosen.ts). It
never touches a machine's own choice or a file. The answer, and `--plan` before
it, name each machine that changes and each that keeps what it has, with why.
A linked Mac is listed as left out, since its own engine keeps its choices. A
Mac that is only paired to reach this one is not told apart from a phone, so it
is not listed. A machine whose extension could not let go is off all the same:
`held` says why, beside what changed on the others. That machine, or one whose
file or choice could not be read, is
[not done](../../../../apps/cli/README.md#what-does-a-command-for-several-machines-end-with),
so the command ends 1. The text ends with the command to ask again.

### How do I take a choice back?

`spwn extensions unset` removes the choice made for one machine, or the one
for every machine with `--all`. What stands beneath decides again, and `from` says
what it is. If that leaves the extension off, it lets go as `spwn extensions off`
does. Where the file names the extension, the file still decides.

## When does the process stop?

A [plain quit](internal/application/life.ts) asks for no machine list.
While the app that runs the engine is open, it starts the engine again
within seconds. The answer and the plan of a quit then say so.
`--stop-machines` lists machines first and asks them to stop in name order.
A machine that refuses (`engine.machine-kept`) keeps Spwn open, so no other is
asked: the refusal names the machines already stopped, which stay so, and the
ones not asked. A competing end request can get
`engine.busy`. Use `spwn restart --plan` to inspect a restart. When another app
took the place of the one that runs, a restart opens it only once it is whole:
until then it is refused (`engine.unfit-app`) and Spwn goes on as it was. The
[process](../../../../apps/engine/README.md) limits how long it drains work.

[The CLI](../../../../apps/cli/README.md) handles open, use, completion and
preference editing locally. It also has [offline handlers](../../../../apps/engine/alone.ts)
for status, doctor, logs and uninstall. Doctor uses the caller's search path
only if supplied. With the engine open it names a `tart` that is missing, not
trusted or unreadable, or that could not be put in place, with its own repair.
While the engine still places it, doctor waits for nothing and counts no fault:
its `note` says to try again in a moment.

Doctor and log reads (including `spwn logs --follow`) need no
running engine or exclusive startup lock. Uninstall refuses a live engine.
Read the plan and inspect leftovers. Only a link to the recognised app
and that app itself qualify for removal alongside state, caches, the
program's SSH block and its own keychain items. Each can have a different
outcome. Uninstall leaves machine disks and preferences alone. This build
has no `engine.upgrade`.

## Which events reach the desktop?

The [process timer](../../../../apps/engine/beating.ts) supplies ticks.
Busy machines can miss a beat. The explicit `engine.beat` call gives
active jobs the same time and can run them before they are due. It holds
its machine alone, so a silent guest keeps no other machine waiting. It can
report the first job failure after other jobs have run.

The [timer for an act](../../../../apps/engine/ended.ts)
excludes time in the queue. Only inputs covered by confirmation trigger
these end notices. At 30 seconds or longer the notice can name the call,
duration, outcome and failure code. It omits input, answer and error text.

[Beats](internal/application/beats.ts) list the machines once a minute and
share that look with every job. Nothing wakes the engine between two beats. A
stalled list has a ten-second deadline of its own. Scheduled samples continue
when the window is hidden.

[Notices](internal/application/notices.ts) check needs when watched,
after any act and every five minutes. The first successful read per
watch sets a silent baseline. Later reads report newly present IDs. When
IDs only disappear, one `needs-left` notice says so without naming them.
The app redraws its mark from it and posts nothing. A read
failure keeps the previous set. The machine and need text can appear in
macOS notifications. Screening and a 240-byte cut plus an ellipsis can
still leave private text visible. A watch with 16 unread notices drops
the next one.
