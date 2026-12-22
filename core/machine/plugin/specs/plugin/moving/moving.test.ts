import { settled } from '@spwn/test/double';

import { updatesOf } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { given, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { composed } from '../../../composition.ts';
import { source } from '../../../internal/application/source.ts';
import { confine, escalates } from '../__setup__/bench.ts';
import { Shelf } from '../__setup__/shelf.adapter.ts';
import { following, readers } from '../__setup__/store.ts';
import { rootOf } from '../__setup__/sudo.adapter.ts';
import { World } from '../__setup__/world.adapter.ts';
import type { System } from '../__setup__/world.adapter.ts';

const encoder = new TextEncoder();

// value: jq, a formula of Homebrew, as the user; a tool apt installs, as root; and a tool a script fetched from its
// address installs, as the user.
const jq = "kind: plugin\nsummary: 'A filter.'\napp:\n    install:\n        brew: jq\n";
const tool = "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n";
const fetched =
    "kind: plugin\nsummary: 'A fetched tool.'\napp:\n    install:\n        script:\n            - url: https://get.example/install.sh\n              installed-if: { path: ~/.fetched }\n";

const library = {
    beside: new Map([
        ['@fleet/jq', jq],
        ['@fleet/tool', tool],
        ['@fleet/fetched', fetched],
    ]),
    store: true,
};

// value: a machine of the world named dev that follows a file naming the plugins given, with the other keys given,
// and the update the key `plugins` carries out itself, asked in the context given.
function world(
    os: System,
    plugins: readonly string[],
    keys: Readonly<Record<string, string>> = {},
): {
    readonly dev: World;
    readonly shelf: Shelf;
    readonly update: (context: Context) => Promise<Prepared | undefined>;
    readonly standing: () => ReturnType<ReturnType<typeof composed>['standing']>;
} {
    const shelf = new Shelf();
    const { part, standing } = composed({
        confine,
        declared: following({ ...keys, plugins: JSON.stringify(plugins) }),
        escalates,
        ...readers(library),
        pack: async () => await Promise.resolve([new Uint8Array(), false] as const),
        root: rootOf,
        shelf,
    });
    const dev = new World('dev', part, os);
    const key = (part.keys ?? []).find((one) => one.name === 'plugins');
    const moves = key === undefined ? undefined : updatesOf(key);
    return {
        dev,
        shelf,
        standing: async () => await standing(background(), dev),
        update: async (context) => await moves?.(context, dev),
    };
}

// value: the record of an install on dev, by the way and of the names given, still begun when said.
function record(
    plugin: string,
    text: string,
    held: {
        readonly way: string;
        readonly names: readonly string[];
        readonly version?: string;
        readonly begun?: boolean;
    },
): string {
    return JSON.stringify({
        added: held.names,
        ...(held.begun === true ? { begun: true } : {}),
        kind: 'install',
        machine: 'dev',
        names: held.names,
        plugin,
        source: source(encoder.encode(text), []),
        way: held.way,
        ...(held.version === undefined
            ? {}
            : { versions: held.names.map((name) => ({ name, version: held.version })) }),
    });
}

// value: what a plan of the update says: each step, with its admin mark, and its notices.
function said(plan: Prepared | undefined): {
    readonly steps: readonly (readonly [string, boolean])[];
    readonly notices: readonly string[];
} {
    return {
        notices: plan?.notices ?? [],
        steps: (plan?.steps ?? []).map((step) => [step.does(), step.root()] as const),
    };
}

describe('moving', () => {
    afterEach(settled);

    // invariant: the key moves a recorded app its manager names a newer version of, by that manager, to that version,
    // and keeps the record as it is but for the version, so the app is no longer behind.
    test('a formula Homebrew names a newer version of moves to it, and its record keeps that version', async () => {
        // Given - a Mac following a file that names jq, recorded at 0.9, Homebrew at 1.0
        const { dev, shelf, update } = world('bare macos', ['@fleet/jq']);
        dev.held.add('brew');
        dev.held.add('formula:jq');
        shelf.lay(
            '@fleet/jq on dev',
            record('@fleet/jq', jq, { names: ['jq'], version: '0.9', way: 'brew' }),
        );

        // When - the update is planned, then carried
        const plan = await update(given(background()));
        const [ran, failed] = (await plan?.carry?.(given(background()), async () => {
            throw new Error('no admin step is authorized');
        })) ?? [[], undefined];

        // Then - one step of Homebrew, as the user; it ran, and the record says 1.0
        expect(said(plan)).toStrictEqual({
            notices: [],
            steps: [['update the formula jq (1.0) for @fleet/jq', false]],
        });
        expect([ran.length, failed]).toStrictEqual([1, undefined]);
        expect(dev.ran.some((line) => line.endsWith('upgrade --formula jq'))).toBe(true);
        const rows = await shelf.rows(background());
        expect(rows.get('@fleet/jq on dev')).toContain('"version":"1.0"');
    });

    // invariant: an app held at the version its manager names is no update: the key plans nothing for it.
    test('a formula held at the newest version Homebrew names plans nothing', async () => {
        // Given - the same Mac, Homebrew at the version recorded
        const { dev, shelf, update } = world('bare macos', ['@fleet/jq']);
        dev.held.add('brew');
        dev.held.add('formula:jq');
        shelf.lay(
            '@fleet/jq on dev',
            record('@fleet/jq', jq, { names: ['jq'], version: '1.0', way: 'brew' }),
        );

        // When - the update is planned
        const plan = await update(given(background()));

        // Then - nothing to move, nothing to say
        expect(said(plan)).toStrictEqual({ notices: [], steps: [] });
    });

    // invariant: a record that holds no version of a name is behind for neither the listing nor the update: the two
    // say behind only when a version is recorded and the manager names another.
    test('a formula recorded with no version is behind for neither the listing nor the update', async () => {
        // Given - the same Mac, jq recorded with no version, Homebrew at 1.0
        const { dev, shelf, standing, update } = world('bare macos', ['@fleet/jq']);
        dev.held.add('brew');
        dev.held.add('formula:jq');
        shelf.lay('@fleet/jq on dev', record('@fleet/jq', jq, { names: ['jq'], way: 'brew' }));

        // When - its apps are listed, and the update is planned
        const listed = await standing();
        const plan = await update(given(background()));

        // Then - the listing names no newer version, and the update moves nothing
        expect(listed.map((one) => one.latest)).toStrictEqual([undefined]);
        expect(said(plan)).toStrictEqual({ notices: [], steps: [] });
    });

    // invariant: by day an update whose manager runs as root is an admin step of the plan; at night, with the word
    // withheld, it is left whole and said as behind, needing a person, so the night carries no admin step (ADR-027).
    test.each([
        ['by day', false],
        ['at night', true],
    ] as const)('a package apt names a newer version of, %s', async (_when, night) => {
        // Given - an Ubuntu that follows a file naming the tool, recorded at 1.0 by apt, its archive at 1.1
        const { dev, shelf, update } = world('linux', ['@fleet/tool']);
        dev.held.add('apt:tool');
        dev.archive.set('tool', '1.1');
        shelf.lay(
            '@fleet/tool on dev',
            record('@fleet/tool', tool, { names: ['tool'], version: '1.0', way: 'apt' }),
        );

        // When - the update is planned, the word given by day and withheld at night
        const plan = await update(night ? withheld(background()) : given(background()));

        // Then - by day, apt's lists refreshed then the tool updated, both admin steps; at night none, the tool behind
        const { notices, steps } = said(plan);
        expect([
            steps.length,
            steps.at(-1),
            steps.every(([, root]) => root),
            notices,
        ]).toStrictEqual(
            night
                ? [
                      0,
                      undefined,
                      true,
                      [
                          '@fleet/tool: its update is an admin step, which the night never takes; it is behind, and needs you by day',
                      ],
                  ]
                : [2, ['update tool (1.1) with apt for @fleet/tool', true], true, []],
        );
    });

    // invariant: APT refuses to go back, so an archive older than what is held names no update, by day or at night.
    test.each([false, true])(
        'a package held newer than its archive is not behind, at night: %s',
        async (night) => {
            // Given - the tool recorded at 1.10, its archive at 1.9
            const { dev, shelf, standing, update } = world('linux', ['@fleet/tool']);
            dev.held.add('apt:tool');
            dev.archive.set('tool', '1.9');
            const now = { names: ['tool'], version: '1.10', way: 'apt' };
            shelf.lay('@fleet/tool on dev', record('@fleet/tool', tool, now));

            // When - the update is planned
            const plan = await update(night ? withheld(background()) : given(background()));

            // Then - nothing newer is named, planned or said
            const [listed] = await standing();
            expect(listed?.latest).toBeUndefined();
            expect(said(plan)).toStrictEqual({ notices: [], steps: [] });
        },
    );

    // invariant: a script fetched from its address is fetched again and run by day (`plugins update` of a fetched
    // script, DECISIONS of 2026-12-14); at night nothing of it is fetched, and it is said behind.
    test.each([
        ['by day', false],
        ['at night', true],
    ] as const)('a plugin installed by a fetched script, %s', async (_when, night) => {
        // Given - an Ubuntu that follows a file naming the fetched tool, recorded by its script
        const { dev, shelf, update } = world('linux', ['@fleet/fetched']);
        shelf.lay(
            '@fleet/fetched on dev',
            record('@fleet/fetched', fetched, {
                names: ['https://get.example/install.sh'],
                way: 'script',
            }),
        );

        // When - the update is planned
        const plan = await update(night ? withheld(background()) : given(background()));

        // Then - by day its script is fetched and planned; at night nothing is fetched, and it waits for a person
        const fetches = dev.ran.filter((line) => line.startsWith('curl')).length;
        expect([said(plan).steps.length > 0, fetches > 0]).toStrictEqual([!night, !night]);
        expect(said(plan).notices).toStrictEqual(
            night
                ? [
                      "@fleet/fetched: its script is fetched and run again only on a person's word, which the night never gives; it is behind, and needs you by day",
                  ]
                : [],
        );
    });

    // invariant: what the night leaves is said whole, one notice per plugin left, for the night to keep for the morning:
    // a fetched script it never fetches and an apt package whose update is an admin step, beside each other.
    test('at night, a fetched script and an apt package behind are both left, each said behind and needing you', async () => {
        // Given - an Ubuntu that follows a file naming both, the tool recorded at 1.0 by apt, its archive at 1.1
        const { dev, shelf, update } = world('linux', ['@fleet/tool', '@fleet/fetched']);
        dev.held.add('apt:tool');
        dev.archive.set('tool', '1.1');
        shelf.lay(
            '@fleet/tool on dev',
            record('@fleet/tool', tool, { names: ['tool'], version: '1.0', way: 'apt' }),
        );
        shelf.lay(
            '@fleet/fetched on dev',
            record('@fleet/fetched', fetched, {
                names: ['https://get.example/install.sh'],
                way: 'script',
            }),
        );

        // When - the update is planned at night
        const plan = await update(withheld(background()));

        // Then - no step, nothing fetched, and both said behind
        expect([
            said(plan).steps,
            dev.ran.some((line) => line.startsWith('curl')),
            [...said(plan).notices].toSorted(),
        ]).toStrictEqual([
            [],
            false,
            [
                "@fleet/fetched: its script is fetched and run again only on a person's word, which the night never gives; it is behind, and needs you by day",
                '@fleet/tool: its update is an admin step, which the night never takes; it is behind, and needs you by day',
            ],
        ]);
    });

    // invariant: a plugin whose file changed since its install is left by the update, by day and at night: its new
    // steps are consented to by the day's apply of the plan that shows them, and nothing of it is fetched (ADR-032).
    test('a plugin whose file changed since its install is left, and nothing of it is fetched', async () => {
        // Given - an Ubuntu that follows a file naming the fetched tool, recorded from an older file of it
        const { dev, shelf, update } = world('linux', ['@fleet/fetched']);
        shelf.lay(
            '@fleet/fetched on dev',
            record('@fleet/fetched', `${fetched}# older\n`, {
                names: ['https://get.example/install.sh'],
                way: 'script',
            }),
        );

        // When - the update is planned at night
        const plan = await update(withheld(background()));

        // Then - nothing planned, nothing fetched, and why said
        expect(said(plan)).toStrictEqual({
            notices: [
                "@fleet/fetched: it changed since its install, so it moves only by the day's apply of the plan that shows it, and nothing of it is fetched",
            ],
            steps: [],
        });
        expect(dev.ran.filter((line) => line.startsWith('curl'))).toStrictEqual([]);
    });

    // invariant: an update touches only what Spwn recorded of the plugins the file the machine follows names: a record
    // of a plugin the file no longer names is never asked of its manager, and is left as it is.
    test('a recorded plugin the followed file no longer names is never moved, nor asked of its manager', async () => {
        // Given - a Mac following a file naming only jq: jq at 0.9 by Homebrew, the tool at 1.0 by apt, both behind
        const { dev, shelf, update } = world('bare macos', ['@fleet/jq']);
        dev.held.add('brew');
        dev.held.add('formula:jq');
        dev.held.add('apt:tool');
        dev.archive.set('tool', '1.1');
        const kept = record('@fleet/tool', tool, { names: ['tool'], version: '1.0', way: 'apt' });
        shelf.lay(
            '@fleet/jq on dev',
            record('@fleet/jq', jq, { names: ['jq'], version: '0.9', way: 'brew' }),
        );
        shelf.lay('@fleet/tool on dev', kept);

        // When - the update is planned
        const plan = await update(given(background()));

        // Then - only jq's step; apt never asked of the tool, and its record unchanged
        expect(said(plan)).toStrictEqual({
            notices: [],
            steps: [['update the formula jq (1.0) for @fleet/jq', false]],
        });
        expect(dev.ran.filter((line) => line.includes('tool'))).toStrictEqual([]);
        const rows = await shelf.rows(background());
        expect(rows.get('@fleet/tool on dev')).toBe(kept);
    });

    // invariant: a record still begun is an install that did not reach its end: the apply finishes it, and the update
    // neither moves it nor says it.
    test('a record still begun is left for the apply, with no step and no notice', async () => {
        // Given - a Mac following a file that names jq, its record begun at 0.9, Homebrew at 1.0
        const { dev, shelf, update } = world('bare macos', ['@fleet/jq']);
        dev.held.add('brew');
        dev.held.add('formula:jq');
        shelf.lay(
            '@fleet/jq on dev',
            record('@fleet/jq', jq, { begun: true, names: ['jq'], version: '0.9', way: 'brew' }),
        );

        // When - the update is planned
        const plan = await update(given(background()));

        // Then - nothing to move, nothing to say
        expect(said(plan)).toStrictEqual({ notices: [], steps: [] });
    });

    // invariant: an update never runs the upgrade of a manager the followed file forbids for the record's plugin: the
    // record is left, said held, and moves only once removed and applied (ADR-022).
    test('a record whose manager the followed file denies is left, said held until removed', async () => {
        // Given - a Mac following a file that names jq and denies Homebrew, jq recorded at 0.9 by it, Homebrew at 1.0
        const { dev, shelf, update } = world('bare macos', ['@fleet/jq'], {
            managers: '{"deny":["brew"]}',
        });
        dev.held.add('brew');
        dev.held.add('formula:jq');
        shelf.lay(
            '@fleet/jq on dev',
            record('@fleet/jq', jq, { names: ['jq'], version: '0.9', way: 'brew' }),
        );

        // When - the update is planned
        const plan = await update(given(background()));

        // Then - no step, and the notice that it is held
        expect(said(plan)).toStrictEqual({
            notices: [
                '@fleet/jq: held by brew; the file denies brew, and an update never runs it: remove it, then apply',
            ],
            steps: [],
        });
    });
});
