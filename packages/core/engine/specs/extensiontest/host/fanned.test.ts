import { defineCall } from '../../../../extension/bind.ts';
import type { Fanned } from '../../../../extension/command.ts';
import type { Extension } from '../../../../extension/extension.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';
import { calls, noMachine } from '../../../host/host.ts';
import type { Fans, Open } from '../../../host/host.ts';

type Shelf = { readonly said: readonly string[] };

const listing = {
    answers: wire.document('', { said: wire.list(wire.text()) }),
    errors: [],
    example: 'shelf list',
    inputs: {},
    mark: 'reads',
    name: 'shelf.list',
    summary: 'List the shelves.',
} as const;

function joins(read: readonly Fanned<Shelf>[]): Shelf {
    return {
        said: read.flatMap((one) =>
            'answer' in one ? one.answer.said : [`${one.machine}: ${one.failure}`],
        ),
    };
}

// value: the timers a read asked, in the order of its machines, and how long each was for.
const timers: { readonly done: () => void; readonly ms: number }[] = [];

// value: a part whose one read says the machine it is run on, and which on `hung`, the first, runs out of its time.
const shelf: Extension = {
    calls: [
        defineCall({
            command: { on: 'machine', refuses: [] },
            declaration: listing,
            joins,
            run: async (_context, machine) => {
                if (machine.name() === 'hung') {
                    timers[0]?.done();
                }
                return await Promise.resolve({ said: [machine.name()] });
            },
        }),
    ],
    name: 'shelf',
    space: 'machine',
    summary: 'A shelf a call lists.',
};

const open: Open = async (_context, name) => {
    if (name === 'gone') {
        throw noMachine.of(name);
    }
    if (name === 'broken') {
        throw new Error('its disk cannot be read');
    }
    return await Promise.resolve(newMachine(name, shelf));
};

function fansOf(...machines: readonly string[]): Fans {
    timers.length = 0;
    return {
        after: (ms, done) => {
            timers.push({ done, ms });
            return () => undefined;
        },
        names: async () => await Promise.resolve(machines),
    };
}

describe('fanned', () => {
    test('a read that joins is made of every machine side by side: one that hangs or fails is said and hides none', async () => {
        // Given - five machines, one that never answers, one deleted since, one that cannot be opened
        const fans = fansOf('hung', 'dev', 'gone', 'broken', 'lab');
        const [read] = calls(shelf, open, undefined, fans);

        // When - the read is asked of them all, and the time of the first runs out
        const got = await read?.invoke(background(), '{}');

        // Then - the others answer, the two are said by why, and the one deleted is none
        expect(got).toStrictEqual({
            said: [
                'hung: it did not answer within 12 seconds',
                'dev',
                'broken: its disk cannot be read',
                'lab',
            ],
        });
        expect(timers.map(({ ms }) => ms)).toStrictEqual(Array.from({ length: 5 }, () => 12_000));
    });

    test('a read that joins answers for the machine named alone, and says that it answers for all when none is', async () => {
        // Given - the read as the program hears it
        const [read] = calls(shelf, open, undefined, fansOf('a', 'b'));

        // When - it is asked of one machine, then of none
        const one = await read?.invoke(background(), '{"machine":"lab"}');
        const all = await read?.invoke(background(), '{}');

        // Then - one answers for itself and none for every machine, as its help says
        expect([one, all]).toStrictEqual([{ said: ['lab'] }, { said: ['a', 'b'] }]);
        expect(read?.meta().inputs.find(({ name }) => name === 'machine')?.help).toContain(
            'every machine of this Mac',
        );
    });

    test('a call that changes something never joins: it would act on every machine at once', () => {
        // Given - a call that confirms
        const declaration = {
            ...listing,
            confirm: () => ({ consequence: 'empties the shelf' }),
            mark: 'confirm',
            name: 'shelf.empty',
        } as const;

        // Then - it is refused where it is defined
        expect(() =>
            defineCall({
                declaration,
                joins,
                run: async () => await Promise.resolve({ said: [] }),
            }),
        ).toThrow('defineCall: shelf.empty joins and is no read');
    });
});
