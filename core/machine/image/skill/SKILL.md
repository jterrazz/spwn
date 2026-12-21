---
name: image
description: The images a virtual machine is born from, fetched or built from a base by digest, kept and removed.
---

# image

The images a virtual machine is born from, fetched or built from a base by digest, kept and removed.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## images list

List the images this build knows, each with whether this Mac holds it.

```sh
spwn-next images list
```

Usage: `spwn-next images list [--json]`

When it fails:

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
- `image.host-failed` (failed, exit 1): the hypervisor or the memory of the engine could not be read or did not do what was asked. Repair: read the cause, then ask again.

## images update

Fetch the image named, or each one this Mac holds, by the digest this build pins, unless held at it already; an image of the Library is built from its file instead, unless built from it as it reads now.

```sh
spwn-next images update macos
```

Usage: `spwn-next images update [<image>] [--json]`

- `<image>`: the image to fetch; every image this Mac holds when left out

When it fails:

- `image.no-image` (not-found, exit 2): this build knows no image of that name, or this Mac does not hold it. Repair: name an image as `spwn images list` names it.
- `image.no-recipe` (refused, exit 2): the Machinefile makes no image: it cannot be read, it says no `vm.image.from` or a word of `vm` a build does not read, or its name is no image's. Repair: name a Machinefile whose `vm.image.from` names the base its image starts from.
- `image.unpinned` (refused, exit 2): the base a Machinefile's `vm.image.from` names is no `<repository>@sha256:<digest>`, so nothing is fetched. Repair: name the base by its digest, never by a tag that moves.
- `image.build-failed` (failed, exit 1): a build step failed and an image, build guest or record may remain for manual recovery. Repair: read the cause, then build again.
- `image.running` (refused, exit 2): the image's own guest runs, so it is neither deleted nor fetched again. Repair: stop what runs it, then ask again.
- `image.host-failed` (failed, exit 1): the hypervisor or the memory of the engine could not be read or did not do what was asked. Repair: read the cause, then ask again.

## images build

Build from one or more Machinefiles with a digest pinned in `vm.image.from`. Can replace a stopped image without confirmation.

```sh
spwn-next images build @spwn/ubuntu-24.04
```

Usage: `spwn-next images build <machinefile...> [--json]`

- `<machinefile...>`: Library names or clean paths under machines/ relative to the current CLI directory, separated by spaces

When it fails:

- `image.no-recipe` (refused, exit 2): the Machinefile makes no image: it cannot be read, it says no `vm.image.from` or a word of `vm` a build does not read, or its name is no image's. Repair: name a Machinefile whose `vm.image.from` names the base its image starts from.
- `image.unpinned` (refused, exit 2): the base a Machinefile's `vm.image.from` names is no `<repository>@sha256:<digest>`, so nothing is fetched. Repair: name the base by its digest, never by a tag that moves.
- `image.build-failed` (failed, exit 1): a build step failed and an image, build guest or record may remain for manual recovery. Repair: read the cause, then build again.
- `image.running` (refused, exit 2): the image's own guest runs, so it is neither deleted nor fetched again. Repair: stop what runs it, then ask again.
- `image.host-failed` (failed, exit 1): the hypervisor or the memory of the engine could not be read or did not do what was asked. Repair: read the cause, then ask again.

## images delete

Delete an image from this Mac; the machines made from it keep their own disks.

```sh
spwn-next images delete macos --confirm macos
```

Usage: `spwn-next images delete <image> [--confirm <image>] [--json]`

- `<image>`: the image
- `--confirm`: type `<image>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `image.no-image` (not-found, exit 2): this build knows no image of that name, or this Mac does not hold it. Repair: name an image as `spwn images list` names it.
- `image.running` (refused, exit 2): the image's own guest runs, so it is neither deleted nor fetched again. Repair: stop what runs it, then ask again.
- `image.host-failed` (failed, exit 1): the hypervisor or the memory of the engine could not be read or did not do what was asked. Repair: read the cause, then ask again.
