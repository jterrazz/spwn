import { example } from '@spwn/extensions/example';

import type { Extension } from '../../../../../extension/extension.ts';
import { Router } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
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

// value: histories that keep nothing and write down what they are handed: the store, the machine and the document.
function writing(appended: string[]): Histories {
    return {
        append: async (_context, at, document) => {
            appended.push(`${at.history}/${at.machine}: ${document}`);
            await Promise.resolve();
        },
        read: async () => await Promise.resolve([]),
    };
}

// value: a part of the proofs that keeps one history, `notes`, and whose check notes the machine it is read on.
function noting(): Extension {
    return {
        checks: [
            {
                name: 'noted',
                read: async (context, machine) => {
                    await machine.remember(context, 'notes', '{"n":1}');
                    return [];
                },
            },
        ],
        histories: [{ description: 'The notes a part took.', keeps: 5, name: 'notes' }],
        name: 'noter',
        summary: 'A part of the proofs that keeps notes.',
    };
}

// value: what the parts of a proof are composed with, over the histories given, before its extensions and its spaces.
function handing(
    histories: () => Histories,
): Omit<Parameters<typeof composeParts>[0], 'extensions' | 'spaces'> {
    const shelf = inProcess();
    return {
        effects: [],
        faces: [],
        file: undefined,
        histories,
        homed: undefined,
        peers: new Router(),
        process: 0,
        shelf: () => shelf,
    };
}

// value: whether each page the parts give says when its part is on, by the page's id.
function switchedPages(composed: ReturnType<typeof composeParts>): readonly [string, boolean][] {
    return (composed.pages ?? []).map((page) => [page.id, page.on !== undefined]);
}

describe('parts', () => {
    test('a page of a part of a space is on everywhere, and a page of an extension the program listed follows its switch', () => {
        // Given - the specimen handed once as a part of a space, once as an extension the program listed
        const handed = handing(unkept);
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

    test('a part reaches the histories of the memory through the handle the engine opens for it, in a store of its own name', async () => {
        // Given - a part that keeps a history, over a space whose machines are all there, and histories that write
        const appended: string[] = [];
        const composed = composeParts({
            ...handing(() => writing(appended)),
            extensions: [noting()],
            spaces: {
                fleet: () => ({
                    locate: async () => {
                        await Promise.resolve();
                    },
                }),
            },
        });

        // When - its check is read on dev
        await composed.checks[0]?.read(background(), 'dev');

        // Then - the note reached the histories the engine composed, in the store named after the part
        expect(appended).toStrictEqual(['noter.notes/dev: {"n":1}']);
    });
});
