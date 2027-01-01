# machine

A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.

## Owns

- The [fleet](internal/application/fleet.ts), its local Mac, guests and the
  machine reports the [link protocol](../../engine/link/README.md) can carry.
- [Life cycle operations](contract/machines.ts), names and the records needed
  to identify each creation.
- [Keep and the closed Rebuild call](contract/rebuild.ts).

## Never

- Lists an arbitrary Tart guest as a machine without a record.
- Sends a rebuild to another Mac or starts a replacement guest.

## What changes at creation?

`spwn machines create` makes a stopped machine, kept unless `--ephemeral`
is set. It has no purpose or `--no-start` option. Use `--image` or
`--from`. An [image name](../hypervisor/contract/hypervisor.ts)
can include a dot. An invalid name gives `machine.no-image` before
the host asks Tart to clone.

[Creation from a file](internal/application/instance.ts) reads `image`
and `size` once as [defaults](internal/domain/defaults.ts). Applying a
file to an existing machine does not resize it or switch its image.
Use a Library image name. Only the last component names the image.
`size` accepts a positive whole number for `cpus` and sizes such as
`8G` for `memory` and `256G` for `disk`. The disk must be a whole number
of GiB. A default no machine could have, such as zero CPUs, makes nothing
unless a flag replaces it.

Preview creation or start with `--plan`. A preview resolves the file,
guest id, network and share paths against the current inventory.
It makes no claim, downloads nothing and follows no file. An installed
Tart is required to read its guests. The actual operation checks again
because the inventory may have changed.

### Which login does a new machine get?

On a Mac the engine requires a usable device key before it claims a guest
made from an image Spwn fetched or built, because the only login left on
it is that key's. Without one the answer is `machine.no-key` and nothing is
made. A completed Linux build closes the base password, asks the guest's
disk to keep that and reads it back in a machine started from the image.
Supported macOS images use the first-boot checks below.

**An image you made with Tart works as before.** Spwn does not know how
its login was set, so the machine is made without asking for a key and
stays behind the Mac. The answer says so in one sentence: Spwn will never
remove or change a password it did not set. The Linux simulator has no
native Tart guests or Mac device identity.

A failed file read can stop creation. After creation Spwn asks the new
machine to follow the file. If that last step fails, the machine can already exist.
Check `spwn machines list` before retrying. Following
[runs nothing by itself](../machinefile/README.md#does-a-followed-file-run-by-itself).

## Which machine does a name select?

On macOS the [fleet](internal/infrastructure/here/listed.ts) lists This Mac first.
The [name check](internal/domain/name.ts) reserves its name. It normalizes
spaces and Unicode and allows 1 to 64 code points. It rejects control and
format characters and line or paragraph separators. Names can include
capitals and spaces, but a name cannot match another name or id after
case folding. A rename keeps the id. Every command takes the name or the
id. SSH files take the id alone. An id is 1 to 63 lowercase letters, digits or dashes and
cannot start with a dash.

Names use NFC with surrounding spaces removed and runs of spaces
collapsed. Lookup compares lowercase names first, then ids. A new id
avoids existing ids, guest names and folded names. Names that would
produce `this-mac` or `thismac` are reserved. On a Mac, `spwn machines show`
and `spwn machines logs` recognize the literal `This Mac`. The exact saved
title works only if no guest matches. The host has no guest console.

A rename with `spwn machines edit --name` changes only the display name.
The guest, record, SSH entry, pin and [vault grants](../../engine/vault/README.md)
keep the same id. A name-only edit can work while running. Addresses
of the form `<mac>/<machine>` do not work for a local login.

## What state does the fleet report?

The engine keeps `machine.machines` in [local memory](internal/infrastructure/own/record.ts)
outside guest disks. A normal reset preserves it. A [create](internal/infrastructure/own/create.ts)
records its claim before cloning. A failed operation can leave a claim
with no guest, shown as `not-made`. Ordinary commands exclude build
guests. A guest with no matching record stays outside this fleet. A
record under a reused id alone cannot establish disk identity.

- `spwn machines watch --json` returns the fleet, then emits changes.
  An act from any client wakes the watch as it finishes. Between full
  reads the engine checks [Tart's guest files](../hypervisor/README.md#where-does-tart-keep-guest-data)
  every two seconds, one look for every watch, and none once the last
  watch ends. It starts no program. A changed file or lock triggers a new
  list. A watch that opens looks once as well, so a guest you stopped while
  nobody watched is not said to run. Only the full list tells how much space
  each disk takes, and what changed in a guest whose files cannot be read. After a one-second recheck, a stable fleet gets a full
  read every 30 seconds. Without stamps, waits double up to the same
  limit. A change resets the wait. Slow reads add time. Brief transitions between
  checks can be missed.
- `spwn machines show dev --json` can omit CPU and memory if sizing fails.
  Its [pages](contract/documents.ts) carry id, title, icon, order,
  pattern, call and optional code. The engine supplies the list.
- `list`, `watch` and `show` give `maker` for a machine another machine
  made: the `creation` and `id` of its maker, which never change, and the
  `name` that one had then. `gone` is true once no machine of that
  creation is there, so a machine that has its id now is another. Your
  own machines have no `maker`.
- The [machine page](internal/application/place.ts) can offer Start
  when stopped, terminal and Stop when running, and Delete even when
  running. The engine still checks each request. A visible terminal
  action needs support in the face.
- `spwn machines logs dev --lines 50` reads once. There is no `--follow`.
  The default is 200 lines from **each** of the serial console and
  Tart's ending output. Use 0 for all available lines, up to 10,000
  for a positive limit. [Screening](../../kernel/secret/README.md)
  replaces recognized patterns. Other private text can remain.

## When can a guest start or stop?

[State rules](internal/domain/machine.ts) refuse to start a running guest
or start a third macOS guest while two are running. Commands need a
running guest. Stop before resizing or deleting. Give a positive CPU
count and write sizes with one to six digits starting above zero and
`M`, `G` or `T`. Disk sizes must resolve to whole GiB. A disk can only
grow. A macOS guest needs at least `256G`. A low-space check can block
creation. Resizing can succeed before a rename fails.

### Is there room for one more machine?

[The rule](internal/domain/holders.ts) adds the memory of the machines that run
or start and the memory of this one. A start you ask for goes on when the total
fits in the memory of the Mac. On a Mac with 16 GB, a machine of 8 GB starts
beside another one of 8 GB. A machine alone always starts, and a size that
cannot be read refuses nothing.

Without room, `spwn machines start` changes nothing and names the machines that
hold the memory. You have two ways on:

- `--wait` starts the machine once there is room, in the order the starts were
  asked. It keeps 4 GB for the Mac. Closing the command leaves the line. The same
  line serves the third macOS guest.
- `--anyway` starts it now, though the Mac may slow down. It never starts a third
  macOS guest.

A [kept machine](#what-keeps-a-machine-running) that stopped by itself holds its
room against a start that waits, so it can come back. It holds none once it does
not stay up, while it could not start beside the machines that run, or against a
start without `--wait`. `spwn machines restart` checks a stopped machine only,
because one that runs keeps its room until it is back.

Spwn counts its own machines and no virtual machine of another app or account.
It never stops a machine to make room.

### How does a machine stop?

**Save your work.** `spwn machines stop` and `spwn machines restart` ask for
bare `--yes`. [Shutdown](internal/infrastructure/own/ending.ts) first
tries the guest's own poweroff as root. If accepted, or if a Linux
check suggests shutdown is underway, the engine waits up to about
two minutes by default. A dropped or refused request, a failed state
read or an expired wait can lead to a hard stop. A restart can leave
the guest stopped if the next start fails. During a start you can see
boot and verification steps. During a stop or restart you can follow
the shutdown request, the wait if the guest accepts it and any hard stop.
Cancelling during the wait does not authorize a hard stop. Check
whether shutdown already began.

### What keeps a machine running?

Only an extension with the grant `keep-running` asks for it, such as
[servers](../../../extensions/machines/servers/README.md), and only once a person said
yes to it for that machine. A switch or a line of its file alone starts nothing. The record keeps the last word of the owner: Start and Restart write
`running`, Stop and a quit that stops the machines write `stopped` before
anything stops. A machine with no word yet is started by nobody but its owner.

Once a minute, and as it opens, [the engine](internal/application/upholding.ts)
starts each kept machine whose word is `running` and that is stopped. It makes one start at
a time, under the same turn as an owner's act, and applies nothing else.
[The rule](internal/domain/upheld.ts) waits, and spends no try, while the Mac
is on its battery at 20% or less, or while [there is no room](#is-there-room-for-one-more-machine)
for the machine and 4 GB for the Mac. A kept machine starts whatever its size when
no other one runs. The engine looks again every minute, and a machine it cannot
start now does not hold back the others. Each start is a line of the
journal with `upkeep` as its author. `spwn needs list` names a kept machine
that waits or does not stay up.

A Mac at its login window answers no command until someone logs in. Spwn
asks it again 15 seconds after the first silence, then [once a minute](internal/domain/silence.ts)
for as long as it stays silent, one probe at a time. A login is therefore
found within a minute with nothing to do. **No probe can lock an account.**
A probe asks the guest's agent to run one word through Tart. It opens no
session and offers no password, so it uses none of the ten attempts
[macOS allows at its login window](https://support.apple.com/guide/security/passcodes-and-passwords-sec20230a10d/web)
after a start. The [guest dial](../../engine/link/README.md#how-does-a-guest-login-differ)
offers a key alone. An explicit action always runs and does not move the
next probe. An answer, a start, a stop or a deletion clears the silence,
and a probe asked during a start says nothing of the machine that follows.
Other guests keep their shorter retries.

### What changes with the network?

New machines default to `nat`. Only images requiring lockdown can
request `bridged`. A locked guest whose old record omits the network
uses **bridged**. Check before starting it. See [the two boots](../hypervisor/README.md#what-does-a-bridged-boot-require)
for shares, Wi-Fi limits and interrupted starts. A start answered
`machine.interrupted` is freed by `spwn machines stop <machine> --yes`.

Whether a machine is locked down is kept on its own record when it is
made, so replacing or deleting its image later changes nothing for it. An
older machine gets it at its next locked start.

[Lockdown](internal/infrastructure/own/lockdown.ts) runs through Tart
as root in a recorded guest. The first run pins the guest's host key
from that channel. The login uses [this Mac's device key](../../engine/device/README.md).
The machine code has no separate login key. A Mac without Secure Enclave
support cannot create the device key. Lockdown installs it for `admin`
and proves a login under the pin **before** changing the base password.
If no device key is available it can pin the host key but fails before
changing the password. A guest that does not answer yet is asked again for
up to two minutes, then by this Mac's key. When neither answers, the start
ends as `machine.unready`: start it again. That says nothing of its lockdown,
and its disk is as it was. A changed pin, failed login or missing marker
blocks bridging.

**A locked guest is one that refused the public password itself.** At each
start the [guest tries it](internal/infrastructure/own/closing.ts), and only
macOS's own refusal leaves the marker. A guest that still takes it, one an
earlier Spwn marked included, gets a random password in place. Its disk
stays. If the public password still opens it, or nothing says that it does
not, the start fails as `machine.unlocked` and says so. Deleting the password
is not enough: macOS also keeps it in the Secure Enclave. An account macOS
holds locked for some minutes, after wrong passwords, is never read as closed:
the start fails and says to start it again later. Password sign-in is also
turned off in the guest's `sshd`, for every user and again at each start.
Screen Sharing asks for the account's password, so the public one is refused
there too.

The start that changes the password says so. The new one is kept in the
guest, in `/var/db/spwn/secret`, and in `/etc/kcpassword` when macOS signs
`admin` in by itself. Both files belong to root, but `admin` runs `sudo` with
no password in the images Spwn fetches, and macOS's mask of the second one is
public: **any program that runs as `admin` in the guest can read it.**

**A full disk never takes a machine away.** When the disk of a macOS machine
is full or read-only, its lockdown cannot be written. The machine then runs
behind this Mac alone, without its shared folders and off the network, and the
start says so: free some room in it, stop it and start it. Nothing of a new
password is begun on a disk that has no room for all of it.

### Does the public password still open a machine running Linux?

At each start the [guest tries it](internal/infrastructure/own/linux.ts) as
root. When it is refused, nothing is written or said: a password you chose is
never touched. A machine made from an image of Spwn that it still opens, as
those of 0.1.0 were, is closed by that start, which says so once. Its disk
stays, and a start cut at any point is taken up again by the next one.

| What the start finds              | What it does                                                           |
| --------------------------------- | ---------------------------------------------------------------------- |
| This Mac's key cannot sign in yet | Leaves the password, runs the machine, says so at each start           |
| An image Spwn does not know       | Never touches it, says at each start that the public password opens it |
| Its disk is full or read-only     | Leaves the password, runs the machine, says why at each start          |
| The closing itself fails          | The same, with the words of the machine's own program                  |
| It answers nothing any more       | Stops the machine as `machine.unlocked`: start it again                |

To set your own password, run `sudo passwd admin` in a session of the
machine. **A machine that already runs is closed at its next start only:**
after an update of Spwn, stop and start the machines made before it.

### How do you set your own password on macOS?

In a session of the guest, by `spwn machines ssh <machine>`:

```sh
sudo /var/db/spwn/password
```

It asks for it twice and changes the account, the automatic session and the
login keychain together. Spwn then keeps none and never changes yours.

**If the machine is cut during it,** either yours took, and it stays in
`/var/db/spwn/secret` for root, or nothing changed, and Spwn's own remains in
`/etc/kcpassword` alone. A guest that does not sign `admin` in by itself has no
such file: nobody then knows its password. This Mac's key and `sudo` still
open it.

**A password changed any other way,** by System Settings or `passwd`, may leave
the automatic session with the former one. The guest's agent lives in that
session. The next start then ends the lockdown by this Mac's key, after two
minutes, and keeps the machine running. It names the password only when the
guest itself read that the session's is refused; a boot that is merely slow is
told as an agent that did not answer. Only its `ssh` answers until
you run the command above, which asks for the password it has now, and start
it again.

### What if a start is cut?

A closing cut at any point is taken up again by the next start, with nothing
lost. If its agent has not answered in two minutes, the start [ends the closing](internal/infrastructure/own/mending.ts)
by this Mac's key and restarts the guest from inside, once. Never delete a
machine for this: start it again.

A locked guest staying behind the Mac has its key checked again after
boot. On both networks the [initial connection](internal/infrastructure/own/window.ts)
can retry selected address or SSH failures within a 90-second window,
looking up the address again on each attempt.

Other guests [start behind the Mac](internal/infrastructure/own/boot.ts).
The host reads the key through Tart, retrying an unavailable print
for up to two minutes by default. The wait doubles from 250 milliseconds
to five seconds. Later boots must match the pin. The host tries to
install this Mac's device key for `admin` on each start. A missing
required key, a failed pin or an installation error can trigger a stop.

**Installing the key replaces `admin`'s `.ssh/authorized_keys`** with this
Mac's key alone. This applies to both kinds of startup.
**Check whether the guest is running after any failed start.** Even a
stop requested during recovery can fail.

## When is the guest program replaced?

When a matching [arm64 program](internal/application/shipped.ts) ships
for Linux or macOS, startup tries to [keep it current](internal/application/program.ts).
That requires a running machine with a record, a pinned host key and
a working connection. A source build with no [embedded programs](../../../../apps/engine/guests.ts)
skips the update. `make guest-programs` prepares the programs and sums
for embedding: each is built on its own system, and Linux hands its own to the Mac. This update is separate from `spwn machines keep`.

1. Ask the channel's program under `~/.local/bin` for its version.
   When the first word matches, ignoring a leading `v`, check the installed
   SHA-256 against the sum embedded with this build. Only an exact match
   skips the write. An unreadable sum stops the update.
   A program that does not answer but has that very sum is made runnable
   and asked once more. Still silent, the update fails and writes nothing.
2. Check the packed program's bytes against the build sum. Write a
   `.new` sibling and check its SHA-256 in the guest before renaming.
   A failure can leave staging data.
3. If the previous program answered successfully, keep a `.prev` link
   before replacement. Check the new version. A failed check attempts
   to restore `.prev` if present or remove the replacement. Recovery
   itself can fail. The version check gets 20 seconds by default and
   other steps get 60 seconds each.

See [ADR-017](../../../../docs/decisions/017-a-guests-own-program-is-written-beside-its-place-held-to-its-sum-there-and-kept-with-one-copy-before.md).
A failed update triggers a stop attempt, except for want of room.

**A full disk leaves the machine on.** Its owner needs it running to free
room. The partial copy is taken away, the program there before stays as it
was, and the answer says that the disk is full. This Mac shows the same
notice. Free some room, then restart the machine: that start updates the
program and says nothing. Meanwhile SSH, `exec`, `cp`, stop and what the
pages read go on working, because none of them runs the guest's program. A
disk that is read only, or a quota that is spent, still fails the start.

## What does SSH trust?

`spwn machines ssh` and `spwn machines exec` take a local id. Use a running
machine with a pinned host key. [Login](internal/domain/login.ts)
uses `/usr/bin/ssh` with Spwn's configuration and `--` before the id.
Exec needs a command. It rejects NUL and quotes each word separately
in one shell line. With or without a terminal, the program is found in
the [folders Spwn installs into](internal/infrastructure/here/local.ts), then
on the person's own PATH, then in the system's folders. A missing one ends
127 with one sentence. Write no secret in that command: any program of this
Mac and of the guest can read its words while it runs. Give it on the
command's input instead. The engine's [internal pipe](../../../../apps/engine/piped.ts)
carries traffic to port 22. SSH verifies the host. See the [device
key and agent](../../engine/link/README.md#how-does-a-guest-login-differ).

On the first pin, Spwn tries to put a channel-specific Include block
in `~/.ssh/config`. The [writer](internal/application/ssh.ts) uses
`ssh` in the state directory, mode `0700`, with files at `0600`.
It rejects links, tightens permissions on refresh and rewrites only
changed bytes. The included file skips names covered by the owner's
configuration. Spwn's own file still lists pinned guests. First-pin
edits and the SSH refresh after `spwn machines delete` can fail silently.
Check the files if an entry is missing or stale.

### Where does a machine get its host key?

**Each new machine makes its own, inside itself, in its first start.** A
machine is a copy of an image, so it is born with the key of that image. Spwn
has the guest [make all of them again](internal/infrastructure/own/hostkeys.ts),
then reads the new one through Tart and pins it. No login is tried before.

| If the first start       | Then                                               |
| ------------------------ | -------------------------------------------------- |
| Fails or is cut          | Nothing is pinned, and the next start makes a key  |
| Cannot make the key      | Spwn stops the machine and says so: start it again |
| Ends with the key pinned | No later start changes it                          |

Spwn does this on a Mac, the only host that runs machines of its own. On any
other host, a start makes no key. A host certificate you put in an image of
yours stays in the machine, but it was signed for the key of the image: sign
the new key.

A machine made by an earlier Spwn keeps the key it has, so an update never
changes what your `ssh` knows of it. To give it a key of its own, save your
work and make the machine again.

## How does a machine ask Spwn?

Type `spwn machines list` in a machine: it prints every machine, as on the Mac.
With `machines:use` it also [enters the others](#how-does-a-machine-enter-another), and with
`machines:manage` it [makes its own](#how-does-a-machine-make-another). The rest is refused.

Each machine made whole that runs has a [door](internal/application/doors.ts), three
private sockets in the home of `admin` that lead to the engine over an SSH
connection of its own. No port opens, and no key or name is kept in the machine.
An opening goes in this order:

1. The disk is the one its record keeps, and the host key is the pinned one.
2. The guest program is the one of this build. It is replaced with no restart.
3. The folder is made `0700`, the process of the door before is ended, and the
   sockets it left are removed.
4. The sockets open, then their owner and modes are read back.

What fails keeps the door shut, and `spwn machines show` says it on the line `door`:

| It says                                     | Do this                                                 |
| ------------------------------------------- | ------------------------------------------------------- |
| `this build of Spwn has no program for it`  | Use an installed build. One made from source ships none |
| `its disk is full…`                         | Free some room in it, then restart it                   |
| `no key of its SSH server is pinned`        | Restart it, so Spwn reads its key again                 |
| `the SSH server of the machine forbids it…` | Allow the setting it names, then wait                   |
| `its disk is not proved to be the one…`     | Do not trust it. Somebody replaced its disk             |
| `Spwn cannot prove it made it`              | No identity of its disk was kept. Make a new machine    |
| `its connection ended, and Spwn opens it…`  | Wait: Spwn tries again, later each time                 |

Another disk, no pinned key, no program and no room shut the door until the machine or Spwn
starts again. What the record of the machine says alone, no identity, no program or no key, is
said from the first answer; `Spwn is opening it` is said only past those. Anything else is [tried again](internal/domain/door.ts), five minutes apart at most.

The [caller](../../kernel/call/caller.ts) is the creation the engine read before it opened
the socket. Deleting the machine ends its connection, its calls and its watches at once, and
a machine made again under its name begins with its own. Only `admin` can connect: the
account `agent` cannot enter the folder.

**A Mac that does not answer is said so.** sshd leaves its socket behind after a cut, and
a program that dials it reaches nobody. The command in the machine stops after twenty silent
seconds and says to open Spwn on the Mac, or to read there why the door is shut.

**A socket removed inside the machine is not noticed.** The connection still stands, so the Mac
keeps saying that the door is open. Restart the machine to get its socket back.

**A door that fails fast waits longer each time.** Only the time it stood open counts: after a
minute of it, the next wait starts again from one second.

### How does a machine enter another?

Give it `machines:use`, then type there what you type on the Mac:

```sh
spwn machines exec lab -- make test
spwn machines ssh lab
spwn machines cp report.txt lab:/tmp/
spwn machines cp lab:/tmp/result.txt .
```

A path with no machine is of the machine you type in, never of the Mac. Exit codes, a terminal
and its size, standard input and binary data pass as they do on the Mac.

| Socket        | It carries                                                                      |
| ------------- | ------------------------------------------------------------------------------- |
| `engine.sock` | Each call and its answer, copies included                                       |
| `pipe.sock`   | One [session](../../../../apps/engine/session.ts) to the port 22 of one machine |
| `agent.sock`  | The signature of the login of that session, and of nothing else                 |

The `ssh` of the machine is given [options alone](internal/domain/ssh.ts): no file, no address, no key
but the public one of the host it must meet. The gate of the engine judges before the session
is dialled, and again at each signature.

**Take the scope away and what runs is cut**, as when either machine is deleted or made again, or the
other is given a secret. `ssh` then ends with exit code 255. A command with no terminal keeps running there. What the command left in the other machine stays there. The Journal has one line for
each session and each copy, cut ones included, with the machine that asked. A command and a shell are both
a session there.

### How does a machine make another?

Give it `machines:manage`, then type there what you type on the Mac:

```sh
spwn machines create tmp-build --from @fleet/build
spwn machines start tmp-build
spwn machines exec tmp-build -- make test
spwn machines stop tmp-build --yes
spwn machines delete tmp-build --plan --json
spwn machines delete tmp-build --seen <seen> --yes
```

The plan of the delete gives `seen`, the mark of that very machine. A machine made again under the
same name has another mark, and is left alone. Only a machine confirms so. On the Mac you type the name.

| A machine asks                                         | Spwn                                                 |
| ------------------------------------------------------ | ---------------------------------------------------- |
| To start, stop, restart or delete one it made          | Does it                                              |
| The same of any other, of itself or of a protected one | Refuses it, and says to ask the owner                |
| For a file that gives scopes, plugins or sign-ins      | Makes the machine, and lists what is left in `waits` |
| For a path, a mount or a bridged network               | Refuses it                                           |
| For more processors or memory than this Mac has        | Refuses it, and says what this Mac has               |

**What it made outlives it.** Delete the maker and its machines stay, for you to delete.
`spwn machines list` says who made each one, in `maker` with `--json`. Neither
`spwn machines cleanup` with no name nor the nightly rule removes them.

Two machines made from one image may share a [host key](contract/alike.ts). `exec` and `ssh` are refused to a machine
whose key is also another's. `cp` still works.

## Which files can the guest change?

`--mount code/app,notes` names **writable** folders relative to your
home. Use clean segments of ASCII letters, digits, dots, underscores or
dashes. No `.` or `..` segments. Final names must be distinct ignoring
case and also serve as [share tags](../hypervisor/README.md#where-does-tart-keep-guest-data).
A name accepted at creation can fail the stricter tag check at boot.

[Mount checks](internal/infrastructure/own/shares.ts) run at creation
and again at start. The whole home, links, `.ssh`, `.gnupg`, `Library`,
`.config` and `.local` are off limits, including protected subtrees and
ancestors. If the account home lies below the configured home, Spwn
also checks it and its protected folders.

Tart opens folders by path. Spwn compares device and inode before and
after starting. A change or failed recheck causes `machine.bad-mount`
and a hard stop attempt, which can fail. A swap and reversal between
reads may escape detection. Trust anyone able to write the parent,
including a guest sharing it. See [mount cases](specs/machine/mount/).

### What can a copy replace?

`spwn machines cp report.pdf dev:~/` copies to a running guest. At
least one end must be a guest. [Parsing](internal/domain/copy.ts)
treats a colon before any slash as `<machine>:<path>`, by its id or its
name. A name that itself holds a colon or a slash is refused with the id
to write. Empty guest paths, NUL, `..` segments
and a leading `//` give `machine.bad-path`, which says why. Guest paths are absolute
or relative to the `admin` home. Give the source a name. A final `.`,
`~` or `/` alone cannot name the item to copy. The guest scripts can
follow links at the path itself. Use trusted paths.

- [On this Mac](internal/application/copy.ts), stay below the home
  and outside top-level hidden entries and `Library`. The local file
  adapter rejects links.
- A [linked request](contract/machines.ts) must spell both ends as guest
  paths on the receiving Mac. Even a malformed guest end can make the
  request local-only (`link.local`). The shipped device transport is unavailable.
- The copy uses the pinned guest connection. Bytes cross as they are and are
  never read as text. A single file crosses in parts, whatever its
  size. A folder is held to 256 MiB and 10,000 entries: a bigger one is
  refused with that limit, so pack it into one file or put it in a shared
  folder. [Archive entries](internal/domain/archive.ts)
  must be files or folders. Links, devices and paths escaping the root
  are refused. Files and folders keep their read, write and run
  permissions, 0755 at most. A folder always stays open to its owner.
- The room is read on the disk where the copy lands, on this Mac as in the
  guest, before the first byte. A copy that would fill that disk is refused
  with the room it needs and the room there is (`machine.no-room`). In a guest
  a folder needs its size twice, since it is unpacked beside its archive.
  If the disk, or your quota on it, fills on the way, what was written is
  taken away and the old file stays whole.
- A copy says it is done only once the size and the SHA-256 sum of what
  landed match what was sent. The sum is made while the bytes go, so nothing
  is read before them. It lands beside the destination under a hidden
  name first. If it is cut or altered it is refused, no file takes the final
  name, and the file already there stays. A file that changes while it is
  read is refused too (`machine.source-changed`): copy it again once nothing
  writes to it. A guest with no SHA-256 program is
  checked by size alone, and the answer says so.
- A copy enters a guest as its user `admin`. A path `admin` may not open, one
  below a folder it may not enter included, is refused as such
  (`machine.closed-path`), never as a failure of the host nor as an empty place.

An existing directory takes the source under its own name. An occupied
target requires `--overwrite`. **Overwrite replaces the destination
whole.** Folders are never merged. [Local replacement](internal/application/packed.ts)
uses a checked file write or a staged exchange. [In a guest](internal/domain/scripts.ts),
what came trades places with the old folder in one step, so the name
always holds one of the two. A guest without Perl, or a disk that knows no
such step, needs two renames. If the guest stops between them, the old folder
sits in `.spwn-copy.*/old`.

[Copy marks](internal/application/marks.ts) use the engine's source of
random bytes for run IDs, copy IDs and local staging names. The first copy
draws the run ID. Declaring commands leaves the kernel untouched. A fleet with a
[shelf](internal/infrastructure/own/copies.ts) can recover a copy after a
restart. An [in-memory fleet](internal/infrastructure/memory/copies.ts)
keeps the same ownership rule for its lifetime. Only the machine that owns
a copy can forget it.

A copy that is cut removes [what it left](internal/domain/leftovers.ts) in the
guest at once. When the guest cannot be reached, the answer says what may
remain, and the next copy to that place removes it. An `old` is never removed.
It goes back to its name when nothing has it, and otherwise the answer gives
its path. A read of a name that is gone says when an `old` keeps it, and where.

A copy belongs to the person who asked it. Ctrl-C, a closed terminal or a
command ended by the system [stops it](internal/application/halted.ts) before
it takes the final name, removes what it laid and answers
`machine.copy-cancelled`. Once the names begin to move it goes to its end, and
the answer says that it is done. When the guest does not say in 30 seconds, or is
lost meanwhile, the answer is `machine.copy-unknown` with what may remain. Closing the window cancels nothing. What a
copy removes is flushed to the disk before the engine forgets its id, so a
hard stop does not bring it back.

The engine [records an id](internal/application/marks.ts) in `machine.copies`
before a copy lays anything, and names the leftover by it. A sweep takes only
the copies this engine recorded for that guest and knows to have ended. Any
other leftover, such as one of another guest that shares the folder, stays and
the answer gives its path. The record of a copy goes once the guest says that
nothing of it is left, which the next copy there asks. See [copy cases](specs/machine/copy/).

## What does keeping a machine change?

Keep clears the throwaway mark on the existing record. It can be repeated.
It leaves the guest and its disk in place.
A `not-made` claim cannot be kept. [Keep specs](specs/machine/keep/)
exercise the record change.

Rebuild remains recognizable so a saved command can explain why it cannot run.
The [refusal](internal/application/rebuild.ts) has no machine, store or hypervisor.
[The refusal spec](specs/machine/rebuild/unavailable.test.ts) checks that even
typed confirmation grants nothing. The [window](../../../../apps/desktop/src/infrastructure/inbound/window/overlays/items.ts)
leaves Rebuild unavailable. A pending replacement from a previous build
remains unverified. Inspect it before changing anything. See [ADR-042](../../../../docs/decisions/042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md).

## Can I wake or unlock a paired Mac?

No. Wake it by hand, and type its password at the Mac itself. The command
line has no command for either: [its list](../../../../apps/cli/commands.yaml) keeps
both calls `untyped`, so their words are as unknown as any other.

The [calls](internal/application/macs.ts) stay declared for a provider that
does not exist yet: [the shipped adapter](internal/application/paired.ts)
supplies no network or hardware address, no packet sender and no sign that
the Mac has returned, so the engine answers `machine.unaddressed`. A
successful [SSH build probe](../../engine/device/README.md#how-do-i-check-an-ssh-route)
supplies none of these.

## Where does cleanup decide?

`spwn machines delete dev` asks for the target again with `--confirm dev`.
Bare `--yes` is insufficient. Deletion loses the guest and its disk. A manual `spwn machines cleanup`
asks for bare `--yes` and can delete **every stopped throwaway** and its disk
when no machine is named. The automatic rule's one-day wait does not apply.
A running throwaway is left alone. A `not-made` throwaway claim can be
removed too. Naming a kept machine is refused. Deletions run in sequence
and a later error need not undo earlier removals. Check [the selection](internal/domain/machine.ts)
before consenting.

After removing guests, `space` compares the available bytes before and
after cleanup on the device holding Tart's VM store. Clones can share
blocks. The signed change includes concurrent writes. A zero change is
a measurement. An empty list means no comparable pair of readings.
A guest that cannot be removed holds back no other. The failure names the
guests removed and each one that was not, with why, and gives the observed
change when available. No capacity is inferred from a guest's logical disk size.

A cleanup asks nobody a name. A throwaway whose guest is not proved to be
the one Spwn made stays and is named in `left`, with why. The answer is whole, and the
command ends 1 with [`call.some-not-done`](../../kernel/call/undone.ts), since
something it was asked to remove is still there.

### How does the nightly rule check a throwaway?

The [inventory](internal/domain/inventory.ts) checks names and guest ids before any record changes.
[Age and eligibility](internal/domain/bench.ts) require both a full day since completion and a full
day observed by this engine. A restart loses the second clock's evidence.

The [nightly check](internal/application/benches.ts) compares the creation, completion and guest
identity again before removal, even when only a record remains. A replacement can reuse the same
id within a second. Only the [record adapter](internal/infrastructure/own/benches.ts) withdraws
completion evidence or forgets a record. The engine can inspect and request removal. It cannot
start the age clock or withdraw evidence directly.

### What does `spwn machines show` say of a delete?

`spwn machines show --json` says beforehand what a delete will do, in `proof`:

| `proof`    | What it means                                  | What the delete does          |
| ---------- | ---------------------------------------------- | ----------------------------- |
| `proved`   | The guest is the one Spwn made                 | Goes on its usual word        |
| `unproved` | Nothing kept can tell, as for an older machine | Asks a person its name        |
| `unread`   | An identity is kept but could not be read now  | Asks a person its name        |
| `other`    | The guest is known to be another               | Is refused, whatever is typed |

For `unproved` and `unread`, `doubt` holds the mark of that very guest. Sent
back as `seen` with the name typed, it deletes that guest alone.

It is a hint: the delete proves again. It takes one read of the record, two
looks at the guest's files and one read of its mark, and no command of
Tart. `spwn machines list` leaves it out.

### What if the guest is already gone?

When the guest of a machine is already gone, deleted with Tart for
example, `spwn machines delete` forgets what Spwn kept of it and says so. The
nightly clean-up does the same for a throwaway whose identity was kept, and
never for a kept machine. Both need Tart's list whole, no guest and no
folder of that name, and no guest that holds the mark Spwn kept. A guest
renamed with Tart is `machine.renamed-outside`: its new name is said and
nothing is forgotten.

An older machine has no mark kept, so Spwn cannot tell a deleted guest from
a renamed one. Its delete says only that no machine of that name is found
any more, and the nightly clean-up leaves its record alone.

If deletion reports “some of its records kept”, the guest may be gone while
grants or dismissals remain. [Check grants before reusing the id](../../engine/vault/README.md#before-reusing-a-machine-id).
Read [bench specs](specs/machine/benches/) and [the rules](../../engine/rules/README.md)
before changing the record of a creation or the checks around removal.

## What do the tests establish?

[Machine specs](specs/machine/) use doubles for guest behavior.
The [OpenSSH story](../../../../specs/adapters/ssh2/story.guest.test.ts)
in `make guest-ssh` checks the guest dial and agent against a real SSH
server. The [copy story](../../../../specs/adapters/ssh2/copy.guest.test.ts)
beside it copies files and folders to that server and back, byte for byte.
Neither can establish how Tart or a particular guest runs the
[copy scripts](specs/machine/scripts/). Older disks may still share
their source's hardware address. The [clone step](../hypervisor/README.md#what-protects-a-clone-during-cleanup)
requests a new address for new clones only.
