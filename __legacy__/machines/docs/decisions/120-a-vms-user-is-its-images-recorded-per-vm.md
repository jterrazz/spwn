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
2. **That account is locked.** sshd's password, keyboard-interactive and root logins are off, checked as `sshd -T` reads them; no password opens it (on Linux the password is locked, no secret made; on macOS it is made random in the guest and never kept, on `dscl`'s command line for the instant of that call, where only processes already running as that account or root read it); its authorized keys are the image key alone, and root holds none. On macOS the auto-login and Screen Sharing are off too, the image's login keychain is deleted (a changed password does not change the one a keychain opens by, so it would keep what the VM stores under the image's published password; the VM then has no login keychain until a tool makes one), the host keys are made again, and the marker is written last ([ADR-118](118-a-macos-guest-reaches-the-lan-only-from-a-lockdown-read-on-that-start.md) reads it). On Linux the lock is part of the image's build, its marker (`/var/lib/station/locked`) written last and read by the build's cleanup, which refuses an image without it.
3. **The account keeps a passwordless sudo, by a rule of Machines' own**, `/etc/sudoers.d/60-station-user`. The engine sets a guest up through `sudo -n`, and the account's password is one nobody holds, so a sudo that asks for it is a sudo nobody can use. The image's own rule is removed once Machines' is read, so the grant is one named file that is checked, not whatever the image ships.
4. **The user is a fact of the VM's record**, written by its create from its image: `admin` for an image that carries a lockdown, else what its image version's record names. Every dial, ssh block and ssh command reads it there. A VM of another Mac is reached as the user that Mac's answer names, kept with the VM as last seen.
5. **A record that names no user reads as its Mac's account.** It was written before users were recorded, when every VM of a Mac was made as `vm_user`, which `station init` set to that Mac's account. No migration runs: the record gains that user at its next save, and a user a record names is never replaced by a save. An image version's record reads the same way, so a VM made from an image built before is recorded as the user that image holds. "Names no user" is a version of the file, never an absence: a VM's record that names its user is version 3 and an image's version 2, each of which a station that knows no user refuses as newer and never rewrites; the version before is read as naming none whatever it holds; and a record at the new version without a user is refused. So no build can strip a user and have it read back as the Mac's account.
6. **`vm_user` leaves the product, and stops nothing.** A `preferences.json` that still sets it is read as if it did not: the key is said, as one need wherever needs are shown (the file, the key, why, "delete that line") and as one warning line on stderr by every command, and every write keeps that line of his as it stands.
7. **A lockdown never locks a VM as a user it does not hold.** A macOS VM whose record names another user than `admin` and whose lockdown is asked again is stopped, its cause `make it again`.

## Consequences

- The owner's existing VMs keep their user and stay reachable; a rebuilt image and a VM made from it are `admin`.
- A Mac's `preferences.json` that holds `vm_user` keeps working and says so until the line is deleted, by hand. A VM made under a `vm_user` that was not its Mac's account is then dialed as the wrong user until its record names it.
- After its first restart a macOS VM has no desktop session: the auto-login is gone and nobody holds `admin`'s password.
- A station older than this one refuses the records this one writes, a VM's and an image's, by their version: both Macs are updated together.
- The checks of a VM user's name (`CheckVMUser`, the guest's uid rules, the refusals of a create, a start, a restart and a build) are gone with the setting: the one name is the catalogue's.
- The closed list of what blocks a VM loses `vm-user`, which earlier builds of state revision 2 still send. No release carries revision 2, so it is rebuilt in place, as [the API reference](../reference/api.md#what-raises-the-revision) rules. The owner's Macs run builds of `main` that speak the earlier revision 2: such a build and this one judge each other fit, and the member one sends is acted on by no reader of the other (a VM's verdict reads `local-network` alone, the window and the menu bar do not read the field), so nothing is misread.
- The retired keys are one set (`apps/engine/wire/retired.go`); the retired `tailnet` key is not in it and is still dropped in silence at the next write, as before.

## What is not proved

Both scripts are proved by the order and presence of their lines and over the fake world, never in a guest. On a real macOS guest and a real Linux build, each of these is still to be read: the default password refused over ssh, the key accepted, `sudo -n` answering, the marker present, no auto-login after a reboot, and that the Xcode image's tools still sign and build once `admin` has no login keychain.

Two security items stay open, each its own lot:

- **The macOS account's random password is on a command line.** `dscl . -passwd` takes it as an argument, so every process of the guest can read it for the instant of that call. An account with no password at all, which the key alone reaches, was not tried: it needs a real guest to say what it breaks.
- **The first dial of a fetched macOS guest accepts any new host key**, and the key then kept is the one that session printed; the same session reads the lockdown's marker. Whether a hostile VM behind the same Mac's NAT can answer in the guest's place at that dial is not settled.
