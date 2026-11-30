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

## devices show

Show one device, or this Mac when none is named: its name, its key's fingerprint and never its key, its channels.

```sh
spwn-next devices show phone
```

Usage: `spwn-next devices show <device> [--json]`

- `<device>`: a device's name, as devices list says it; this Mac when none is named

When it fails:

- `device.unknown` (not-found, exit 2): this Mac paired no device of that name. Repair: run `spwn devices list` to read the name of each device.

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
- `device.bad-channels` (refused, exit 2): --channels names a channel this program does not have, or one twice. Repair: name each channel once, as `spwn devices show` lists them, or leave --channels out for every channel.
- `device.duplicate` (refused, exit 2): a device of that name or with that key is already paired. Repair: forget the device named after the colon first, or pair this one under another name.
- `device.own-key` (refused, exit 2): the key is this Mac's own device key, which no book holds. Repair: pair the other device with its own key, read on that device.
- `device.no-key` (failed, exit 1): this Mac holds no device key to seal the book with: this build reaches no Secure Enclave. Repair: pair the device from a build of Spwn that holds this Mac's device key.
- `device.presence-refused` (refused, exit 2): you declined at this Mac, so the device was not let in. Repair: pair it again and accept at this Mac.
- `device.no-presence` (failed, exit 1): this Mac could not ask you to accept, so the device was not let in. Repair: pair it again at this Mac, where it can ask you.
- `device.unchecked` (failed, exit 1): the login keychain could not be read, so the book is not checked and nothing is written to it. Repair: unlock this Mac's login keychain, then ask again.

## devices forget

Stop letting a device in: it reaches nothing of this Mac from then on, and nothing is deleted on it.

```sh
spwn-next devices forget phone --confirm phone
```

Usage: `spwn-next devices forget <device> [--yes] [--json]`

- `<device>`: the name of a paired device, as devices list says it
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `device.unknown` (not-found, exit 2): this Mac paired no device of that name. Repair: run `spwn devices list` to read the name of each device.
- `device.unchecked` (failed, exit 1): the login keychain could not be read, so the book is not checked and nothing is written to it. Repair: unlock this Mac's login keychain, then ask again.
