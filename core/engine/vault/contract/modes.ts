import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

// value: the book of the vault that cannot be read. Its subject is the record alone: a sentence of what is wrong in it
// could quote it.
export const bookUnread = new Mode({
    code: 'vault.book-unread',
    repair: '`spwn memory dump --store vault.book` prints the names it holds, never a value. Then `spwn memory reset --record vault.book/book` sets it aside alone: the values stay in the keychain, so remove each name with `spwn vault remove <name> --yes` and add it again',
    type: failed,
    when: 'the book of the vault, which names each secret and the machines it is granted to, cannot be read, so nothing was listed, given or changed',
});

export const badName = new Mode({
    code: 'vault.bad-name',
    repair: 'name the secret again, as `deploy-token`',
    type: refused,
    when: 'a secret is named with small letters, digits and dashes, a letter first, 63 at most',
});

export const badKind = new Mode({
    code: 'vault.bad-kind',
    repair: 'say --kind password, --kind token or --kind key, or leave it out for a token',
    type: refused,
    when: 'a secret is a password, a token or a key',
});

export const duplicate = new Mode({
    code: 'vault.duplicate',
    repair: 'remove the secret of that name first, or keep this one under another name',
    type: refused,
    when: 'the vault already keeps a secret of that name',
});

export const appeared = new Mode({
    code: 'vault.appeared',
    repair: 'read that item in Keychain Access, then add the secret under another name, or remove this name with `spwn vault remove <name> --yes` first',
    type: refused,
    when: 'an item of that name appeared in the keychain while you typed, so it was left as it is and your value was not kept',
});

export const unknown = new Mode({
    code: 'vault.unknown',
    repair: 'run `spwn vault list` to read the name of each secret',
    type: notFound,
    when: 'the vault keeps no secret of that name',
});

export const blank = new Mode({
    code: 'vault.blank',
    repair: 'add it again and type its value in the field this Mac shows',
    type: refused,
    when: 'nothing was typed, so nothing was kept',
});

export const noField = new Mode({
    code: 'vault.no-field',
    repair: 'add it again at this Mac, or from a build of Spwn that shows the field',
    type: failed,
    when: 'the field a value is typed in closed, or this Mac could not show it, so nothing was kept',
});

export const noSignIn = new Mode({
    code: 'vault.no-sign-in',
    repair: 'add the secret by typing it',
    type: failed,
    when: 'no build of Spwn reads a sign-in yet, so nothing was kept',
});

export const noKeychain = new Mode({
    code: 'vault.no-keychain',
    repair: 'run `spwn vault list` to see what the vault holds, then run again. If it is refused again, check in Keychain Access that your login keychain opens',
    type: failed,
    when: 'the vault operation failed and may be incomplete, check the affected name',
});

// invariant: a keychain that is locked is never waited on: the door asks it with the user interaction off, so it
// answers at once, Spwn asks it nothing more and draws no prompt, and nothing of it changed (PLAN-TS amendment 84).
export const keychainLocked = new Mode({
    code: 'keychain.locked',
    repair: 'unlock it in Keychain Access, then run again',
    type: failed,
    when: "this Mac's keychain is locked, so Spwn asked it nothing more and nothing changed",
});

// invariant: an item of an unlocked keychain whose access does not name this program is no lock: macOS trusts the
// builds signed as the one that kept it alone, by its identity and its identifier (PLAN-TS amendment 90), and a
// build signed otherwise, or ad hoc, is refused without a prompt; nothing of the item changed. A keep over it is
// refused too, though macOS would let it change the value, and so is a delete macOS refuses its owner's right.
export const keychainUntrusted = new Mode({
    code: 'keychain.untrusted',
    repair: 'remove the item in Keychain Access, then run again',
    type: failed,
    when: 'this build of Spwn is not signed as the one that kept the item, so the keychain refused it the item, which did not change',
});

export const benchDenied = new Mode({
    code: 'vault.bench-denied',
    type: refused,
    when: 'the rule for benches keeps this machine from every secret, so nothing was recorded',
    repair: 'choose a kept machine for this account',
});

export const unknownMachine = new Mode({
    code: 'vault.unknown-machine',
    repair: 'run `spwn machines list` to read the name of each machine of this Mac',
    type: notFound,
    when: 'this Mac runs no machine of that name, and only a machine of this Mac can be approved for its secrets',
});

export const unproved = new Mode({
    code: 'vault.unproved-machine',
    repair: 'read `spwn machines show <machine> --json`, whose `proof` says what is known of it, or make a new machine and approve that one',
    type: refused,
    when: 'Spwn cannot prove that it made this machine, so it hands it no secret',
});

export const unfit = new Mode({
    code: 'vault.unfit-machine',
    repair: 'choose a Linux machine with its swap off, then approve it',
    type: refused,
    when: 'a secret is kept in the memory of a machine alone, and this one cannot hold it there',
});

export const unreached = new Mode({
    code: 'vault.unreached-machine',
    repair: 'restart the machine with `spwn machines restart <machine>`, then run again',
    type: failed,
    when: 'the machine runs and did not do what the vault asked of it',
});

export const alreadyGranted = new Mode({
    code: 'vault.already-granted',
    repair: 'restart the machine with `spwn machines restart <machine>` if `spwn vault list` says it does not hold the value',
    type: refused,
    when: 'your approval of that machine for that secret is already recorded: it is handed the value each time Spwn starts it',
});

export const notGranted = new Mode({
    code: 'vault.not-granted',
    repair: 'approve it with `spwn vault grant <secret> --to <machine>`, asked at this Mac',
    type: refused,
    when: 'no approval of that machine for that secret is recorded',
});

export const presenceRefused = new Mode({
    code: 'vault.presence-refused',
    repair: 'grant it again and accept at this Mac',
    type: refused,
    when: 'you declined at this Mac, so no approval was recorded',
});

export const noPresence = new Mode({
    code: 'vault.no-presence',
    repair: 'grant it again at this Mac, where it can ask you',
    type: failed,
    when: 'this Mac could not ask you to accept, so no approval was recorded',
});

export const far = new Mode({
    code: 'vault.far',
    repair: 'ask it at this Mac',
    type: refused,
    when: 'the vault of this Mac answers this Mac alone, and was asked from another device',
});
