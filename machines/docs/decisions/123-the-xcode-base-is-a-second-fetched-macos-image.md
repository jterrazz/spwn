# ADR-123: The Xcode base is a second fetched macOS image

**Status:** Proposed
**Date:** 2026-11-30

Proposed by an agent, from the plan of the fleet programme's eighth lot (2026-11-29); the owner has not read this record. His word it carries out, 2026-11-29: macOS development VMs start from the Cirrus Labs image that already carries Xcode, and the licence line of his Machinefile is dropped.

Builds on [ADR-084](084-base-macos-is-fetched-from-cirrus-labs-pinned-by-digest.md), which fetches `base-macos` from a pinned digest, on [ADR-087](087-a-fetched-macos-guest-takes-its-key-at-its-first-login.md) and [ADR-120](120-a-vms-user-is-its-images-recorded-per-vm.md), whose lockdown locks the image's own `admin`, and on [ADR-122](122-a-macos-machinefiles-vm-is-its-fetched-base-by-its-pin.md), which matches a macOS Machinefile to a fetched image by its pin.

## Context

`base-macos` carries no Xcode. Installing it into a VM needs the App Store, an Apple ID and a licence click, none of which a Machinefile can give without the owner at a screen. Cirrus Labs publishes `macos-tahoe-xcode`, a CI image of the same macOS with Xcode 27.2, its licence accepted and its simulators installed, and the same `admin`/`admin` login as `macos-tahoe-base`.

Three ways were weighed. Accepting any registry reference as `--image` gives a disk with no known login and no lockdown, and a macOS guest of Machines is a known image, locked. Installing Xcode into `base-macos` needs the Apple ID and the licence the owner withdrew the same day. The third is the decision.

## Decision

1. **`base-macos-xcode` is a second built-in image Machines only fetches**, named after its built-in Machinefile, which extends `base-macos` and pins `ghcr.io/cirruslabs/macos-tahoe-xcode` by the digest of its `27.2` tag. It inherits `base-macos`'s network, apps and settings, and says its own system version and its own resources, its disk 140 GB, the image's.
2. **It is locked as `base-macos` is**, by the same first login, and its VMs are its `admin`.
3. **An image Machines only fetches never enters the catalogue open.** The catalogue is refused when such an image's upstream is not pinned by digest or when it carries no first login; a new pin is a commit, never a tag.
4. **The catalogue says nothing of what the image carries.** No key tells that Xcode is in it: a Machinefile that extends it does not list `xcode`, so nothing it says is false.
5. **A macOS Machinefile names its base by what it extends**, as ADR-122 matches it: one that extends `base-macos-xcode` is a clone of it, its record names it, and a base not fetched is said with its own `station images update`.
6. **A workspace of a fetched image takes at least the disk that image's Machinefile gives it.** A clone's disk only grows, so a create asking less is refused before anything is cloned, `machines.too-little-disk`, naming that disk. The floor is the Machinefile's, the one size the catalogue knows before a clone: for `base-macos-xcode` it is the image's own 140 GB; for `base-macos` it is 80 GB, above the 50 GB its upstream holds, so a workspace of it under 80 GB, which a clone could hold, is refused too. A server is not judged by it: its unasked disk is a server's own 50 GB.

## Consequences

- `station images` lists both macOS bases, and `station images update base-macos-xcode` fetches about 70.8 GB.
- A Machinefile of a macOS system that names another disk is still told to extend `base-macos`, the plain base.
- Choosing an Xcode version, and an image that says which apps it carries, are left to the engine that replaces this one.

## What is not proved

The stories run over the fake world. On a real guest of the pinned image, each of these is still to be read: that `xcodebuild -version` and `-license check` still answer once the lockdown deleted the login keychain and changed the password; that the simulators run over ssh with no GUI login; and what the image carries that the lockdown does not close (other accounts, sudoers files, listening daemons, `buildkite-agent`).

HYPOTHESIS (2026-11-29): `tart set --disk-size` under a clone's disk fails rather than shrinks it. Settles it: that command on a throwaway clone of the image. Decision 6 holds either way; it decides whether a server of a fetched image asked under its disk fails at its resize or is cut.
