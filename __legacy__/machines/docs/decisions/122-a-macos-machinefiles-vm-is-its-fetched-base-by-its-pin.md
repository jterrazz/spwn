# ADR-122: A macOS Machinefile's VM is its fetched base, by its pin

**Status:** Proposed
**Date:** 2026-11-29

Proposed by an agent, from the plan of the fleet programme's second lot (2026-11-29); the owner has not read this record.

Builds on [ADR-084](084-base-macos-is-fetched-from-cirrus-labs-pinned-by-digest.md), which fetches `base-macos` from a pinned digest and defers a macOS recipe, and on [ADR-118](118-a-macos-guest-reaches-the-lan-only-from-a-lockdown-read-on-that-start.md) and [ADR-120](120-a-vms-user-is-its-images-recorded-per-vm.md), whose lockdown is read from a VM's image.

## Context

`machines create --from <machinefile>` made the image named after the file, built with the recipe of the file's system. Machines has a recipe for Ubuntu and Debian and none for macOS, so a macOS Machinefile had no image and its create answered `unknown image`. A fleet's macOS machine file could not be made into its VM.

What locks a macOS guest is decided by its image: the lockdown a VM owes, and whether its start runs behind its Mac first, are read from the image its record names. An image named after the owner's file would make that read depend on a file he edits, moves or deletes.

Three ways were weighed. A macOS image per file needs the recipe ADR-084 defers. Cloning the fetched image of the file's system, whatever disk the file names, makes a file that names another `vm.image.from` silently get `base-macos`, and becomes ambiguous the day a second macOS image is fetched. The third is the decision.

## Decision

1. **A macOS Machinefile makes no image. Its VM is a clone of the image Machines only fetches whose pinned upstream is the file's merged `vm.image.from`.** A file that extends `base-macos` and says no `vm.image.from` inherits its pin, so it names `base-macos`.
2. **The match is digest for digest.** A reference no sha256 digest pins names no fetched image, and neither does another digest, a tag, or the upstream of an image Machines builds. Such a file is refused before anything is made, exit 2, `machines.unknown-image` with the fetched image of its system in `detail.extends`: Machines clones no macOS disk but the one whose digest it pinned and whose lockdown it carries.
3. **The VM's record names the built-in image, and the file as its Machinefile.** The lockdown gate, the fetch hint, the VM's user and its kind are read from `base-macos`, never from the owner's file: a file gone or changed after the create changes none of them.
4. **Everything else of the file is taken as for any Machinefile**: its name for a fleet's machine file, its `vm` lifetime, resources and network, and its boot phase and whole apply, run in the guest once its lockdown's marker was read.
5. **Nothing is built.** `images build` of a macOS Machinefile is refused as `base-macos`'s is, and an image not fetched yet is said with `station images update base-macos`.

## Consequences

- `catalog.Image` carries its built-in Machinefile's `vm.image.from` as `Upstream`, compiled into the built-in table; a Machinefile's merged `vm.image.from` reaches the create as `Template.From`.
- A macOS file that inherits `network: bridged` from `base-macos` takes ADR-118's two boots at every start, like `--image base-macos --network bridged`.
- When `base-macos` moves to a new digest, a file that pins the old one by hand is refused; a file that only extends `base-macos` follows it.
- A second fetched macOS image is one more row of the catalogue, told apart by its pin with no new rule.

## What is not proved

The stories run over the fake world, whose macOS guest is a slice that takes the files a create copies in and bakes nothing. On a real macOS guest each of these is still to be read: the boot phase's copy and `station machinefile apply` running as `admin` after the lockdown, Homebrew installing the file's apps there, and what the engine's mount step, written for a Linux guest's `/etc/fstab`, leaves in `daemon.log` at each connection to a macOS VM made from a Machinefile. `vm.mounts` in a macOS Machinefile is not handled by this decision.

The pin a file is matched against is the catalogue's, and the version of the fetched image a Mac holds is cloned for a Machinefile only when its record's upstream is that pin; one fetched under another pin is refused, with the update that fetches the pin's own version. A pin that moves while its version stays leaves that refusal with no gesture: an update fetches only a newer version, and the newest held is never deleted. `machines create --image base-macos`, which names no Machinefile, is not compared: the worlds its stories stand on hold a `base-macos` whose record names no upstream.

A Machinefile that says a Linux system and names `base-macos`'s pin is still read as a Linux image to build, as before this decision: `images build` would clone that disk as its build VM. What that build does on a macOS disk was not run, and this record does not settle it.
