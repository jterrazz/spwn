# machinefile

The file that declares a machine, read key by key, planned, compared, followed and applied.

| To trace                  | Start with                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| Where a value came from   | [File chain](internal/application/chain.ts) and [resolved leaves](internal/domain/leaves.ts)      |
| The order of work         | [Planning](internal/application/planning.ts) and [selection](internal/application/picking.ts)     |
| What a person approved    | [The plan shown](internal/application/shown.ts) and [admin steps](internal/application/rights.ts) |
| What ran and what remains | [Execution](internal/application/carry.ts) and [history](internal/application/history.ts)         |
| When a machine updates    | [The schedule](internal/application/night.ts) and [nightly work](internal/application/nightly.ts) |

## Owns

- [Calls](contract/machinefile.ts) to inspect, plan, compare, apply, update and follow a file.
- The order in which the owners of its keys contribute steps, including dependencies,
  notices and any work to take items back.
- Exclusion between apply, update and nightly work on the same machine in one engine.

## Never

- Rewrites or copies the owner's Machinefile. Edit it yourself.
- Installs something just because the machine starts following a file.
- Takes an item back merely because the machine stops following a file.
- Starts apply steps after a mismatch in the [plan digest](internal/application/shown.ts).

## Which file will Spwn read?

A [Library name](contract/machinefile.ts) starts with `@`, as in
`@fleet/dev`, or is a bare name of 1 to 63 lowercase letters, digits
and dashes, starting with a letter or digit. It has no fallback to a
local path. Use `./dev` for a local file named `dev`. The [reader](internal/infrastructure/files/files.ts)
drops `kind` and `summary` from a Library `kind: machinefile` entry.
It also converts a Library `kind: image` into `vm.image`. Other Library
kinds are refused.

**A local file can read outside the project.** The [CLI](../../../../apps/cli/application/command/placed.ts)
normally resolves paths against your current directory before sending
them. The engine opens an absolute path from its containing directory.
Relative parent paths in `extends` then resolve [beside that file](internal/domain/beside.ts),
including `..`. Check the entire chain before following a file. The plan [says](internal/application/outside.ts)
which file it read when a link or `extends` led it out of the folder named, or out of
the project for a file named by a relative path.
Relative paths received as such use the project file adapter, which
rejects traversal. NUL, links and oversize reads can give
`machinefile.unreadable`. Naming a file, even a Library name, makes
a plan request local to the answering Mac. Follow and validate are
always local in the [call declarations](contract/machinefile.ts).

For [image resolution and baking](composition.ts), the file adapter
accepts Library names or clean project paths under `machines/` only.
For `spwn images build`, run the CLI from your project root. Resolution and baking
use that directory for the recipe and its project parents. Absolute paths
are refused. A Library name such as `@spwn/ubuntu-24.04` still selects
the Library.
Baking plans the image phase and applies it to the build guest
immediately. A separate manual `--phase image` does not use this
restricted reader.

### What can a file inherit?

- Limit each file to 1 MiB and one YAML mapping. The [plain reader](../../kernel/schema/values.ts)
  treats empty or null input as no keys. Duplicate or null top-level
  keys, anchors on values, aliases, merge keys, explicit scalar tags,
  a second document or nesting over 256 levels can give `machinefile.bad-file`.
- `extends` takes one name or a list of names. Null means no parents.
  It is consumed before planning. The [resolver](internal/domain/machinefile.ts)
  reads each name once, rejects loops and allows at most 32 distinct
  names. It checks a depth of eight files when visiting a new name.
- A shared file can extend only Library names. From `@fleet/dev`,
  `base` means `@fleet/base`. It cannot name a local project path.
- A nearer definition overrides a base. Independent parents must
  agree on a key, or on each shared leaf for `managers`. For example,
  one can set `prefer` and another `deny`. Conflicting parents can
  fail with `machinefile.bad-extends` before a child override is read.

## How does inspection differ from execution?

| Question                       | Call                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------- |
| Which file supplies a value?   | `machinefile.explain` reads the chain.                                          |
| Can the file be planned?       | `machinefile.validate` checks the file and reports key refusals.                |
| Where does the machine differ? | `machinefile.diff` gives rows by key. `--files` describes writes at file level. |
| What work would run?           | `machinefile.plan` shows the steps and digest for an ordinary apply.            |
| What may run now?              | `machinefile.apply` checks the target, selection, digest and consent.           |
| What would a new machine get?  | `machinefile.preview` plans the file for a system with no machine.              |
| Is that what it gets?          | `machinefile.covered` holds a new machine's plan to its preview.                |

`spwn machinefile explain` reads file values and their origins without
calling the owners. It adds no machine values or defaults. A free-text
path such as `plugins.git` follows mapping keys or a list entry named
`git`, including a one-key mapping. `managers.prefer` can name the base
that supplied that leaf. A whole map sourced from multiple files says
`mixed`. Missing paths give `machinefile.no-key`.
The output can include private file contents. `diff --files` lists
declared paths or unknown writes, including recorded removals. A
managed settings block shows changed lines with `-` and `+`. The
preview omits surrounding text. Large or unsafe changes say why
their text is unknown. A path alone makes no claim about content.

Pass each file to `spwn machinefile validate` in a separate argument.
A legacy string of paths splits at whitespace. [Validation](internal/application/validating.ts)
reports read errors, unknown keys, rejected values and
`machinefile.key-refused` from planning. A machine that is stopped or whose
agent does not answer is reported as itself, never as a fault of the file. Reported failures give a
nonzero exit. Other planning failures can pass validation. Read the
actual plan before applying.

### What does a preview promise?

[A preview](internal/application/foreseeing.ts) reads the plan itself,
by the same owners in the same order, on a guest that does not exist.
It starts nothing and asks no network. The guest answers from one
[closed table](../plugin/internal/application/blank.ts). What only the
machine can say is listed under `unknown`: a version its manager picks,
a script fetched from its address, a key planned on the machine alone.
Each has a `kind`. `coverable` is false when one of them leaves a step
unread, and the plan of such a preview is never covered.

It plans [for the system the file asks for](internal/application/targets.ts):
the one its image says, or the one it builds. `--system` wins over both.
A file that names neither is planned for Linux, and the preview says it
assumed it.

`spwn machines create --from <file> --preview <digest> --press <word>` ties the
preview to the machine it makes, in this engine's memory. It makes nothing
when the file no longer reads as that preview, when that preview is not
`coverable`, or when the word is missing
or was given before. `spwn machinefile covered <digest> --press <word>` then reads the machine's plan. It is covered only when every
source has the bytes the preview read, every step is one it showed,
in its order, to the letter but for the version left to the manager,
and the plan says nothing the preview did not.
Otherwise each difference is named, and `changes` gives each one's kind
and the plugin, the source or the machine it is about. An apply, an update, a follow or an
unfollow ends the tie, whatever it did. So do an hour, a new machine
under the name and an engine that started again.

Two sentences of the plan are no difference: what an install replaces of
the new machine's image, and, while the steps are the ones shown, a
package source that is slow or silent.

A preview grants nothing. `spwn machinefile apply` still takes the digest of
the plan and the word it asks. A paired Mac can ask neither call. An
agent's or a night's apply keeps its rules. Coverage compares what the
machine's own commands answer. It cannot see a guest replaced by another
program under the same record.

[Listing](internal/application/rowed.ts) shows the followed path, source
label, schedule and matching status. A bare Library name can have the
project label. No steps are run. A refused plan can appear in the row,
and available [overview rows](../overview/README.md) can report differences
even with no steps. A missing overview can leave only the plan verdict.

### Which keys run?

An unknown key blocks the whole plan and prevents following.
`spwn extensions list` omits core keys such as `plugins` and `settings`.
[Planning](internal/application/planning.ts) checks declared values before
filtering by phase or picking rows. Dependencies among the keys present
run first. Cycles give `machinefile.waits-on-itself`.

Keep `--phase` the same on plan and apply. The phases are `image`, `boot` and
`apply`, which is the default. Omitting `--only` takes all work in that phase.
Select whole keys with work in the same comma-separated order on both commands.
Use each exact name once, without spaces. A row can include several
programs and admin steps. A key with no work cannot be picked.
Include any missing row named in the notices and plan again. Changing
the list, its order or the total number of rows with work changes the
selection input to the digest. Execution keeps the plan order.

If you want none of the keys, skip apply. A manual selection leaves the
file intact. Omitted keys keep their previous applied values only when
the machine's latest apply record names the same file.
An edit to an omitted key can leave the digest unchanged
when the selected steps, ordered picks, total row count and source pins
stay the same. That apply still runs only the selected keys.
Edit that file for a lasting exclusion. Unknown phases give
`machinefile.bad-phase`.

### What did I approve?

[Approve a change](../../../../docs/guides/approve-a-change.md) walks through
`--seen` and bare `--yes`. Without a digest, ordinary apply and updates with
steps refuse with `machinefile.unseen`. Its [subject](../../kernel/failure/failure.ts)
says each step in one line, and a script by how many lines it has:
`spwn machinefile plan --json` writes the added ones whole. It can stop
after 4,096 characters even in JSON. Never approve a truncated
preview. Removal requests have an additional size check below. A mismatched
digest gives `machinefile.plan-changed` before execution. The [machine
page](internal/infrastructure/page/plan.ts) offers Apply only for a plan
with steps. It passes the displayed digest for that machine and asks
for a yes. A machine following no file can show an empty page.
Other refusals can leave the plan unreadable.

The [digest](internal/application/shown.ts) uses the machine, file name,
operation, phase, ordered step descriptions, argument lists, write paths,
unknown-write reasons, admin and removal
marks, selection if present and [source pins](internal/application/chain.ts)
from the file chain. It does not separately cover notices,
raw file contents or a plugin's own source outside that chain. A step
can reflect those inputs. [Plugin planning](../plugin/README.md#what-does-a-direct-plugin-plan-cover)
downloads a script behind a web address before approval. The step shows
the address, never the text, and the digest covers the bytes.

`spwn sources update` can change a followed file's pin and invalidate a
preview even when the steps look identical. A [clone](../../../primitives/library/README.md)
whose HEAD has moved can block planning, applying and nightly work
until you reconcile the source.

### What can a key contribute?

A [key](../../extension/key.ts) describes work. Validate the wanted value
before asking for steps. With no `accepts` check a key adds no such
validation. Planning can inspect the machine. Leave changes for execution.
The image phase describes what to bake, boot describes first-start work
and apply describes changes on a running machine. The phase name alone
does not schedule a run.

The [planner](internal/application/planning.ts) orders present dependencies
before the keys that need them. A missing dependency key contributes no
work. Pair `items` with `remove` or omit both. A removal preview compares
the last applied record with the wanted items. The planner limits removals
to names recorded for that key and now missing. This does not establish
who owns every file an external tool could affect. An update operation
must respect the declared range and leave the file alone.

[Extension keys](../../engine/engine/internal/application/planned.ts) need
`run-on-machine` and return user steps. The engine rejects their own
`prepare` operations and admin steps in plans, updates or removals.

A core key can instead `prepare` work for the wanted document, absent if
the key was removed, plus any recorded items to take back. Preview and
authorize those steps, including removals. A [custom runner](internal/application/carry.ts)
must do only the shown work, in order, with removals last. Use the plan's
authorization for its named admin steps. Stop on failure and report the
steps already run, with their output and the error.

The core can pass all file documents and saved records to a prepared
key, so two keys can plan a union. It filters ordinary removals to
eligible names and rejects an entire prepared plan for an ineligible
removal. A [runner's admin allowance](internal/application/rights.ts)
matches each argument list for that key only as often as planned.
Its other work depends on the runner honoring the preview. The engine
does not enforce that correspondence for non-admin steps.

### What can removal take back?

**An applied record can include things you installed yourself.**
An ordinary key that ran successfully can record its entire wanted
document, including existing items. A prepared key can supply its own
record even with no steps. For example, `plugins` and `packs` keep
the plugins whose line left the file until a removal is approved. The [history](internal/application/history.ts)
uses only the machine's latest applied entry if the file name matches.
Applying another file can displace it. Normal [reset](../../engine/memory/README.md)
can erase the records without undoing any work.

To preview removals for one key, run the following command.

```sh
spwn machinefile apply --on dev --remove --only plugins --confirm dev
```

An ordinary `spwn machinefile plan` excludes removals. If the removal preview
would exceed 4,096 characters including its digest and heading, the engine
refuses with `machinefile.preview-too-large`, even with `--seen`. Reduce the
work and request a fresh preview. Read all additions and removals, then repeat
the same options with `--seen` and the removal digest to approve both.
An apply with `--remove` also asks the machine's name. One refusal says both,
as the [whole command](internal/application/taking.ts) to paste.
Use the exact target with `--confirm`. For an implicit local target use
the saved name of This Mac or the literal `This Mac`. Bare `--yes`
cannot authorize removals.

### Which plugin updates run?

A file with only `packs:` can install its packs on apply. For `spwn machinefile update`,
the [update planner](internal/application/moving.ts) visits declared keys.
Only [`plugins`](../plugin/composition.ts) supplies the plugin update operation.
Without that key, pack membership alone does not trigger those upgrades.
Even `plugins: []` can bring the operation into the plan. Review the steps.

`spwn machinefile update` uses its own preview and digest. It does not update
shared sources, edit the file or write the applied record. A plugin
can still change its own records. An update with no steps can return
without a digest from you. Do not rely on the unseen refusal or the
[execution result](contract/documents.ts) to list skipped updates.
Neither includes the update notices.

## What survives a failed step?

When admin steps are present, [execution](internal/application/carry.ts)
requests the planned commands together before the first step. Refusal
can give `machinefile.root-refused` without starting the plan. Ordinary
steps use the machine handle. The root provider depends on the target.

A reported step failure stops that key and blocks dependent work.
Independent keys can finish. `machinefile.step-failed` names the machine,
the step, its exit and the end of what the step answered: at most five
lines and 600 letters, with secrets withheld. It can report how many
steps ran and which waited. The engine tries to record completed
keys on apply. The record write itself can fail after changes have
landed. Read the new plan before retrying. It can repeat work.

**A lost admin guard or guest admin timeout can leave work running as
root.** A reported `system.root-unsupervised` or `system.too-long`
halts the plan with `machinefile.root-unsupervised`. All keys count
as stopped for recording, even ones that already ran. Returning rights
can also fail. After a successful run this gives `machinefile.root-kept`.
After a failure the original error can hide a release failure.

| Boundary                                                              | Proof                                         |
| --------------------------------------------------------------------- | --------------------------------------------- |
| Selection includes a whole key and its dependencies must be satisfied | [Picked plans](specs/machinefile/picked/)     |
| Changes to pinned inputs can invalidate approval                      | [Pins](specs/machinefile/pinned/)             |
| Removal has separate consent                                          | [Taking work back](specs/machinefile/remove/) |
| A failed dependency prevents later work                               | [Waiting keys](specs/machinefile/waits/)      |
| Authorization is settled before admin work starts                     | [Admin plans](specs/machinefile/root/)        |

## When is a file followed?

`spwn machinefile follow --on dev machines/dev.yaml` remembers a name
or path without applying the plan. Omitting the file on later requests
uses that path. Without one you can get `machinefile.follows-none`.
Apply and update refuse a different path with `machinefile.follows-another`.
Follow the new file first. `spwn machinefile unfollow --on dev --yes`
clears the association without uninstalling anything.

Add `--plan` to follow to see the machine, previous file, new file and
effective nightly hour without saving the association.

A chain's `update-at` sets a local hour or `never`
and conflicts with either explicit schedule flag. Without a declaration,
`--nightly 03:00` sets an hour and `--no-nightly` clears it on follow.
Passing neither keeps the saved hour. An hour in the file takes precedence
over that saved hour. Removing the declaration can reveal the old hour.
Use `HH:MM`. An invalid hour or both flags can give `machinefile.bad-nightly`.
The scheduled hour lookup falls back to the saved hour if reading the
chain or its declaration fails. A later plan can still fail.

### What can run without you?

**A project night updates installed items only.** New work waits for a
reviewed apply. The night asks the [plugin updater](../plugin/internal/application/moving.ts)
for completed installations. Ordinary extension update callbacks wait
for daytime. A bare name, an unpinned Library entry and a project that
extends a shared file all have this limit.

**A shared night applies the whole file.** Following the file is your
word for it, and `follow --plan` says so first. Each file in the chain
must come from a shared source you added, at a full revision the Library
verifies when you follow it and again during the night. The word covers
the [sources](internal/application/sharing.ts) the chain had then, each
at its address. A source that joins later, or a name that now leads to
another address, waits until you follow the file again. A source update
between nights can change the work, including keys skipped in a daytime
selection. A revision change during the job stops it. The
job never runs `spwn sources update` or requests removals.

An engine beat gives the job up to three hours. It withholds consent
even on `spwn engine beat <machine> --yes`. Admin work waits for daytime. An update
failure stops the night before apply. Right before each act the night
reads the association again. Following another file, changing the hour,
unfollowing or recreating the machine stops it there, and leaves you
nothing to do. A plan that has begun its steps finishes them.

### What did last night leave for me?

`spwn machinefile list --on dev` gives the reason and the command to run.

| What it says                       | What to do                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| Spwn added nothing new             | Follow the same file again. It keeps its hour and allows what the file reads |
| New work from your project waits   | Review and apply it by day. A project file always waits                      |
| The update failed, or Spwn stopped | Read why, then the plan                                                      |
| Spwn was interrupted twice         | Read the plan. Spwn does not try that night a third time                     |
| A step needs an administrator      | Apply it by day and give the rights                                          |
| Spwn went on applying everything   | Nothing. It is said once, after an upgrade                                   |

The [reasons](internal/application/reasons.ts) also appear in what needs
you, except admin steps and what asks nothing of you. Each failed or interrupted attempt adds a
`machinefile.nightly` line to the journal. A waiting notice adds one
line when it first appears. A later night replaces the reason.

A machine that followed a shared file under an earlier version keeps its
whole night. The first one gives your word for the sources the file has
then, sources added since the upgrade included. The list and the
journal say so once. A word that is lost, damaged or of another form
allows nothing until you follow the file again. After a rollback, the earlier engine
reads the same association and ignores the word. It then applies new
work at night under its own rule, project files included. Use
`--no-nightly` before a rollback to prevent it, or `update-at: never`
when the file sets the hour.

The [first observation](internal/application/night.ts) of a new hour records
the latest occurrence as passed. It runs nothing. Subsequent missed nights
count as one run at the next eligible beat, even if you reopen the app during
the day. An [interrupted run](internal/application/nightly.ts) can retry once
before the next scheduled occurrence. The list shows unfinished work
and calls for daytime review if a second attempt has started without
a recorded finish. It may still be running. A completed failure or
refusal ends that night.

Set `update-at: never` to turn the schedule off in the file. The
[nightly cases](specs/machinefile/nightly/) cover timing and refusals.
[Automatic disk deletion](../../engine/rules/README.md) has its own switches.
