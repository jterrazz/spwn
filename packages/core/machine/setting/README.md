# setting

The settings of a machine, each one a named value that is set, read and taken back.

## Owns

- [Setting calls](contract/settings.ts) that read, apply and take back a named value.
- [Levels](contract/levels.ts), the choice a machine inherits and the pending work
  a watched refresh can apply.
- [Managed blocks](internal/application/blocks.ts) and the evidence of what was written.

## Never

- Applies a pending inherited change while answering `settings.show` or `settings.levels`.
- Uses a level to authorize an admin step.
- Removes a block as unchanged when its contents have been edited by hand.

## Which operation should the face ask for?

| Intent                                        | Call                          |
| --------------------------------------------- | ----------------------------- |
| Inspect the value                             | `settings.show`               |
| Inspect competing choices and pending work    | `settings.levels`             |
| Apply a missed choice while the owner watches | `settings.refresh`            |
| Set a value directly                          | `settings.set`                |
| Give back the changes Spwn still owns         | `settings.unset` with consent |

[ADR-041](../../../../docs/decisions/041-a-watched-refresh-applies-a-pending-setting.md)
explains the split between reading and acting. The saved choices and last inherited
value per creation survive a [normal reset](../../engine/memory/README.md#what-does-reset-erase). A stopped machine may still be behind.
Check [level specs](specs/setting/levels/) for that transition.

One `settings.levels` read takes a snapshot of the declarations. It uses
the same plugin manifests to list settings and check their visibility.
It opens each machine's followed file at most once. The next read sees
edits. A named read shares the same queue as a full read.

Use `spwn settings set timezone utc --on dev` and
`spwn settings show timezone --on dev --json` for a local guest.
Like `hostname`, `timezone` only saves a choice, including on This Mac.
Reading it back verifies the saved value. The system clock stays unchanged.
A direct removal such as `spwn settings unset timezone --on dev --yes`
requires bare `--yes`. Releasing an override or
shared choice can also require the digest below.

## Which choice wins?

A setting in the followed Machinefile takes precedence. Otherwise
[resolution](internal/domain/level.ts) checks the machine's own choice,
the device and its machines (`--with-machines`), then all machines of this
engine (`--all`). A choice on the device alone stays there. Use one scope
at a time. `--all` cannot take an explicit machine. `--with-machines`
requires the device as target. Hidden settings cannot be shared this way.

The choices in `setting.levels` belong to the answering engine.
Read each engine separately. The [link protocol](../../engine/link/README.md)
cannot pass a caller's yes to authorize `spwn settings unset`. It requires a
watched run for every paired `spwn settings set`, even to the same value.
That can replace an inherited choice. The app does not ship a working
paired transport. A run with consent withheld cannot change shared
levels or refresh them.

### What does a shared change leave pending?

Run `spwn settings levels timezone` to inspect the choices. The whole list says,
as `unread`, which Library source could not be read. Changing a
shared level saves the choice before attempting individual machines.
Inspection can report `unknown` and `pending`. A stopped guest can stay
pending until you run `spwn settings refresh timezone --on dev` while
watching. A shared change does not retry unrelated pending work.

For a shared removal or a return to inheritance, read the
[question](internal/application/review.ts) shown with `--yes`. Check both
the known and possibly affected machines. Repeat only with the same scope,
`--seen <digest>` and bare `--yes`. A changed snapshot requires a new review.
A confirmed removal can skip machines that remain unreadable.
Each affected machine can fall back to the nearest remaining choice or
lose the setting.

### What does it answer for each machine?

A shared change answers for each machine: `set`, `unchanged`, `stopped` or
`failed`. A `stopped` machine is off and was not tried. It is `pending`, and
starting it applies nothing: start it, then run `spwn settings refresh`. A
`failed` machine could not be read or did not take the choice. Its `code` says why
when the failure is a declared one. Solve it, then run the same refresh.
The command [ends 1](../../../../apps/cli/README.md#what-does-a-command-for-several-machines-end-with)
when a machine is `stopped` or `failed`, and its error names both. The same choice
asked again applies nothing that is pending. It names each machine that still
waits for that choice, `stopped`, or `failed` with the code `setting.still-waits`,
and ends 1 until the refresh is done. A removal names in the same way each machine
that still waits for the shared choice it is left with.

Review the result of a watched refresh separately.
A fallback to the same value can change ownership without rerunning the
effect. Admin steps require an authorized Machinefile plan.

## Where does the procedure live?

A [Library declaration](internal/infrastructure/library/library.ts)
supplies data. If several plugins declare a setting, the first declaring
name in [sorted order](../../plugin/held.ts) wins. With no Library,
the [project adapter](internal/infrastructure/files/store.ts) can read
`store/plugins` instead. A declared list of values excludes others.

Only an [effect](../../plugin/plugin.ts) supplied by the program can run
steps or supply blocks. It takes precedence over a plain declaration.
For example, the [Dock effect](../../../../store/machines/plugins/dock/effect.ts)
can read structured values. A Machinefile list or map requires code
and arrives as JSON with sorted object keys. A store edit cannot add
an executable effect to an installed build.

An executable effect must opt in with `thisMac` to run on This Mac.
Plain values need no such opt-in. Dock and the
admin effects opt in. The shipped Git and authorized-key effects do
not. They can give `settings.not-here-yet` on This Mac. There is no
option here to manage another user's sign-in access.

### What does a plan show of a value?

A plan shows a value of at most 200 characters that reads as no secret and
holds no control character. Any other reads as its length, there and in the
words of each step. A setting that names parts of its value still names them:
a long Dock list shows its apps one by one. They are what the owner reads the
plan for, and names of apps are no secret. Words that read as a secret are
never shown, whatever the length.

### What can a failed change leave?

[Execution](internal/application/settings.ts) runs ordinary steps in
order through the machine handle. The shell first enters the user's
home. Exit 70 can mean it could not enter that directory.
Setting stores the value after applying the effect. Unsetting tries
to undo the effect before forgetting the value. A later step or store
write can fail after earlier changes. Check the actual state as well
as the stored value.

The file adapter requests mode `0644` for the JSON values, with a
1 MiB limit per file. Keep secrets out of settings. A project can use
`.spwn/settings/<machine>.json`. With an engine data folder and
[creation lookup](internal/infrastructure/files/kept.ts), the file
is `settings/<creation>.json` there. A rename keeps that identity.
Deletion tries to forget those values. Cleanup can fail.

### Which changes need admin rights?

Use a [Machinefile](../machinefile/README.md) for the firewall,
never-sleep and restart-after-power-cut effects. Direct set or unset
without plan rights can give `settings.admin-step`. The plan shows
the admin commands and requests authorization together. A scheduled
apply refuses admin work. A [settings plan](internal/application/key.ts)
can also show a restart. A required restart without daytime consent
can stop the key with `settings.not-applied`.

Root keeps the original values under `/var/db/spwn/settings/`.
Undo checks the state before restoring it, and can fail. For example,
the [firewall undo](../../../../store/machines/plugins/firewall/effect.ts) only
turns the firewall off when it was previously off and now reports
state 1. A later change to block all stays in place. Setting the same
value again by hand can be indistinguishable from Spwn's change.
See [admin specs](specs/setting/admin/).

### Can a plan detect a hand edit?

The settings key checks each managed block in its scoped home before
planning. A hand edit, a missing block, a damaged marker, a missing home
or a file it [cannot manage](internal/application/ways.ts) makes that
setting [fail alone](internal/application/alone.ts). The plan shows a
step that says it cannot and how to get out. The other settings and keys
run, and the apply ends with the failure. A setting that already holds
the value asked plans nothing and is only said.
A wrong value or an unknown name still refuses the whole file.

The way out said for a file keeps every line of it. It never moves the
file away, since `authorized_keys` may be what lets you sign in. A
command it names can be run again. A file that is not UTF-8 is said by
its line numbers, and a conversion is offered only when it would spoil
no line. A disk that fills during the apply fails its setting alone.

Taking a setting back leaves an edited or missing block as it is and
stops managing it. A line left there without its markers still works,
and the step says so. A file saved with CRLF line ends is not an edit.

An apply runs what its plan showed. If the saved value or the block
changed since, it gives `settings.not-applied` and touches neither.
Lines the owner edits outside the block are kept. A shared level change
refuses a machine the same way. Changes to one machine take turns.

Reading and writing share [one text rule](internal/application/blocks.ts).
The whole file must be UTF-8 of at most 1 MiB with no NUL. A value that
would break it, or that holds a marker line of its own, gives
`settings.bad-value` before anything is written.

`spwn machinefile diff --files` shows the changed managed lines up to
2,048 bytes per setting, including the description. Larger or unsafe
edits give an unknown reason. No field of the plan, its JSON or its
history then carries the text, and the command shows a mark in its
place: the same for the same text, until the engine starts again. The record of the file keeps only the names of managed settings.
Plugin JSON merges belong to the
[plugin installer](../plugin/README.md#where-can-plugin-files-land).

The program hands the [composition](composition.ts) the home of a guest,
read and written by [the guest's own commands](../../engine/engine/internal/application/written.ts)
as its user. A file there holds at most 64 KiB. Links, second names and
folders others can write are refused, by the plan already. The bytes pass
on the input of a command, never as its words. The door still takes
`.ssh/authorized_keys` alone and no file that may hold a secret. This Mac's home is not handed.

The [block specs](specs/setting/blocks/) exercise a supplied adapter.
All blocks are checked before placement.
Unpaired or repeated markers can give `settings.damaged-block` with
line numbers. A conflicting block without matching ownership, or a
hand edit, can prevent placement. A block removed while still recorded
can give `settings.deleted-block` until `spwn settings unset` forgets it.

The writer preserves surrounding text. A last line without a line end
gets one before the block, and keeps it once the block is taken back. It
uses the block's requested mode. A read-only file is written too, and
stays read-only. The next write removes the copy a cut
one left. A folder that is gone while its `.spwn-copy` stands was
cut out of a repair. It is never made anew, and the refusal says how to
put it back. Files are written one at a time. [Rollback](internal/application/blocks.ts)
can fail silently. Taking back leaves edited blocks alone and can
leave the file, even empty, and its directory behind.
