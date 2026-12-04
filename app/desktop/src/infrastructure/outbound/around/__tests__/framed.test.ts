import type { PageRead } from '@spwn/core/extension/display';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import type { Image, ImagesRead } from '../../../../application/gateway/engine.ts';
import type { Mac } from '../../../../application/gateway/shell.ts';
import { demoEngine } from '../../demo/demo.ts';
import { framed } from '../framed.ts';
import {
    apple,
    asking,
    badge,
    detail,
    GB,
    read,
    readSettled,
    says,
    showing,
    unknown,
    walkedPages,
} from './framed.fixtures.ts';

// value: the names of the calls a page offers to a press: every call it declares that waits for nothing.
function pressable(answer: PageRead): string[] {
    const found: string[] = [];
    const walk = (value: unknown): void => {
        if (typeof value !== 'object' || value === null) {
            return;
        }
        const call: unknown = Reflect.get(value, 'call');
        if (
            Reflect.get(value, 'kind') === 'call' &&
            typeof call === 'string' &&
            Reflect.get(value, 'waits') === undefined
        ) {
            found.push(call);
        }
        for (const one of Object.values(value)) {
            walk(one);
        }
    };
    walk(answer);
    return found;
}

// value: every name a text holds between double quotes.
function quotedIn(text: string): string[] {
    return Array.from(text.matchAll(/"(?<name>[^"]+)"/gu), (found) => found.groups?.name ?? '');
}

// value: the calls the process of the desktop lets through, as next.rs and acts.generated.rs list them.
function letThrough(): string[] {
    const native = ['next.rs', 'acts.generated.rs']
        .map((file) =>
            readFileSync(new URL(`../../../../../native/src/${file}`, import.meta.url), 'utf8'),
        )
        .join('\n');
    return Array.from(
        native.matchAll(/pub const (?:ASKED|LIFE|OWN|ACTS)[^=]*=\s*\[(?<names>[^\]]*)\]/gu),
        (found) => quotedIn(found.groups?.names ?? ''),
    ).flat();
}

// value: every call a page offers to a press, with what it carries: its target, its arguments and what it asks.
function pressedCalls(answer: PageRead): {
    readonly arguments?: unknown;
    readonly asks?: { readonly kind?: unknown };
    readonly call: string;
    readonly target?: unknown;
}[] {
    const found: {
        arguments?: unknown;
        asks?: { readonly kind?: unknown };
        call: string;
        target?: unknown;
    }[] = [];
    const walk = (value: unknown): void => {
        if (typeof value !== 'object' || value === null) {
            return;
        }
        const call: unknown = Reflect.get(value, 'call');
        if (
            Reflect.get(value, 'kind') === 'call' &&
            typeof call === 'string' &&
            Reflect.get(value, 'waits') === undefined
        ) {
            const asks: unknown = Reflect.get(value, 'asks');
            found.push({
                arguments: Reflect.get(value, 'arguments'),
                asks:
                    typeof asks === 'object' && asks !== null
                        ? { kind: Reflect.get(asks, 'kind') }
                        : {},
                call,
                target: Reflect.get(value, 'target'),
            });
        }
        for (const one of Object.values(value)) {
            walk(one);
        }
    };
    walk(answer);
    return found;
}

describe('framed', () => {
    test('the engine path draws the This Mac step from what the shell read, and asks the engine nothing for the Guide', () => {
        // Given - the engine of this tree framed over an Apple silicon Mac with room, and over one the shell did not read
        const roomy = asking();
        const mac: Mac = { chip: 'apple', free: 182 * GB };

        // When - the step This Mac is read on each
        const drawn = read(framed(roomy.engine, mac, unknown), 'around/guide/this-mac');
        const unread = read(framed(asking().engine, undefined, unknown), 'around/guide/this-mac');

        // Then - each says what was read, as read and never kept, and the engine was asked no page of the Guide
        expect([badge(drawn), badge(unread)]).toStrictEqual([
            { text: 'Apple silicon · 182 GB free', tone: 'ok' },
            { text: 'Not read', tone: 'plain' },
        ]);
        expect(drawn).toMatchObject({ kept: false, state: 'read' });
        expect(roomy.asked).toStrictEqual([]);
    });

    test('the engine path says the permissions of the Guide are not read, where the demo says the reference', () => {
        // Given - the step Local Network on the engine path and in the demo
        const engine = read(
            framed(asking().engine, undefined, unknown),
            'around/guide/local-network',
        );
        const demo = read(
            demoEngine('drawn', [], {}, { allow: () => undefined }),
            'around/guide/local-network',
        );

        // Then - the engine path reads no permission, and the demo draws the reference's state
        expect([badge(engine), badge(demo)]).toStrictEqual([
            { text: 'Not read', tone: 'plain' },
            { text: 'Checking', tone: 'busy' },
        ]);
    });

    test('the Ready step never says Spwn runs on a Mac that is not Apple silicon, on either path', () => {
        // Given - an Intel Mac, read by the shell of the engine path and handed to the demo
        const intel: Mac = { chip: 'other', free: 500 * GB };
        const engine = read(framed(asking().engine, intel, unknown), 'around/guide/ready');
        const demo = read(
            demoEngine('drawn', [], {}, { allow: () => undefined, mac: intel }),
            'around/guide/ready',
        );

        // Then - both say no machine runs here, in the tone of a chip that is not Apple silicon
        const runsNot = {
            badge: { text: 'Not Apple silicon', tone: 'bad' },
            says: 'Spwn runs no machine on this Mac: its chip is not Apple silicon.',
        };
        expect([
            { badge: badge(engine), says: says(engine) },
            { badge: badge(demo), says: says(demo) },
        ]).toStrictEqual([runsNot, runsNot]);
    });

    test('the engine path draws Settings with the hypervisor in use, unread, and what it rests on', () => {
        // Given - Settings on the engine path, as first asked and under its tab Hypervisor
        const engine = asking();
        const first = read(framed(engine.engine, undefined, unknown), 'around/settings');
        const hypervisor = read(framed(engine.engine, undefined, unknown), 'around/settings', {
            tabs: 'hypervisor',
        });

        // Then - two tabs; Tart in use, its version and trust not read, the programs its placing runs, KVM unchosen
        expect(first.state === 'read' ? first.document.tabs?.picked : undefined).toBe(
            'permissions',
        );
        const text = JSON.stringify(hypervisor);
        const said = [
            'Tart',
            'Not read',
            'In use · trust not read',
            'KVM',
            'After the beta',
            '/usr/bin/curl',
            '/usr/bin/tar',
        ];
        expect(said.filter((one) => !text.includes(one))).toStrictEqual([]);
        expect([text.includes('"kind":"action"'), text.includes('2.42')]).toStrictEqual([
            false,
            false,
        ]);
        expect(engine.asked).toStrictEqual([]);
    });

    test('a release draws no pressable call its own process refuses, on any page it draws itself', async () => {
        // Given - the calls the process lets through, as next.rs and acts.generated.rs list them
        const through = letThrough();

        // When - every step of the Guide and both tabs of Settings are read on the engine path, on two Macs and on none
        const macs: readonly (Mac | undefined)[] = [
            apple,
            { chip: 'other', free: 500 * GB },
            undefined,
        ];
        const pages = macs.flatMap((mac) => {
            const engine = framed(asking().engine, mac, unknown);
            return [
                ...walkedPages(engine).map((page) => read(engine, page)),
                read(engine, 'around/settings'),
                read(engine, 'around/settings', { tabs: 'hypervisor' }),
            ];
        });

        const imaged = framed(asking().engine, apple, unknown, undefined, listingOf(IMAGES).read);
        pages.push(await readSettled(imaged, 'around/images'));

        // Then - six steps each were drawn, and Images, and every call a press reaches is one the process lets through
        expect(pages.filter((page) => page.state === 'read')).toHaveLength(25);
        expect(through.length).toBeGreaterThan(8);
        const refused = pages
            .flatMap((page) => pressable(page))
            .filter((name) => !through.includes(name));
        expect(refused).toStrictEqual([]);
    });

    test('the engine path’s Permissions says Not read, and no state of a permission', () => {
        // Given - the engine path, framed over an Apple silicon Mac with room
        const engine = framed(asking().engine, apple, unknown);

        // When - Settings is read under its first tab
        const text = JSON.stringify(read(engine, 'around/settings'));

        // Then - it says the permissions are not read, and claims none granted, missing or not asked
        expect(text).toContain('Not read');
        expect(
            ['Granted', 'Missing', 'missing', 'Not asked'].filter((one) => text.includes(one)),
        ).toStrictEqual([]);
    });

    test('the engine path’s Ready on Apple silicon says the permissions are not read, and none missing', () => {
        // Given - the engine path, framed over an Apple silicon Mac with room
        const engine = framed(asking().engine, apple, unknown);

        // When - the step Ready is read
        const ready = read(engine, 'around/guide/ready');

        // Then - its badge says Not read, and nothing on it says a permission is missing
        expect(badge(ready)).toStrictEqual({ text: 'Not read', tone: 'plain' });
        expect(JSON.stringify(ready)).not.toMatch(/missing/iu);
    });

    test('every read the process lets through on a page the window draws carries no word and asks for nothing', () => {
        // Given - the reads next.rs lets through, which carry no word
        const native = readFileSync(
            new URL('../../../../../native/src/next.rs', import.meta.url),
            'utf8',
        );
        const reads = quotedIn(
            /pub const ASKED[^=]*=\s*\[(?<names>[^\]]*)\]/u.exec(native)?.groups?.names ?? '',
        );

        // When - every step of the Guide and both tabs of Settings are read on the engine path
        const engine = framed(asking().engine, apple, unknown);
        const pages = [
            ...walkedPages(engine).map((page) => read(engine, page)),
            read(engine, 'around/settings'),
            read(engine, 'around/settings', { tabs: 'hypervisor' }),
        ];

        // Then - hypervisor.show is a read, and a pressable call that is a read names no target, no field and no word
        expect(reads).toContain('hypervisor.show');
        const worded = pages
            .flatMap((page) => pressedCalls(page))
            .filter((one) => reads.includes(one.call))
            .filter(
                (one) =>
                    one.target !== undefined ||
                    one.arguments !== undefined ||
                    one.asks?.kind !== 'none',
            );
        expect(worded).toStrictEqual([]);
    });

    test('the engine path’s Settings draws the hypervisor the engine read: its version and its trust, asked once', async () => {
        // Given - an engine that shows Tart 2.42.0, trusted
        const shown = showing({ name: 'Tart', trust: 'trusted', version: '2.42.0' });
        const engine = framed(asking().engine, apple, shown.read);

        // When - Settings is read under its tab Hypervisor, and the engine has answered
        const drawn = await readSettled(engine, 'around/settings', { tabs: 'hypervisor' });

        // Then - the version and the trust the engine read, KVM still unchosen, and the hypervisor asked once
        const text = JSON.stringify(drawn);
        const said = ['Tart', '2.42.0', 'In use · trusted', 'KVM', 'After the beta'];
        expect(said.filter((one) => !text.includes(one))).toStrictEqual([]);
        expect([text.includes('Not read'), shown.asked()]).toStrictEqual([false, 1]);
    });

    test.each([
        ['untrusted', { text: 'In use · untrusted', tone: 'bad' }],
        ['not-placed', { text: 'In use · not placed yet', tone: 'plain' }],
        ['not-read', { text: 'In use · trust not read', tone: 'plain' }],
    ] as const)(
        'the engine path’s Settings says a hypervisor %s as the engine read it, with no version',
        async (trust, state) => {
            // Given - an engine that shows Tart with that trust and no version
            const engine = framed(asking().engine, apple, showing({ name: 'Tart', trust }).read);

            // When - Settings is read under its tab Hypervisor
            const drawn = await readSettled(engine, 'around/settings', { tabs: 'hypervisor' });

            // Then - the state the engine read, and its version not read
            const text = JSON.stringify(drawn);
            expect([
                text.includes(`"kind":"badge",${JSON.stringify(state).slice(1)}`),
                text.includes('"Not read"'),
            ]).toStrictEqual([true, true]);
        },
    );

    test('the engine path’s This Mac step says the hypervisor the engine read, and not read while nothing answered', async () => {
        // Given - the engine path over an engine that shows Tart 2.42.0 trusted, and over one that answers nothing
        const tart = showing({ name: 'Tart', trust: 'trusted', version: '2.42.0' });
        const trusted = framed(asking().engine, apple, tart.read);
        const silent = framed(asking().engine, apple, unknown);

        // When - the step This Mac is read on each
        const drawn = await readSettled(trusted, 'around/guide/this-mac');
        const unread = await readSettled(silent, 'around/guide/this-mac');

        // Then - the step says Tart, its version and trust; with nothing read, it says so; the Mac's check is unchanged
        expect([detail(drawn), detail(unread)]).toStrictEqual([
            expect.stringContaining('Machines run on Tart 2.42.0, trusted.'),
            expect.stringContaining('Tart: not read.'),
        ]);
        expect(badge(drawn)).toStrictEqual({ text: 'Apple silicon · 182 GB free', tone: 'ok' });
    });

    test('a page of the desktop’s own is drawn at once, its hypervisor not read, and closing it hangs up the asking', () => {
        // Given - the engine path over an engine whose show has not answered
        let hung = false;
        const engine = framed(asking().engine, apple, () => () => {
            hung = true;
        });
        const heard: PageRead[] = [];

        // When - Settings is read under its tab Hypervisor, then closed
        const close = engine.read('around/settings', { tabs: 'hypervisor' }, (one) => {
            heard.push(one);
        });
        close();

        // Then - one drawing, its version not read, and the asking hung up
        const notRead = JSON.stringify(heard[0]).includes('"Not read"');
        expect([heard.length, notRead, hung]).toStrictEqual([1, true, true]);
    });

    test('the hypervisor is asked by the step This Mac and the tab Hypervisor alone, never by another page of the window', async () => {
        // Given - an engine that shows Tart, counting each ask
        const shown = showing({ name: 'Tart', trust: 'trusted', version: '2.42.0' });
        const engine = framed(asking().engine, apple, shown.read);

        // When - every step of the Guide but This Mac, and Settings under Permissions, are read
        const others = walkedPages(engine).filter((page) => page !== 'around/guide/this-mac');
        await Promise.all(
            [...others, 'around/settings'].map(async (page) => await readSettled(engine, page)),
        );
        const quiet = shown.asked();

        // Then - none of them asked it; This Mac and the tab Hypervisor ask it once each
        await readSettled(engine, 'around/guide/this-mac');
        await readSettled(engine, 'around/settings', { tabs: 'hypervisor' });
        expect([others.length, quiet, shown.asked()]).toStrictEqual([5, 0, 2]);
    });

    test('a page outside the Guide and Settings is the engine’s own', () => {
        // Given - the engine path framed over an engine that answers every page absent
        const engine = asking();

        // When - a page of Machine and Devices are read
        const pages = ['machine/overview', 'around/devices'].map((page) =>
            read(framed(engine.engine, undefined, unknown), page),
        );

        // Then - each is the engine's answer
        expect(pages).toStrictEqual([{ state: 'absent' }, { state: 'absent' }]);
        expect(engine.asked).toStrictEqual(['machine/overview', 'around/devices']);
    });

    test('Images lists every image the engine knows, its state on this Mac, Fetch on each and Delete on one held (R2)', async () => {
        // Given - the engine path over an engine that knows an image held and one absent
        const engine = framed(asking().engine, apple, unknown, undefined, listingOf(IMAGES).read);

        // When - Images is read once the engine answered
        const drawn = await readSettled(engine, 'around/images');

        // Then - both rows, their states, a Fetch each, a Delete on the one held, made on it and asking its name
        const text = JSON.stringify(drawn);
        expect(
            ['ubuntu-24.04', 'On this Mac', 'macos', 'Not on this Mac', '1 of 2 on this Mac'].filter(
                (one) => !text.includes(one),
            ),
        ).toStrictEqual([]);
        expect(
            pressedCalls(drawn).map(({ arguments: given, asks, call, target }) => [
                call,
                given ?? target,
                asks?.kind,
            ]),
        ).toStrictEqual([
            ['images.update', { image: 'ubuntu-24.04' }, 'none'],
            ['images.delete', 'ubuntu-24.04', 'name'],
            ['images.update', { image: 'macos' }, 'none'],
        ]);
    });

    test('Images says the images are not read while nothing answered or the engine refused, never that there are none (R2)', async () => {
        // Given - the engine path over an engine that cannot list its images
        const engine = framed(asking().engine, apple, unknown, undefined, listingOf(undefined).read);

        // When - Images is read at once, then once the engine answered
        const first = JSON.stringify(read(engine, 'around/images'));
        const settled = JSON.stringify(await readSettled(engine, 'around/images'));

        // Then - first not read yet, then not read with the command that reads them, never "no image"
        expect(first).toContain('Not read yet');
        expect(settled).toContain('Not read: the engine did not list its images.');
        expect([first, settled].some((one) => one.includes('knows no image'))).toBe(false);
    });

    test('a Fetch or a Delete made from Images has the page read the images again (R2)', async () => {
        // Given - Images open on the engine path
        const listing = listingOf(IMAGES);
        const engine = framed(asking().engine, apple, unknown, undefined, listing.read);
        await readSettled(engine, 'around/images');
        const before = listing.asked();

        // When - an image is fetched
        await engine.act({
            arguments: { image: 'macos' },
            call: 'images.update',
            confirmed: { kind: 'none' },
        });

        // Then - the images were asked once more
        expect([before, listing.asked()]).toStrictEqual([1, 2]);
    });

    test('New machine is offered every image the engine knows, saying which is fetched first (R1)', () => {
        // Given - the engine path over an engine that knows an image held and one absent
        const engine = framed(asking().engine, apple, unknown, undefined, listingOf(IMAGES).now);
        const heard: unknown[] = [];

        // When - the sheet of New machine asks the choices of its image, and of another field
        engine.choices?.('machines.create', 'image', (choices) => {
            heard.push(choices);
        });
        engine.choices?.('devices.pair', 'key', (choices) => {
            heard.push(choices);
        });

        // Then - both images, the absent one fetched first; no choice for any other field
        expect(heard).toStrictEqual([
            [
                { label: 'ubuntu-24.04 · linux', value: 'ubuntu-24.04' },
                { label: 'macos · darwin · fetched first', value: 'macos' },
            ],
            undefined,
        ]);
    });

    test.each([
        ['an image this Mac does not hold is fetched, then the machine is made of it', 'macos', ['images.update macos', 'machines.create macos']],
        ['an image this Mac holds is not fetched again', 'ubuntu-24.04', ['machines.create ubuntu-24.04']],
    ] as const)('New machine: %s (R1)', async (_case, image, made) => {
        // Given - the engine path, its images listed for New machine
        const acts: string[] = [];
        const engine = framed(
            {
                ...asking().engine,
                act: async (call) => {
                    acts.push(`${call.call} ${call.arguments.image ?? ''}`);
                    return await Promise.resolve({ says: 'done', state: 'done' as const });
                },
            },
            apple,
            unknown,
            undefined,
            listingOf(IMAGES).now,
        );
        engine.choices?.('machines.create', 'image', () => undefined);

        // When - New machine is made of the image chosen
        const outcome = await engine.act({
            arguments: { image, name: 'dev' },
            call: 'machines.create',
            confirmed: { kind: 'name', name: 'dev' },
        });

        // Then - the calls the engine was asked, in their order, and the machine made
        expect([acts, outcome.state]).toStrictEqual([made, 'done']);
    });

    test('New machine whose image the engine refuses to fetch is refused in the engine’s words, and nothing is made (R1)', async () => {
        // Given - an engine that refuses every fetch
        const acts: string[] = [];
        const engine = framed(
            {
                ...asking().engine,
                act: async (call) => {
                    acts.push(call.call);
                    return await Promise.resolve({ state: 'refused' as const, why: 'the store did not answer' });
                },
            },
            apple,
            unknown,
            undefined,
            listingOf(IMAGES).now,
        );
        engine.choices?.('machines.create', 'image', () => undefined);

        // When - New machine is made of the absent image
        const outcome = await engine.act({
            arguments: { image: 'macos', name: 'dev' },
            call: 'machines.create',
            confirmed: { kind: 'name', name: 'dev' },
        });

        // Then - the refusal of the fetch, and no machine asked for
        expect([acts, outcome]).toStrictEqual([
            ['images.update'],
            { state: 'refused', why: 'the store did not answer' },
        ]);
    });

    test('the Guide’s name step saves on the engine path: Save the name calls setup.init, open, its field empty (R9)', () => {
        // Given - the engine path
        const engine = framed(asking().engine, apple, unknown);

        // When - the step This Mac's name is read
        const step = read(engine, 'around/guide/name');

        // Then - Save the name is pressable, calls setup.init, and the field starts empty, waiting for nothing
        expect(pressable(step)).toContain('setup.init');
        const text = JSON.stringify(step);
        expect(text).not.toContain('waits');
        expect(text).toContain('"field":{"argument":"name","label":"The name of this Mac","text":""}');
    });

    test('the tree of Machine lists Images once, after the pages over every machine (R2)', () => {
        // Given - an engine whose tree holds the Overview and Activity over every machine
        const engine = framed(
            {
                ...asking().engine,
                navigate: (heard) => {
                    heard({
                        agent: [],
                        machine: [
                            { entries: [], title: 'Machines' },
                            {
                                entries: [
                                    { label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' },
                                    { label: 'Activity', mark: 'pulse', nested: false, page: 'machine/activity' },
                                ],
                            },
                        ],
                        os: [],
                    });
                    return () => undefined;
                },
            },
            apple,
            unknown,
        );
        const trees: unknown[] = [];

        // When - its navigation is followed
        engine.navigate((navigation) => {
            trees.push(navigation.machine.flatMap((group) => group.entries.map((entry) => entry.page)));
        });

        // Then - Images after Activity, once
        expect(trees).toStrictEqual([['machine/overview', 'machine/activity', 'around/images']]);
    });
});

// value: two images the engine knows: one this Mac holds, one it does not.
const IMAGES: readonly Image[] = [
    { name: 'ubuntu-24.04', state: 'here', system: 'linux' },
    { name: 'macos', state: 'absent', system: 'darwin' },
];

// value: an engine's images, answered after a turn (`read`) or at once (`now`), each ask counted.
function listingOf(images: readonly Image[] | undefined): {
    readonly asked: () => number;
    readonly now: ImagesRead;
    readonly read: ImagesRead;
} {
    let asked = 0;
    return {
        asked: () => asked,
        now: (heard) => {
            asked += 1;
            heard(images);
            return () => undefined;
        },
        read: (heard) => {
            asked += 1;
            queueMicrotask(() => {
                heard(images);
            });
            return () => undefined;
        },
    };
}
