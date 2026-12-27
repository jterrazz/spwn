import { describe, expect, test } from 'vitest';

import type { Image } from '../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { lined } from '../fleet/__tests__/bench.ts';
import type { Lined } from '../fleet/__tests__/bench.ts';
import { engineFleet } from '../fleet/fleet.ts';
import refusals from '../fleet/refusals.generated.json' with { type: 'json' };
import { imagesIn } from '../images.ts';
import type { Heard, Word } from '../watched.ts';

type Held = {
    readonly call: string;
    readonly input: unknown;
    readonly tell: (heard: Heard) => void;
    readonly word: undefined | Word;
};

function holding(): { readonly asked: Held[]; readonly transport: Lined } {
    const asked: Held[] = [];
    return {
        asked,
        transport: lined((call, input, tell, word) => {
            asked.push({ call, input, tell, word });
            return () => undefined;
        }),
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

function heardBy(
    transport: Lined,
): (readonly Pick<Image, 'name' | 'state' | 'system'>[] | undefined)[] {
    const heard: (readonly Pick<Image, 'name' | 'state' | 'system'>[] | undefined)[] = [];
    const fleet = engineFleet({ transport, timer: { after: () => () => undefined } });
    fleet.images((read) => {
        if (read.kind === 'waiting') {
            return;
        }
        heard.push(
            read.kind === 'read'
                ? read.value.map(({ name, state, system }) => ({ name, state, system }))
                : undefined,
        );
    });
    return heard;
}

const usersOf = (more: object) =>
    imagesIn({ images: [{ name: 'macos', state: 'here', system: 'macos', ...more }] })?.[0]?.usedBy;

describe('images', () => {
    test('the images are asked once by images.list, with no input and no word, the store’s absent ones included (R1, R2)', () => {
        // Given - an engine that knows an image held, one older and one absent
        const on = holding();
        const heard = heardBy(on.transport);

        // When - it answers
        on.asked[0]?.tell(
            line({
                answer: {
                    images: [
                        {
                            name: 'ubuntu-24.04',
                            source: 'ghcr.io/x@sha256:1',
                            state: 'here',
                            system: 'linux',
                            fetched: '2026-12-04T13:47:00Z',
                        },
                        {
                            name: 'base-ubuntu',
                            source: 'ghcr.io/y@sha256:2',
                            state: 'older',
                            system: 'linux',
                        },
                        {
                            name: 'macos',
                            source: 'ghcr.io/z@sha256:3',
                            state: 'absent',
                            system: 'darwin',
                        },
                    ],
                },
            }),
        );

        // Then - a read with nothing carried, and the three images with their states
        expect(on.asked.map(({ call, input, word }) => ({ call, input, word }))).toStrictEqual([
            { call: 'images.list', input: {}, word: {} },
        ]);
        expect(heard).toStrictEqual([
            [
                { name: 'ubuntu-24.04', state: 'here', system: 'linux' },
                { name: 'base-ubuntu', state: 'older', system: 'linux' },
                { name: 'macos', state: 'absent', system: 'darwin' },
            ],
        ]);
    });

    test.each(['fetching', 'interrupted'])('an image the engine says is %s is read so', (state) => {
        // Given - an engine that says that state of an image
        const on = holding();
        const heard = heardBy(on.transport);

        // When - it answers
        on.asked[0]?.tell(
            line({
                answer: {
                    images: [
                        {
                            name: 'macos',
                            source: 'ghcr.io/z@sha256:3',
                            state,
                            system: 'darwin',
                        },
                    ],
                },
            }),
        );

        // Then - the image, in that state
        expect(heard).toStrictEqual([[{ name: 'macos', state, system: 'darwin' }]]);
    });

    test.each([...Object.keys(refusals.doubts), 'a word of a later engine', true])(
        'whatever the engine says in `unproved` is a doubt: %s',
        (unproved) => {
            // Given - an image nothing can tell the maker of, and one that is proved
            const image = { name: 'macos', state: 'older', system: 'darwin' };
            const read = imagesIn({ images: [{ ...image, unproved }, image] });

            // Then - the doubt of the first alone
            expect(read?.map((one) => one.unproved)).toStrictEqual([true, undefined]);
        },
    );

    test('the mark of a doubt and the way out are read as the engine says them', () => {
        // Given - a copy to finish, a build of a Machinefile, and a way of a later engine
        const image = { name: 'next-macos', state: 'interrupted', system: '' };
        const doubt = 'doubt:0123456789abcdef';
        const ways = [
            { act: 'finish', image: 'macos' },
            { act: 'again', image: 'dev', machinefile: 'machines/dev.yaml' },
            { act: 'hop', image: 'macos' },
        ];
        const read = imagesIn({
            images: [
                { ...image, doubt, unproved: 'unread' },
                ...ways.map((way) => ({ ...image, way })),
            ],
        });

        // Then - the mark on its own row, and only a way this window has an act for
        expect(read?.map((one) => one.doubt)).toStrictEqual([
            doubt,
            undefined,
            undefined,
            undefined,
        ]);
        expect(read?.map((one) => one.way)).toStrictEqual([
            undefined,
            ways[0],
            undefined,
            undefined,
        ]);
    });

    test.each([
        ['nobody at the socket', { at: '/x/engine.sock', kind: 'absent', said: 'no' }],
        ['a refusal', line({ failure: { code: 'machine.no-machine', when: 'no such machine' } })],
        [
            'a state no engine says',
            line({ answer: { images: [{ name: 'a', state: 'gone', system: 'linux' }] } }),
        ],
        [
            'a name with a space',
            line({ answer: { images: [{ name: 'a b', state: 'here', system: 'linux' }] } }),
        ],
        ['no list', line({ answer: { images: 'ubuntu' } })],
    ] as const)(
        'images the desktop cannot read are none, never a list with a gap: %s',
        (_case, told) => {
            // Given - an engine that answers as the case says
            const on = holding();
            const heard = heardBy(on.transport);

            // When - it answers
            on.asked[0]?.tell(told);

            // Then - nothing is listed from it
            expect(heard).toStrictEqual([undefined]);
        },
    );

    test('an image says what it was made from, and one whose source is empty says none', () => {
        // Given - an image made from another, and what an unfinished build left
        const image = { machines: [], name: 'dev', state: 'here', system: 'macos' };

        // When - each is read
        const read = imagesIn({
            images: [
                { ...image, source: 'macos' },
                { ...image, source: '' },
            ],
        });

        // Then - the first alone names its source
        expect(read?.map(({ source }) => source)).toStrictEqual(['macos', undefined]);
    });

    test('an image is used by the machines the engine names, or by none', () => {
        // Given - an image three machines were made from, then one no machine was
        const said = [
            usersOf({ machines: ['builder', 'photos', 'web'] }),
            usersOf({ machines: [] }),
        ];

        // Then - their names, and an empty list
        expect(said).toStrictEqual([['builder', 'photos', 'web'], []]);
    });

    test('users the engine did not say, or not in names, are unread, never none', () => {
        // Given - machines that were not read, then two answers that are no names
        const said = [usersOf({}), usersOf({ machines: 'web' }), usersOf({ machines: [1] })];

        // Then - all three unserved
        expect(said).toStrictEqual([UNSERVED, UNSERVED, UNSERVED]);
    });

    test('the download of an image is said in GB, with why it stays, and none when there is none', () => {
        // Given - an image whose download goes with it, with its size or without, one whose download stays, and one with none
        const said = [
            { download: { size: 5000 } },
            { download: {} },
            { download: { size: 5000, stays: 'dev may share its disk' } },
            {},
        ].map((more) =>
            imagesIn({ images: [{ name: 'macos', state: 'here', system: '', ...more }] }),
        );

        // Then - each as the engine says it
        expect(said.map((one) => one?.[0]?.download)).toStrictEqual([
            { size: 4.9 },
            {},
            { size: 4.9, stays: 'dev may share its disk' },
            undefined,
        ]);
    });

    test('a size is said in GB with its volume, and one that was not measured is unserved, never 0', () => {
        // Given - an image of 50 GB, then one not sized, a zero and what is no number
        const said = [
            { size: 51_200, volume: '/dev/disk3s5' },
            {},
            { size: 0 },
            { size: '50' },
        ].map((more) =>
            imagesIn({ images: [{ name: 'macos', state: 'here', system: '', ...more }] }),
        );

        // Then - its figure, and none for the three others
        expect(said.map((one) => one?.[0]?.size)).toStrictEqual([50, UNSERVED, UNSERVED, UNSERVED]);
        expect(said.map((one) => one?.[0]?.volume)).toStrictEqual([
            '/dev/disk3s5',
            undefined,
            undefined,
            undefined,
        ]);
    });
});
