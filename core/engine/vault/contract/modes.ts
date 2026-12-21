import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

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
    repair: 'add it from a build of Spwn that shows the field at this Mac',
    type: failed,
    when: 'this Mac could not show the field a value is typed in, so nothing was kept',
});

export const noSignIn = new Mode({
    code: 'vault.no-sign-in',
    repair: 'sign this Mac in to the service, or add the secret by typing it',
    type: failed,
    when: 'this Mac holds no sign-in to that service that Spwn can read, so nothing was kept',
});

export const noKeychain = new Mode({
    code: 'vault.no-keychain',
    repair: 'use a build that can access the unlocked keychain and review `spwn vault list` before retrying',
    type: failed,
    when: 'the vault operation failed and may be incomplete, check the affected name',
});

// invariant: a keychain that is locked is never waited on: the door asks it with the user interaction off, so it
// answers at once, Spwn asks it nothing more and draws no prompt, and nothing of it changed (PLAN-TS amendment 84).
export const keychainLocked = new Mode({
    code: 'keychain.locked',
    repair: 'unlock it in Keychain Access, then ask again',
    type: failed,
    when: "this Mac's keychain is locked, so Spwn asked it nothing more and nothing changed",
});

// invariant: an item of an unlocked keychain whose access does not name this program is no lock: macOS trusts the
// builds signed as the one that kept it alone, by its identity and its identifier (PLAN-TS amendment 90), and a
// build signed otherwise, or ad hoc, is refused without a prompt; nothing of the item changed. A keep over it is
// refused too, though macOS would let it change the value, and so is a delete macOS refuses its owner's right.
export const keychainUntrusted = new Mode({
    code: 'keychain.untrusted',
    repair: 'remove the item in Keychain Access, then keep it again',
    type: failed,
    when: 'this build of Spwn is not signed as the one that kept the item, so the keychain refused it the item, which did not change',
});

export const benchDenied = new Mode({
    code: 'vault.bench-denied',
    type: refused,
    when: 'the rule for benches prevents this grant or delivery',
    repair: 'choose a kept machine for this account',
});

export const unknownMachine = new Mode({
    code: 'vault.unknown-machine',
    repair: 'check `spwn machines list` and the current consumer reference for this machine',
    type: notFound,
    when: 'the vault could not verify a current local target for this machine',
});

export const alreadyGranted = new Mode({
    code: 'vault.already-granted',
    repair: 'review `spwn vault list` and revoke the existing grant before granting again',
    type: refused,
    when: 'the book already records a grant for this machine and secret',
});

export const notGranted = new Mode({
    code: 'vault.not-granted',
    repair: 'give it with `spwn vault grant <secret> --to <machine>`, asked at this Mac',
    type: refused,
    when: 'the machine was not given the use of that secret, so nothing reaches it',
});

export const presenceRefused = new Mode({
    code: 'vault.presence-refused',
    repair: 'grant it again and accept at this Mac',
    type: refused,
    when: 'you declined at this Mac, so the machine was not given the secret',
});

export const noPresence = new Mode({
    code: 'vault.no-presence',
    repair: 'grant it again at this Mac, where it can ask you',
    type: failed,
    when: 'this Mac could not ask you to accept, so the machine was not given the secret',
});

export const far = new Mode({
    code: 'vault.far',
    repair: 'ask for it from the machine of this Mac it is granted to',
    type: refused,
    when: 'a secret is given to a machine of this Mac alone, and was asked for from another device',
});
