import { example } from '@spwn/extensions/example';

import { bind } from '../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { listing, plugIcon } from '../../../../../extension/page.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { ask, asks } from '../../../../../kernel/page/button.ts';
import { document } from '../../../../../kernel/page/document.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { over } from '../../../composition.ts';
import type { Spaces } from '../../../composition.ts';

const started = { started: { pid: 0, since: '', socket: '' } };

// value: what a work was refused with, empty when it was not.
async function refusedOf(work: () => unknown): Promise<string> {
    try {
        await work();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

const read = {
    answers: wire.document('', {}),
    errors: [],
    example: 'tally read',
    inputs: {},
    mark: 'reads',
    name: 'tally.read',
    summary: 'Read the tally.',
} as const;

// value: a part of the core of one page that declares `declared` as its act.
function tally(declared: string): NonNullable<Spaces['parts']> {
    const part: Extension = {
        calls: [bind(read, async () => await Promise.resolve({}))],
        name: 'tally',
        pages: [
            {
                acts: [declared],
                answers: read.name,
                blocks: () => document({ says: 'the tally' }),
                icon: plugIcon,
                id: 'tally',
                order: 9,
                pattern: listing,
                title: 'Tally',
            },
        ],
        summary: 'A tally a page shows.',
    };
    return () => [part];
}

// value: the document of a list whose one button makes a call.
function pressed(): ReturnType<typeof document> {
    return document({
        actions: [ask({ asks: asks(), call: 'shelf.empty', label: 'Empty', weight: 'plain' })],
        says: 'the shelf',
    });
}

// value: what composing the engine over a part whose page declares `declared` was refused with, empty when it was not.
async function composed(declared: string): Promise<string> {
    return await refusedOf(() => over(started, { parts: tally(declared) }, example()));
}

describe('lists', () => {
    test('testAListWhoseDocumentOffersACallIsRefused', async () => {
        // Given - a list of the Machine space, the one space of beta 1.0, whose document offers a button that makes a call
        const core = over(
            started,
            {
                lists: [
                    {
                        answer: async () => await Promise.resolve({}),
                        blocks: pressed,
                        group: 'Work',
                        id: 'shelf',
                        mark: 'layers',
                        order: 9,
                        pattern: listing,
                        space: machineSpace,
                        title: 'Shelf',
                    },
                ],
            },
            example(),
        );
        const pages = core.calls.find((one) => one.meta().name === 'pages.read');

        // When - the list is read as a face reads it
        const refused = await refusedOf(
            async () => await pages?.invoke(background(), '{"page":"machine/shelf"}'),
        );

        // Then - the document is refused before it reaches a face
        expect(pages).toBeDefined();
        expect(refused).toContain(
            'the page shelf offers the call "shelf.empty", which is none of the acts it declares',
        );
    });

    test('testAPartOfTheCoreDeclaresOnlyACallTheProgramAnswers', async () => {
        // Given - a part of the core whose page declares the call of the needs brick, and one whose page declares none

        // When - the engine is composed over each
        const told = [await composed('needs.fix'), await composed('needs.burn')];

        // Then - the call another brick answers composes, and a name no brick answers is refused before the program runs
        expect(told[0]).toBe('');
        expect(told[1]).toContain(
            'tally: the page tally offers the act "needs.burn", which no brick of the program answers',
        );
    });
});
