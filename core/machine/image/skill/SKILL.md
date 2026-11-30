---
name: image
description: The images a virtual machine is born from, fetched by digest, kept and removed.
---

# image

The images a virtual machine is born from, fetched by digest, kept and removed.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## images list

List the images this build knows, each with whether this Mac holds it.

```sh
spwn-next images list
```

Usage: `spwn-next images list [--json]`

When it fails:

- `image.released` (refused, exit 2): the images of this Mac are still the released Spwn's, so none is fetched or deleted here. Repair: do it from the released Spwn, which keeps the images of this Mac.
- `image.host-failed` (failed, exit 1): the hypervisor or the memory of the engine could not be read or did not do what was asked. Repair: read the cause, then ask again.

## images show

Read one image: its system, its source pinned by digest, and whether this Mac holds it.

```sh
spwn-next images show macos
```

Usage: `spwn-next images show <image> [--json]`

- `<image>`: the image

When it fails:

- `image.no-image` (not-found, exit 2): this build knows no image of that name, or this Mac does not hold it. Repair: name an image as `spwn images list` names it.
- `image.released` (refused, exit 2): the images of this Mac are still the released Spwn's, so none is fetched or deleted here. Repair: do it from the released Spwn, which keeps the images of this Mac.
- `image.host-failed` (failed, exit 1): the hypervisor or the memory of the engine could not be read or did not do what was asked. Repair: read the cause, then ask again.

## images update

Fetch the image named, or each one this Mac holds, by the digest this build pins, unless held at it already.

```sh
spwn-next images update macos
```

Usage: `spwn-next images update [<image>] [--json]`

- `<image>`: the image to fetch; every image this Mac holds when left out

When it fails:

- `image.no-image` (not-found, exit 2): this build knows no image of that name, or this Mac does not hold it. Repair: name an image as `spwn images list` names it.
- `image.running` (refused, exit 2): the image's own guest runs, so it is neither deleted nor fetched again. Repair: stop what runs it, then ask again.
- `image.released` (refused, exit 2): the images of this Mac are still the released Spwn's, so none is fetched or deleted here. Repair: do it from the released Spwn, which keeps the images of this Mac.
- `image.host-failed` (failed, exit 1): the hypervisor or the memory of the engine could not be read or did not do what was asked. Repair: read the cause, then ask again.

## images delete

Delete an image from this Mac; the machines made from it keep their own disks.

```sh
spwn-next images delete macos --confirm macos
```

Usage: `spwn-next images delete <image> [--confirm <image>] [--json]`

- `<image>`: the image
- `--confirm`: type `<image>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `image.no-image` (not-found, exit 2): this build knows no image of that name, or this Mac does not hold it. Repair: name an image as `spwn images list` names it.
- `image.running` (refused, exit 2): the image's own guest runs, so it is neither deleted nor fetched again. Repair: stop what runs it, then ask again.
- `image.released` (refused, exit 2): the images of this Mac are still the released Spwn's, so none is fetched or deleted here. Repair: do it from the released Spwn, which keeps the images of this Mac.
- `image.host-failed` (failed, exit 1): the hypervisor or the memory of the engine could not be read or did not do what was asked. Repair: read the cause, then ask again.
