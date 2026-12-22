# image

The images a virtual machine is born from, fetched or built from a base by digest, kept and removed.

## Owns

- [The image calls](contract/images.ts) and [the catalog on this Mac](internal/application/images.ts).
- [Work in progress](internal/application/fetching.ts) during an image update.
- The record that identifies what this Mac holds and the digest it was built or fetched from.

## Never

- Treats the presence of a guest with a matching name as a completed fetch.
- Deletes the disks of machines made from an image when the image is removed.

## Which command changes a disk?

An image is a guest in this Mac's hypervisor. `spwn images list` includes
the pinned images, completed local builds and [Library images](../../../store/images/)
whose names have not already been taken. `spwn images show <name>`
reads one. A Library entry can appear before it has ever been built.

| Command after `spwn`                  | Effect                                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `images update macos`                 | Fetch the pinned image. One held at another digest is replaced once the new copy is whole.                   |
| `images update`                       | Do the same for each pinned image this Mac already holds. One that is refused holds back no other.           |
| `images update ubuntu-24.04`          | Build the Library image if it is missing, or replace the one built from an earlier recipe.                   |
| `images build @spwn/ubuntu-24.04`     | Build from the named Library file, and replace the image of that name.                                       |
| `images build machines/dev.yaml`      | Build `dev` from the current project, and replace the image of that name.                                    |
| `images delete macos --confirm macos` | Remove this Mac's image and what an interrupted fetch or build left. Machines made from it keep their disks. |

### How is an image replaced?

**The old image stays usable until the new one is whole.** An update or a
build of an image this Mac holds makes the new copy in a second guest,
`next-<image>`, then [swaps the two](internal/infrastructure/own/replacing.ts):
the old guest is deleted and the copy takes its name. During `images update
<image>`, machines can still be made from the old one. A fetch or build that
fails or is cancelled removes its copy and changes nothing else.

Before anything is fetched, the call says the room the copy may take and
what this Mac has free. The size is the whole disk of the image, so the
copy often takes less. Too little gives `image.no-room` with the old image
as it was, and says that the copy might have fitted. Free some space, or
choose to delete the image first. Then no image is left if the fetch fails. Space that cannot be read is said as
unread and blocks nothing.

A running image is never replaced (`image.running`). Neither is a guest
Spwn did not make, nor what an interrupted first fetch left
(`image.occupied`). To keep both images, save the recipe under another
project filename such as `machines/new-name.yaml` and build that.

### How does Spwn know a guest is its own?

**By an identity kept with the image's record.** It holds a random mark
Spwn writes in the guest's folder, then the device and the number the disk
gives that folder and the guest's disk file. [Three answers](../hypervisor/contract/hypervisor.ts)
follow, and only the first lets Spwn delete a guest on its own.

| What is read                               | Answer               | What Spwn does                   |
| ------------------------------------------ | -------------------- | -------------------------------- |
| The same mark, folder and disk             | It is the same guest | Replaces it when asked           |
| Another mark                               | It is another guest  | Leaves it, and says so           |
| No mark, or the same mark in another place | Nothing is proved    | Leaves it, and says to ask again |

A restart or a macOS update can number the disk's device again. That alone
changes nothing. A guest moved to another disk or restored from a backup
keeps its mark in another place, so it is no longer proved. `images delete`
by its name is then the way to a fresh image. An image recorded before
identities were kept is trusted until a read finds its guest gone.

### Who can hold the name already?

A name held by a machine, or by a guest Spwn did not make, gives
`image.name-held`. Nothing is removed. Use another filename for the recipe
or delete the machine of that name. `macos` and `macos-xcode` have no other
filename, so typing `images delete macos --confirm macos` also removes a
guest made by hand under that name, with its disk. To keep that disk,
rename the guest with Tart first.

Give `images build` at least one file. The
[command parser](../../kernel/command/words.ts) requires the
[argument](contract/inputs.ts). The engine's empty-input path checks
previous builds for a missing guest or a changed digest of the resolved
file. Bare CLI arguments do not select that path.

## What does a build need?

With the installed app, use `spwn images build @spwn/ubuntu-24.04` for
the Library recipe. **Check the source before building.**

Run `spwn images build machines/dev.yaml` from the project root.
The CLI sends that directory with the recipe. The engine uses it for the
[recipe and its parents](../machinefile/internal/infrastructure/files/files.ts)
and again for baking. A missing file never falls back to the engine's folder.
Only clean relative paths under `machines/` are accepted. The project root
can contain spaces. The build splits recipe names on whitespace, so avoid spaces in
a path. All named recipes are read before any build starts. Different
files naming the same image are refused. Builds then run in order.
A later failure can leave earlier builds in place.

- Use 1–63 lowercase letters, digits, dots or dashes, beginning with
  a letter or digit. Local builds allow at most 57. Use the project
  filename without its extension or the entire last part of the Library
  name, including any dots. The temporary guests are `build-<image>` and
  `next-<image>`, with dots replaced by dashes. A recipe cannot take a pinned image's name.
- A [recipe](internal/domain/image.ts) needs `vm.image.from`. There is
  no default. A missing base gives `image.no-recipe`. Supply
  `<repository>@sha256:<digest>`. A tag alone fails as `image.unpinned`
  before Tart clones that base. A bad pin can still fail after another
  recipe has built.
- `vm.image.bake` names plugins. The reader also accepts `vm.image.system`.
  Other fields under `vm` or `vm.image` are refused. In particular,
  replace `vm.resources`, `vm.lifetime` and `vm.network` with the
  `machines create` flags `--cpus`, `--memory`, `--disk`, `--ephemeral`
  and `--network` as appropriate.
- The [image key](composition.ts) hands the bake list to the plugin
  installer. A nonempty list without that installer fails. A build
  selects the `image` phase. The default `apply` phase skips it.
  [Machinefile commands](../machinefile/contract/inputs.ts) can also
  select `--phase image` explicitly.

## What happens to the build guest?

The engine records the temporary guest before cloning the base. It
boots behind the Mac without shares and applies the image phase there.
The base must support guest commands through Tart's guest agent. Ordinary
machine listings hide build guests.

The base's `admin` account stays on the image. [Linux builds](../machine/internal/infrastructure/own/boot.ts)
lock its password before stopping. A macOS image keeps the base login
until each machine's [lockdown](../machine/internal/infrastructure/own/lockdown.ts).
A machine from a macOS image needs lockdown on each start before it can
bridge. A Linux guest stays behind the Mac. A built image record with no
recognized system fails the lockdown lookup with `image.build-failed`.

After the guest stops, the build reserves a new record before cloning
the image. An existing record blocks that reservation. It then removes the build
guest and its machine record before recording completion and the system
Tart reported. [Cleanup](../machine/internal/infrastructure/own/host.ts)
also tries to forget the build guest's install records. Baked files can
survive on disk. A new machine's [installer](../plugin/internal/domain/record.ts)
excludes names it detects as already present from what it claims to have
added.

## Why does the list still say fetching?

During an update, `fetching` takes precedence over the stored state, even
for a Library build. The engine clears the in-memory flag when the attempt
ends, including on failure. A direct `images build` does not set that
flag. See [fetching specs](specs/image/fetching/).

The [record](internal/infrastructure/own/record.ts) in `machine.images`
survives a normal reset. A fetch writes it before cloning and dates it
after verifying the new guest. The [store](internal/infrastructure/own/store.ts)
requires a matching record, a completion time and a guest at that name
to count an image as present. Built listings skip damaged, misnamed and
incomplete records. `here` and `older` compare the recorded source to the
catalog. `here` alone cannot prove that the local recipe is unchanged.

## What can a failed build leave?

### What does the next request clear by itself?

**An engine that dies during a replacement needs no repair by hand.** The
next update or build of that image looks at what is there. A copy that was
whole takes the image's name. If the old image was already gone, the next
engine [finishes the swap](internal/infrastructure/own/halves.ts) as it
opens. Until then `images list` says the image is `interrupted`, and its
`repair` says what to run.

A guest under `next-<image>` that is not proved to be the copy stops the
update with `image.build-left`, and nothing is removed. Ask again first,
since a read can fail once. If nothing of yours is in it, run
`spwn images delete next-<image> --confirm next-<image>`. It removes that
guest alone. This also covers an engine that died in the moment between the
end of a copy and the keeping of its identity.

A crash, a full disk or a guest removed with Tart can leave a record, a
guest or both. **A record alone never holds a name.** Once Tart lists no
guest under it, the next update or build clears it and goes on. If Tart's
list cannot be read, nothing is cleared and the request is refused.

### What if the engine dies during a build?

**The next engine removes the guest it was building in.** That guest,
`build-<image>`, is a process of its own and stays up when the engine is
killed. The build keeps the identity of the guest it made. Once the next
engine answers, it stops and deletes a guest that still has that identity,
as soon as no other act holds the images. The image held before is not
touched, and an update asked first removes the leftover itself. See
[how it is settled](internal/infrastructure/own/interrupted.ts).

A guest with another identity, or a build cut before its identity was
kept, proves nothing. Spwn never touches it, since another channel or a
person may have made it. `images list` says it as `interrupted` under its
own name with its `repair`, `doctor` and `needs list` name it too, and a
build of that image is refused with `image.build-left`. If nothing of yours is in it, run
`spwn images delete build-<image> --confirm build-<image>`. It removes that
guest alone.

### What needs a delete?

A guest that is there keeps the name. `images delete` removes it with its
record, finished or not, and the guest `build-<image>` an interrupted build
left, which it stops first, unless that guest is known to be another one
now. A copy beside the image goes too when it is proved. The image's own
guest is never stopped for a delete. A guest no record holds is left alone, except under a pinned name.
See [who holds a name](internal/infrastructure/own/naming.ts).

[Rollback](internal/infrastructure/own/build.ts) checks the build guest
and the final image separately. Each uses its own [receipt](../hypervisor/README.md#what-protects-a-clone-during-cleanup).
A failed observation can be retried once without cancellation. The check
does not repeat a dispatched stop or deletion. A mismatch or continued
uncertainty blocks cleanup with that receipt. Failure to remove a verified
build guest can leave it running with its record retained. Failure to
clean up a fetch can leave a guest behind. No record stays with it, so
nothing takes it for an image. `images delete` still frees a pinned name
or `next-<image>`. Under another name, remove the guest with Tart.

**A completed record can outlive the guest it described.** A missing
or different guest marks the record, and the identity stays in it, so no
later guest under that name is taken for the image. Finding the same guest
again takes the mark away. A replacement at that name can still count as
present in the listing.
Manual deletion can ask Tart to delete by name without
a live receipt. A running guest can cause Tart to refuse that request.
Check for a reused name even when the listing looks current.

See [cleanup and retry cases](specs/image/build/). Tests with doubles
do not establish that a real Mac can fetch or build a large image.
For the separate rules governing unused fetched system images, see
[automatic deletion](../../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
