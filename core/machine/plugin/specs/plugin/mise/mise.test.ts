import { settled } from '@spwn/test/double';

import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { following, inWorld, planOf } from '../__setup__/store.ts';
import type { World } from '../__setup__/world.adapter.ts';

const context = background();

// value: Node, which apt and mise install.
const node =
    "kind: plugin\nsummary: 'Node.'\napp:\n    from:\n        apt: [nodejs]\n        mise: node\n";

// value: the words of the step that asks mise to install a tool at one version, into Spwn's own file of mise.
const using = String.raw`d=$(mise -C / doctor --json 2>/dev/null | /usr/bin/sed -n 's/^ *"config": "\([^"]*\)".*/\1/p'); [ -n "$d" ] || { echo "mise names no folder of its configuration" >&2; exit 1; }; exec mise -C / --yes use --path "$d/conf.d/spwn.toml" "$1"`;

// value: a pin of Node to mise, at the version given.
function pinned(version: string): string {
    return `[{"name":"@fleet/node","via":"mise","version":"${version}"}]`;
}

// value: a machine of the world beside the store, with Node, holding the programs given.
function world(
    os: 'linux' | 'macos',
    holds: readonly string[],
    documents?: Readonly<Record<string, string>>,
): ReturnType<typeof inWorld> {
    const made = inWorld(
        os,
        { beside: new Map([['@fleet/node', node]]), store: true },
        new Map(),
        documents === undefined ? undefined : following(documents),
    );
    for (const one of holds) {
        made.held.add(one);
    }
    return made;
}

// value: what the key `plugins` of a file plans on the machine: each step, or the refusal.
async function planned(
    machine: World & { readonly part: ReturnType<typeof inWorld>['part'] },
    documents: Readonly<Record<string, string>>,
): Promise<
    | readonly { readonly does: string; readonly run: readonly string[]; readonly root: boolean }[]
    | string
> {
    const found = (machine.part.keys ?? []).find((one) => one.name === 'plugins');
    const filed = withDocuments(context, new Map(Object.entries(documents)), new Map());
    try {
        const prepared: Prepared | undefined = await found?.prepare?.(
            filed,
            machine,
            documents.plugins ?? '[]',
            [],
        );
        return (prepared?.steps ?? []).map((step) => ({
            does: step.does(),
            root: step.root(),
            run: step.run(),
        }));
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

function doesOf(answered: string): readonly string[] {
    return [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map((one) => one.groups?.does ?? '');
}

function digestOf(answered: string): string {
    return /"digest":"(?<digest>[^"]*)"/u.exec(answered)?.groups?.digest ?? '';
}

describe('mise', () => {
    afterEach(settled);

    // invariant: a version a file pins an item to reaches mise, which installs the very version it is asked: mise
    // resolves the pin to one exact version as the plan is read, the plan shows it, and the step asks mise for that one
    // version alone, written into Spwn's own file of mise, never the owner's, as the user (ADR-022, RECONCILED U3).
    test.each([
        [
            'a pin to mise at 22',
            { plugins: pinned('22') },
            'install node@22 (22.24.0) with mise for @fleet/node',
            'node@22.24.0',
        ],
        [
            'a version asked with no manager named, which apt cannot install',
            { plugins: '[{"name":"@fleet/node","version":"22"}]' },
            'install node@22 (22.24.0) with mise for @fleet/node',
            'node@22.24.0',
        ],
        [
            'prefer: [mise] with no version',
            { plugins: '["@fleet/node"]', prefer: '["mise"]' },
            'install node (24.1.0) with mise for @fleet/node',
            'node@24.1.0',
        ],
    ] as const)('on an Ubuntu that holds mise, %s', async (_does, documents, does, asked) => {
        // Given - an Ubuntu of the world that holds mise, and Node
        const dev = world('linux', ['mise']);

        // When - a file that names Node is planned
        const steps = await planned(dev, documents);

        // Then - the one step of Node is mise's, at the exact version, into Spwn's own file, as the user
        expect(typeof steps === 'string' ? steps : steps.at(-1)).toStrictEqual({
            does,
            root: false,
            run: ['/bin/sh', '-c', using, 'sh', asked],
        });
    });

    // invariant: a file that pins an item to mise on a machine with no mise brings mise by the same plan, its store
    // plugin first, and names the item's step as checked once mise is installed; the version is resolved by mise just
    // before that step.
    test('a pin to mise on an Ubuntu with no mise brings mise first, and asks it for the pinned version once installed', async () => {
        // Given - an Ubuntu of the world with no mise
        const dev = world('linux', []);

        // When - a file that pins Node to mise at 22 is planned
        const steps = await planned(dev, { plugins: pinned('22') });

        // Then - the store's mise is installed first, then Node, checked once mise is installed
        expect(typeof steps === 'string' ? [steps] : steps.map((one) => one.does)).toStrictEqual([
            'run the install script of @spwn/mise',
            'install node@22 with mise for @fleet/node, checked once mise is installed',
        ]);
    });

    // invariant: what Spwn installed by mise is what Spwn's own file of mise pins: a tool mise lists from that file plans
    // nothing again, while one only the owner's own file of mise holds is no install of Spwn's, so a pin installs it.
    test.each([
        ["Spwn's own file", 'mise:node@22.24.0', 0],
        ["the owner's own file", 'mise-his:node@24.1.0', 1],
    ] as const)('node that mise lists from %s', async (_does, held, count) => {
        // Given - an Ubuntu of the world whose mise holds Node from that file
        const dev = world('linux', ['mise', held]);

        // When - a file that pins Node to mise at 22 is planned
        const steps = await planned(dev, { plugins: pinned('22') });

        // Then - a step for Node, or none
        expect(typeof steps === 'string' ? steps : steps.length).toBe(count);
    });

    // invariant: a pin is honoured against what Spwn's own file of mise holds: a tool held there at a version the pin
    // does not admit, or at one it reads only as a longer number, is installed at the version the pin resolves to.
    test.each([
        ['20.x', 'mise:node@20.11.0'],
        ['220.x, which 22 does not start up to a dot', 'mise:node@220.1.0'],
    ] as const)(
        "the file pins 22 while Spwn's file holds node %s -> one step at 22.24.0",
        async (_does, held) => {
            // Given - an Ubuntu of the world whose mise holds Node at that version from Spwn's own file
            const dev = world('linux', ['mise', held]);

            // When - a file that pins Node to mise at 22 is planned
            const steps = await planned(dev, { plugins: pinned('22') });

            // Then - one step, at the version the pin resolves to
            expect(
                typeof steps === 'string' ? steps : steps.map((one) => one.run.at(-1)),
            ).toStrictEqual(['node@22.24.0']);
        },
    );

    // invariant: the version a file pins an item to is a plain version: a prefix a manager reads as more than a
    // version, a path, an address or a space refuses the whole document.
    test.each([
        ['a path', 'path:/tmp/node'],
        ['a reference', 'ref:main'],
        ['a space', '22 --force'],
        ['a version that climbs', '../22'],
    ])('a pin to %s refuses the file', async (_does, version) => {
        // Given - an Ubuntu of the world that holds mise
        const dev = world('linux', ['mise']);

        // When - a file pins Node to that version
        const said = await planned(dev, { plugins: pinned(version) });

        // Then - refused at the pin, nothing planned
        expect(typeof said === 'string' ? said : 'planned').toContain('plugins[0]');
    });

    // invariant: a typed install of an item the followed file pins to mise is shown and carried at the version mise
    // resolved the pin to: the carry asks mise again for that pin and runs the step only at the version shown, and mise
    // then holds the tool in Spwn's own file.
    test('a typed install of Node pinned to mise at 22 carries the version its plan showed', async () => {
        // Given - an Ubuntu of the world that holds mise, following a file that pins Node to mise at 22
        const dev = world('linux', ['mise'], { plugins: pinned('22') });

        // When - Node is planned, then installed under that plan's digest
        const [planExit, plan, planRefused] = await planOf(dev, '@fleet/node');
        const [exit, answered, refused] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            '@fleet/node',
            '--seen',
            digestOf(plan),
            '--confirm',
            '@fleet/node',
        );

        // Then - shown and run at 22.24.0; mise holds it from Spwn's own file
        expect([planExit, planRefused, doesOf(plan)]).toStrictEqual([
            0,
            '',
            ['install node@22 (22.24.0) with mise for @fleet/node'],
        ]);
        expect([exit, refused, doesOf(answered)]).toStrictEqual([
            0,
            '',
            ['install node@22 (22.24.0) with mise for @fleet/node'],
        ]);
        expect(dev.held.has('mise:node@22.24.0')).toBe(true);
    });

    // invariant: an app asks mise for one tool of its registry alone: a version, an option, a path or a backend mise
    // does not name refuses the plugin before anything is read of the machine.
    test.each([
        ['a version written into the tool', 'node@22'],
        ['an option', '-y'],
        ['a path', '/usr/local/bin/node'],
        ['a backend this build does not name', 'http:node'],
        ['a part that climbs', 'aqua:owner/../repo'],
    ])('a plugin that asks mise for %s is refused', async (_does, asked) => {
        // Given - an Ubuntu of the world that holds mise, and a plugin that asks mise for that
        const dev = inWorld('linux', {
            beside: new Map([
                [
                    '@fleet/tool',
                    `kind: plugin\nsummary: 'A tool.'\napp:\n    from:\n        mise: '${asked}'\n`,
                ],
            ]),
            store: false,
        });
        dev.held.add('mise');

        // When - it is planned
        const [exit, , refused] = await planOf(dev, '@fleet/tool');

        // Then - refused as unfit, by its sentence, and mise was never asked
        expect([
            exit,
            refused.includes('plugins.unfit: @fleet/tool: its app asks mise for'),
        ]).toStrictEqual([2, true]);
        expect(dev.ran.some((line) => line.startsWith('mise '))).toBe(false);
    });
});
