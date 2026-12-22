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

| Command after `spwn`                  | Effect                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| `images update macos`                 | Fetch the pinned image at an unused name. A different local digest blocks the update.       |
| `images update`                       | Check only the pinned images this Mac already holds.                                        |
| `images update ubuntu-24.04`          | Build the missing Library image. A changed recipe needs a new name.                         |
| `images build @spwn/ubuntu-24.04`     | Build from the named Library file if the name is free.                                      |
| `images build machines/dev.yaml`      | Build `dev` from the current project if the name is free.                                   |
| `images delete macos --confirm macos` | Remove this Mac's image. Type the image name again. Machines made from it keep their disks. |

**Build and update refuse to replace an image in place.** Even a stopped
guest and its saved record cannot be switched together across a crash.
Review the digest in `vm.image.from` and the bake list, save the recipe
under an unused project filename such as `machines/new-name.yaml` and run
`spwn images build machines/new-name.yaml`. Check the result with
`spwn images show new-name`. Pinned fetches have fixed names. Keep the
original until you have verified the separate image.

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
  name, including any dots. The temporary guest is `build-<image>` with
  dots replaced by dashes. A recipe cannot take a pinned image's name.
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

A guest occupying the build name blocks the build. Either a guest or
a record at the image name blocks a new build or fetch, including a
record left by an interrupted operation. A failed clone can leave a guest requiring
manual review. Neither a provisional record nor a guest newly appearing
at a name permits rollback to delete it.

[Rollback](internal/infrastructure/own/build.ts) checks the build guest
and the final image separately. Each uses its own [receipt](../hypervisor/README.md#what-protects-a-clone-during-cleanup).
A failed observation can be retried once without cancellation. The check
does not repeat a dispatched stop or deletion. A mismatch or continued
uncertainty blocks cleanup with that receipt. Failure to remove a verified
build guest can leave it running with its record retained. Failure to
clean up a fetch can leave a guest or record behind. Inspect the reported
name before retrying.

**A completed record can outlive the guest it described.** A missing
or different fetched guest can cause a read to withdraw its saved
identity. A replacement at that name can still count as present.
Manual deletion can ask Tart to delete by name without
a live receipt. A running guest can cause Tart to refuse that request.
Check for a reused name even when the listing looks current.

See [cleanup and retry cases](specs/image/build/). Tests with doubles
do not establish that a real Mac can fetch or build a large image.
For the separate rules governing unused fetched system images, see
[automatic deletion](../../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
