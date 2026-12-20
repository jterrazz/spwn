# storage

See what a machine keeps, free what it can rebuild, and erase or move what the home of This Mac keeps.

In this build, `--on` selects the home for cleanup, erase and move.
On This Mac cleanup needs both `--folder .cache` and bare `--yes`.
On a guest, `--folder .cache` does not narrow cleanup to that folder.

## Owns

- [Disk readings and cleanup](contract/storage.ts) for a machine.
- [Moving and erasing](internal/application/acts.ts) data in the selected home.
- The distinction between the machine's disk and images held by the host.

## Never

- Counts the host's collection of images as a guest's collection.
- Treats consent to free rebuildable data as permission to erase a tool's data.

## What will a cleanup remove?

Check `spwn storage show --on dev` first. The [usage report](specs/storage/usage/)
can list folders it could not size. The [cleanup command](internal/application/disk.ts)
uses a fixed list even if a measurement failed.

| Target of `storage free`   | Required approval                               | Folders removed under that user's home                              |
| -------------------------- | ----------------------------------------------- | ------------------------------------------------------------------- |
| This Mac                   | Both `--folder .cache` and bare `--yes`         | The whole `.cache`, shared by the user's programs                   |
| A guest such as `--on dev` | Bare `--yes`, with or without `--folder .cache` | `.cache`, `.npm/_cacache` and `Library/Developer/Xcode/DerivedData` |

The Machinefile key `storage` can also plan this cleanup when free space falls
below the requested amount. That step uses the same folders on each target.
Review it when [approving or scheduling work](../../docs/guides/approve-a-change.md).

## What do erase and move change?

Both require the plugin name typed again as `--confirm <plugin>`. Check the
machine and [folders](contract/acts.ts) before confirming. For example,
`spwn storage erase npm --on dev --confirm npm` targets the guest's **whole** `.npm`.
`storage move npm` reads `cache` from that user's `.npmrc`. The destination must
be under the home and separate from the source. A move refuses links along
the paths and an occupied destination. It will not merge two folders.

See the [cleanup](specs/storage/free/), [home operation](specs/storage/acts/)
and [guest](specs/storage/guest/) cases.
