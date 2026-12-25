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

- `image.host-failed` (failed, exit 1): Spwn could not read or update the images on this Mac. Repair: check the reported cause and run `spwn doctor` before trying again.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## images show

Read one image: its system, its source pinned by digest, and whether this Mac holds it.

```sh
spwn-next images show macos
```

Usage: `spwn-next images show <image> [--json]`

- `<image>`: the image

When it fails:

- `image.no-image` (not-found, exit 2): this build knows no image of that name, or this Mac does not hold it. Repair: name an image as `spwn images list` names it.
- `image.host-failed` (failed, exit 1): Spwn could not read or update the images on this Mac. Repair: check the reported cause and run `spwn doctor` before trying again.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## images update

Fetch the image named, or each one this Mac holds, at the digest this build pins, or build it from its Library file. One already current is left alone. A new copy is made beside the old one, which goes only once the new one is whole.

```sh
spwn-next images update macos
```

Usage: `spwn-next images update [<image>] [--plan] [--json]`

- `<image>`: the image to fetch; every image this Mac holds when left out
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `image.no-image` (not-found, exit 2): this build knows no image of that name, or this Mac does not hold it. Repair: name an image as `spwn images list` names it.
- `image.no-recipe` (refused, exit 2): Spwn could not read an image recipe from this Machinefile. Repair: check the path under `machines/` and set `vm.image.from` to a base image pinned by digest.
- `image.unpinned` (refused, exit 2): the base a Machinefile's `vm.image.from` names is no `<repository>@sha256:<digest>`, so nothing is fetched. Repair: name the base by its digest, never by a tag that moves.
- `image.build-failed` (failed, exit 1): a build step failed, and an image or a build guest may remain. Repair: resolve the reported cause, then build again; an image held before is as it was. If the name is said occupied, `spwn images delete <image> --confirm <image>` removes what was left.
- `image.build-left` (refused, exit 2): a guest has the name Spwn makes this image in, and Spwn cannot prove that it made that guest, so nothing was removed. Repair: read what `spwn images list` says of that guest.
- `image.running` (refused, exit 2): the image's own guest runs, so it is neither deleted nor replaced. Repair: stop what runs it, then ask again.
- `image.occupied` (refused, exit 2): something that is not a whole image Spwn made has that name on this Mac, so nothing was deleted or replaced. Repair: read what `spwn images list` says of that name, then ask again; the machines made from an image keep their own disks.
- `image.unproved` (refused, exit 2): Spwn cannot tell whether it made that guest, so it deletes nothing until a person types its name for that. Repair: rename that guest with Tart first, to keep it; at a terminal or in the window, Spwn asks its name.
- `image.no-room` (refused, exit 2): the new image is made beside the old one, and this Mac has no room for both at the most the new one may take, so nothing was fetched and the old one is as it was. Repair: free disk space, then ask again. To go without the image meanwhile, choose `spwn images delete <image> --confirm <image>` first; if what follows fails, no image is left.
- `image.name-held` (refused, exit 2): a machine, or a guest Spwn did not make, has the name this image needs, so nothing was made or removed. Repair: give the Machinefile another filename; if a machine has that name, `spwn machines delete <machine> --confirm <machine>` frees it, and if another image has it, `spwn images delete <image> --confirm <image>` does.
- `image.cancelled` (refused, exit 2): it was cancelled before its image was in place: what it had made was removed, and an image already held under that name is as it was. Repair: ask again when you want it.
- `image.cancelled-left` (refused, exit 2): it was cancelled before its image was in place, and what is named here may remain; an image already held under that name is as it was. Repair: run `spwn images delete <guest> --confirm <guest>` with the guest named; if Spwn did not make it, the refusal says the command that removes it. A record left alone goes when you ask again.
- `image.host-failed` (failed, exit 1): Spwn could not read or update the images on this Mac. Repair: check the reported cause and run `spwn doctor` before trying again.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## images build

Build from one or more Machinefiles with a digest pinned in `vm.image.from`. An image already held under that name is replaced only once the new one is whole.

```sh
spwn-next images build @spwn/ubuntu-24.04
```

Usage: `spwn-next images build <machinefile...> [--plan] [--json]`

- `<machinefile...>`: Library names or clean paths under machines/ relative to the current CLI directory, separated by spaces
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `image.no-recipe` (refused, exit 2): Spwn could not read an image recipe from this Machinefile. Repair: check the path under `machines/` and set `vm.image.from` to a base image pinned by digest.
- `image.unpinned` (refused, exit 2): the base a Machinefile's `vm.image.from` names is no `<repository>@sha256:<digest>`, so nothing is fetched. Repair: name the base by its digest, never by a tag that moves.
- `image.build-failed` (failed, exit 1): a build step failed, and an image or a build guest may remain. Repair: resolve the reported cause, then build again; an image held before is as it was. If the name is said occupied, `spwn images delete <image> --confirm <image>` removes what was left.
- `image.build-left` (refused, exit 2): a guest has the name Spwn makes this image in, and Spwn cannot prove that it made that guest, so nothing was removed. Repair: read what `spwn images list` says of that guest.
- `image.running` (refused, exit 2): the image's own guest runs, so it is neither deleted nor replaced. Repair: stop what runs it, then ask again.
- `image.occupied` (refused, exit 2): something that is not a whole image Spwn made has that name on this Mac, so nothing was deleted or replaced. Repair: read what `spwn images list` says of that name, then ask again; the machines made from an image keep their own disks.
- `image.unproved` (refused, exit 2): Spwn cannot tell whether it made that guest, so it deletes nothing until a person types its name for that. Repair: rename that guest with Tart first, to keep it; at a terminal or in the window, Spwn asks its name.
- `image.no-room` (refused, exit 2): the new image is made beside the old one, and this Mac has no room for both at the most the new one may take, so nothing was fetched and the old one is as it was. Repair: free disk space, then ask again. To go without the image meanwhile, choose `spwn images delete <image> --confirm <image>` first; if what follows fails, no image is left.
- `image.name-held` (refused, exit 2): a machine, or a guest Spwn did not make, has the name this image needs, so nothing was made or removed. Repair: give the Machinefile another filename; if a machine has that name, `spwn machines delete <machine> --confirm <machine>` frees it, and if another image has it, `spwn images delete <image> --confirm <image>` does.
- `image.cancelled` (refused, exit 2): it was cancelled before its image was in place: what it had made was removed, and an image already held under that name is as it was. Repair: ask again when you want it.
- `image.cancelled-left` (refused, exit 2): it was cancelled before its image was in place, and what is named here may remain; an image already held under that name is as it was. Repair: run `spwn images delete <guest> --confirm <guest>` with the guest named; if Spwn did not make it, the refusal says the command that removes it. A record left alone goes when you ask again.
- `image.host-failed` (failed, exit 1): Spwn could not read or update the images on this Mac. Repair: check the reported cause and run `spwn doctor` before trying again.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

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
- `image.build-left` (refused, exit 2): a guest has the name Spwn makes this image in, and Spwn cannot prove that it made that guest, so nothing was removed. Repair: read what `spwn images list` says of that guest.
- `image.running` (refused, exit 2): the image's own guest runs, so it is neither deleted nor replaced. Repair: stop what runs it, then ask again.
- `image.occupied` (refused, exit 2): something that is not a whole image Spwn made has that name on this Mac, so nothing was deleted or replaced. Repair: read what `spwn images list` says of that name, then ask again; the machines made from an image keep their own disks.
- `image.unproved` (refused, exit 2): Spwn cannot tell whether it made that guest, so it deletes nothing until a person types its name for that. Repair: rename that guest with Tart first, to keep it; at a terminal or in the window, Spwn asks its name.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `image.host-failed` (failed, exit 1): Spwn could not read or update the images on this Mac. Repair: check the reported cause and run `spwn doctor` before trying again.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
