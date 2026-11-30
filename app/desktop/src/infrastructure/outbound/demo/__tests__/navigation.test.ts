import type { Asked, Block, Navigation, PageRead } from '@spwn/extension';
import { describe, expect, test } from 'vitest';

import type { Contribution } from '../../../../application/gateway/engine.ts';
import { demoEngine } from '../demo.ts';
import type { StandIns } from '../stand-in.ts';

function contribution(name: string, title: string): Contribution {
    return { checks: [], glances: [], histories: [], name, outline: true, space: 'machine', title };
}

// value: two extensions of Machine as a program would list them, one on every machine and one off there.
const LISTED: readonly Contribution[] = [
    contribution('measures', 'Measures'),
    contribution('resting', 'Resting'),
];

// value: what stands in for the two: a line on every machine for each, the second off there, and its page itself.
const STOOD: StandIns = {
    measures: { onMachine: { says: '1 sign-in needs you' } },
    resting: {
        offOnMachine: true,
        onMachine: { says: 'off · starts with its Mac' },
        page: (asked) => ({ blocks: [], says: `handed, scoped to ${asked.scope ?? 'all'}` }),
    },
};

function answered(page: string, asked: Asked = {}): PageRead {
    let heard: PageRead = { state: 'loading' };
    demoEngine('drawn', LISTED, STOOD).read(page, asked, (read) => {
        heard = read;
    });
    return heard;
}

function cards(read: PageRead): Extract<Block, { readonly kind: 'cards' }> | undefined {
    const found =
        read.state === 'read'
            ? read.document.blocks.find((block) => block.kind === 'cards')
            : undefined;
    return found?.kind === 'cards' ? found : undefined;
}

describe('navigation', () => {
    test('the home of a machine turns each extension on or off by the call the command line names', () => {
        // Given - the home of a machine, one extension on there and one off
        const home = cards(answered('machine/at:linux-dev'));

        // Then - each card says its line and its switch, which asks the other way on that machine
        expect(
            home?.cards.map((card) => [
                card.label,
                card.line,
                card.switch?.on,
                card.switch?.press.kind === 'call' && [
                    card.switch.press.call,
                    card.switch.press.target,
                    card.switch.press.arguments,
                    card.switch.press.waits,
                ],
            ]),
        ).toStrictEqual([
            [
                'Measures',
                '1 sign-in needs you',
                true,
                [
                    'extensions.off',
                    'measures',
                    { machine: 'linux-dev' },
                    'Waits for the engine to turn an extension on or off.',
                ],
            ],
            [
                'Resting',
                'off · starts with its Mac',
                false,
                [
                    'extensions.on',
                    'resting',
                    { machine: 'linux-dev' },
                    'Waits for the engine to turn an extension on or off.',
                ],
            ],
        ]);
        expect(home?.title).toBe('Extensions');
        expect(home?.aside).toStrictEqual({
            kind: 'text',
            quiet: true,
            text: '1 of 2 on · off leaves its navigation',
        });
    });

    test('the tree of a machine lists only the extensions on there', () => {
        // Given - the navigation of the demo
        let heard: Navigation | undefined;
        demoEngine('drawn', LISTED, STOOD).navigate((navigation) => {
            heard = navigation;
        });
        const place = heard?.places?.find((known) => known.entry.label === 'linux-dev');

        // Then - its group of extensions holds the one on, under its title
        expect(place?.groups.at(-1)).toStrictEqual({
            entries: [
                {
                    label: 'Measures',
                    mark: 'layers',
                    nested: false,
                    page: 'machine/at:linux-dev/measures',
                },
            ],
            title: 'Its extensions',
        });
    });

    test('a page the fixture hands for an extension is read under what is asked of it', () => {
        // Given - the page of an extension the demo writes nothing for, but what stands in for it hands
        const read = answered('machine/resting', { scope: 'linux-dev' });

        // Then - it is the page handed, under the scope asked
        expect(read.state === 'read' ? read.document.says : '').toBe('handed, scoped to linux-dev');
    });
});
