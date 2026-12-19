# image

The images a virtual machine is born from, fetched or built from a base by digest, kept and removed.

## Owns

- [The image calls](contract/images.ts) and [the catalog on this Mac](internal/application/images.ts).
- [Work in progress](internal/application/fetching.ts) while an image is fetched or built.
- The record that identifies what this Mac holds and the digest it was built or fetched from.

## Never

- Treats the presence of a guest with a matching name as a completed fetch.
- Deletes the disks of machines made from an image when the image is removed.

## Why does the list still say fetching?

A running fetch takes precedence over the stored result.
The engine holds the name until the work ends, even when it fails.
Check [fetching specs](specs/image/fetching/) before changing retries or reporting.
For the difference between a built image and one eligible for Sunday cleanup,
see [automatic deletion](../../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
