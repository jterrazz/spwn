import { defineCall, historyOf } from '../../extension/bind.ts';
import { runOnMachine } from '../../extension/extension.ts';
import type { Extension } from '../../extension/extension.ts';
import { thisMac } from '../../extension/machine.ts';
import type { Machine } from '../../extension/machine.ts';
import { bind } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import { followed, follows } from '../machinefile/contract/documents.ts';
import type { Row } from '../overview/contract/rows.ts';
import { list, run } from './contract/checks.ts';
import { checked, expectedVerdict, listed, recorded } from './internal/application/checks.ts';
import type { Listing, Reader } from './internal/application/checks.ts';
import { expectations } from './internal/application/expectations.ts';
import type { Declared } from './internal/application/expectations.ts';
import { Results } from './internal/infrastructure/results/results.ts';

export { store } from './internal/infrastructure/results/results.ts';

export function compose(given: Omit<Reader, 'amend'> & { readonly shelf: Shelf }): Extension {
    const results = new Results(given.shelf);
    const reader: Reader = {
        ...given,
        amend: async (context, key, change) => {
            await results.amend(context, key, change);
        },
    };
    return {
        name: 'checks',
        summary: 'The last checks of each machine, read on demand.',
        grants: [runOnMachine],
        calls: [
            defineCall({
                declaration: run,
                run: async (context, machine, input) =>
                    await checked(reader, context, machine, input.only),
            }),
        ],
    };
}

type Stored = Omit<Listing, 'get'> & { readonly shelf: Shelf };

function reading(given: Stored): Listing {
    const results = new Results(given.shelf);
    return {
        ...given,
        get: async (context, key) => await results.get(context, key),
    };
}

// value: what the page of a machine reads of its last checks, and what keeps the ones its needs were judged from.
export function saved(given: Stored) {
    const reads = reading(given);
    const results = new Results(given.shelf);
    const amend: Reader['amend'] = async (context, key, change) => {
        await results.amend(context, key, change);
    };
    return {
        evidence: async (context: Context, machine: string) =>
            await expectedVerdict(reads, context, machine),
        record: async (context: Context, machine: string, rows: readonly Row[]) => {
            await recorded({ ...reads, amend }, context, machine, rows);
        },
    };
}

export function listing(given: Stored): Handler {
    const reads = reading(given);
    return bind(list, async (context) => await listed(reads, context));
}

type Sources = Pick<Reader, 'creation'> & {
    readonly shelf: Shelf;
    readonly called: Listing['device'];
    readonly listed: Listing['names'];
    readonly now: Reader['clock'];
};

export function sources(
    given: Sources,
    open: (context: Context, machine: string) => Promise<Machine>,
    declared: Declared,
) {
    return {
        clock: given.now,
        expected: expectations(declared),
        creation: given.creation,
        shelf: given.shelf,
        names: given.listed,
        device: async (context: Context) => (await given.called(context)) || thisMac,
        file: async (context: Context, machine: string) => {
            const handle = await open(context, machine);
            const files = await historyOf(followed, context, handle, follows);
            return files.at(-1)?.file ?? '';
        },
    };
}
