# hypervisor

The contract of what runs a virtual machine, below images and machines.

## Owns

- The [guest contract](contract/hypervisor.ts) used by machines and images.
- [Guest operations](internal/application/hypervisor.ts), the
  [time bound](internal/application/bounded.ts) of a command and the
  [Tart adapter](internal/infrastructure/tart/).

## Never

- Selects a Machinefile or decides which guests the owner wants.
- Assumes that sending a stop request means the guest is already stopped.

## What must a change to guest state preserve?

| Operation           | Check                                                                         |
| ------------------- | ----------------------------------------------------------------------------- |
| Pull a source       | Check its digest pin before asking the adapter.                               |
| Start with lockdown | Establish the required proof on a run behind the Mac without a shared folder. |
| Stop                | Drop the proof and check the reported state.                                  |

The [sequence](specs/hypervisor/sequence/), [proof](specs/hypervisor/proof/)
and [identity](specs/hypervisor/identity/) specs cover different parts of this path.
They do not establish the guarantees required to rebuild a machine.
[ADR-042](../../../../docs/decisions/042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md)
keeps that operation closed.

## Which address belongs to a boot?

[Boot tracking](internal/application/booted.ts) reads the guest's neighbours before bridging it.
The host supplies the same wall clock to record the boot and to check a lease after a restart.
[The address rule](internal/domain/fresh.ts) distinguishes a renewed lease from an ageing entry
and prefers a lease to a self-assigned address. The address alone proves no identity.

## How long may a run of `tart` go quiet?

A run that shows no sign of progress for its time is ended, and the message
says what was left undone (`hypervisor.stalled`).

| Run                       | Time with no sign                                    |
| ------------------------- | ---------------------------------------------------- |
| `list`                    | 20 s, then the guests' folder and locks are read     |
| `stop`                    | 60 s                                                 |
| `ip`                      | its own wait, and 30 s more                          |
| `clone`                   | 5 min with no word and no growth on the disk         |
| `set`, `rename`, `delete` | 5 min                                                |
| `exec` with no time       | three unanswered signs of life in a row, about 3 min |
| `run`                     | none: it is the machine                              |

A run the system cannot end is let go of after 10 s. The
[limits](internal/infrastructure/tart/limits.ts) hold these values.

## What does a bridged boot require?

The default network is `nat`, behind the Mac. The [machine owner](../machine/internal/infrastructure/own/host.ts)
supplies [lockdown and its keys](../machine/internal/infrastructure/own/lockdown.ts)
when the image requires it. This requires local root authorization.
Other images start behind the Mac only. A bridged guest can be reached
from the local network.

1. Find the [default interface](internal/application/opened.ts). A missing
   interface blocks the start. On recognized Wi-Fi, [boot tracking](internal/application/booted.ts)
   can refuse a second bridged guest with `hypervisor.crowded`. It counts
   running guests known in memory or by a saved boot. An unrecognized
   interface or a lost record can defeat that check.
2. Start behind the Mac with no shared folders. Allow 120 seconds for
   the address. Run lockdown and read its marker on this run. A missing
   address, failed lockdown or missing marker triggers a stop attempt
   independent of cancellation. That attempt can fail.
3. Stop the guest and check its state. Read the neighbor table before
   bridging. Consume the [proof](internal/domain/proof.ts) for this guest
   and run. It lives only in engine memory. No record, message or earlier
   boot substitutes for it.
4. Boot bridged with the requested shares. Without the matching proof,
   the hypervisor refuses this boot.

Lockdown on `nat` uses the same first boot. Only a request with shares
needs a second boot there. A normal `nat` start with no lockdown can
use the shares immediately.

**macOS runs two macOS guests, whoever started them.** A third one's run says
so in its own log, so its start stops waiting and answers `hypervisor.full`.
The guests of another app or account are never counted or named.

**A start that ends badly leaves nothing to repair.** The engine reserves a
private boot in the guest's own folder, `vms/vms/<guest>/.spwn-pending`,
before it asks for it. Whether the lockdown fails, the second boot fails
or you cancel, the engine [stops the guest and looks again](internal/application/guarded.ts).
A boot cancelled before the guest came up is [watched until its run ends](internal/infrastructure/tart/live.ts)
or the guest appears and is stopped. Once it is seen stopped, the
reservation goes and the next start works.

Only an engine that died in the middle, or a guest that would not stop,
leaves the reservation. The next start then answers `hypervisor.interrupted`
and boots nothing. `spwn machines stop <machine> --yes` stops the guest if
it still runs, checks the list, then clears the doubt. The reservation
belongs to that creation of the guest: a delete takes it away and a
machine made again under the name has none. A guest with a reservation that
is still running when the engine checks its lockdown is stopped, since
nothing proves how far its private boot went.

## What if the engine dies while Tart works?

A `tart` that clones an image or runs a build step is a process of its own.
It survives an engine that is killed. So [the engine writes each one
down](internal/infrastructure/tart/orphans.ts) as it starts, in a file of
`runs/` under the data directory, mode `0600`, and removes the file when it
ends. The file holds what the run is for, its pid, the pid of its engine,
when it started and its command, without what a build runs in the guest.

A run is taken for one of ours only when that pid, start and command are
still those of one process, and its parent is no longer the engine that
started it. Its name alone proves nothing, so a `tart` you run by hand is
never touched. Before each signal the process is read again. `SIGTERM` goes
to the process group it leads, then `SIGKILL` two seconds later. A
`tart list` then lets Tart remove the layers it had half fetched. Tart keeps
the ones another running `tart` holds.

An engine killed in the instant between the start of a run and the end of
that write leaves a run that no later engine recognizes. Stop that one by
hand. The normal run of a machine is not written here.

### Who fetched an image?

Tart keeps every image fetched into the [folder of the machines](#where-does-tart-keep-guest-data)
in one place, whoever asked for it. When a fetch by Spwn really downloads one, Spwn leaves a
`.spwn-fetched` [mark](internal/infrastructure/tart/pulls.ts) beside its files, which holds a random value.
Only an image with that mark, and with no tag of its repository, is Spwn's to
delete. Its use, its tags and its mark are read again right before `tart delete`.

An image that was there before, or was fetched by an older Spwn or by you,
has no mark. It is named and left, with the folder to delete if you want it
gone. If you pull by digest an image Spwn had already fetched, the mark
stays: Spwn cannot see that you want it too.

### Which guests share an image?

A guest is cloned on APFS, which gives each clone the birth time of the file
it was cloned from, to the nanosecond. No start, write or change of size
moves it. So a guest [shares an image](internal/infrastructure/tart/system.ts)
exactly when both `disk.img` have the same birth time. One whose disk cannot
be read is counted as sharing, and so is one made by chance at that very
instant. Both only ever keep the image. Only a date set by hand can mislead
this, and a guest loses nothing even then: APFS keeps the blocks a clone
still uses.

## Which address can I trust?

For a tracked bridged boot, [Tart's adapter](internal/infrastructure/tart/neighbours.ts)
matches the guest's configured `macAddress` against `/usr/sbin/arp -anl -i`
on the selected interface. An unreadable table before boot blocks bridging.
After boot, [freshness](internal/domain/fresh.ts) requires a live entry
that was missing, expired or refreshed beyond its expected remaining life
with a second of tolerance. The entry with the most time left wins.
A new `169.254` address alone raises `hypervisor.self-assigned`.

The first usable address stays with the boot. If the table cannot be read
or no longer shows it alive, the adapter tries one `/sbin/ping` with a
two-second limit. Even an unanswered probe with exit 2 can return the
cached address. It does not prove that the guest still answers there.

The [boot file](internal/infrastructure/tart/boots.ts) at `boots/<guest>`
under the data directory records the interface, time, initial entries
and selected address with mode `0600`. Reads are limited to 64 KiB and
256 entries. A valid file can restore tracking after engine restart.
A stop, deletion, new start or observation of a stopped guest can clear
tracking. Saving or clearing can fail silently. Stale files may survive.
Without a usable record, `located` can fall back to Tart's ARP resolver
and then the lease behind the Mac. That path lacks the boot comparison.

## Which copy of Tart runs?

`spwn hypervisor show` [reads this Mac](internal/infrastructure/tart/shown.ts)
without inputs. It returns Tart's name and `trusted`, `untrusted`,
`not-placed` or `not-read`. A trusted copy can include a version from
`Info.plist`. There is no path in the answer. This call does not place,
sweep or execute Tart.

The [opener](composition.ts) caches success and retries a failed open
on the next request. On macOS, if Tart is missing, the engine tries to
[place it](internal/infrastructure/tart/place.ts) under its data directory.
It does not upgrade a trusted copy when a later build changes the release URL.

A `tart` whose program is gone or was emptied counts as not placed, in an
engine that opened it too. The next request [places it again](internal/infrastructure/tart/owned.ts)
from the same release, held to the same sum, and trades it for the folder left:

- Only a folder that is empty, or holds at any depth nothing but the files of
  the release and a recorded sum, [is replaced](internal/infrastructure/tart/vacant.ts). A `.DS_Store`
  the Finder left counts for nothing and goes with the folder. Any other file there refuses with
  `hypervisor.tart-untrusted`, the folder stays, and `spwn hypervisor show` answers `untrusted`.
- While a run of that `tart` holds a machine, nothing is placed. The answer is
  `hypervisor.tart-held` until the machine stops.
- The folder of the machines is never touched. A failed fetch changes nothing.

- This build pins the Tart 2.43.0 URL and the SHA-256 of `tart.tar.gz`
  from the [release checksums](https://github.com/openai/tart/releases/download/2.43.0/tart_2.43.0_checksums.txt).
  Changed bytes are refused before even listing the archive. System `curl`
  starts with `--disable` to skip local configuration, permits only HTTPS
  including redirects and limits the download to 32 MiB.
  The emulator still answers as Tart 2.42.0, the release that answered its cases.
- System `tar` lists the archive with numeric owners before extraction.
  The listing limit is 4 MiB. An unreadable entry size, over 512 entries,
  over 128 MiB for one entry or over 256 MiB in total prevents unpacking.
- The engine unpacks privately under `tart.placing-<id>`, records the
  program's SHA-256 in `tart.sum` and moves the directory into place last.
  A failure can leave staging data. The next open tries to discard names
  starting with `tart.placing-` or `.tart.spwn-`. A failed sweep can
  prevent opening with `hypervisor.tart-unplaced`. It also removes the
  hidden rest of a replaced copy, read-only directories included, by the
  exact name Spwn gave it. One that stays never prevents opening.

The [runner](internal/infrastructure/tart/run.ts) uses the absolute path
to `tart/tart.app/Contents/MacOS/tart` under the data directory. It does
not search Homebrew or `PATH`. The [installation check](internal/infrastructure/tart/installed.ts)
rejects a resolved path that differs, a script, an unrecognized program
header or a file with no execute bit. It checks for Mach-O on macOS and
ELF on Linux. Both the file and its immediate folder must belong to the
engine account and disallow writes by group and others.

Each run rechecks the device and inode of both objects and compares
the program with `tart/tart.sum`. The bytes are [summed](internal/infrastructure/tart/sealing.ts)
when the engine starts, when the size or a time of the file moves, and at
least daily. A run in between compares the sum already taken. A missing sum or mismatch is
`hypervisor.tart-untrusted`. The recorded sum checks for later changes.
It cannot authenticate the original download. Keep the directory private.
The runner uses a path. A replacement by the same account after the check
can escape detection. See [ADR-012](../../../../docs/decisions/012-the-engines-own-tart-is-run-by-its-path-held-to-the-file-it-read.md).

## Where does Tart keep guest data?

The adapter supplies [two environment variables](internal/infrastructure/tart/home.ts).
`PATH` contains the system directories. `TART_HOME` points to `vms` under
the engine's clean, absolute data path, independent of the calling shell.
A [configuration read](internal/infrastructure/tart/system.ts) uses
`vms/vms/<guest>/config.json` with a 64 KiB limit. Size reads use
`cpuCount` and `memorySize` directly without running Tart. Missing or
invalid counts can be omitted. Memory is rounded down to whole MiB.
An unreadable file can fail the request.

While a fleet watch is open, a change to the config file, its parent
directory or its [Tart write lock](https://github.com/cirruslabs/tart/blob/2.42.0/Sources/tart/VMDirectory.swift#L45-L59)
can prompt an earlier list. The [door](../../../native/door/README.md#which-arguments-are-valid)
checks the lock without taking it. Only the list supplies guest state.
If the signal stays unavailable, the ordinary list schedule still applies.

A [share](internal/domain/source.ts) needs a clean absolute folder other
than `/`. No empty, dot or parent segments, trailing slash, colon, comma
or newline. Use 1–63 lowercase letters, digits or dashes for the tag,
starting with a letter or digit. Each folder gets a `--dir` argument
with its tag and, for read-only access, `ro`.

### The console of a guest

A run clears `consoles/<guest>` with mode `0600` and hands it to Tart as its
standard input, named `--serial-path /dev/fd/0`. Tart opens that path once to
read and once to write. Given the file's own path, it would type the guest its
own words back, and a Linux login would answer them without end. Through the one
descriptor both share a single place, past the last word written, so the guest
is typed nothing.

Treat the [console](internal/infrastructure/tart/consoles.ts) as private. A read gives its last 64 MiB, from a whole line on. Starting,
renaming and deleting never read what comes before, so its length stops
none of them. Nothing caps the file while the guest runs. Tart holds it
open and writes at its own place, not at the end, so a file cut under it
would keep its length, with a hole at its start. The next start empties it.
The engine keeps Tart's
own ending output in memory. Rename a stopped guest to a free name.
Tart renames first, then the adapter carries the end of the console. After deletion
the adapter tries to remove the console and saved boot. These are separate
operations. A failure can leave either file behind.

## What protects a clone during cleanup?

[Clones](internal/infrastructure/tart/tart.ts) of the same name wait for
one another within this adapter. Before cloning it checks for a taken
name. Registry sources require `<repository>@sha256:<digest>` with 64
lowercase hex digits. After cloning from either source, the adapter asks
`tart set <guest> --random-mac`. Failure to set a new hardware address
or read the guest system fails the operation. Do not boot a leftover
clone on the assumption that its address is unique.

For image fetches and builds, a clone Tart refused by itself grants **no
permission to delete**. A new guest at that name needs manual review. A clone
that was cut, by a cancel or a time that ran out, may have put its guest in
place first. The adapter then [looks once more](internal/infrastructure/tart/cloning.ts),
out of the cancel's reach. The name of a guest found there proves nothing:
a person may have taken it meanwhile. A clone's disk keeps the birth of the
disk it was made from, so a guest born at that instant is marked and rolled
back, and one born at another is left alone. One that cannot be read or
removed is [said to be left](contract/left.ts). An ordinary
machine clone has a [different cleanup path](internal/infrastructure/tart/cloning.ts)
that can try to delete a leftover by name.

### When does an image receipt permit cleanup?

After a successful image clone, the adapter obtains a [receipt](internal/infrastructure/tart/identity.ts)
under the name lock before setting the address. It holds the disk and
guest directory open through possible rollback to prevent reuse of
their inode numbers. A [receipt check](contract/hypervisor.ts) rereads
inventory, expected running state, marker and identity. The
[held objects](../../engine/system/internal/application/identity.ts)
and the absolute data root used for `TART_HOME` must still match.

A failed observation gets one retry independent of cancellation. A
mismatch or exhausted retry prevents further cleanup with that receipt.
The observation retry never reissues a stop or delete. For a receipt,
stop checks the running state before and after the request. The ordinary
[stop path](internal/application/operations.ts) can try up to three
times. Receipt-based operations clear saved boot tracking after the
checked operation succeeds. The final check and Tart's own name lookup
remain separate. A concurrent change can still win that race.

See [image recovery](../image/README.md#what-can-a-failed-build-leave).
The [pending Mac scenarios](../../../../specs/acceptance/hypervisor/) cover
placement, boot, bridging, address lookup and interruption. Doubles
cannot establish that a real Mac downloads, unpacks or runs this release,
assigns a new address, clones a registry image or honors the console
and share arguments.
