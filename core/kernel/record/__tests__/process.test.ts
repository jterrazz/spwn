import { background } from '../../confirmation/context.ts';
import { inProcess } from '../process.ts';
import { cases } from './__setup__/gatewaytest.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: what a promise was refused with, or nothing.
async function refusedBy(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'nothing refused';
}

describe('process', () => {
    test.each(cases)('testTheShelfInMemoryKeepsTheContractOfAShelf: %s', async (_, check) => {
        // Given - a shelf in memory of its own, empty, handed the case
        const seen = await check(inProcess());

        // Then - it saw what every shelf sees
        expect(seen.got).toStrictEqual(seen.want);
    });

    test('aShelfAskedAgainFromInsideAChangeOrAMoveRefusesTheInnerAsk', async () => {
        // Given - an amend whose change writes to the shelf, and a rekey whose move reads it, neither awaited inside
        const context = background();
        const shelf = inProcess();
        await shelf.put(context, 'probe.one', 'a', encoder.encode('a'));
        const inner: Promise<unknown>[] = [];
        await shelf.amend(context, 'probe.one', 'a', () => {
            inner.push(shelf.put(context, 'probe.one', 'b', encoder.encode('slipped')));
            return encoder.encode('amended');
        });
        await shelf.rekey(context, [
            {
                row: (key, document) => {
                    inner.push(shelf.get(context, 'probe.one', key));
                    return [key, document, false];
                },
                store: 'probe.one',
            },
        ]);
        const refusals = await Promise.all(inner.map(async (promise) => await refusedBy(promise)));
        const rows = await shelf.list(context, 'probe.one');

        // Then - each inner ask is refused, and the shelf holds the amend's write alone
        expect(refusals).toStrictEqual([
            'record: the shelf in memory is asked again from inside a change or a move',
            'record: the shelf in memory is asked again from inside a change or a move',
        ]);
        expect(rows.map((row) => `${row.key}=${decoder.decode(row.document)}`)).toStrictEqual([
            'a=amended',
        ]);
    });
});
