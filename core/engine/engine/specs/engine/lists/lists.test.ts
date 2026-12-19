import { example } from '@spwn/extensions/example';

import { adapted, on } from '../../../../../extension/adapter.ts';
import { defineCall } from '../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Traits } from '../../../../../extension/machine.ts';
import { listing, plugIcon } from '../../../../../extension/page.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { ask, asks } from '../../../../../kernel/page/button.ts';
import { document } from '../../../../../kernel/page/document.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { over } from '../../../composition.ts';
import type { Spaces } from '../../../composition.ts';
import { shownOf } from '../../../internal/application/lists.ts';
import { Switches } from '../../../internal/application/switches.ts';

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
        calls: [defineCall({ declaration: read, run: async () => await Promise.resolve({}) })],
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

// value: what reading a list of the Machine space, laid out in `pattern`, whose presenter writes `written`, was refused
// with, empty when it was read.
async function listRead(pattern: string, written: ReturnType<typeof document>): Promise<string> {
    const core = over(
        started,
        {
            lists: [
                {
                    answer: async () => await Promise.resolve({}),
                    blocks: () => written,
                    group: 'Work',
                    id: 'shelf',
                    mark: 'layers',
                    order: 9,
                    pattern,
                    space: machineSpace,
                    title: 'Shelf',
                },
            ],
        },
        example(),
    );
    const pages = core.calls.find((one) => one.meta().name === 'pages.read');
    return await refusedOf(
        async () => await pages?.invoke(background(), '{"page":"machine/shelf"}'),
    );
}

// value: what a part is handed that the page under test must never ask for.
const unused = (): never => {
    throw new Error('unused');
};

const sunPage = {
    answers: 'tally.show',
    icon: 'sun',
    id: 'tally',
    order: 1,
    pattern: 'dashboard',
    title: 'Tally',
} as const;

// value: an extension whose one part is placed on the Mac the engine runs on, and one that adapts nothing.
const bound: Extension = {
    adapters: [adapted('power', [on('macos.host')])],
    name: 'bound',
    pages: [sunPage],
    space: machineSpace,
    summary: 'Runs on the Mac.',
};

// value: what This Mac and `dev`, an Ubuntu guest, say they are.
const said = async (_context: unknown, machine: string): Promise<Traits> =>
    await Promise.resolve(
        machine === thisMac
            ? {
                  arch: 'arm64',
                  distro: 'macos',
                  like: [],
                  role: 'host',
                  system: 'macos',
                  version: '26.1',
              }
            : {
                  arch: 'aarch64',
                  distro: 'ubuntu',
                  like: ['debian'],
                  role: 'guest',
                  system: 'linux',
                  version: '24.04',
              },
    );
const free: Extension = {
    name: 'free',
    pages: [sunPage],
    space: machineSpace,
    summary: 'Runs anywhere.',
};

describe('lists', () => {
    test('a list whose document is not sound, or not of its pattern, is refused before it reaches a face', async () => {
        // Given - a list whose document says no sentence, and one laid out in a pattern that is none

        // When - each is read as a face reads it
        const unsound = await listRead(listing, document({ says: '' }));
        const unfit = await listRead('no-such-pattern', document({ says: 'the shelf' }));
        const shown = await listRead(listing, document({ says: 'the shelf' }));

        // Then - both are refused, naming why, and a sound document of its pattern is read
        expect([
            unsound.includes('the page does not say its sentence'),
            unfit.includes('the pattern "no-such-pattern" is none of'),
            shown,
        ]).toStrictEqual([true, true, '']);
    });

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

    test('a page of an extension is listed on a machine its adapters resolve on alone', async () => {
        // Given - one extension placed on `macos.host`, one that adapts nothing, no switch turning either
        const unturned = new Switches({
            book: unused,
            declared: unused,
            locate: unused,
            names: [],
            opted: [],
        });

        // When - the page of each is asked whether it is listed on This Mac and on a machine of the fleet
        const [tied] = shownOf(bound, unused, unturned, said);
        const [loose] = shownOf(free, unused, unturned, said);

        // Then - the bound one is listed on This Mac alone, the free one carries no condition at all
        expect([
            await tied?.on?.(background(), thisMac),
            await tied?.on?.(background(), 'dev'),
        ]).toStrictEqual([true, false]);
        expect(loose?.on).toBeUndefined();
    });

    test('where it applies decides before a switch does: a switched extension is listed where it applies alone', async () => {
        // Given - the extension placed on `macos.host`, which a switch turns, the switch unreadable
        const switched = new Switches({
            book: unused,
            declared: unused,
            locate: unused,
            names: ['bound'],
            opted: [],
        });

        // When - its page is asked whether it is listed on This Mac and on a machine of the fleet
        const [turned] = shownOf(bound, unused, switched, said);

        // Then - listed on This Mac, never on a machine of the fleet
        expect([
            await turned?.on?.(background(), thisMac),
            await turned?.on?.(background(), 'dev'),
        ]).toStrictEqual([true, false]);
    });
});
