import type { Asked, PageRead } from '@spwn/core/extension/display';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import type { Engine, Hypervisor, HypervisorRead } from '../../../../application/gateway/engine.ts';
import type { Mac } from '../../../../application/gateway/shell.ts';
import { demoEngine } from '../../demo/demo.ts';
import { framed } from '../framed.ts';

const GB = 1000 ** 3;

// value: an engine that answers every page it is asked as absent, and remembers the names it was asked.
function asking(): { readonly asked: string[]; readonly engine: Engine } {
    const asked: string[] = [];
    return {
        asked,
        engine: {
            act: async () => await Promise.resolve({ says: 'done', state: 'done' }),
            follow: () => () => undefined,
            list: () => () => undefined,
            navigate: () => () => undefined,
            read: (page, _asked, heard) => {
                asked.push(page);
                heard({ state: 'absent' });
                return () => undefined;
            },
        },
    };
}

function read(engine: Engine, page: string, asked: Asked = {}): PageRead {
    let heard: PageRead = { state: 'loading' };
    engine.read(page, asked, (answer) => {
        heard = answer;
    });
    return heard;
}

function badge(answer: PageRead): unknown {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.badge : undefined;
}

function says(answer: PageRead): unknown {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.says : undefined;
}

const apple: Mac = { chip: 'apple', free: 182 * GB };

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
        native.matchAll(/pub const (?:ASKED|LIFE|ACTS)[^=]*=\s*\[(?<names>[^\]]*)\]/gu),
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

// value: a hypervisor the engine shows, and how many times it was asked.
function showing(shown: Hypervisor): {
    readonly asked: () => number;
    readonly read: HypervisorRead;
} {
    let count = 0;
    return {
        asked: () => count,
        read: (heard) => {
            count += 1;
            queueMicrotask(() => {
                heard(shown);
            });
            return () => undefined;
        },
    };
}

// value: an engine that shows no hypervisor: nothing could be read.
function unknown(heard: (shown: Hypervisor | undefined) => void): () => void {
    queueMicrotask(() => {
        heard(undefined);
    });
    return () => undefined;
}

async function tick(): Promise<void> {
    await new Promise((resolve) => {
        setTimeout(resolve, 0);
    });
}

// value: the last drawing of a page once every answer pending was heard.
async function readSettled(engine: Engine, page: string, asked: Asked = {}): Promise<PageRead> {
    let heard: PageRead = { state: 'loading' };
    engine.read(page, asked, (answer) => {
        heard = answer;
    });
    await tick();
    return heard;
}

function detail(answer: PageRead): unknown {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.detail : undefined;
}

// value: the pages a Guide's walk opens, read from its first step.
function walkedPages(engine: Engine): string[] {
    return Array.from(
        JSON.stringify(read(engine, 'around/guide')).matchAll(/"opens":"(?<page>[^"]+)"/gu),
        (found) => found.groups?.page ?? '',
    );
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

    test('a release draws no pressable call its own process refuses, on any page it draws itself', () => {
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

        // Then - six steps each were drawn, and every call a press reaches is one the process lets through
        expect(pages.filter((page) => page.state === 'read')).toHaveLength(24);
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

    test('the engine path’s Settings draws the hypervisor the engine read: its version and its trust, asked once', async () => {
        // Given - an engine that shows Tart 2.42.0, trusted
        const shown = showing({ name: 'Tart', trust: 'trusted', version: '2.42.0' });
        const engine = framed(asking().engine, apple, shown.read);

        // When - Settings is read under its tab Hypervisor, and the engine has answered
        const drawn = await readSettled(engine, 'around/settings', { tabs: 'hypervisor' });

        // Then - the version and the trust the engine read, KVM still unchosen, and the hypervisor asked once
        const text = JSON.stringify(drawn);
        expect(
            ['Tart', '2.42.0', 'In use · trusted', 'KVM', 'After the beta'].filter(
                (one) => !text.includes(one),
            ),
        ).toStrictEqual([]);
        expect([text.includes('Not read'), shown.asked()]).toStrictEqual([false, 1]);
    });

    test.each([
        ['untrusted', { text: 'In use · untrusted', tone: 'bad' }],
        ['not-placed', { text: 'In use · placed at the first machine', tone: 'plain' }],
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
        const trusted = framed(
            asking().engine,
            apple,
            showing({ name: 'Tart', trust: 'trusted', version: '2.42.0' }).read,
        );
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
        expect([heard.length, JSON.stringify(heard[0]).includes('"Not read"'), hung]).toStrictEqual(
            [1, true, true],
        );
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
});
