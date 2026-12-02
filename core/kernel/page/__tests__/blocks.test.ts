import {
    asks,
    browser,
    card,
    cards,
    choice,
    document,
    form,
    glyphs,
    kinds,
    list,
    option,
    pick,
    quantity,
    setting,
    sketch,
    sound,
    split,
    swatches,
    switcher,
    twig,
    waits,
} from '../page.ts';
import type { Block, Preview } from '../page.ts';
import { everyBlock, plain } from './__setup__/blocks.ts';
import { refusedBlocks } from './__setup__/refused.ts';

const empties: readonly (readonly [string, unknown, string])[] = [
    ['a split', split(), '{"kind":"split","main":[],"side":[]}'],
    [
        'a tree',
        browser(),
        '{"kind":"browser","beside":{"actions":[],"blocks":[],"label":"","mark":"","says":""},"none":"","rows":[],"sought":{"label":"","text":""}}',
    ],
    [
        'a form of an empty choice',
        form({ rows: [setting({ control: choice() })] }),
        '{"kind":"form","rows":[{"control":{"kind":"choice","options":[]},"detail":"","label":""}],"title":""}',
    ],
    ['a list', list(), '{"kind":"list","items":[],"title":""}'],
    [
        'the switch of a card',
        card({
            label: 'Ports',
            mark: 'arrows',
            switch: switcher({ on: true, press: plain('example.off', 'Off') }),
        }),
        '{"label":"Ports","line":"","mark":"arrows","nested":false,"switch":{"kind":"switch","on":true,"press":{"kind":"call","asks":{"kind":"none"},"call":"example.off","label":"Off","weight":"plain"}}}',
    ],
];

const glimpses: readonly (readonly [string, Preview])[] = [
    ['{"kind":"colours","colours":[],"says":""}', swatches()],
    ['{"kind":"marks","marks":[],"says":""}', glyphs()],
    ['{"kind":"sketch","says":"3 kept"}', sketch({ says: '3 kept' })],
];

const questions = document({
    blocks: everyBlock,
    says: 'It.',
    tabs: pick({ options: [option({ id: 'all', label: 'All' })], picked: 'all' }),
});

function kindWritten(block: Block): string {
    return /^\{"kind":"(?<kind>\w+)"/u.exec(JSON.stringify(block))?.groups?.kind ?? '';
}

const kindsWritten = questions.blocks.map((block) => kindWritten(block));

describe('blocks', () => {
    test('testEveryBlockIsWrittenUnderItsKind: the fifteen kinds', () => {
        // Given - a document that holds one block of each of the fifteen kinds

        // Then - it is sound, and the kinds written are the list the brick declares
        expect(sound(questions)).toBe('');
        expect(kindsWritten).toStrictEqual([...kinds]);
    });

    test('testEveryBlockIsWrittenUnderItsKind: cards stand with no head', () => {
        // Given - cards with no title
        const untitled = document({
            blocks: [cards({ cards: [card({ label: 'Tokens', mark: 't1' })] })],
            says: 'It.',
        });

        // Then - they are sound
        expect(sound(untitled)).toBe('');
    });

    test.each(empties)(
        'testEveryBlockIsWrittenUnderItsKind: %s is written empty, never null',
        (_does, given, want) => {
            // Given - a block holding nothing

            // Then - its lists are written empty
            expect(JSON.stringify(given)).toBe(want);
        },
    );

    test('testEveryBlockIsWrittenUnderItsKind: a row of a tree says what waits on it', () => {
        // Given - a row of a tree with what waits on it, and no page
        const waiting = waits({ amount: quantity({ unit: 'count', value: 3 }), urgent: true });
        const row = twig({ id: 'a', label: 'A', note: waiting });

        // Then - it is written with its note, and without the page it opens
        expect(JSON.stringify(row)).toBe(
            '{"current":false,"deep":0,"id":"a","label":"A","note":{"amount":{"unit":"count","value":3},"urgent":true}}',
        );
    });

    test.each(glimpses)('testEveryBlockIsWrittenUnderItsKind: a glimpse %s', (want, given) => {
        // Given - a glimpse of a page

        // Then - it is written with its kind first and its lists empty
        expect(JSON.stringify(given)).toBe(want);
    });

    test.each(refusedBlocks)('testWhatABlockDoesNotHoldIsRefused: %s', (want, block) => {
        // Given - a block that holds what its closed lists do not

        // Then - it is refused in words, before it is sent
        expect(sound(document({ blocks: [block], says: 'It.' }))).toBe(want);
    });

    test('testWhatABlockDoesNotHoldIsRefused: a name typed names its input', () => {
        // Given - an action that asks a name typed and does not say which input of its call is typed
        const unnamed = document({
            actions: [
                plain('example.free', 'Free', { asks: asks({ kind: 'name' }), weight: 'danger' }),
            ],
            says: 'It.',
        });

        // Then - it is refused
        expect(sound(unnamed)).toBe(
            'an action asks for a name typed, and does not say which input of its call is typed',
        );
    });

    test('testWhatABlockDoesNotHoldIsRefused: an action is written with what its call asks', () => {
        // Given - an action that asks a name typed, one that waits, and one that asks nothing
        const asked = plain('example.free', 'Free', {
            asks: asks({ input: 'machine', kind: 'name' }),
            weight: 'danger',
        });
        const waiting = plain('example.move', 'Move', { waits: 'the sheet that picks a folder' });

        // Then - each is written with what its call asks of the owner, by one word
        const blank = plain('example.blank', 'Blank', { asks: asks({ kind: '' }) });
        expect(JSON.stringify([asked, waiting, plain('example.read', 'Read'), blank])).toBe(
            '[{"kind":"call","asks":{"kind":"name","input":"machine"},"call":"example.free","label":"Free","weight":"danger"},' +
                '{"kind":"call","asks":{"kind":"none"},"call":"example.move","label":"Move","waits":"the sheet that picks a folder","weight":"plain"},' +
                '{"kind":"call","asks":{"kind":"none"},"call":"example.read","label":"Read","weight":"plain"},' +
                '{"kind":"call","asks":{"kind":"none"},"call":"example.blank","label":"Blank","weight":"plain"}]',
        );
    });
});
