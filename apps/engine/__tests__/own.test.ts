import { looksOnly } from '@spwn/core/engine/engine/contract/scoped';
import { realKernel } from '@spwn/core/engine/system';

import { declared } from '../declared.ts';
import { door } from './support/doored.ts';

// value: every call of the program.
const every = declared(
    realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    }),
);

describe('own', () => {
    test('the calls of a session are judged by the scope its owner gave, every other may only look', async () => {
        // Given - every call of the program, each of which says whether it may only look
        const names: string[] = [];
        const through = door(
            every.map((handler) => ({
                invoke: async (context) => {
                    if (!looksOnly(context, handler.meta().name)) {
                        names.push(handler.meta().name);
                    }
                    return await Promise.resolve({});
                },
                meta: () => handler.meta(),
            })),
            { callsEach: 1000, connectionsEach: 1000 },
        );

        // When - dev asks each
        for (const handler of every) {
            await through.asks(handler.meta().name);
        }

        // Then - those alone go on with its scope
        expect(names.toSorted()).toStrictEqual([
            'machines.cp',
            'machines.create',
            'machines.delete',
            'machines.exec',
            'machines.logs',
            'machines.restart',
            'machines.ssh',
            'machines.start',
            'machines.stop',
        ]);
    });

    test.each([
        ['/tmp/a', 'lab:/tmp/b', 'dev:/tmp/a', 'lab:/tmp/b'],
        ['lab:/tmp/b', '/Users/owner/a', 'lab:/tmp/b', 'dev:/Users/owner/a'],
        ['lab:/tmp/b', 'box:/tmp/c', 'lab:/tmp/b', 'box:/tmp/c'],
    ])(
        'a copy a machine asks from %s to %s is about its own disk, never the one of the Mac',
        async (source, destination, from, to) => {
            // Given - the copy of the program, which notes what it is asked
            const asked: string[] = [];
            const through = door(
                every.map((handler) => ({
                    invoke: async (_context, raw) => {
                        asked.push(raw);
                        return await Promise.resolve({});
                    },
                    meta: () => handler.meta(),
                })),
            );

            // When - dev asks it
            await through.writes(
                `${JSON.stringify({ call: 'machines.cp', input: { destination, source } })}\n`,
            ).said;

            // Then - a path alone names dev
            expect(asked.map((one): unknown => JSON.parse(one))).toStrictEqual([
                { destination: to, source: from },
            ]);
        },
    );
});
