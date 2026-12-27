import { failed, needsConfirmation, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const badName = new Mode({
    code: 'device.bad-name',
    repair: 'name the device again, as `phone` or `mini`',
    type: refused,
    when: 'a device is named with small letters, digits and dashes, a letter first, 63 at most',
});

export const badKey = new Mode({
    code: 'device.bad-key',
    repair: 'copy the public key line from the device itself, never its private key',
    type: refused,
    when: 'what --key holds is not a public key line Spwn pairs by, `ecdsa-sha2-nistp256` or `ssh-ed25519` then its base64',
});

export const badChannels = new Mode({
    code: 'device.bad-channels',
    repair: 'name each channel once, as `spwn devices show` lists them for this Mac, or leave --channels out for every channel',
    type: refused,
    when: '--channels names a channel this program does not have, or one twice',
});

export const ambiguous = new Mode({
    code: 'device.ambiguous',
    repair: 'check both records in `spwn devices list` and resolve the name conflict before forgetting either',
    type: refused,
    when: 'a paired device and an outbound route share this name, so both were kept',
});

export const duplicate = new Mode({
    code: 'device.duplicate',
    repair: 'forget the device named after the colon first, or pair this one under another name',
    type: refused,
    when: 'a device of that name or with that key is already paired',
});

export const ownKey = new Mode({
    code: 'device.own-key',
    repair: 'pair the other device with its own key, read on that device',
    type: refused,
    when: "the key is this Mac's own device key, which no book holds",
});

export const noKey = new Mode({
    code: 'device.no-key',
    repair: "pair the device from a build of Spwn that holds this Mac's device key",
    type: failed,
    when: 'no device key seals the book here, since this build reaches no Secure Enclave',
});

export const presenceRefused = new Mode({
    code: 'device.presence-refused',
    repair: 'pair it again and accept at this Mac',
    type: refused,
    when: 'you declined at this Mac, so the device was not let in',
});

export const noPresence = new Mode({
    code: 'device.no-presence',
    repair: 'pair it again at this Mac, where it can ask you',
    type: failed,
    when: 'this Mac could not ask you to accept, so the device was not let in',
});

export const unchecked = new Mode({
    code: 'device.unchecked',
    repair: "unlock this Mac's login keychain, then ask again",
    type: failed,
    when: 'the login keychain could not be read, so the book is not checked and nothing is written to it',
});

// invariant: an open keychain that keeps an item from this build is no lock: macOS hands it to the builds signed as the
// one that wrote it alone, so no unlocking ever opens it.
export const otherBuild = new Mode({
    code: 'device.other-build',
    repair: 'quit this build and open the Spwn that paired your devices, or a newer release signed as it is, then ask again',
    type: failed,
    when: 'this build of Spwn is not signed as the one that paired the devices, so the login keychain, which may be open, keeps the check of the book from it, no device is let in and nothing is written',
});

export const rolledBack = new Mode({
    code: 'device.rolled-back',
    repair: 'quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since',
    type: failed,
    when: 'the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted',
});

export const unknown = new Mode({
    code: 'device.unknown',
    repair: 'run `spwn devices list` to read the name of each device',
    type: notFound,
    when: 'this Mac paired no device of that name',
});

export const unpaired = new Mode({
    code: 'device.unpaired',
    repair: 'pair the device at this Mac with `spwn devices pair`, then ask again',
    type: refused,
    when: 'the key that asks is held by no device this Mac trusts, so nothing is answered',
});

export const channelOff = new Mode({
    code: 'device.channel-off',
    repair: 'forget the device and pair it again with this channel named in --channels',
    type: refused,
    when: 'the device was not paired for this channel, so the call is not answered',
});

export const hereOnly = new Mode({
    code: 'device.here-only',
    repair: 'run it at this Mac itself',
    type: refused,
    when: 'the call reads or changes what this Mac trusts, or its input names a path of the Mac that answers, so it is answered at this Mac alone and never to a device',
});

export const doorClosed = new Mode({
    code: 'device.door-closed',
    type: refused,
    when: 'the SSH target is missing or no longer matches this Mac',
    repair: 'set device-target in preferences.yaml to the other Mac’s LAN or tailnet name',
});
export const badTarget = new Mode({
    code: 'device.bad-target',
    type: refused,
    when: 'device-target is not a host name',
    repair: 'write a LAN or tailnet name without a user, port or options',
});
export const changed = new Mode({
    code: 'device.changed',
    repair: 'read what is there now, then answer again',
    type: needsConfirmation,
    when: 'nothing ran: what this was asked about changed since it was shown, so it is asked again',
});
export const unattended = new Mode({
    code: 'device.unattended',
    type: refused,
    when: 'a run nobody watches cannot link a Mac',
    repair: 'link the Mac yourself',
});
export const unreached = new Mode({
    code: 'device.unreached',
    type: failed,
    when: 'the other engine did not answer over SSH',
    repair: 'open Spwn on the other Mac and check SSH access',
});
export const unaddressed = new Mode({
    code: 'device.unaddressed',
    type: refused,
    when: 'the device has no SSH target',
    repair: 'use the name of a Mac linked over SSH',
});
