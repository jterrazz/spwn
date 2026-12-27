# packages/core/extension

The one API everything that extends the core is written against, the core's own bricks included.

| To describe                  | Start with                                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| The value a part contributes | [Extension](extension.ts) and [its public exports](index.ts)                                        |
| The machine it runs on       | [Machine](machine.ts) and [adapters](adapter.ts)                                                    |
| What a face draws            | [Display exports](display.ts), [pages](page.ts) and [navigation](navigation.ts)                     |
| A file contribution          | [Key](key.ts)                                                                                       |
| The published names          | [Extension API](../../../docs/reference/extension-api.md) and [the generated declarations](api.txt) |

## Owns

- `defineExtension` accepts one value. A field left out contributes nothing.
  The name and summary identify the part.
- Declarations of calls, commands, pages, checks, jobs and histories.
- Requests for access through grants, named home folders and admin plans.

## Never

- Instantiates the engine or selects which parts ship.
- Gives an extension direct access to an engine brick.
  [The host](../engine/host/host.ts) supplies operations through the declared boundary.

## What does the host accept?

The [program](../../../apps/engine/extensions.ts) lists the extensions compiled
into the build. There is no runtime loader. Put an app, a setting or a skill
in a [plugin](../plugin/README.md). An extension can define a kind of entry.

An extension uses its own code and the [extension API](index.ts). Its
[zone](../../extensions/zone.yaml) allows no other core import. Give
`defineExtension` a name starting with a lowercase letter, followed by
lowercase letters, digits or dashes. Write a one-sentence summary ending
in a period. The current space is `machine`. Core parts omit the space.

[Composition](../engine/host/refusal.ts) refuses unknown or repeated grants.
An outline reserves names for future contributions. Describe pages by id,
title, icon and order, and list outstanding needs in `awaits`. A call name
in an outline supplies no handler. Do not mix an outline with live calls,
keys, pages, kinds, checks, jobs, histories, configuration keys or opening
and closing hooks. The [host](../engine/host/host.ts) checks name conflicts
and page positions across parts. An implemented [page](../kernel/page/README.md#how-does-a-page-reach-a-face)
needs exactly one body, `blocks` or `code`. Even outlines need a title, an
[icon](../kernel/page/icon.ts) from the list and an order from 1 without ties
in the same space.

The makers check [fields](closed.ts) and reject names they do not recognize.
For entries and histories the [strict reader](strict.ts) expects one JSON
value and rejects unknown fields of a declared object. The Machinefile can
give a key its own plan through `prepare`. The helpers for its
[private documents](filed.ts) are outside both public exports.

## Which switch wins?

The [engine](../engine/engine/internal/application/switches.ts) reads the machine's
followed Machinefile first, then the saved choice in `extensions.switches`,
then the default. Turning it off hides its pages and leaves files and history in
place. Use `turnedOn` to read the result. A file entry must be changed in that
file. When it wins, `turn` returns the file name without writing, so the handler
can explain the refusal. A plan reads the same name with `fileNaming`, which
writes nothing and is empty when no file names the extension. It reads
`turnedHere` to tell a machine's own switch from a choice made for every
machine, since `turn` then writes the machine a switch of its own.

The generic [switch commands](../engine/engine/contract/switches.ts) ask for
no confirmation. A command such as [servers enable](../../extensions/machines/servers/extension.ts)
declares `names`. When the call asks for confirmation and names no other
subject, repeat the target machine after `--confirm`.

An extension marked `opt` defaults to off. Its [calls can still reach it](../engine/engine/internal/application/here.ts)
so that it can turn itself on. Other extensions default to on. The call check also
lets a request through if reading the switch fails. Keep access checks separate.

## What belongs in a command?

A [handler](bind.ts) receives a context, a machine and the declared input.
Declare a command once, on the call or in `commands`. Use the extension's
own `<name>.<verb>`. Set `on` to `machine` or `device`. The latter means
This Mac. The host supplies the machine. A handler cannot declare its own
`machine` or second target input.

Use the [command description](command.ts) to state what the call supports.

- `bare` allows the noun to stand alone. `Command.plans` is manifest metadata.
  Only a bound plan enables `--plan`. Mark the declaration `plans` and give
  [`defineCall`](bind.ts) a `plan`, which answers its steps and what it writes.
  Check the command's `--help` before requesting a preview.
  `watches` describes a repeated read. A read given `joins` in `defineCall`
  answers for every machine of this Mac when none is named: the host reads them
  side by side, and `joins` makes one answer of what each said or why it could
  not be read. The maker writes `fans` for it.
  `far` makes a call eligible for a link. The [shipped transport](../engine/link/README.md)
  still limits reach. `terminal` requires a person. An `owed` command or
  input can have a name before it works.
- List refusal codes in `refuses`, even when the list is empty. Supply a
  `question` for `confirms` or `names`. End its title with a question mark.
  Say what will change and what could be lost. A button can request that
  question. It cannot grant consent. A typed confirmation repeats the
  declared name or, where the machine is the subject, the target.
- Give inputs distinct names in lowercase letters, digits and dashes. Avoid
  reserved flags. Put required arguments before optional ones. Only the last
  positional input can repeat. A positional argument and an option take values.
  A switch takes none. Give a source of names, a kind of value or a list of
  choices. Mark required inputs, repetition, defaults and incompatible
  combinations. Give no default for a required input. Name the document shape
  for JSON and identify at most one non-machine subject by name.
- Describe text by its grammar. `name` means 1–63 lowercase letters,
  digits or dashes with no leading dash. `address` describes a host with
  an optional port. `command` carries command words and `words` carries
  prose. `free` specifies no grammar. The `secret` value describes an option whose value must never be shown.
  Collect it through a private prompt.
  Never put it in a displayed example or assume metadata hides a value
  passed on the command line.

Check the bound call and [parser](../kernel/command/words.ts) too.
A descriptive field alone cannot enforce validation or make a command run.

## What can a handler reach?

Use the [machine handle](machine.ts). The [host](../engine/host/scoped.ts)
checks each grant or declared name. A grant alone cannot supply an adapter.

| Grant            | Allowed request                                                                                      | Limit                                                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `run-on-machine` | Run a command or ask for an address.                                                                 | A command that exits nonzero can still return a result. An operation that could not run can throw.                                                                                    |
| `home-files`     | Read or remove a plain file by name in a declared home folder. Check whether a program is installed. | Declare at least one distinct, clean relative folder. This Mac lacks these file operations.                                                                                           |
| `host-files`     | Ask for the target's [home](../engine/host/home.ts).                                                 | The engine opens the host home locally. [Guests](../engine/engine/internal/application/door.ts) use commands in their own home. A missing home can block either route.                |
| `run-as-root`    | Ask the engine to authorize a declared admin plan by name.                                           | The engine holds the authorization. A refusal prevents that plan from starting.                                                                                                       |
| `keep-running`   | Ask the engine to keep a machine running and read how it is kept.                                    | Only a person's yes for that machine has it started: pass `true` after your question, `false` to take it back. The last word of its owner wins: a machine they stopped stays stopped. |

On guests, `read` and `remove` require one plain name directly in the
declared folder. The walk rejects links, missing files and files with
multiple names. Reads stop at 64 KiB. Removal walks again, so a prior read
does not guarantee the same file is still there. `installed` tests a clean
absolute path for an executable file. It can follow links and never runs
the program.

### Which home paths are safe to request?

Pass a clean relative path below the home. No absolute path or `..`.
`within` converts a clean absolute path under that home to a relative one.
The home itself and outside paths do not qualify. A folder another program
claims can block `within`, `make`, `erase` and `move`.

- `holds` checks for a directory. `make` can create missing parents. Links
  along the requested path are refused.
- A home `read` reports a missing file separately. It rejects links, extra
  hard links and files over 64 KiB.
- `erase` checks ownership and filesystem boundaries before removing the
  tree. A link inside the tree is removed as a name. The folder can disappear
  from its old name before cleanup finishes.
- `move` needs a free destination. It checks for links and extra hard links,
  stages a copy and checks it before removing the source. Concurrent changes,
  interruption or a failed cleanup can leave copies or temporary files.
  Check both locations. See [storage](../../extensions/machines/storage/README.md#what-do-erase-and-move-change).

### When does an admin plan end?

Declare `run-as-root` and at least one [plan](../engine/host/root.ts).
Give each a unique lowercase name and a nonempty `does` list. Every step,
including any `undo` step, must claim root, name a program without a path
and pass the check against programs that escalate on their own.

The engine requests authorization for both lists together. `run` works
once, in order, and stops on a failed or nonzero step. Always await `end`,
even after a failed run. It waits for the running steps, attempts any undo
steps if the run began, then tries to release authorization. Either can
fail. Repeating `end` does not retry them. After `end` the plan cannot run.

## Who can read the stored data?

An extension reads its own [configuration section](bind.ts), named for the
extension. Declare the key's serialized name, help, default and privacy flag.
A configuration key cannot use the name of a Machinefile key. A setting
belongs to the machine. A configuration value controls how the program runs.

A [kind](../engine/host/entries.ts) names the schema for shipped entries in
`store/<kind>/`. The file supplies the name. The document must declare the
kind and pass its reader. Duplicate names are refused. The reader can take a
project shelf first, but the [shipped handle](../engine/engine/internal/application/handle.ts)
passes no project shelf. It returns shipped entries only.

A check names in `settledBy` the calls that change a part of what it reads.
Its `read` is then given those `acts`, and asks the machine about that part
alone before the call answers. With no `acts`, read the whole.

Give each history a unique name, a one-line description and a positive
`keeps` count. [Records](../engine/engine/internal/infrastructure/books/histories.ts)
belong to one extension and machine creation. Appending beyond the limit
drops the oldest entries. Reading returns the oldest first. `remember`
serializes the value. `historyOf` reads it against the declared shape and
can reject a malformed record. Give it the name with a `chosen` to read only
some of the entries: it gets them as kept, oldest first, and answers the ones to read.
A page that shows an hour never reads a day. A [dump](../engine/memory/README.md) can
expose the contents. A normal reset can erase them. Use the core's histories
instead of a private state file. Keep irreplaceable owner records elsewhere.

## Which operations run without a caller?

[Checks](concepts.ts) read state and report findings with repairs. They
should make no changes. The engine passes a time to [jobs](../engine/engine/README.md#when-can-work-be-refused).
Use that time. A call that dates its answer asks `machine.now`, the same clock.
A job is the only way back: you declare `every`, 60 seconds at least, and `why`,
the one line that says what the Mac is woken for. An extension that declares
less, or no reason, is refused as the program links it. The engine sleeps from
one [beat](../engine/engine/internal/application/beats.ts) to the next. A beat
missed while the Mac slept is never replayed. A job that reads gets 30 seconds,
and an act its own bound: past it the engine signals cancellation and stops
waiting. Work that ignores the signal can continue.

The machine a handler receives is [lent](../engine/host/lent.ts). Once the
handler has settled, it starts and reads nothing more: `extension.not-granted`.
A loop you did not wait for is refused at its next turn, and a rejection nobody
catches ends the engine loudly. Keep no handle. Ask `machine.mac` for the Mac of
a guest when you need it. A timer, `fetch` or `Bun.spawn` in an extension fails
the build. Nothing sees work you leave running inside a guest once its command
has ended, so leave none.

The engine process id is available on This Mac and zero on guests, which
sleep and wake with their host.

[Startup and shutdown](../engine/engine/internal/application/planned.ts)
are opportunities for recovery. When a part cannot open This Mac, its
`opens` hook is skipped. A rejected hook need not stop the next hook.
The first startup failure is reported after the attempts. On normal
shutdown the engine tries `ends` hooks in order and ignores rejected
promises. The [process](../../../apps/engine/engine.ts) can stop waiting.
A crash can skip cleanup completely.

## What should a new field prove?

Require a use in a shipped extension. The example alone is insufficient.
The [usage table](../../../docs/reference/api-coverage.md) inventories
declarations. Check the actual consumer too.

Read [the border specs](specs/border/) and check that an extension can be composed
without opening a real machine. Add both an allowed use and a refusal where access
is restricted. For a coded page, use `definePage` from
[the display API](display.ts), which also supplies the channel's `program`
and the build's `mark`.

Run `make generate` after changing either public API. Review [api.txt](api.txt)
and its [SHA-256 mark](mark.generated.ts), which lets peers compare surfaces.
A shared export name must refer to the same declaration on both sides.
The [surface tests](../../../specs/architecture/surface/surface.test.ts) allow
only [listed exceptions](../../../specs/architecture/surface/twins.txt).
That list can only shrink.
