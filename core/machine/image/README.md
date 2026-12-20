# image

The images a virtual machine is born from, fetched or built from a base by digest, kept and removed.

## Owns

- [The image calls](contract/images.ts) and [the catalog on this Mac](internal/application/images.ts).
- [Work in progress](internal/application/fetching.ts) while an image is fetched or built.
- The record that identifies what this Mac holds and the digest it was built or fetched from.

## Never

- Treats the presence of a guest with a matching name as a completed fetch.
- Deletes the disks of machines made from an image when the image is removed.

## What does a build need?

A [recipe](internal/domain/image.ts) needs `vm.image.from` with a base
pinned by digest. A tag alone is refused. The file names the image and
cannot take a name reserved for a fetched image. The build applies the
`image` phase on a temporary guest. A bare `spwn images build` can rebuild
previous recipes whose file changed or whose guest is missing. It runs
without a confirmation prompt.

## Why does the list still say fetching?

A running fetch takes precedence over the stored result.
The engine holds the name until the work ends, even when it fails.
Check [fetching specs](specs/image/fetching/) before changing retries or reporting.

## What can a failed build leave?

A failed clone can leave a guest that the operation cannot prove it owns.
[Rollback](internal/infrastructure/own/build.ts) checks the build guest and
the final image separately. If cleanup cannot remove a verified build guest,
its record can remain and it may still be running. Inspect the reported name
before retrying. An unfinished record alone does not authorize removal.
See [cleanup and retry cases](specs/image/build/).

Manual `images delete` requires the image name as confirmation and refuses
a running image guest. For the difference between a built image and one eligible for Sunday cleanup,
see [automatic deletion](../../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
