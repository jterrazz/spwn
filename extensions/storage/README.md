# storage

See what a machine keeps, free what it can rebuild, and erase or move what the home of This Mac keeps.

## Owns

- [Disk readings and cleanup](contract/storage.ts) for a machine.
- [Moving and erasing](contract/acts.ts) data left by a tool in the home of This Mac.
- The distinction between the machine's disk and images held by the host.

## Never

- Counts the host's collection of images as a guest's collection.
- Treats consent to free rebuildable data as permission to erase a tool's data.

## Which operation am I changing?

| Operation     | Boundary                                                                                      | Proof                                |
| ------------- | --------------------------------------------------------------------------------------------- | ------------------------------------ |
| Show          | [Disk reader](internal/application/disk.ts)                                                   | [Usage](specs/storage/usage/)        |
| Free          | Names rebuildable data and needs a yes                                                        | [Cleanup](specs/storage/free/)       |
| Move or erase | [Local home operations](internal/application/acts.ts) require the plugin name as confirmation | [Local actions](specs/storage/acts/) |

A move reads the new location from the tool's settings.
Use [guest specs](specs/storage/guest/) to check which operations a guest can offer.
