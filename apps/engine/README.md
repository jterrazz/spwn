# engine

The process of the program: it holds the composed core while the program is open, and answers its other faces.

| To trace                                 | Start with                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------- |
| Which calls this build declares          | [Declarations](declared.ts) and [extensions](extensions.ts)                            |
| What a running engine receives           | [Shipped inputs](shipped.ts), [configuration](composing.ts) and [assembly](program.ts) |
| What it can read from the built-in store | [Stored files](stored.ts) and [the store](../../store/README.md)                       |
| What keeps the process alive             | [Entry](engine.bin.ts), [lifetime](life.ts) and [service](serve.ts)                    |
| What the app can do as a whole           | [Assembly specs](specs/whole/)                                                         |

## Owns

- The choice of real services and program parts.
- The running process, its local connection and the connection to the desktop that starts it.
- The declarations tools can inspect without running a machine.

## Never

- Implements a machine operation inside the process entry.
- Lets the declaration path silently open a service. Its default door refuses access.

## What happens at startup?

The desktop starts the [bundled engine](../desktop/native/README.md#what-keeps-the-engine-running)
as a child. Ordinary CLI calls never launch it. The [channel](../../packages/core/kernel/configuration/place.ts)
sets the leaf, `spwn` or `spwn-next`. Source runs use Next. The two builds
can coexist under one account. Both depend on `HOME`, which must be absolute
with no empty, `.` or `..` components or trailing slash except for `/`.
The full socket path must be **under 104 bytes**.

1. The [system](../../packages/core/engine/system/internal/infrastructure/local/held.ts)
   checks the path from the home down for links, foreign owners and group
   or other write access. Parent directories may belong to root. The user's
   state directory `~/.local/state/<leaf>` must be private (`0700`).
   Existing [data and machine folders](../../packages/core/engine/system/internal/infrastructure/local/housed.ts)
   under `~/.local/share/<leaf>`, including `vms`, also have ownership and mode
   checks. An unsafe folder can refuse startup. Missing folders can be created.
2. [Startup](engine.ts) takes `engine.lock` through the directory descriptor.
   The lock must be a regular file owned by the user with one name, opened
   without following a link. A second engine is refused. It may have no live
   pid to report. After taking the lock the engine clears the old mark.
3. At `engine.sock`, a [socket](unbound.ts) that answers or times out blocks
   startup. A non-socket is left in place. A failed connection can lead to
   removal of a stale socket. The engine opens the log and then
   [memory](../../packages/core/engine/memory/README.md). A refusal can stop startup
   after files have been created.
4. The engine binds by name in the held directory with mode `0600` and
   checks the file reached by the path. A mismatch or failure to record
   the pid after binding aborts startup. The lock protects this sequence
   until the engine gives up the socket. Memory closes on shutdown.

The engine reads `~/.config/<leaf>/preferences.yaml` through the home
adapter. Reading never edits it. Without a project, [settings](composing.ts)
use the app's data folder. An unreadable existing folder can stop composition.
The [Library](shipped.ts) and store effects supply plugin settings. A stored
value belongs to a machine creation. Verify cleanup after deletion.
[Guest programs](guests.ts) come from the build. A source run supplies none.
Each loan unpacks one at a time and checks its recorded digest before use.
A failed unpack or mismatch blocks use of that program.

See [the core engine](../../packages/core/engine/engine/README.md) for dispatch and scheduled
work, and [trust boundaries](../../docs/concepts/trust.md) for what the build and
local state can establish.

## What needs an installed Mac build?

- [Admin work on This Mac](asking.ts) requires the program resolved inside
  the app bundle on macOS. A source run cannot authorize it. The helper
  answers only the expected question, sends the answer only to `sudo` and
  opens no engine. Cancellation leaves it unanswered.
- [Device keys](keyed.ts) need a Mac with a login keychain path. A Mac can
  supply a separate owner-presence prompt. Other systems get neither the
  enclave adapter nor this keychain anchor. The engine binary's `spwn devices key`
  mode asks a trusted local socket for the public line and fingerprint.
  It cannot supply them if the engine is closed. Protect the
  [wrapped key and pairing records](../../docs/concepts/trust.md#what-does-a-pairing-establish).
- Read the [uninstall plan](../../packages/core/engine/engine/internal/application/uninstall.ts)
  before confirming. The real run requires the engine to be closed. An
  unclean home or a symlink at the home or known apps directory can stop it.
  The [closed CLI](placed.ts) recognises its own channel in `/Applications` or
  `~/Applications` when its executable resolves to the bundle’s
  `Contents/Resources/bin/spwn`. This works before first launch.
- An uninstall removes the app only when its signature holds and names
  this channel, and its folder and contents belong to this account.
  `/Applications` belongs to the system, so an app there is kept: move it
  to the Trash in Finder. An app kept stays with its command link, listed
  under `left`. A signature not read within 30 seconds proves nothing. A
  process waits for that once: later reads count as unanswered.
- An app run from any other folder, such as Downloads or another disk, is
  kept too. The question, the plan and the answer say so with its path.
- A second copy in `/Applications` or `~/Applications` refuses the uninstall
  and its plan. A renamed app is not recognised: it can remain even when
  state and caches are removed. A command link pointing elsewhere stays in place. Machine
  disks and preferences are kept. Inspect both `removed` and `left` and
  check the paths themselves. Keychain items and SSH configuration can
  remain. Cleanup can fail partway.

## What can run at the same time?

The [socket](serve.ts) admits a local peer only when its user matches the
engine's. That includes other programs running as this user. One connection
serves one call. An unknown or mismatched peer gets no answer and can leave
a log entry. The [SSH agent](agent.ts), when present, checks peers too.
[Buffered writes](../../packages/core/engine/system/internal/infrastructure/local/listened.ts)
are limited to 8 MiB **per connection**. A slow reader can lose its connection.
A closing connection with pending bytes can be cut after five seconds.

### How much can one program hold?

[Each program](shares.ts), known by its process, is held to three limits:

- **256 connections**, each counted until its answer is written or it is cut.
  One more is answered `engine.busy` with that program's pid and what to
  close, and never runs.
- **64 MiB of requests**, each counted until its call ends. Past it, the
  heaviest one still being sent gets the same `engine.busy` and never runs.
- **64 MiB of answers not read yet**, also after their calls ended. Past it,
  the connection that leaves the most unread is cut without a word. What its
  call did stays done.

[Each machine](door.ts) has limits of its own, so one that floods slows no other and not you:
32 connections and 16 calls at once, 8 of them watches, 20 calls a second, and 64 KiB for a
request. A connection that asks nothing for ten seconds is closed. What is past a limit
is answered `engine.busy`, or closed when no call was read. A [session](session.ts) in another machine
counts as a watch. The engine holds one piece of it at a time, so a slow reader slows that session alone.

These limits do not cover everything the engine can use:

- the work of the calls themselves, and an answer while it is made
- up to 256 KiB a connection sends after its request
- up to 256 refused connections still being read out, whose bytes are dropped;
  one more is closed without a word
- many programs together, since there is no total

No program is refused for what another holds. The log names a refused program
once, until it holds nothing. The SSH agent closes a program's connections
past 256 with no answer.

Reads and watches can run beside changes. Changes can wait for shared or
exclusive [locks](locks.ts). The default [60-second wait](bounded.ts) for
a turn can end in `engine.busy`. It is not a deadline for the work itself.
An earlier conflicting request has priority while it waits. One refused or
cancelled leaves the queue at once: it never runs later and holds nothing
back. Actions on independent resources may overlap. Once quit or restart
closes the turn, even an ordinary read can get `engine.busy`.

An act that names a machine, such as `machines ssh`, holds that machine to
its end, and one that waits for it holds back that machine only. Each machine
has one key, [its id](spelled.ts), whether you name it by its id or by its
name. It [lends the turn](lent.ts) to the other machines whenever it waits for
its guest: a start, a stop, a restart, the image copy of a creation, a step
inside the guest, and a reading of it alike. It takes the turn back before it
goes on, ahead of the acts that wait to begin. An apply checks its file again
then, and ends in `machinefile.plan-changed` if the file moved. Acts on two
machines wait only for each other's writes, a moment each, however long a
guest takes to answer. The start of a machine [kept running](maintained.ts)
does the same. The creation of a machine holds its own name that way too.

A change of the vault, of the devices linked, of the needs or of an image
deleted also lends the turn while a guest, another Mac or a person answers
it. Each kind holds [a key of its own](keys.ts), so two changes of one kind
wait for each other. A sign-in holds only the sign-in of its machine. An
update of the shared sources lets every other act run while git reaches the
network.

An operation that has to wait shows it as a step at once,
`wait for another act: Applying the Machinefile to dev`. An act refused after
its 60 seconds reads the same words, and since when.

What the engine does on its own beat holds only the image or the machine it
works on. The clean-up of what an interrupted fetch or build left lets go as
soon as an act asks, unless a removal has begun. The nightly removal of an
unused image goes to its end: an act on that image waits for it, and a
creation from it then fetches the image again. The start of a machine kept
running and the removal of an old bench hold the turn as a person's start and
delete do. An act that waits for one reads `wait for the removal of dev`.

A creation waits for its name as long as any turn, then ends in `engine.busy`
with nothing made. An act that waited while its machine was deleted, and another
took its name, does nothing and ends in `engine.machine-changed`. The turn protects the engine's memory, the files of the
project and of the Library, and this Mac.

Some work stays shared by every machine on purpose:

- An act that takes the whole turn waits for each start, stop, step and reading
  in progress, up to its 60 seconds, then says which act is under way. It never
  holds back the machines meanwhile.
- An image that is built, or an update of every image, holds the image store:
  creating a machine and deleting an image wait for it. Work in a machine
  does not.
- The nightly tidy of the images and of the old benches begins only when
  nothing else runs. It then holds one image or one bench at a time.
- A Mac runs two macOS machines at most. One that is starting counts, and one
  that restarts keeps its place from its stop to its start.
- A start that waits for room, asked with `--wait`, lends the turn to every other
  act until it begins.
- What changes the engine itself, This Mac or a rule of every machine keeps the
  turn to its end. The [list](../../specs/architecture/locks/locks.test.ts) is
  exact, so adding to it is a choice.

A [copy](held.ts) holds the machines it names and the one place of this Mac
[it lands at or reads](placing.ts), and never the turn, so work on other
machines runs beside it however long it lasts. A copy that reads a folder
waits for one that lands in it, or that replaces a folder above it, so a
folder is never copied half old and half new. The person who asked a copy on the command
line and leaves ends it: the engine reads
[who attends the call](../../packages/core/kernel/command/leaving.ts). The window never
says that a person attends, so closing it cancels nothing.

An act takes the whole turn when it names no machine, when it names this Mac,
or when the fleet cannot be read. The few that name a machine and still take
it [say why](naming.ts). A `--plan` changes nothing and
[takes no lock](foreseen.ts).

A new machine whose image is absent [follows one fetch](fetches.ts) of it.
Deleting the machine, or cancelling its creation, ends that fetch when a
creation started it and no other machine waits for it. The delete answers
once the fetch has ended. A fetch you asked for yourself, or one another
machine waits for, goes on, and the answer of the delete says so with the
reason. It also says when a fetch told to end had not ended in time.

Ordinary reads have a [30-second deadline](bounded.ts), kept by the [read route](reading.ts). The
[dispatcher](guarded.ts) checks the call declaration. For example,
[`machinefile.plan`](../../packages/core/machine/machinefile/contract/machinefile.ts)
is marked `reads`, so its plan can time out: after 90 seconds on a guest,
whose first plan can fetch its apt lists, and after 30 on this Mac. The
[reads that plan a whole file](../../packages/core/engine/engine/contract/planning.ts),
as `machinefile list` does to say whether the machine matches, have the same.

Handlers with `meta.plans`
set, watches, follows and actions have no such deadline. On expiry the
engine signals cancellation and returns `engine.read-timeout` with a
repair. It names the machine that did not answer, or the program that
machine was still running and how many commands it had answered.
A read whose needed work goes on without it, as a download of apt's
lists, ends sooner with that work's own code.
This timer needs the event loop to run. A handler that ignores
cancellation can keep working.

## What ends a run?

Closing the child's stdin, `SIGTERM` or `SIGINT` starts shutdown. Watches
end. The [service](serve.ts) allows five seconds by default for outstanding
calls and logs a count if they overrun. Agent connections have a similar
grace. Work cut by the stop starts no new program through the
[runner](../../packages/core/engine/system/internal/application/runner.ts).
Taking back what a call left half done, such as a machine half made, goes
on after the stop and still starts programs.
Other shutdown steps have their own waits. A second [signal](signalled.ts)
or four grace periods after the first can force immediate exit.
Do not assume every caller received a final answer.

Closing the memory comes last and has no limit of its own. It moves the last
changes into the database file, which can take a second or more on a slow
disk. [Why it is not cut short](../../packages/core/engine/memory/README.md#why-has-the-close-no-limit).

[Quit and restart](../../packages/core/engine/engine/internal/application/ending.ts)
can require confirmation to interrupt running operations. Restart builds
a new run in the same process. Running machines normally stay up. An
explicit `spwn quit --stop-machines` asks to stop them first.

## What can end up in the log?

Treat `logs/engine.log` and `logs/engine.1.log` as private. They can record
lifecycle events and [call results](answering.ts), including reads, refusal
codes and durations. The machine or first argument can appear, screened and
shortened. So can the [slowest child](spent.ts), including the program name,
its first argument after screening and elapsed time. Screening cannot
guarantee that all private text disappears.

A machine causes at most [30 short lines an hour](quiet.ts). What is left out is counted, and the
count is written when it asks again after that hour. Your own lines are never left out.

The [log](log.ts) uses a `0700` folder and creates files at `0600`. It
rejects links, files with multiple names and files accessible to others.
Opening a file over 1 MiB rotates it. Writing more than 1 MiB in a run
also triggers a reopen and size check. This is no hard size cap. Failed
writes can lose lines. A failed reopen can stop further logging.
Reads start with the older file. Following polls every 200 ms by default,
continues from the last whole line and starts over on replacement or truncation.

[Closed commands](../cli/README.md#what-works-with-the-app-closed) can read
the log, run doctor and dump the memory through the [offline reader](recall.ts).
It takes a shared lock, refuses a held exclusive lock and creates no missing
state directory or lock. Without either there is nothing to read. It uses
a temporary native addon outside the home and releases the lock and directory
when done.

## Which actions reach the journal?

With a journal attached, [dispatch](guarded.ts) records every act once it
has ended. [A short list](lined.ts) excuses some, each with its reason. A
start is kept as a stop is, from the window or the command line. A machine
that [Spwn keeps running](../../packages/core/machine/machine/README.md) has a line of its own at each start. Planning bypasses this recording. Ordinary
reads, panics and the beat itself have no journal entry here. Dispatch
records `rules.enable` even when that rule needs no confirmation. Only an
input covered by the call's confirmation can trigger a long-action notice.
`needs.fix` uses actor `need-fix` and other dispatch entries use `you`.
Rules [record their own runs](../../packages/core/engine/rules/internal/application/actions.ts).

Those entries name `upkeep`, the rule and its duration. An act can
record a resolved machine name and the declared reason for a failure. The
measured duration excludes time waiting for the turn. [Recording](ended.ts) runs after the turn is released. The engine normally waits up to five seconds
for it. A failure or timeout leaves the action's result unchanged. The log
says so, and [`spwn needs list`](../../packages/core/engine/findings/README.md) shows the
action as finished or failed with its [journal](../../packages/primitives/journal/README.md)
line in doubt. That warning lasts until it is cleared or the engine stops.
