import { example } from '@spwn/extensions/example';

import { Router } from '../../../../../kernel/call/call.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Histories } from '../gateway/histories.ts';
import { composeParts } from '../parts.ts';

// value: histories that keep nothing, which no page of the proof reads.
function unkept(): Histories {
    return {
        append: async () => {
            await Promise.resolve();
        },
        read: async () => await Promise.resolve([]),
    };
}

// value: whether each page the parts give says when its part is on, by the page's id.
function switchedPages(composed: ReturnType<typeof composeParts>): readonly [string, boolean][] {
    return (composed.pages ?? []).map((page) => [page.id, page.on !== undefined]);
}

describe('parts', () => {
    test('a page of a part of a space is on everywhere, and a page of an extension the program listed follows its switch', () => {
        // Given - the specimen handed once as a part of a space, once as an extension the program listed
        const shelf = inProcess();
        const handed = {
            effects: [],
            faces: [],
            file: undefined,
            histories: unkept,
            homed: undefined,
            peers: new Router(),
            process: 0,
            shelf: () => shelf,
        };
        const ofSpace = composeParts({
            ...handed,
            extensions: [],
            spaces: { parts: () => [example()] },
        });
        const listed = composeParts({ ...handed, extensions: [example()], spaces: {} });

        // When - their pages are read
        const pages = [switchedPages(ofSpace), switchedPages(listed)];

        // Then - no switch turns the page of the space's part; the extension's page reads its switch
        expect(pages).toStrictEqual([[['example', false]], [['example', true]]]);
    });
});
