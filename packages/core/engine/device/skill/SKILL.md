---
name: device
description: Who holds a key this Mac paired with: the book, its seal, pairing and forgetting.
---

# device

Who holds a key this Mac paired with: the book, its seal, pairing and forgetting.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## devices list

List paired devices by name and key fingerprint and outbound SSH routes to linked Macs.

```sh
spwn-next devices list
```

Usage: `spwn-next devices list [--json]`

When it fails:

- `device.rolled-back` (failed, exit 1): the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted. Repair: quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since.

## devices show

Show one device, or this Mac when none is named: its name, its key's fingerprint and never its key, its channels.

```sh
spwn-next devices show phone
```

Usage: `spwn-next devices show [<device>] [--json]`

- `<device>`: a device's name, as devices list says it; this Mac when none is named

When it fails:

- `device.unknown` (not-found, exit 2): this Mac paired no device of that name. Repair: run `spwn devices list` to read the name of each device.
- `device.rolled-back` (failed, exit 1): the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted. Repair: quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since.

## devices pair

Let a device in by its public key, asking you at this Mac each time; nothing reaches this Mac before you accept.

```sh
spwn-next devices pair phone --key 'ssh-ed25519 AAAA...'
```

Usage: `spwn-next devices pair <name> [--key <key>] [--channels <channels>] [--plan] [--json]`

- `<name>`: the name this Mac gives the device
- `--key`: the device's public key line, its type then its base64; never a private key
- `--channels`: the channels it may use, comma separated, each a family of calls; every channel when none
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `device.bad-name` (refused, exit 2): a device is named with small letters, digits and dashes, a letter first, 63 at most. Repair: name the device again, as `phone` or `mini`.
- `device.bad-key` (refused, exit 2): what --key holds is not a public key line Spwn pairs by, `ecdsa-sha2-nistp256` or `ssh-ed25519` then its base64. Repair: copy the public key line from the device itself, never its private key.
- `device.bad-channels` (refused, exit 2): --channels names a channel this program does not have, or one twice. Repair: name each channel once, as `spwn devices show` lists them for this Mac, or leave --channels out for every channel.
- `device.changed` (needs-confirmation, exit 2): nothing ran: what this was asked about changed since it was shown, so it is asked again. Repair: read what is there now, then answer again.
- `device.duplicate` (refused, exit 2): a device of that name or with that key is already paired. Repair: forget the device named after the colon first, or pair this one under another name.
- `device.own-key` (refused, exit 2): the key is this Mac's own device key, which no book holds. Repair: pair the other device with its own key, read on that device.
- `device.no-key` (failed, exit 1): no device key seals the book here, since this build reaches no Secure Enclave. Repair: pair the device from a build of Spwn that holds this Mac's device key.
- `device.presence-refused` (refused, exit 2): you declined at this Mac, so the device was not let in. Repair: pair it again and accept at this Mac.
- `device.no-presence` (failed, exit 1): this Mac could not ask you to accept, so the device was not let in. Repair: pair it again at this Mac, where it can ask you.
- `device.unchecked` (failed, exit 1): the login keychain could not be read, so the book is not checked and nothing is written to it. Repair: unlock this Mac's login keychain, then ask again.
- `device.other-build` (failed, exit 1): this build of Spwn is not signed as the one that paired the devices, so the login keychain, which may be open, keeps the check of the book from it, no device is let in and nothing is written. Repair: quit this build and open the Spwn that paired your devices, or a newer release signed as it is, then ask again.
- `device.rolled-back` (failed, exit 1): the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted. Repair: quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since.

## devices forget

Remove a linked Mac’s outbound route or revoke a paired device’s access to this Mac through Spwn. SSH access is unchanged.

```sh
spwn-next devices forget phone --confirm phone
```

Usage: `spwn-next devices forget <device> [--plan] [--confirm <device>] [--json]`

- `<device>`: the name of a linked Mac or paired device in devices list
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `<device>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `device.ambiguous` (refused, exit 2): a paired device and an outbound route share this name, so both were kept. Repair: check both records in `spwn devices list` and resolve the name conflict before forgetting either.
- `device.changed` (needs-confirmation, exit 2): nothing ran: what this was asked about changed since it was shown, so it is asked again. Repair: read what is there now, then answer again.
- `device.unknown` (not-found, exit 2): this Mac paired no device of that name. Repair: run `spwn devices list` to read the name of each device.
- `device.unchecked` (failed, exit 1): the login keychain could not be read, so the book is not checked and nothing is written to it. Repair: unlock this Mac's login keychain, then ask again.
- `device.other-build` (failed, exit 1): this build of Spwn is not signed as the one that paired the devices, so the login keychain, which may be open, keeps the check of the book from it, no device is let in and nothing is written. Repair: quit this build and open the Spwn that paired your devices, or a newer release signed as it is, then ask again.
- `device.rolled-back` (failed, exit 1): the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted. Repair: quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since.

## devices link

Reach the Mac named by device-target over SSH and remember it here.

```sh
spwn-next devices link mini
```

Usage: `spwn-next devices link <name> [--plan] [--yes] [--json]`

- `<name>`: the name this Mac gives the other Mac
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `device.bad-name` (refused, exit 2): a device is named with small letters, digits and dashes, a letter first, 63 at most. Repair: name the device again, as `phone` or `mini`.
- `device.duplicate` (refused, exit 2): a device of that name or with that key is already paired. Repair: forget the device named after the colon first, or pair this one under another name.
- `device.door-closed` (refused, exit 2): the SSH target is missing or no longer matches this Mac. Repair: set device-target in preferences.yaml to the other Mac’s LAN or tailnet name.
- `device.bad-target` (refused, exit 2): device-target is not a host name. Repair: write a LAN or tailnet name without a user, port or options.
- `device.changed` (needs-confirmation, exit 2): nothing ran: what this was asked about changed since it was shown, so it is asked again. Repair: read what is there now, then answer again.
- `confirmation.mismatch` (refused, exit 2): the name typed after --confirm is not the one the command acts on, so nothing ran. Repair: type after --confirm the very name the command acts on.
- `device.unattended` (refused, exit 2): a run nobody watches cannot link a Mac. Repair: link the Mac yourself.
- `device.unreached` (failed, exit 1): the other engine did not answer over SSH. Repair: open Spwn on the other Mac and check SSH access.
- `device.rolled-back` (failed, exit 1): the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted. Repair: quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since.

## devices reach

Try a linked Mac now and show whether its engine answers.

```sh
spwn-next devices reach mini
```

Usage: `spwn-next devices reach <device> [--json]`

- `<device>`: the name of a linked Mac

When it fails:

- `device.unknown` (not-found, exit 2): this Mac paired no device of that name. Repair: run `spwn devices list` to read the name of each device.
- `device.unaddressed` (refused, exit 2): the device has no SSH target. Repair: use the name of a Mac linked over SSH.
- `device.door-closed` (refused, exit 2): the SSH target is missing or no longer matches this Mac. Repair: set device-target in preferences.yaml to the other Mac’s LAN or tailnet name.
- `device.bad-target` (refused, exit 2): device-target is not a host name. Repair: write a LAN or tailnet name without a user, port or options.
- `device.rolled-back` (failed, exit 1): the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted. Repair: quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since.
