import type { PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Engine } from '../../../../application/gateway/engine.ts';
import { imaged } from '../imaged.ts';
import { asking, IMAGES, listingOf, read, readSettled } from './framed.fixtures.ts';

// value: every call a page offers to a press: its name, then its arguments or its target, then what it asks.
function offered(answer: PageRead): unknown[][] {
    const found: unknown[][] = [];
    const walk = (value: unknown): void => {
        if (typeof value !== 'object' || value === null) {
            return;
        }
        if (Reflect.get(value, 'kind') === 'call') {
            const asks: unknown = Reflect.get(value, 'asks');
            found.push([
                Reflect.get(value, 'call'),
                Reflect.get(value, 'arguments') ?? Reflect.get(value, 'target'),
                typeof asks === 'object' && asks !== null ? Reflect.get(asks, 'kind') : undefined,
            ]);
        }
        for (const one of Object.values(value)) {
            walk(one);
        }
    };
    walk(answer);
    return found;
}

// value: an engine that holds the name and the image of each call made, answered as `answers` says.
function acting(answers: 'done' | 'refused'): { readonly acts: string[]; readonly engine: Engine } {
    const acts: string[] = [];
    return {
        acts,
        engine: {
            ...asking().engine,
            act: async (call) => {
                acts.push(`${call.call} ${call.arguments.image ?? ''}`.trim());
                return await Promise.resolve(
                    answers === 'done'
                        ? { says: 'done', state: 'done' as const }
                        : { state: 'refused' as const, why: 'the store did not answer' },
                );
            },
        },
    };
}

describe('imaged', () => {
    test('images lists every image the engine knows, its state, Fetch on each and Delete on one held (R2)', async () => {
        // Given - an engine that knows an image held and one absent
        const engine = imaged(asking().engine, listingOf(IMAGES).read);

        // When - Images is read once the engine answered
        const drawn = await readSettled(engine, 'around/images');

        // Then - both rows and their states; a Fetch each, a Delete on the one held, made on it, its name typed
        const text = JSON.stringify(drawn);
        expect(
            [
                'ubuntu-24.04',
                'On this Mac',
                'macos',
                'Not on this Mac',
                '1 of 2 on this Mac',
            ].filter((one) => !text.includes(one)),
        ).toStrictEqual([]);
        expect(offered(drawn)).toStrictEqual([
            ['images.update', { image: 'ubuntu-24.04' }, 'none'],
            ['images.delete', 'ubuntu-24.04', 'name'],
            ['images.update', { image: 'macos' }, 'none'],
        ]);
    });

    test('images says they are not read while nothing answered or the engine refused, never that there are none (R2)', async () => {
        // Given - an engine that cannot list its images
        const engine = imaged(asking().engine, listingOf(undefined).read);

        // When - Images is read at once, then once the engine answered
        const first = JSON.stringify(read(engine, 'around/images'));
        const settled = JSON.stringify(await readSettled(engine, 'around/images'));

        // Then - first not read yet, then not read with the command that reads them, never "no image"
        expect([
            first.includes('Not read yet'),
            settled.includes('Not read: the engine did not list its images.'),
            `${first}${settled}`.includes('knows no image'),
        ]).toStrictEqual([true, true, false]);
    });

    test('a Fetch or a Delete has the open page Images read the images again (R2)', async () => {
        // Given - Images open
        const listing = listingOf(IMAGES);
        const engine = imaged(asking().engine, listing.read);
        await readSettled(engine, 'around/images');
        const before = listing.asked();

        // When - an image is fetched, then one is deleted
        await engine.act({
            arguments: { image: 'macos' },
            call: 'images.update',
            confirmed: { kind: 'none' },
        });
        await engine.act({
            arguments: {},
            call: 'images.delete',
            confirmed: { kind: 'name', name: 'ubuntu-24.04' },
            target: 'ubuntu-24.04',
        });

        // Then - the images were asked once more after each
        expect([before, listing.asked()]).toStrictEqual([1, 3]);
    });

    test('new machine is offered every image the engine knows, saying which is fetched first, and no other field is (R1)', () => {
        // Given - an engine that knows an image held and one absent
        const engine = imaged(asking().engine, listingOf(IMAGES).now);
        const heard: unknown[] = [];

        // When - the sheet of New machine asks the choices of its image, and Add a Mac those of its key
        engine.choices?.('machines.create', 'image', (choices) => {
            heard.push(choices);
        });
        engine.choices?.('devices.pair', 'key', (choices) => {
            heard.push(choices);
        });

        // Then - both images, the absent one fetched first; no choice for the key, which is typed
        expect(heard).toStrictEqual([
            [
                { label: 'ubuntu-24.04 · linux', value: 'ubuntu-24.04' },
                { label: 'macos · darwin · fetched first', value: 'macos' },
            ],
            undefined,
        ]);
    });

    // invariant: the window fetches nothing before New machine: the engine's make fetches an absent image as a step of
    // invariant: its own and shares one fetch (LONG-ACTIONS section 3.3, "the window's own `fetchedFirst` is deleted").
    test.each([
        [
            'an image this Mac does not hold is the engine’s to fetch',
            'macos',
            ['machines.create macos'],
        ],
        [
            'an image this Mac holds is made of at once',
            'ubuntu-24.04',
            ['machines.create ubuntu-24.04'],
        ],
        [
            'an image this Mac holds an older digest of is never fetched over it unasked',
            'debian',
            ['machines.create debian'],
        ],
    ] as const)('new machine: %s (R1)', async (_case, image, made) => {
        // Given - an engine whose images were listed for New machine, one of them older than this build pins
        const { acts, engine } = acting('done');
        const framed = imaged(
            engine,
            listingOf([...IMAGES, { name: 'debian', state: 'older', system: 'linux' }]).now,
        );
        framed.choices?.('machines.create', 'image', () => undefined);

        // When - New machine is made of the image chosen
        const outcome = await framed.act({
            arguments: { image, name: 'dev' },
            call: 'machines.create',
            confirmed: { kind: 'name', name: 'dev' },
        });

        // Then - the calls the engine was asked, in their order, and the machine made
        expect([acts, outcome.state]).toStrictEqual([made, 'done']);
    });

    test('new machine the engine refuses is refused in its words, and the window asked nothing else (R1)', async () => {
        // Given - an engine that refuses every call, its images listed for New machine
        const { acts, engine } = acting('refused');
        const framed = imaged(engine, listingOf(IMAGES).now);
        framed.choices?.('machines.create', 'image', () => undefined);

        // When - New machine is made of the absent image
        const outcome = await framed.act({
            arguments: { image: 'macos', name: 'dev' },
            call: 'machines.create',
            confirmed: { kind: 'name', name: 'dev' },
        });

        // Then - the engine's refusal, and the make alone asked
        expect([acts, outcome]).toStrictEqual([
            ['machines.create macos'],
            { state: 'refused', why: 'the store did not answer' },
        ]);
    });

    test('the tree of Machine lists Images once, after the pages over every machine (R2)', () => {
        // Given - an engine whose tree holds the Overview and Activity over every machine
        const engine = imaged(
            {
                ...asking().engine,
                navigate: (heard) => {
                    heard({
                        agent: [],
                        machine: [
                            { entries: [], title: 'Machines' },
                            {
                                entries: [
                                    {
                                        label: 'Overview',
                                        mark: 'grid',
                                        nested: false,
                                        page: 'machine/overview',
                                    },
                                    {
                                        label: 'Activity',
                                        mark: 'pulse',
                                        nested: false,
                                        page: 'machine/activity',
                                    },
                                ],
                            },
                        ],
                        os: [],
                    });
                    return () => undefined;
                },
            },
            listingOf(IMAGES).now,
        );
        const trees: unknown[] = [];

        // When - its navigation is followed
        engine.navigate((navigation) => {
            trees.push(
                navigation.machine.flatMap((group) => group.entries.map((entry) => entry.page)),
            );
        });

        // Then - Images after Activity, once
        expect(trees).toStrictEqual([['machine/overview', 'machine/activity', 'around/images']]);
    });

    test('a page other than Images is the engine’s own, and the images are not asked for it', () => {
        // Given - an engine that answers every page absent, its images counted
        const listing = listingOf(IMAGES);
        const engine = imaged(asking().engine, listing.read);

        // When - the Overview is read
        const drawn = read(engine, 'machine/overview');

        // Then - the engine's answer, and no ask of the images
        expect([drawn, listing.asked()]).toStrictEqual([{ state: 'absent' }, 0]);
    });
});
