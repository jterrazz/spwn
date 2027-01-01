import type { Plans } from '../../../kernel/call/call.ts';
import { keychain } from '../../../kernel/configuration/place.ts';
import type { Action } from '../../../kernel/confirmation/confirmation.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: what an uninstall left on this Mac, by where it is, and why.
export type Left = { readonly path: string; readonly why: string };

// value: what an uninstall took away from this Mac, and what it left there and why, each by where it is.
export type Uninstall = { readonly removed: readonly string[]; readonly left: readonly Left[] };

export const stillOpen = new Mode({
    code: 'engine.still-open',
    repair: 'quit Spwn, then run it again',
    type: refused,
    when: 'Spwn is open, so nothing was taken away',
});

export const twoCopies = new Mode({
    code: 'engine.two-copies',
    repair: 'move the copy you do not use to the Trash, then run it again',
    type: refused,
    when: 'two copies of the app are on this Mac, so nothing was taken away',
});

export const unremoved = new Mode({
    code: 'engine.unremoved',
    repair: 'put right what the cause above names, then run it again: what is already gone is skipped',
    type: failed,
    when: 'a part of Spwn could not be taken away; the parts before it are gone, and it stays with the parts after it',
});

const left = wire.document('Left', { path: wire.text(), why: wire.text() });

const uninstall = wire.document('Uninstall', {
    removed: wire.list(wire.text()),
    left: wire.list(left),
});

// value: what an uninstall that keeps the app is about to do, said in place of what it declares.
export const keepingApp: Action = {
    consequence: `what Spwn keeps on this Mac: its memory, its log, its caches, what its window keeps, its block in your ssh configuration and its items in the keychain under ${keychain}; the app of Spwn and its command on PATH stay, and so do the disks of your machines and your preferences`,
};

export const uninstallOf: Plans<Readonly<Record<never, never>>, Uninstall> = {
    answers: uninstall,
    confirm: () => ({
        consequence: `the app of Spwn, its command on PATH, and what it keeps on this Mac: its memory, its log, its caches, what its window keeps, its block in your ssh configuration and its items in the keychain under ${keychain}; the disks of your machines and your preferences stay`,
    }),
    errors: [stillOpen, twoCopies, unremoved],
    example: 'uninstall --confirm uninstall',
    inputs: {},
    mark: 'plans',
    name: 'engine.uninstall',
    scope: 'never',
    summary:
        'Take Spwn away from this Mac while it is closed: what it keeps for itself and, from ~/Applications, its app and its command on PATH. An app in /Applications or any other folder stays, for you to move to the Trash. The disks of your machines stay. What stays is said, and where; the temporary files of the window are for macOS to clear.',
    word: 'uninstall',
};
