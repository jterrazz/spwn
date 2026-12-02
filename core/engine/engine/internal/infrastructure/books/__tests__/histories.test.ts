import { background } from '../../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { refillable } from '../../../../../../kernel/record/record.ts';
import { historiesSuite, keptRightly } from '../../../../__setup__/histories.ts';
import { openHistories, store } from '../histories.ts';

const says = 'The notes a part took.';

// value: what a call that fails was refused with, empty when it was not.
async function refusedOf(work: () => Promise<unknown>): Promise<string> {
    try {
        await work();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: the memory's histories, opened on a shelf of their own.
function opened(): ReturnType<typeof openHistories> {
    return openHistories([store('part.notes', says)], inProcess());
}

describe('histories', () => {
    test('testTheMemoryKeepsHistories', async () => {
        // Given - the memory's histories, opened on a shelf of their own for each case

        // When - the suite every adapter of Histories passes reads them
        const read = await historiesSuite(opened);

        // Then - they keep what the fake keeps
        expect(read).toStrictEqual(keptRightly);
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
        const read = await refusedOf(async () => await histories.read(context, lab));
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
