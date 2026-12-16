---
name: device
description: Who holds a key this Mac paired with: the book, its seal, pairing and forgetting.
---

# device

Who holds a key this Mac paired with: the book, its seal, pairing and forgetting.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## devices list

List the devices this Mac lets in, each by the name this Mac gave it and its key's fingerprint.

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

Usage: `spwn-next devices pair <name> [--key <key>] [--channels <channels>] [--json]`

- `<name>`: the name this Mac gives the device
- `--key`: the device's public key line, its type then its base64; never a private key
- `--channels`: the channels it may use, comma separated, each a family of calls; every channel when none

When it fails:

- `device.bad-name` (refused, exit 2): a device is named with small letters, digits and dashes, a letter first, 63 at most. Repair: name the device again, as `phone` or `mini`.
- `device.bad-key` (refused, exit 2): what --key holds is not a public key line Spwn pairs by, `ecdsa-sha2-nistp256` or `ssh-ed25519` then its base64. Repair: copy the public key line from the device itself, never its private key.
- `device.bad-channels` (refused, exit 2): --channels names a channel this program does not have, or one twice. Repair: name each channel once, as `spwn devices show` lists them for this Mac, or leave --channels out for every channel.
- `device.duplicate` (refused, exit 2): a device of that name or with that key is already paired. Repair: forget the device named after the colon first, or pair this one under another name.
- `device.own-key` (refused, exit 2): the key is this Mac's own device key, which no book holds. Repair: pair the other device with its own key, read on that device.
- `device.no-key` (failed, exit 1): no device key seals the book here, since this build reaches no Secure Enclave. Repair: pair the device from a build of Spwn that holds this Mac's device key.
- `device.presence-refused` (refused, exit 2): you declined at this Mac, so the device was not let in. Repair: pair it again and accept at this Mac.
- `device.no-presence` (failed, exit 1): this Mac could not ask you to accept, so the device was not let in. Repair: pair it again at this Mac, where it can ask you.
- `device.unchecked` (failed, exit 1): the login keychain could not be read, so the book is not checked and nothing is written to it. Repair: unlock this Mac's login keychain, then ask again.
- `device.rolled-back` (failed, exit 1): the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted. Repair: quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since.

## devices forget

Stop letting a device in: it reaches nothing of this Mac from then on, and nothing is deleted on it.

```sh
spwn-next devices forget phone --confirm phone
```

Usage: `spwn-next devices forget <device> [--confirm <device>] [--json]`

- `<device>`: the name of a paired device, as devices list says it
- `--confirm`: type `<device>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `device.unknown` (not-found, exit 2): this Mac paired no device of that name. Repair: run `spwn devices list` to read the name of each device.
- `device.unchecked` (failed, exit 1): the login keychain could not be read, so the book is not checked and nothing is written to it. Repair: unlock this Mac's login keychain, then ask again.
- `device.rolled-back` (failed, exit 1): the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted. Repair: quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since.

## devices link

Set `device-target` in the file named by `preferences show` to the LAN or tailnet host your SSH client already trusts. With Spwn open there, run `spwn-next devices link mini`. The argument is a local label. A successful attempt adds a name and target to `devices list` under `linked`. It grants no inbound access. To remove the route use `spwn-next devices forget mini --confirm mini`.

A missing preference closes the route (`device.door-closed`). Check the host name for `device.bad-target`, the local label for `device.bad-name` or `device.duplicate`, and SSH access and the running app for `device.unreached`. Run it yourself for `device.unattended`. A rollback stops both SSH calls as it stops the book.

## devices reach

Run `spwn-next devices reach mini` to try the linked Mac once. Check `answers` and `at` in the JSON reply. Success includes the build mark. An offline reply includes a safe explanation. No history is saved. Check `devices list` for `device.unknown` or `device.unaddressed`. The same target preference must still authorize this route.
