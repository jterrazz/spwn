import { background } from '@spwn/core/kernel/confirmation/context';
import { needsConfirmation, notFound, failed } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { inProcess } from '@spwn/core/kernel/record/process';
import type { Shelf } from '@spwn/core/kernel/record/record';

import { compose } from '../../../composition.ts';
import type { Journal } from '../../../composition.ts';

export const context = background();

// value: the instant the proofs of the journal stand at.
export const noon = new Date(Date.UTC(2026, 10, 30, 12, 0, 0));

export function before(minutes: number): Date {
    return new Date(noon.getTime() - minutes * 60_000);
}

export const refusedAct = new Mode({
    code: 'machine.no-machine',
    repair: 'name a machine',
    type: notFound,
    when: 'no machine of that name',
});

export const brokeAct = new Mode({
    code: 'machine.start-failed',
    repair: 'start it again',
    type: failed,
    when: 'it did not start',
});

export const waitsAct = new Mode({
    code: 'command.needs-confirmation',
    repair: 'give the word',
    type: needsConfirmation,
    when: 'it waits for the word',
});

// value: a clock the proof sets by hand, and the journal composed over a shelf of the process and that clock.
export function clocked(shelf: Shelf = inProcess()): {
    readonly at: (when: Date) => void;
    readonly journal: Journal;
    readonly shelf: Shelf;
} {
    let now = noon;
    return {
        at: (when) => {
            now = when;
        },
        journal: compose(shelf, () => now),
        shelf,
    };
}

// value: a shelf whose list answers that the memory is not open, and whose every other act is the process's.
export function closedShelf(): Shelf {
    const held = inProcess();
    return {
        all: async (given) => await held.all(given),
        amend: async (given, store, key, change) => {
            await held.amend(given, store, key, change);
        },
        delete: async (given, store, key) => {
            await held.delete(given, store, key);
        },
        empty: async (given, ...stores) => {
            await held.empty(given, ...stores);
        },
        get: async (given, store, key) => await held.get(given, store, key),
        list: async () => await Promise.reject(new Error('the memory is not open')),
        put: async (given, store, key, document) => {
            await held.put(given, store, key, document);
        },
        rekey: async (given, moves) => {
            await held.rekey(given, moves);
        },
    };
}
