import { keptOwed, owedOut } from '../__setup__/stores.ts';

const reset = '{"call":"memory.reset","input":{},"typed":"reset"}';
const dump = '{"call":"memory.dump","input":{}}';
const owed = new Set(['activity.samples', 'journal.lines']);

describe('stores', () => {
    test('the oracle reset and dump are read without the stores the port owes, and every other store stays to compare', () => {
        // Given - the oracle emptying two owed stores and one the port declares, and a dump with a row of each
        const emptied = owedOut(
            reset,
            '{"answer":{"emptied":["activity.samples","journal.lines","probe.seen"]}}\n',
            owed,
        );
        const rows = owedOut(
            dump,
            '{"answer":{"rows":[{"store":"journal.lines","key":"a","document":"\\u003cx\\u003e"},{"store":"vault.book","key":"b","document":"\\u003cy\\u003e"}]}}\n',
            owed,
        );
        const untouched = '{"answer":{"emptied":["probe.seen"]}}\n';

        // Then - the owed stores leave, the rest is written as Go writes it, and an answer naming none is told as it was
        expect([emptied, rows, owedOut(reset, untouched, owed)]).toStrictEqual([
            '{"answer":{"emptied":["probe.seen"]}}\n',
            '{"answer":{"rows":[{"store":"vault.book","key":"b","document":"\\u003cy\\u003e"}]}}\n',
            untouched,
        ]);
    });

    test('a port whose reset empties a kept store, or forgets one it fills again, differs from the oracle read without what it owes', () => {
        // Given - the oracle emptying an owed store and a refilled store the port declares
        const oracle = owedOut(
            reset,
            '{"answer":{"emptied":["activity.samples","probe.seen"]}}\n',
            owed,
        );

        // Then - a port that also empties device.book, and one that forgets probe.seen, each tell another answer
        expect([
            oracle === '{"answer":{"emptied":["device.book","probe.seen"]}}\n',
            oracle === '{"answer":{"emptied":[]}}\n',
            oracle === '{"answer":{"emptied":["probe.seen"]}}\n',
        ]).toStrictEqual([false, false, true]);
    });

    test('a store the port keeps is owed no longer: its line is stale', () => {
        // Given - the port's reset naming an owed store
        const told = [{ line: reset, port: '{"answer":{"emptied":["journal.lines"]}}\n' }];

        // Then - its line of untranslated.txt is named stale
        expect(keptOwed(told, owed)).toStrictEqual([
            'untranslated.txt owes the store journal.lines, and the port keeps it',
        ]);
    });
});
