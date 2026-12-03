import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Histories, Place } from '../../../internal/application/gateway/histories.ts';
import { openHistories, store } from '../../../internal/infrastructure/books/histories.ts';

function key(at: Place): string {
    return `${at.history}/${at.machine}`;
}

// value: histories held in memory, each machine's documents by the history and the machine.
function heldHistories(): Histories {
    const held = new Map<string, readonly string[]>();
    return {
        append: async (_context, at, document, keeps) => {
            const kept = [...(held.get(key(at)) ?? []), document];
            held.set(key(at), kept.slice(Math.max(0, kept.length - keeps)));
            await Promise.resolve();
        },
        read: async (_context, at) => await Promise.resolve(held.get(key(at)) ?? []),
    };
}

// value: the memory's histories, opened on a shelf of their own.
function memoryHistories(): Histories {
    return openHistories([store('part.notes', 'The notes a part took.')], inProcess());
}

// value: what a history of a machine holds, its documents a space apart, each followed by one.
async function said(histories: Histories, machine: string): Promise<string> {
    const kept = await histories.read(background(), { history: 'part.notes', machine });
    return kept.map((one) => `${one} `).join('');
}

// invariant: every adapter of Histories passes this suite, the fake included. open answers a place that holds
// nothing, where the history `part.notes` may be kept; the suite answers what each of its three cases read.
async function historiesSuite(open: () => Histories): Promise<readonly string[]> {
    const context = background();
    const empty = await said(open(), 'dev');
    const apart = open();
    for (const [machine, document] of [
        ['dev', '{"n":1}'],
        ['lab', '{"n":7}'],
        ['dev', '{"n":2}'],
    ] as const) {
        await apart.append(context, { history: 'part.notes', machine }, document, 5);
    }
    const forgetting = open();
    for (const document of ['{"n":1}', '{"n":2}', '{"n":3}']) {
        await forgetting.append(context, { history: 'part.notes', machine: 'dev' }, document, 2);
    }
    return [
        empty,
        await said(apart, 'dev'),
        await said(apart, 'lab'),
        await said(forgetting, 'dev'),
    ];
}

// value: what the suite reads of an adapter that keeps histories rightly: nothing of a history nothing was added to,
// each machine's documents apart in the order they were added, and the oldest forgotten past what it keeps.
const keptRightly: readonly string[] = ['', '{"n":1} {"n":2} ', '{"n":7} ', '{"n":2} {"n":3} '];

describe('histories', () => {
    test('testTheFakeKeepsHistories', async () => {
        // Given - a fake that holds histories in memory, opened anew for each case

        // When - the suite every adapter of Histories passes reads it
        const read = await historiesSuite(heldHistories);

        // Then - it holds nothing at first, each machine apart in order, and forgets the oldest past what it keeps
        expect(read).toStrictEqual(keptRightly);
    });

    test('testTheMemoryKeepsHistories', async () => {
        // Given - the memory's histories, opened on a shelf of their own for each case

        // When - the suite every adapter of Histories passes reads them
        const read = await historiesSuite(memoryHistories);

        // Then - they keep what the fake keeps
        expect(read).toStrictEqual(keptRightly);
    });
});
