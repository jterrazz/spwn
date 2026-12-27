# storage

See what a machine keeps, free what it can rebuild, and erase or move what the home of the machine keeps.

In this build, `--on` selects the home for cleanup, erase and move.
On This Mac, `spwn storage free` needs both `--folder .cache` and bare `--yes`.
A Machinefile can clear the same caches without these flags.

## Owns

- [Disk readings and cleanup](contract/storage.ts) for a machine.
- [Moving and erasing](internal/application/acts.ts) data in the selected home.
- The distinction between the machine's disk and images held by the host.

## Never

- Counts the host's collection of images as a guest's collection.
- Treats consent to free rebuildable data as permission to erase a tool's data.

## What can a measurement miss?

On macOS the [disk reading](internal/domain/disk.ts) uses the data volume.
What is used is all that is not free, as every page of Spwn counts it.
The check can report that it could not read the disk, or that the disk is
nearly full with the free and total sizes. The default threshold is less
than 10% free. Each folder gets
[30 seconds](internal/infrastructure/timer/bound.ts) for `/usr/bin/du -skPx` on its
own file system, without following links.

An absent folder can have no row.
An unreadable or slow folder has a reason instead of a size, and a sum of
the caches that lacks one says so. For host images
the [local reader](internal/infrastructure/local/folder.ts) counts a link
itself and checks for cancellation between entries. A missing path can
give a total of zero.

On This Mac `images` adds the images fetched from a registry for the machines,
used or not. `fetched` says them apart: `size` is what their disks take, `unsized`
how many could not be sized, and `frees` what `spwn storage free --folder images`
gives back now. An image or a machine made from one shares its disk, so that space
is counted once and never in `frees`, which is left out when it is not known. When the
fetched images could not be read, `images` and `fetched` are left out, never zero.
`spwn images list` names each image. The host's answer names the `volume` it read, as that
list does, so both can tell whether `used` holds them.

### Which fetched images are left?

On This Mac the answer also lists `left`: the [images fetched](internal/application/left.ts)
from a registry that no image and no build uses any more, with their size
and whether Spwn is proved to have fetched them. One whose disk a machine
may share carries `machines`, the names of those machines, and no size: a
free of it would give back less, so none is offered until they are deleted. An empty `machines`
means that Spwn could not read which. `stays` says in one sentence why a
free leaves an image, and what takes it away: a machine to delete, or the
folder to delete by hand when Spwn did not fetch it. An answer without `left`
could not read that list.

### Which folder is counted?

`storage.images` selects the folder to count. The default `.spwn/images`
is relative to the engine's working directory. The reader counts unrelated
files there too. Tart keeps its disks under the channel's data directory.
Changing this setting never moves them. The images fetched there are always
counted, so a folder set to that place would count them twice.

The [extension](extension.yaml) declares `host-files`. [I-09](../../../../specs/architecture/__setup__/rules/extensions.ts)
restricts imports such as `node:fs/promises` to adapters with that grant.
[I-16](../../../../specs/architecture/__setup__/rules/doors.ts) lists this one
reader as an exception to the usual file service. For a tool's data
use the [home operations](../../../core/extension/README.md#which-home-paths-are-safe-to-request).
Another program's claim on a folder can block the operation.

## What will a cleanup remove?

The question asked before a cleanup names every folder it empties, and
nothing outside those folders is removed. `spwn storage show --on dev`
gives their sizes first. It can list a folder it could not size, which
the cleanup still empties. The [Storage page](internal/application/page.ts)
offers one Free action on This Mac, for the fetched images nothing uses.

| Command                                               | Folders emptied under that user's home                              |
| ----------------------------------------------------- | ------------------------------------------------------------------- |
| `spwn storage free --on dev --yes`                    | `.cache`, `.npm/_cacache` and `Library/Developer/Xcode/DerivedData` |
| `spwn storage free --on dev --folder .cache --yes`    | `.cache` alone                                                      |
| `spwn storage free --folder .cache --yes` on This Mac | `.cache` alone. Without `--folder` it is refused                    |
| `spwn storage free --folder images --yes` on This Mac | No folder: the fetched images nothing uses, those Spwn fetched      |

`.cache` is shared by every program of the user, not only the ones Spwn knows.

**A folder that stays fails the whole cleanup.** The other folders are still
tried. The answer is then `storage.not-freed`, with each folder that stayed
and why, and each one that is gone. It says no free space. A folder that
stayed can have lost part of its content. If the folders went and the disk
could not be read after, the answer is `storage.unreadable` and says so.

### When is a folder left whole?

The [walk to a folder](internal/domain/clearing.ts) starts at the home the
machine names. A link at the folder or on its way is left, with everything
it leads to. A folder with anything mounted in it is left whole, and
so is one whose mounts cannot be read. An erase and a move refuse it too. A disk mounted higher, at `~/.npm` for
example, does not protect `~/.npm/_cacache`: that folder is emptied. On a Mac
Spwn reads the mounts `/sbin/mount` lists. That was not tried with a disk
mounted inside a cache, so unmount it first.

Spwn never empties a folder with something mounted in it, however often you
ask. Empty it by hand, or lower `storage` in the Machinefile that asks for the
space. An apply says it as `exit 4`.

### Is a program using the folder?

Some programs keep data in `.cache` that they cannot fetch again. For each
folder, Spwn looks at the files the programs of that user hold open there. On
Linux it also looks at the folder they work in and the files they have mapped.

| Who is there                  | A program is using the folder                          | Spwn cannot tell                       |
| ----------------------------- | ------------------------------------------------------ | -------------------------------------- |
| You, with `spwn storage free` | The question names the program. Your yes still decides | The question says that it is not known |
| You, with a Machinefile       | The plan says it beside the steps, outside its digest  | The plan says that it is not known     |
| Nobody, in a scheduled apply  | The folder is left whole, and the night says so        | The folder is left whole too           |

A folder left by the night does not fail it. `spwn machinefile list` shows
what the night left. The next night looks again.

Spwn cannot tell when the look fails, is refused, takes too long or shows only
part of the programs. On Linux a program can hide its files from its own user.
Spwn then says that it cannot tell, except for the ones a session runs under,
such as `systemd`, `sshd` and `ssh-agent`.

**The look comes just before the emptying, and nothing holds the folder in
between.** A program that opens it after the look can still lose what it keeps
there.

**A file that is closed is not seen.** A program can use a cache without
holding it open at that moment, as a browser between two pages. A program of
another user is not looked for, in a container or not. When you say yes
yourself, a program that starts after the question is not seen either. If you
are not sure, look inside `.cache` first.

On Linux, a container that runs under your own user number hides its files.
Spwn then cannot tell, and a scheduled apply leaves the folder for as long as
the container runs.

### What does a Machinefile do?

The Machinefile key `storage` plans the same cleanup when free space falls
below the requested amount. The plan has one step for each folder, with its
whole path. A step that fails stops the ones after it and fails the apply.
On This Mac the one step is the whole `.cache`, without the `--folder` flag
of the command. **Every later apply repeats the steps while space is short,**
a [scheduled one](../../../../docs/guides/approve-a-change.md#check-the-schedule) too.

## What would it do?

Add `--plan` to `spwn storage free`, `spwn storage erase` or `spwn storage move`. Spwn then
says what goes, how much, on which machine and what stays. It only looks:
nothing is deleted, moved, stopped or started, and no yes is asked.

```console
$ spwn storage free --on dev --plan
steps
Empty /home/admin/.npm/_cacache on dev: 210 MB
Empty /home/admin/.cache on dev: 1200 MB; node is using it
Keep everything else in the home, and stop nothing
writes
/home/admin/.npm/_cacache
/home/admin/.cache
```

An erase takes the very folder it checked: another one put at its name while it
works is kept, and the erase is refused.

A size that could not be measured is said so. The command checks everything
again when you run it: a link, a mount or a taken place found since the plan
stops it. **Files added to a folder since the plan go with it.** The command
does not compare the folder with what the plan saw.

## What do erase and move change?

Both require the plugin name typed again as `--confirm <plugin>`. Bare `--yes`
cannot replace it. The [home](../../../core/engine/engine/internal/application/handle.ts)
comes from the host file service or commands on the guest. If it cannot be
opened, expect `storage.no-home`. Check the
machine and [folders](contract/acts.ts) before confirming. For example,
`spwn storage erase npm --on dev --confirm npm` targets the guest's **whole** `.npm`.
Erase checks the listed folders before it starts and skips missing ones.
On a disk that ignores letter case, a folder spelled otherwise, such as
`.NPM`, is not `.npm`: Spwn erases nothing, exits with `storage.other-spelling`
and names the folder it found. Rename it or delete it yourself.

A link at or above a target blocks it. A link inside an erased folder is
removed as a name. A different owner or a nested folder on another
disk can stop erasure. The folder can disappear from its old name
before cleanup finishes. Check what remains after a failure.

### Which folder does an answer erase?

An erase takes the folder its question showed. If another folder stands at
that name when you answer, or the machine was made again, Spwn asks again
with `confirmation.changed` and erases nothing. New files in the same folder
do not ask again. With `--confirm npm` alone, as in a script, Spwn erases
what is there when the command runs.

Spwn never erases a folder it cannot read, or one it cannot tell from
another because the disk does not say when it was made. It refuses before
it asks, and with `--confirm` too. Look at such a folder, then erase it by
hand.

### What does a move need?

Move supports npm alone. Name the plugin even if the page shows no abandoned
folder. `spwn storage move npm` reads `cache` from that user's `.npmrc` without
running npm. The destination must
be under the home and separate from the source. A link, a file with
multiple names or an occupied destination can stop the move. There
is no merge. Avoid concurrent changes. On [This Mac](../../../core/engine/system/README.md#what-can-an-interruption-leave)
and on [guests](../../../core/engine/engine/internal/application/door.ts),
the copy can land before source cleanup fails. Check both locations
for data and temporary files before retrying.

[Output tests](specs/storage/secrets/) check examples of credentials in
erase and move requests. Keep secrets out of arguments and paths. These
examples cannot guarantee that every sensitive value will be hidden.

See the [cleanup](specs/storage/clear/), [home operation](specs/storage/acts/)
and [guest](specs/storage/guest/) cases.
