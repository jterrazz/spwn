import type { Document } from '@spwn/core/extension';

import { storage } from '../../../extension.ts';

function drawn(answer: string): Document {
    const [page] = storage().pages ?? [];
    if (page?.blocks === undefined) {
        throw new Error('the extension draws no page of blocks');
    }
    return page.blocks(answer);
}

describe('page', () => {
    test('testThePageSaysWhatWasReadAndNamesWhatWasNot: a folder not there is no row, one unread or too slow is named and never sized', () => {
        // Given - what storage show answered for a machine with an npm cache and two folders not sized
        const answer =
            '{"machine":"dev","used":5120,"free":5120,"images":2,"rebuilt":[{"plugin":"npm","goes":"npm cache","size":3072}],"unread":[{"folder":"Library/Developer/Xcode/DerivedData","why":"unreadable"},{"folder":".npm/_cacache","why":"too-slow"}]}';

        // When - the page is drawn
        const document = JSON.stringify(drawn(answer));

        // Then - it is the document the oracle drew, byte for byte
        expect(document).toBe(
            '{"actions":[{"kind":"call","asks":{"kind":"yes"},"call":"storage.free","label":"Free 3 GB or more","target":"dev","weight":"primary"},{"kind":"call","arguments":{"machine":"dev"},"asks":{"kind":"name","input":"plugin"},"call":"storage.move","label":"Move a folder","weight":"plain"}],' +
                '"blocks":[{"kind":"shares","parts":[{"amount":{"unit":"GB","value":3},"label":"Caches, not all sized"},{"amount":{"unit":"GB","value":2},"label":"Not sorted yet"}],"rest":{"amount":{"unit":"GB","value":5},"label":"Free"}},' +
                '{"kind":"table","aside":{"kind":"text","quiet":true,"text":"by plugin · its tools fetch or build it again · not read: Library/Developer/Xcode/DerivedData · too slow to size: .npm/_cacache"},"columns":["Plugin","What goes","Size",""],"none":"No folder that can be rebuilt was sized.",' +
                '"rows":[[{"kind":"named","label":"npm","mark":"plugin","nested":false},{"kind":"text","quiet":true,"text":"npm cache"},{"kind":"amount","amount":{"unit":"GB","value":3}},{"kind":"action","action":{"kind":"call","asks":{"kind":"yes"},"call":"storage.free","label":"Free","waits":"Waits for storage free to free one plugin alone.","weight":"plain"}}]],"title":"Can be rebuilt"},' +
                '{"kind":"table","aside":{"kind":"text","quiet":true,"text":"what a plugin keeps in the home · nothing rebuilds it"},"columns":["Plugin","What goes",""],"none":"Nothing found to erase, but not every folder was read.",' +
                '"rows":[[{"kind":"named","label":"npm","mark":"plugin","nested":false},{"kind":"text","quiet":true,"text":".npm"},' +
                '{"kind":"action","action":{"kind":"call","arguments":{"machine":"dev"},"asks":{"kind":"name","input":"plugin"},"call":"storage.erase","label":"Erase data","target":"npm","weight":"danger"}}]],"title":"Erased for good"}],' +
                '"says":"dev · 5 GB used of 10 GB"}',
        );
    });

    test('the table of what an erase takes answers no rows, never none, when no plugin of the answer has any', () => {
        // Given - what storage show answered for a machine with nothing rebuildable
        const answer =
            '{"machine":"dev","used":5120,"free":5120,"images":2,"rebuilt":[],"unread":[]}';

        // When - the page is drawn
        const document = JSON.stringify(drawn(answer));

        // Then - the table of what is erased for good holds an empty list of rows
        expect(document).toContain(
            '"none":"Nothing to erase.","rows":[],"title":"Erased for good"',
        );
    });

    test('a machine whose folders could not be read says so where its rows would be, never that there is nothing', () => {
        // Given - what storage show answered for a machine none of whose caches could be read
        const answer =
            '{"machine":"dev","used":5120,"free":5120,"images":2,"rebuilt":[],"unread":[{"folder":".cache","why":"unreadable"}]}';

        // When - the page is drawn
        const document = JSON.stringify(drawn(answer));

        // Then - each table says what it lacks, the folder is named, and no free is offered
        expect(document).toContain('"none":"No folder that can be rebuilt was sized."');
        expect(document).toContain(
            '"none":"Nothing found to erase, but not every folder was read."',
        );
        expect(document).toContain('not read: .cache');
        expect(document).not.toContain('storage.free');
    });

    test("the page of This Mac offers no free, whose folder a page cannot type: the home's .cache is the owner's to name", () => {
        // Given - what storage show answered for This Mac with an npm cache
        const answer =
            '{"machine":"This Mac","used":5120,"free":5120,"images":2,"rebuilt":[{"plugin":"npm","goes":"npm cache","size":3072}],"unread":[]}';

        // When - the page is drawn
        const { actions } = drawn(answer);

        // Then - it offers the move alone
        expect(
            (actions ?? []).map((one) => (one.kind === 'call' ? one.call : one.kind)),
        ).toStrictEqual(['storage.move']);
    });

    test('a machine with no cache is offered no free: the one free figure the page says is its disk', () => {
        // Given - what storage show answered for a fresh machine with nothing rebuildable
        const answer =
            '{"machine":"dev","used":4403,"free":13004,"images":2,"rebuilt":[],"unread":[]}';

        // When - the page is drawn
        const { actions } = drawn(answer);

        // Then - it offers the move alone, never a "Free 0 GB" beside the free share
        expect(
            (actions ?? []).map((one) => (one.kind === 'call' ? one.label : one.kind)),
        ).toStrictEqual(['Move a folder']);
    });

    test('testAnEraseIsNeverOfferedAsSomethingRebuilt: an erase is offered under words that say nothing rebuilds it', () => {
        // Given - what storage show answered for a machine with an npm cache
        const answer =
            '{"machine":"dev","used":5120,"free":5120,"images":2,"rebuilt":[{"plugin":"npm","goes":"npm cache","size":3072}],"unread":[]}';

        // When - every erase the page offers is found, with the table it is offered in
        const offered: (readonly [string, string, string])[] = [];
        for (const block of drawn(answer).blocks) {
            if (block.kind !== 'table') {
                continue;
            }
            const aside = block.aside?.kind === 'text' ? block.aside.text : '';
            for (const cell of block.rows.flat()) {
                if (
                    cell.kind === 'action' &&
                    cell.action?.kind === 'call' &&
                    cell.action.call === 'storage.erase'
                ) {
                    offered.push([cell.action.target ?? '', block.title, aside]);
                }
            }
        }

        // Then - npm's erase is offered once, in a table that promises no rebuild and says nothing of the owner's is kept
        expect(offered).toHaveLength(1);
        expect(
            offered.filter(
                ([, title, aside]) =>
                    title.toLowerCase().includes('rebuilt') ||
                    aside.includes('nothing of yours is lost'),
            ),
        ).toStrictEqual([]);
    });
});
