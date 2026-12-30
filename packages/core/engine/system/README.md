# system

The one door to the programs and the files of a computer.

## Owns

- [System contracts](contract/) for processes, files, terminals and native services.
- [Application operations](internal/application/) that constrain what the caller can ask of the host.
- The [local adapter](internal/infrastructure/local/) that reaches the
  [native door](../../../native/door/README.md).

## Never

- Chooses which feature may change a machine.
- Treats an admin claim on a step as permission to perform it.

## Which boundary should I test?

| Change                          | Read                                                | Exercise                      |
| ------------------------------- | --------------------------------------------------- | ----------------------------- |
| A path, owner or file operation | [Files](internal/application/files.ts)              | [File specs](specs/files/)    |
| An admin plan                   | [Root operations](internal/application/root/)       | [Root specs](specs/root/)     |
| A call into the native addon    | [Local door](internal/infrastructure/local/door.ts) | [System specs](specs/system/) |

Start with the model in the [test package](../../../test/double/README.md).
Use [the test guide](../../../../docs/guides/test.md) to choose a guest for real operations.

## Which limits apply?

- A [local command](contract/local.ts) gets its declared environment. Give an
  absolute program path or a name found on that environment's `PATH`. Send
  private input on stdin. The default [output budget](internal/application/runner.ts)
  is 1 MiB for stdout and stderr together. A nonzero exit is a result.
  Failure to start, cancellation and excess output can throw.
- Git on a Mac is [chosen by path](internal/application/chosen.ts): Apple's
  developer tools, or Homebrew's in a folder you own. Apple's `/usr/bin/git`
  with no tools behind it opens an install window, so it is never run. The choice
  stands while that git and the tools are as they were. A step of a setting that
  runs `git` [chooses the same way](contract/chosen.ts).
- A [clone you keep](internal/application/clone.ts) that did not change since
  the last read starts no program for a page that shows it: its HEAD, its tree
  and its files are asked of git once. A plan and an act ask git for its HEAD
  again each time.
- The [file interface](contract/files.ts) works under an opened root. A read
  takes a clean relative path and a byte limit. It rejects links along the
  path, files with multiple names and files over the limit. A write checks
  the observed bytes, needs an existing parent and preserves the nine
  ordinary permission bits of an existing file.
  Tightening permissions only reduces them, to at most `0600` for a file
  and `0700` for a directory.
- [Archive defaults](internal/domain/archive.ts) allow 64 MiB total and
  10,000 entries. The caller can set different bounds. A folder move refuses
  an existing destination. Check both locations after an interruption.
- The host and a [guest](internal/application/root/guest.ts) have different
  admin paths. A request still needs an authorized plan. See the
  [pending isolation checks](../../../../specs/acceptance/README.md#does-authorization-stay-with-one-plan).

## What can a process inherit?

[Resolution](internal/application/resolved.ts) searches only absolute
directories from the supplied `PATH` entries. It can follow program links.
The child gets the last value of a repeated environment name. A malformed
entry can stop launch. There is no implicit shell. Keep secrets in the
protected stdin field so they stay out of printed commands. Arguments,
environment, interactive exchanges and output are unsuitable for secrets.

The [runner](internal/application/runner.ts) normally starts a separate
session with pipes and no controlling terminal. Cancellation or excess
output requests termination, then a kill after two seconds (five in the
shared session used by the admin child). The runner tries to end its own
child's group even on normal exit. In a shared group it targets the child
alone. A process outside the group can survive. After the leader exits,
streams held open by children can be cut off after a second.

An [attended command](internal/application/attended.ts) uses the caller's
group and three streams. It captures no output. Cancellation before launch
can refuse it. After launch it waits for exit or a signal from outside,
including a terminal interrupt. It returns the exit code and treats a
signal as failure.

- [Account lookup](internal/application/account.ts) takes the real user's
  clean absolute home or returns none, regardless of `HOME`.
- [A line typed](internal/application/typing.ts) drops what was typed before
  it, through the door, until nothing more comes, for three seconds at most. It
  counts only once Enter ends it. Nothing more has come after 130 ms of silence,
  twice: pieces pasted further apart than that are taken for typing. It looks at
  the terminal its input is, which may not be the one that controls the process.
  A terminal it cannot open, one the system gives no name, and an input that has
  ended are refused.
- [Session lookup](internal/application/sessions.ts) needs a session ID
  and a terminal on stdin or stderr. It can return none. A leader that
  cannot be signalled for lack of permission can still count as running.
- [Installed program inspection](internal/application/installs.ts)
  resolves links from a clean absolute path. It reads up to four bytes
  and reports owner, permissions, device and inode for the file and
  parent without running the program.
- [Signature inspection](internal/application/signatures.ts) invokes only
  `/usr/bin/codesign` with an empty environment and a clean absolute path.
  Strict verification precedes display. A failed verification or anything
  other than one valid ten-character team identifier can cause
  `system.unsigned`. Output is bounded at 64 KiB.

## What protects a file change?

The [local adapter](internal/infrastructure/local/local.ts) resolves
the root once, including a link at the root. Replacing that path later
does not redirect the descriptor. Ordinary reads below it open each step
without following links or waiting on pipes. Avoid empty components,
`.`, `..` and NUL. Listing accepts `.` for the root and returns sorted
names. Use the exact spelling even on a case-insensitive volume.

- A [write or removal](internal/application/named.ts) locks the parent
  descriptor without creating a lock file. The file and parent must be
  owned by the user. The parent check rejects world write access. It does
  not rule out group write access. The file must have one name. The
  operation checks the observed content or absence, then checks the file
  identity or absence again. A write stages a whole replacement and
  renames it. No special mode bits carry over.
- [Tightening](internal/application/tighten.ts) checks ownership, exact
  name and file link count. It compares device and inode again after
  opening and lowers permissions through that descriptor. A detected
  substitution fails. A [file hold](internal/application/identity.ts)
  keeps an owned file and parent open, checks both against the live
  entries and checks the absolute data root. A released hold cannot match.
- [Exchange](internal/application/files.ts) swaps two owned files or
  directories in one parent by one rename. Neither can be a link.
  Exchanging the same pair again can reverse the swap. Link removal is
  separate and requires the expected target text. Other entries stay.

### What can an interruption leave?

[Unpacking](internal/application/unpack.ts) checks the ZIP, tar or gzipped
tar before creating entries. It stages the result beside the destination.
One rename publishes the directory without replacing anything. A failed
cleanup can leave staging data. Archive permissions exclude special bits.

A [move](internal/application/move.ts) surveys the source before copying.
It rejects links, multiply named files, special files and directories on
another device in that tree. It reads back staged copies and checks their
digests. The source stays in place until the rename succeeds. Afterward
a changed or unreadable source file can remain and be reported by name.

Erase and [discard](internal/application/discard.ts) take a directory,
never a single file. They check ownership and filesystem boundaries
before renaming it aside and emptying it by descriptor. Links inside are
removed without following them. A failure at that point can leave an
incomplete directory under the temporary name.

### What falls outside these checks?

The [architecture rule](../../../../specs/architecture/__setup__/rules/doors.ts)
lists the [storage size reader](../../../extensions/machines/storage/internal/infrastructure/local/folder.ts)
as a direct file read. Project reads such as Machinefiles use the
[opened project](../engine/README.md#where-do-values-come-from).
The file adapter keeps no ledger of a process's writes to enforce a
step's declarations. [Effect tests](../../plugin/specs/effecttest/)
compare changes on a model. Review the real program separately.

## Who can run an administrator step?

The [plan checks](../engine/internal/application/planned.ts) reject an
ordinary step claiming root or directly invoking a known elevation tool.
[Admin commands](internal/application/root/steps.ts) cannot start with a
dash or contain a NUL in the program name. Paths must be absolute.
Authorization covers only the listed programs and arguments.

- On the [host](internal/application/root/host.ts), an unattended plan
  with consent withheld or a missing prompt program fails before a child
  starts. Only one plan can hold this authorization at a time.
  The [child](internal/application/root/child.ts) checks the supervisor
  and asks `sudo -A -v` once with a question listing the admin commands.
  The [Mac dialog](internal/application/root/asked.ts) hides the answer
  and passes it back once. Refusal, no dialog or 300 seconds without
  approval means no answer. Spwn stores no password and installs no
  permanent sudo rule.
- The child rechecks the supervisor before each `sudo -n` step. It tries
  `sudo -k` on exit, including handled signals. A killed child or failed
  cleanup can leave work running or a ticket behind. The engine does not
  clear that ticket, since `sudo -k` reaches only the tickets of its own
  terminal or parent process. `sudo -K` in a terminal clears every ticket
  of your account. Otherwise it stays valid until sudo's timeout, five
  minutes by default. sudo ties it to the child that ended, so no other
  process can use it. If you set `timestamp_type=global` in sudoers, every
  process of your account can use it until then.
  See [the supervisor's limits](../../../native/door/README.md#where-does-the-guarantee-end).
- A [guest](internal/application/root/guest.ts) must have host evidence
  that Spwn made it. Its noninteractive `sudo -n` receives neither a
  working directory nor an environment from the step. The 30-minute
  bound can cancel the request. There is no guest supervisor here and
  descendants can survive.
  The [survivor check](specs/root/guest/surviving.test.ts) finds such a
  descendant alive after the bound.
- On a Mac, [non-admin plugin scripts with unknown writes](../../machine/plugin/internal/application/running.ts)
  need confinement. The `sandbox-exec` profile denies execution by specific
  names, including elevation tools, `launchctl` and `open`. It also
  restricts authorization requests, Apple events and Launch Services.
  These limits do not make an untrusted script safe.

Read [the authorization decision](../../../../docs/decisions/011-root-on-a-host-is-one-sudo-authorization-per-plan-given-back-at-its-end.md)
before changing these boundaries.
