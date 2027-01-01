import { badInput } from '../../../kernel/call/call.ts';
import type { InputOf, Plans, Reads } from '../../../kernel/call/call.ts';
import { keychain } from '../../../kernel/configuration/place.ts';
import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: one document of the memory as it is printed: its store, its key, and its text, written as it was judged.
type Row = { readonly store: string; readonly key: string; readonly document: string };

// value: the memory as text: every row of every store, by the name of its store, then by its key.
export type Dump = { readonly rows: readonly Row[] };

// value: what a reset emptied, by name: every store the program fills again by itself and no other, or the one record it
// set aside.
export type Reset = { readonly emptied: readonly string[] };

export const noStore = new Mode({
    code: 'memory.no-store',
    repair: 'omit --store to read all saved rows. For a specific store use its exact name, for example `spwn memory dump --store machine.machines`',
    type: notFound,
    when: 'the memory keeps no store of that name',
});

export const closed = new Mode({
    code: 'memory.closed',
    repair: 'open Spwn, then ask again; if Spwn cannot open its memory, it says why and what to do as it starts',
    type: failed,
    when: 'the memory is not open: only the engine opens it, once it holds its folder',
});

export const foreign = new Mode({
    code: 'memory.foreign',
    repair: 'check the owner and permissions of memory.db and keep a backup before moving anything aside',
    type: refused,
    when: 'Spwn needs a private database file at this path',
});

export const otherShape = new Mode({
    code: 'memory.other-shape',
    repair: 'open the later release of Spwn that wrote it. If there is none, quit Spwn, make a folder of your own and move into it memory.db, with memory.db-wal and memory.db-shm when they stand beside it, from the folder of Spwn in ~/.local/state: nothing is deleted, and Spwn then starts with nothing remembered. Then open Spwn again',
    type: refused,
    when: 'the memory holds a shape this build does not bring forward, of a later release, a build of development or another program, so this build neither reads it nor writes over it',
});

export const behind = new Mode({
    code: 'memory.behind',
    repair: 'open Spwn, which brings its memory forward to this release, then ask again',
    type: refused,
    when: 'the memory is of an earlier release, which only the engine brings forward, so nothing of it was read or written',
});

export const unmigrated = new Mode({
    code: 'memory.unmigrated',
    repair: 'start fresh: quit Spwn, move memory.db, with memory.db-wal and memory.db-shm when they stand beside it, out of the folder of Spwn in ~/.local/state, and open Spwn again, which makes an empty memory; the copy kept beside it holds the memory as it was',
    type: failed,
    when: 'the memory of an earlier release could not be brought forward to this one, so it was left as it was, and a copy of it kept beside it',
});

export const unshaped = new Mode({
    code: 'memory.unshaped',
    repair: 'write the print above beside the name of that store in the shape of the memory, which starts every memory fresh',
    type: refused,
    when: "a kept store's shape is not the one the shape of the memory names, so the program is not composed",
});

export const unopened = new Mode({
    code: 'memory.unopened',
    repair: 'quit Spwn. If the cause above is a file that is malformed or no database, make a folder of your own and move into it ~/.local/state/spwn/memory.db, with memory.db-wal and memory.db-shm when they stand beside it: nothing is deleted, and Spwn then starts with nothing remembered. If the file is unable to be opened, run `chmod 600 ~/.local/state/spwn/memory.db`. For any other cause, put right what it names. Then open Spwn again',
    type: failed,
    when: 'the memory could not be opened, so the engine does not start',
});

// value: a row of the dump, named for the memory; the name is no word of the wire.
const row = wire.document('MemoryRow', {
    document: wire.text(),
    key: wire.text(),
    store: wire.text(),
});

const dump = wire.document('Dump', { rows: wire.list(row) });

const reset = wire.document('Reset', { emptied: wire.list(wire.text()) });

const dumpInputs = {
    store: { help: 'one store of the memory, by its name', how: 'flag' },
} as const;

export const print: Reads<typeof dumpInputs, Dump> = {
    answers: dump,
    errors: [noStore, closed],
    example: 'memory dump --store machine.machines',
    inputs: dumpInputs,
    mark: 'reads',
    name: 'memory.dump',
    scope: 'never',
    summary: 'Print what the program remembers, as sorted text: every document of every store.',
};

export const keychainKept = new Mode({
    code: 'memory.keychain-kept',
    repair: "unlock this Mac's keychain, or remove the items under the service named above in Keychain Access, then start fresh again",
    type: failed,
    when: "the keychain could not be reached, or did not let Spwn's items go, so nothing was emptied",
});

export const unsettled = new Mode({
    code: 'memory.unsettled',
    repair: 'take back what is named above, then start fresh again. For a record that could not be read, run `spwn memory reset --record <record>` with the name in brackets, which sets that one alone aside',
    type: refused,
    when: 'Spwn still holds something outside its memory, and only its record says how to take it back, so nothing was emptied',
});

export const noRecord = new Mode({
    code: 'memory.no-record',
    repair: 'write the record as the refusal that names it does, `<store>/<key>`; one that no reset sets aside alone stays, so report it',
    type: notFound,
    when: 'no record that can be set aside alone is kept under that name, so nothing was changed',
});

export const readable = new Mode({
    code: 'memory.readable',
    repair: 'use the command of the extension that keeps it: it can still read the record and take back what it says',
    type: refused,
    when: 'the record can be read, and only one that cannot is set aside alone, so it was left',
});

export const twoResets = new Mode({
    code: 'memory.two-resets',
    repair: 'ask for one: `--record <record>` sets that record alone aside, `--fresh` empties everything',
    type: refused,
    when: '--fresh and --record are two different resets, so nothing was emptied',
});

export const halfFresh = new Mode({
    code: 'memory.half-fresh',
    repair: 'run the same fresh start again: it finishes what is left',
    type: failed,
    when: "Spwn's items are gone from the keychain, but its memory could not be emptied, so its records are still there",
});

const resetInputs = {
    fresh: {
        help: 'start fresh: empty the whole memory and take the items Spwn keeps in the keychain; the disks of your machines and your preferences stay',
        how: 'switch',
    },
    record: {
        help: 'set one record that cannot be read aside, `<store>/<key>` as the refusal names it, and nothing else',
        how: 'flag',
    },
} as const;

// value: the inputs of a reset: started fresh, or the one record to set aside, never both.
export type Resets = InputOf<typeof resetInputs>;

// invariant: a switch is written nothing, `false` or `true`: any other word is bad input, refused before a word is
// asked for it, and a reset is the fresh form only for `true`.
export function fresher(fresh: string): boolean {
    if (fresh !== '' && fresh !== 'false' && fresh !== 'true') {
        throw badInput.because(
            'memory.reset',
            new TypeError('json: fresh is a switch, true or false'),
        );
    }
    return fresh === 'true';
}

// value: what a reset takes, by its form: the refilled stores alone, one record that cannot be read, or, started fresh,
// everything the program keeps.
export function emptiedBy({ fresh, record }: Resets): string {
    if (record !== '') {
        return `the one record ${record}, which could not be read: it is set aside as it is, and nothing reads it again. Spwn no longer knows what it said: do again what it stood for, and take back by hand what Spwn set outside its memory for it; every other record stays`;
    }
    return fresher(fresh)
        ? `everything Spwn remembers on this Mac, its pairings, its secrets' book and its machines' records included; the file each machine follows and what an apply brought, so no later apply takes it back; what it installed for your plugins, so it no longer removes it; the scopes and protections of your machines, which only you give again; and its items in the keychain under ${keychain}; the disks of your machines and your preferences stay`
        : 'what the program remembers and fills again by itself';
}

export const empty: Plans<typeof resetInputs, Reset> = {
    answers: reset,
    confirm: (input) => ({ consequence: emptiedBy(input) }),
    errors: [closed, keychainKept, unsettled, halfFresh, noRecord, readable, twoResets],
    example: 'reset --confirm reset',
    inputs: resetInputs,
    mark: 'plans',
    name: 'memory.reset',
    scope: 'never',
    summary:
        'Empty what the program can fill again by itself, and nothing only the owner can redo.',
    word: 'reset',
};

// value: what the system says of a file at a bare name of the memory's folder, read with no link followed: where it
// is, its kind, its mode, how many names it has, how long it is and whose.
export type Found = {
    readonly dev: bigint;
    readonly ino: bigint;
    readonly kind: 'file' | 'folder' | 'link' | 'other' | 'socket';
    readonly mode: number;
    readonly nlink: number;
    readonly size: number;
    readonly uid: number;
};

// value: the folder of the memory as the engine's composition hands it, held by a descriptor: what stands at a bare
// name in it, nothing when nothing does, read with no link followed; the file made at a bare name, through the
// descriptor, at 0600 when it is missing and never through a link, which it answers `link` for; the path from the root
// the folder is held at, under which the database opens a bare name; whether that path still leads to the folder held;
// a file moved from a bare name to another through the descriptor, never over anything at the new name, the folder
// flushed to the disk after; the bare names in it; a file taken away at a bare name through the descriptor; and the
// user the process runs as. Any other refusal of the system is thrown.
export type Place = {
    readonly at: (name: string) => Promise<Found | undefined>;
    readonly here: () => Promise<boolean>;
    readonly made: (name: string) => Promise<'link' | Found>;
    readonly names: () => Promise<readonly string[]>;
    readonly path: string;
    readonly remove: (name: string) => Promise<void>;
    readonly renamed: (from: string, to: string) => Promise<void>;
    readonly uid: number;
};
