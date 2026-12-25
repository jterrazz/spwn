import { background } from '../../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { refillable } from '../../../../../../kernel/record/record.ts';
import type { Histories } from '../../../application/gateway/histories.ts';
import { openHistories, store } from '../histories.ts';

const says = 'The notes a part took.';

// value: the memory's histories, opened on a shelf of their own.
function memoryHistories(): Histories {
    return openHistories([store('part.notes', says)], inProcess());
}

// value: what a history of a machine holds, its documents a space apart, each followed by one.
async function said(histories: Histories, machine: string): Promise<string> {
    const kept = await histories.read(background(), { history: 'part.notes', machine }, 5);
    return kept.map((one) => `${one} `).join('');
}

// invariant: the suite every adapter of Histories passes, as specs/engine/histories/histories.test.ts runs it on the
// fake, case for case: a place that holds nothing, machines apart, and the oldest forgotten past what it keeps.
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

// value: what a call that fails was refused with, empty when it was not.
async function refusedOf(work: () => Promise<unknown>): Promise<string> {
    try {
        await work();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('histories', () => {
    test('testTheMemoryKeepsHistories', async () => {
        // Given - the memory's histories, opened on a shelf of their own for each case

        // When - the suite every adapter of Histories passes reads them
        const read = await historiesSuite(memoryHistories);

        // Then - they keep what the fake keeps: nothing at first, each machine apart in order, the oldest forgotten
        expect(read).toStrictEqual(['', '{"n":1} {"n":2} ', '{"n":7} ', '{"n":2} {"n":3} ']);
    });

    test('testAHistoryIsABookOfTheMemory', async () => {
        // Given - the store of a history, and its histories on a shelf of their own
        const context = background();
        const declared = store('part.notes', says);
        const shelf = inProcess();
        const histories = openHistories([declared], shelf);
        const lab = { history: 'part.notes', machine: 'lab' };

        // When - a document is added for dev, and a row that is no history is planted for lab
        await histories.append(context, { history: 'part.notes', machine: 'dev' }, '{"n":1}', 3);
        const rows = await shelf.all(context);
        shelf.plant(
            'part.notes',
            'lab',
            new TextEncoder().encode('{"kind":"history","documents":[1]}'),
        );
        const read = await refusedOf(async () => await histories.read(context, lab, 3));
        const written = await refusedOf(async () => {
            await histories.append(context, lab, '{"n":2}', 3);
        });

        // Then - the store is refillable and says its line, the row is the history, and the damaged one is never read nor written
        expect([declared.keeping, declared.document.describe().says]).toStrictEqual([
            refillable,
            says,
        ]);
        expect(
            rows.map((row) => [row.store, row.key, new TextDecoder().decode(row.document)]),
        ).toStrictEqual([
            ['part.notes', 'dev', String.raw`{"kind":"history","documents":["{\"n\":1}"]}`],
        ]);
        expect(read.startsWith('record.damaged: part.notes/lab')).toBe(true);
        expect(written).not.toBe('');
    });
});
