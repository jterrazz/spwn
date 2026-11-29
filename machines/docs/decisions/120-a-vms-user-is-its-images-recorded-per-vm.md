# ADR-120: A VM's user is its image's, recorded per VM

**Status:** Proposed
**Date:** 2026-11-29

Proposed by an agent, on the owner's ruling of 2026-11-29 ("admin verrouillé pour toute nouvelle VM, macOS et Linux ; mes deux VM Linux gardent leur utilisateur jusqu'à reconstruction"); the owner has not read this record.

Amends [ADR-087](087-a-fetched-macos-guest-takes-its-key-at-its-first-login.md), whose lockdown made a VM user and retired `admin`, [ADR-044](044-an-image-is-baked-from-its-machinefile.md), whose build made a user and removed the base's, and [ADR-015](015-preferences-json.md), whose `machines` family held a `vm_user` group.

## Context

Every VM of a Mac was reached as one user, a setting: `vm_user` in `preferences.json`, else that Mac's account. A Linux image was built with that user in it and the base's `admin` removed; a fetched macOS guest's lockdown made that user and closed `admin`.

The Xcode image keeps its toolchain (Flutter, CocoaPods, fastlane, the Android SDK) in `admin`'s home and PATH, so a user the lockdown makes finds none of it. And one setting cannot be true of every VM: a VM made under another value keeps the user it was made with, whatever the setting says since.

## Decision

1. **A VM's user is its image's own account, `admin`.** Machines makes no user in a guest and removes none, on macOS and on Linux.
2. **That account is locked.** sshd's password, keyboard-interactive and root logins are off, checked as `sshd -T` reads them; its password is made random in the guest and never kept; its authorized keys are the image key alone, and root holds none. On macOS the auto-login and Screen Sharing are off too, the image's login keychain is deleted (a changed password does not change the one a keychain opens by, so it would keep what the VM stores under the image's published password; the VM then has no login keychain until a tool makes one), the host keys are made again, and the marker is written last ([ADR-118](118-a-macos-guest-reaches-the-lan-only-from-a-lockdown-read-on-that-start.md) reads it). On Linux the lock is part of the image's build.
3. **The account keeps a passwordless sudo, by a rule of Machines' own**, `/etc/sudoers.d/60-station-user`. The engine sets a guest up through `sudo -n`, and the account's password is one nobody holds, so a sudo that asks for it is a sudo nobody can use. The image's own rule is removed once Machines' is read, so the grant is one named file that is checked, not whatever the image ships.
4. **The user is a fact of the VM's record**, written by its create from its image: `admin` for an image that carries a lockdown, else what its image version's record names. Every dial, ssh block and ssh command reads it there. A VM of another Mac is reached as the user that Mac's answer names, kept with the VM as last seen.
5. **A record that names no user reads as its Mac's account.** It was written before users were recorded, when every VM of a Mac was made as `vm_user`, which `station init` set to that Mac's account. No migration runs: the record gains that user at its next save, and a user a record names is never replaced by a save. An image version's record reads the same way, so a VM made from an image built before is recorded as the user that image holds.
6. **`vm_user` leaves the product.** A `preferences.json` that still sets it is not read and not rewritten: every command says the key, and to delete the line. The one case the rule of 5 would read wrongly, a `vm_user` set by hand to another name than the Mac's account, is said in that same message, with the record key that cures it.
7. **A lockdown never locks a VM as a user it does not hold.** A macOS VM whose record names another user than `admin` and whose lockdown is asked again is stopped, its cause `make it again`.

## Consequences

- The owner's existing VMs keep their user and stay reachable; a rebuilt image and a VM made from it are `admin`.
- Every Mac's `preferences.json` that holds `vm_user` stops every command until the line is deleted, by hand: Machines never rewrites that file.
- The checks of a VM user's name (`CheckVMUser`, the guest's uid rules, the refusals of a create, a start, a restart and a build) are gone with the setting: the one name is the catalogue's.
- The closed list of what blocks a VM loses `vm-user`, which no peer may read as possible any more. No release carries state revision 2 yet (the newest tag, `v0.21.0-alpha.4`, is at 1), so the change is taken into revision 2 and its record generated anew, as [the API reference](../reference/api.md#what-raises-the-revision) rules; a window and an engine on revisions 1 and 2 refuse each other, by the verdict, until both are updated.
- The retired key is said by a rule of its own (`apps/engine/wire/retired.go`), the one set of such rules; the retired `tailnet` key is still dropped in silence at the next write, as before.

## What is not proved

Both scripts are proved by the order and presence of their lines and over the fake world, never in a guest. On a real macOS guest and a real Linux build, each of these is still to be read: the default password refused over ssh, the key accepted, `sudo -n` answering, the marker present, no auto-login after a reboot, and that the Xcode image's tools still sign and build once `admin` has no login keychain.
