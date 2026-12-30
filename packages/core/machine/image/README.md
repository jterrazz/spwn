# image

The images a virtual machine is born from, fetched or built from a base by digest, kept and removed.

## Owns

- [The image calls](contract/images.ts) and [the catalog on this Mac](internal/application/images.ts).
- [Work in progress](internal/application/fetching.ts) during an image update.
- The record that identifies what this Mac holds and the digest it was built or fetched from.

## Never

- Treats the presence of a guest with a matching name as a completed fetch.
- Deletes the disks of machines made from an image when the image is removed.

[Reclamation](composition.ts) reads the builds, machine inventory, hypervisor
and shelf. The image commands also receive the clock and recipes to build a new
image.

## Which command changes a disk?

An image is a guest in this Mac's hypervisor. `spwn images list` includes
the pinned images, completed local builds and [Library images](../../../../store/machines/images/)
whose names have not already been taken. `spwn images show <name>`
reads one. A Library entry can appear before it has ever been built.
Each names the machines made from it. If their records cannot be read,
`machines` is left out: that never means none. Each image here also says
the `size` its hypervisor counts, in megabytes, and the `volume` it is on.
What was not measured is left out, never zero. `download` is the copy it
was fetched from, with its `size`: a delete of the image frees it too, unless
`stays` says why it does not, which machines hold it and what frees it.

| Command after `spwn`                       | Effect                                                                                                                                         |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `spwn images update macos`                 | Fetch the pinned image. One held at another digest is replaced once the new copy is whole.                                                     |
| `spwn images update`                       | Do the same for each pinned image this Mac already holds. One that is refused holds back no other, and each one not updated is named with why. |
| `spwn images update ubuntu-24.04`          | Build the Library image if it is missing, or replace the one built from an earlier recipe.                                                     |
| `spwn images build @spwn/ubuntu-24.04`     | Build from the named Library file, and replace the image of that name.                                                                         |
| `spwn images build machines/dev.yaml`      | Build `dev` from the current project, and replace the image of that name.                                                                      |
| `spwn images delete macos --confirm macos` | Remove this Mac's image and what an interrupted fetch or build left. Machines made from it keep their disks.                                   |

### What would it do first?

Add `--plan` to `spwn images update` or `spwn images build`. It says what would be
fetched or built, from which source, the room a new copy may take, and what
an interrupted one left to finish or delete. It writes and fetches nothing.
What the command would refuse, its plan refuses the same way. A bare update
goes on past an image it cannot update, so its plan names that refusal
beside the rest. Only the fetch or the build itself can find that a source
is gone or that a recipe fails.

### How is an image replaced?

**The old image stays usable until the new one is whole.** An update or a
build of an image this Mac holds makes the new copy in a second guest,
`next-<image>`, then [swaps the two](internal/infrastructure/own/replacing.ts):
the old guest is deleted and the copy takes its name. During `images update
<image>`, machines can still be made from the old one. A fetch or build that
fails removes its copy and changes nothing else. **Control-C stops it** the
same way and says `image.cancelled`, or names each guest or record that may remain
(`image.cancelled-left`). A closed terminal stops it with no word. A swap already begun ends.

Before anything is fetched, the call says the room the copy may take and
what this Mac has free. The size is the whole disk of the image, so the
copy often takes less. Too little gives `image.no-room` with the old image
as it was, and says that the copy might have fitted. Free some space, or
choose to delete the image first. Then no image is left if the fetch fails.
Space that cannot be read is said as unread and blocks nothing.

A running image is never replaced (`image.running`). Neither is a guest
Spwn did not make (`image.occupied`). What an interrupted first fetch left
is removed by the next request when its record proves it. To keep both images, save the recipe under another
project filename such as `machines/new-name.yaml` and build that.

### How does Spwn know a guest is its own?

**By an identity kept with the image's record.** It holds a random mark
Spwn writes in the guest's folder, then the device and the number the disk
gives that folder and the guest's disk file. [Three answers](../hypervisor/contract/hypervisor.ts)
follow, and only the first lets Spwn delete a guest on its own.

| What is read                               | Answer               | What Spwn does                                |
| ------------------------------------------ | -------------------- | --------------------------------------------- |
| The same mark, folder and disk             | It is the same guest | Deletes or replaces it when asked             |
| Another mark, or no record of that guest   | It is another guest  | Never deletes it, whatever is typed           |
| No mark, or the same mark in another place | Nothing is proved    | Deletes it only once a person types it may go |

A restart or a macOS update can number the disk's device again. That alone
changes nothing. A guest moved to another disk or restored from a backup
keeps its mark in another place, so it is no longer proved. An image of
v0.1.0 has no identity at all.

### What if Spwn cannot tell?

**It asks, and only a person answers.** A delete, an update or a build that
would remove such a guest gives `image.unproved` and says how much disk
would go for good. At a terminal the command then asks for the name, and so
does the window. That name counts for the guest shown alone: one swapped in
between is asked about again. A person at the terminal of a paired Mac can
answer too. A script and the nightly clean-up get the refusal, with no
command to copy. To keep the guest, rename it with Tart first.

`spwn images list` holds in `doubt` the mark of that guest, sent back as `seen` with
the name typed, and says the doubt in `unproved`: `unkept` when no identity was
kept, `unread` when it could not be compared. An update answered this way
gives the guest an identity, so it is asked once.

[One verdict](internal/infrastructure/own/verdict.ts) decides for every
route: the delete, the update, the end of an interrupted one and what a
build left.

### Who can hold the name already?

A name held by a machine, or by a guest Spwn did not make, gives
`image.name-held`. So does a machine you renamed to the `build-<image>` a
build needs, in the plan as in the build. Nothing is removed. Use another filename for the recipe
or delete the machine of that name. `macos` and `macos-xcode` have no other
filename, so a guest made by hand under one of them gives `image.occupied`.
Each of these refusals names the guest and gives the full `tart delete`
command that frees its name, for you alone to run. Spwn's guests are not in
the folder a plain `tart` reads, so the command says where they are.

Give `spwn images build` at least one file. The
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
files naming the same image are refused. When you name several files,
each is then judged as its plan judges it. A refusal the plan can see
refuses them all, and no image is made. Builds then run in order. A
failure while an image is made can still leave earlier builds in place.

- Use 1–63 lowercase letters, digits, dots or dashes, beginning with
  a letter or digit. Local builds allow at most 57. Use the project
  filename without its extension or the entire last part of the Library
  name, including any dots. The temporary guests are `build-<image>` and
  `next-<image>`, with dots replaced by dashes. A recipe cannot take a pinned image's name.
- A [recipe](internal/domain/image.ts) needs `vm.image.from`. There is
  no default. A missing base gives `image.no-recipe`. Supply
  `<repository>@sha256:<digest>`. A tag alone fails as `image.unpinned`
  before Tart clones that base, and before any other file you name is
  built.
- `vm.image.bake` names plugins. The reader also accepts `vm.image.system`.
  Other fields under `vm` or `vm.image` are refused. In particular,
  replace `vm.resources`, `vm.lifetime` and `vm.network` with the
  `spwn machines create` flags `--cpus`, `--memory`, `--disk`, `--ephemeral`
  and `--network` as appropriate.
- The [image key](composition.ts) hands the bake list to the plugin
  installer. A nonempty list without that installer fails. A build
  selects the `image` phase. The default `apply` phase skips it.
  [Machinefile commands](../machinefile/contract/inputs.ts) can also
  select `--phase image` explicitly.

## What happens to the build guest?

The engine records the temporary guest before cloning the base. It
boots behind the Mac without shares and applies the image phase there.
The base must support guest commands through Tart's guest agent. The build
[waits for that agent](../machine/internal/infrastructure/own/boot.ts) up to
120 seconds before the image phase asks anything, and Control-C cuts that
wait. One that never answers fails the build on that step. Ordinary
machine listings hide build guests.

A Linux base must hold a user `admin`, `usermod` and `unix_chkpwd`, as Debian
and Ubuntu do: the build closes that login by them, and fails without them.

The base's `admin` account stays on the image. [Linux builds](../machine/internal/infrastructure/own/linux.ts)
take its password away and ask the disk to keep it before stopping, since a
stop is a cut. Before the image is recorded, a machine made from it is
started and [tries the public password itself](../machine/internal/infrastructure/own/linux.ts).
One that is not refused, or does not answer, fails the build, and no image
is left. A macOS image keeps the base login until each machine's [lockdown](../machine/internal/infrastructure/own/lockdown.ts).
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
ends, including on failure. A direct `spwn images build` does not set that
flag. See [fetching specs](specs/image/fetching/).

The [record](internal/infrastructure/own/record.ts) in `machine.images`
survives a normal reset. A fetch writes it before cloning and dates it
after verifying the new guest. The [store](internal/infrastructure/own/store.ts)
requires a matching record, a completion time and a guest at that name
to count an image as present. Built listings skip damaged, misnamed and
incomplete records. `here` and `older` compare the recorded source to the
catalog. `here` alone cannot prove that the local recipe is unchanged.

**A Linux image built before that proof may still open with the public
password.** Its row then has a `repair` and the way `again`, and an update or
a build makes it anew. Machines already made from it are closed at their
[next start](../machine/README.md#does-the-public-password-still-open-a-machine-running-linux).

## What can a failed build leave?

### What does the next request clear by itself?

**An engine that dies during a replacement needs no repair by hand.** The
next update or build of that image looks at what is there. A copy that was
whole takes the image's name. If the old image was already gone, the next
engine [finishes the swap](internal/infrastructure/own/halves.ts) as it
opens. Until then `spwn images list` says the image is `interrupted`, and its
`repair` says what to run. The field `way` holds the same act for a program:
`finish`, `again` or `delete`, the exact image or guest it is about, and the
Machinefile when a build does it. [Both are written from one
value](internal/domain/way.ts). A guest that is not Spwn's has a `repair` and
no `way`.

A guest under `next-<image>` that is not proved to be the copy stops the
update with `image.build-left`, and nothing is removed. Ask again first,
since a read can fail once. If nothing of yours is in it, run
the command its row in `spwn images list` says. It removes that guest alone. A
guest that is not Spwn's is yours to rename or delete with Tart, and its row
gives that command too. `spwn images list` and `doctor` name such a guest even
when no record says anything of it. `spwn needs list` does not, since it reads the
records alone.

**The record is written before Tart clones, and proves nothing by itself.**
Only the identity of the guest, kept in it as soon as Tart answers, does. An
engine that died before that leaves a guest which may be Spwn's or one you
made since. Spwn keeps it: `spwn images list` and `doctor` name it, the next
request is refused, and `spwn images delete` removes it once you type its
name. When no guest was made at all, the record is
[dropped as the engine opens](internal/infrastructure/own/unmade.ts).

**A copy or an image that failed and could not be removed keeps its record,**
with its identity when one was read and no end. It is no image, and the delete its refusal names
frees the name.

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

A guest with another identity, one with no record, or one that runs though
its identity was never kept, proves nothing. Spwn never touches it, since
another channel or a person may have made it. `spwn images list` says it as `interrupted` under its
own name with its `repair`, and `doctor` names it too, as
`spwn needs list` does when a record names it. A build of that image is refused, with `image.build-left` when a record names the guest and
`image.name-held` when none does. The `repair` of that row says how it goes.

### What if the engine dies during a fetch?

**The fetch goes on, and the list says so.** A program of a killed engine
that still works for a build is ended as the next engine opens. A fetch of
an image such as `macos` is left, since you may want it: `spwn images list`
says it as `interrupted`, and `spwn images delete <image>` with its
confirmation ends it and takes back what it brought. A new update or build
of that image ends it too, then starts over. How a fetch is proved to be
Spwn's is in [the hypervisor](../hypervisor/README.md#what-if-the-engine-dies-while-tart-works).

### What needs a delete?

A guest that is there keeps the name. `spwn images delete` removes it with its
record, finished or not, and the guest `build-<image>` an interrupted build
left, which it stops first, when each is proved. A copy beside the image goes too when it is proved. The image's own
guest is never stopped for a delete. A guest no record holds is left alone.
See [who holds a name](internal/infrastructure/own/naming.ts).

The image it was fetched from goes too, when no other image, build or machine
[uses it](internal/infrastructure/own/pulls.ts) and Spwn is proved to
[have fetched it](../hypervisor/README.md#who-fetched-an-image). One that stays
is listed by `spwn storage show`, and `spwn storage free --folder images`
deletes it once nothing uses it. What holds it is [read on the disks](../hypervisor/README.md#which-guests-share-an-image),
never guessed from a name: a guest of another image, or one made before the
fetch, holds nothing. A guest no record names is said by its own name. A
failure there never fails the delete, whose answer says in `download` how
much went, or in `stays` [why it is still here](internal/infrastructure/own/staying.ts).

[Rollback](internal/infrastructure/own/build.ts) checks the build guest
and the final image separately. Each uses its own [receipt](../hypervisor/README.md#what-protects-a-clone-during-cleanup).
A failed observation can be retried once without cancellation. The check
does not repeat a dispatched stop or deletion. A mismatch or continued
uncertainty blocks cleanup with that receipt. Failure to remove a verified
build guest can leave it running with its record retained. Failure to
clean up a fetch can leave a guest behind. Its record stays, so it is no
image and `spwn images list` names it. The next request or `spwn images
delete` removes it when its identity was kept. When it was not, only a delete
whose name you type does.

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
[automatic deletion](../../../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
