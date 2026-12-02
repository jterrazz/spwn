import { background } from '../../confirmation/context.ts';
import { inProcess } from '../process.ts';
import { cases } from './__setup__/gatewaytest.ts';

const encoder = new TextEncoder();

describe('process', () => {
    test.each(cases)('testTheShelfInMemoryKeepsTheContractOfAShelf: %s', async (_, check) => {
        // Given - a shelf in memory of its own, empty, handed the case
        const seen = await check(inProcess());

        // Then - it saw what every shelf sees
        expect(seen.got).toStrictEqual(seen.want);
    });

    test('aKeyAndAStoreAreSortedByTheirBytesAsTheOracleComparesThem', async () => {
        // Given - keys and stores whose UTF-16 order is not the order of their UTF-8 bytes
        const context = background();
        const shelf = inProcess();
        for (const key of ['\u{1F600}', 'Ａ', 'a']) {
            await shelf.put(context, 'probe.one', key, encoder.encode(key));
            await shelf.put(context, `probe.${key}`, 'k', encoder.encode(key));
        }
        const listed = await shelf.list(context, 'probe.one');
        const every = await shelf.all(context);

        // Then - each list is in the order of the bytes, as Go's strings.Compare puts it
        expect(listed.map((row) => row.key)).toStrictEqual(['a', 'Ａ', '\u{1F600}']);
        expect(every.map((row) => `${row.store}/${row.key}`)).toStrictEqual([
            'probe.a/k',
            'probe.one/a',
            'probe.one/Ａ',
            'probe.one/\u{1F600}',
            'probe.Ａ/k',
            'probe.\u{1F600}/k',
        ]);
    });

    test('aDocumentHandedOrReadIsACopyTheShelfNeverShares', async () => {
        // Given - a document put, then changed by its writer, and a document read, then changed by its reader
        const context = background();
        const shelf = inProcess();
        const written = encoder.encode('one');
        await shelf.put(context, 'probe.one', 'a', written);
        written.set([88]);
        const [read] = await shelf.get(context, 'probe.one', 'a');
        read.set([89]);
        const [again] = await shelf.get(context, 'probe.one', 'a');

        // Then - the shelf still keeps the bytes it was handed
        expect(again).toStrictEqual(encoder.encode('one'));
    });
});
