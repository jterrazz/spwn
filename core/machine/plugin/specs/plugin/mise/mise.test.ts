import { settled } from '@spwn/test/double';

import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { mise } from '../../../internal/domain/providers/mise.ts';
import { following, inWorld, planOf, sumOf } from '../__setup__/store.ts';
import type { World } from '../__setup__/world.adapter.ts';

const context = background();

// value: Node, which apt and mise install.
const node =
    "kind: plugin\nsummary: 'Node.'\napp:\n    install:\n        apt: [nodejs]\n        mise: node\n";

// value: the words of the step that asks mise to install a tool at one version, into Spwn's own file of mise.
const using = String.raw`d=$(mise -C / doctor --json 2>/dev/null | /usr/bin/sed -n 's/^ *"config": "\([^"]*\)".*/\1/p'); [ -n "$d" ] || { command -v mise >/dev/null 2>&1 || { echo "the shell finds no mise on the machine" >&2; exit 127; }; w=$(mise -C / doctor --json 2>&1 >/dev/null | /usr/bin/sed -n '/\.toml/{s/^[^~/]*//;s/]$//;p;q;}'); [ -z "$w" ] || w=": $w"; echo "mise could not read its configuration$w" >&2; exit 1; }; mise -C / --yes use --path "$d/conf.d/spwn.toml" "$1" || exit $?`;

// value: a pin of Node to mise, at the version given.
function pinned(version: string): string {
    return `[{"name":"@fleet/node","via":"mise","version":"${version}"}]`;
}

// value: a runtime its script installs, and mise too.
const runtime =
    "kind: plugin\nsummary: 'A runtime.'\napp:\n    install:\n        script:\n            - run: 'true'\n              installed-if: { path: ~/.runtime/bin/runtime }\n        mise: runtime\n";

// value: a machine of the world beside the store, with Node and the runtime, holding the programs given.
function world(
    os: 'linux' | 'macos',
    holds: readonly string[],
    documents?: Readonly<Record<string, string>>,
): ReturnType<typeof inWorld> {
    const made = inWorld(
        os,
        {
            beside: new Map([
                ['@fleet/node', node],
                ['@fleet/runtime', runtime],
            ]),
            store: true,
        },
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
        noticed = prepared?.notices ?? [];
        return (prepared?.steps ?? []).map((step) => ({
            does: step.does(),
            root: step.root(),
            run: step.run(),
        }));
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: what the last plan of the key `plugins` said with no step.
let noticed: readonly string[] = [];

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
            `install node@22 (22.24.0) with mise for @fleet/node`,
            'node@22.24.0',
        ],
        [
            'a version asked with no manager named, which apt cannot install',
            { plugins: '[{"name":"@fleet/node","version":"22"}]' },
            `install node@22 (22.24.0) with mise for @fleet/node`,
            'node@22.24.0',
        ],
        [
            'managers.prefer: [mise] with no version',
            { plugins: '["@fleet/node"]', managers: '{"prefer":["mise"]}' },
            `install node (24.1.0) with mise for @fleet/node`,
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
            run: ['/bin/sh', '-c', expect.stringContaining(using), 'sh', asked],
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
        const does = typeof steps === 'string' ? [steps] : steps.map((one) => one.does);
        expect([
            does.length,
            does[0]?.startsWith(
                'run the install script of @spwn/mise, fetched from https://mise.run as the install runs, of the plugin sha256:',
            ),
            does[1],
        ]).toStrictEqual([
            2,
            true,
            'install node@22 with mise for @fleet/node, checked once mise is installed',
        ]);
    });

    // invariant: what Spwn installed by mise is what Spwn's own file of mise pins, matched against the versions mise
    // holds installed, never against the file mise reads the version it runs from: a tool Spwn's file pins and mise
    // holds plans nothing again, and where the owner's own file pins the same tool, his wins, so the plan installs
    // nothing and says so, whether Spwn installed its version before or not, every time it is read (R1).
    test.each([
        ["Spwn's own file alone", ['mise:node@22.24.0'], [expect.stringContaining('left node@22')]],
        [
            "the owner's own file alone",
            ['mise-his:node@24.22.2'],
            [
                "@fleet/node: /home/admin/.config/mise/config.toml pins node at 24.22.2: his file wins; Spwn's pin node@22 has no effect, so nothing is installed for it",
            ],
        ],
        [
            "both files, the owner's winning",
            ['mise:node@22.24.0', 'mise-his:node@24.22.2'],
            [
                "@fleet/node: /home/admin/.config/mise/config.toml pins node at 24.22.2: his file wins; Spwn's pin node@22 has no effect, so nothing is installed for it",
            ],
        ],
    ] as const)('node that mise holds from %s plans no step', async (_does, held, notices) => {
        // Given - an Ubuntu of the world whose mise holds Node from those files
        const dev = world('linux', ['mise', ...held]);

        // When - a file that pins Node to mise at 22 is planned, twice
        const first = await planned(dev, { plugins: pinned('22') });
        const firstNoticed = noticed;
        const second = await planned(dev, { plugins: pinned('22') });

        // Then - no step either time, and the same notice each time
        expect([first, firstNoticed, second, noticed]).toStrictEqual([[], notices, [], notices]);
    });

    // invariant: where both files name a tool, the version Spwn's file pins is still the one Spwn installed, though mise
    // runs the owner's: the item stays held by mise, so a file that names Node with no pin brings no second copy by apt,
    // and the plan says the owner's file wins (R1).
    test('node that mise holds from both files, named with no pin, stays held by mise and brings no copy by apt', async () => {
        // Given - an Ubuntu of the world whose mise holds Node from both files
        const dev = world('linux', ['mise', 'mise:node@22.24.0', 'mise-his:node@24.22.2']);

        // When - a file that names Node with no pin is planned
        const steps = await planned(dev, { plugins: '["@fleet/node"]' });

        // Then - no step, and the owner's file named
        expect([steps, noticed]).toStrictEqual([
            [],
            [
                "@fleet/node: /home/admin/.config/mise/config.toml pins node at 24.22.2: his file wins; Spwn's install of node has no effect, so nothing is installed for it",
            ],
        ]);
    });

    // invariant: the double answers as mise does where both files name a tool: the owner's version is the one mise runs,
    // read from his file; Spwn's is installed, with no file and not active (mise 2026.12.5 on a bench, 2026-12-14).
    test("mise's list where both files name node reads the owner's version from his file and Spwn's from none", async () => {
        // Given - an Ubuntu of the world whose mise holds Node from both files
        const dev = world('linux', ['mise', 'mise:node@22.24.0', 'mise-his:node@24.22.2']);

        // When - Spwn's read of what mise holds is asked
        const read = await dev.run(context, ...(mise.globals?.asks ?? []));

        // Then - Spwn's file pins 22.24.0; mise runs 24.22.2 from his file, and lists 22.24.0 with no file, not active
        expect(read.output.split('%% mise ls --json\n').map((one) => one.trim())).toStrictEqual([
            '[tools]\nnode = "22.24.0"',
            JSON.stringify({
                node: [
                    { version: '22.24.0', installed: true, active: false },
                    {
                        version: '24.22.2',
                        requested_version: '24.22.2',
                        source: { type: 'mise.toml', path: '/home/admin/.config/mise/config.toml' },
                        installed: true,
                        active: true,
                    },
                ],
            }),
        ]);
    });

    // invariant: a pin to a manager of exact versions names a version, from a digit: an alias such a manager resolves as
    // it chooses, `lts`, `latest` or any other name, is refused by its sentence before anything is asked of mise (R2).
    test.each(['lts', 'latest', 'hydrogen'])(
        'a pin to mise at %s is refused as an alias',
        async (version) => {
            // Given - an Ubuntu of the world that holds mise
            const dev = world('linux', ['mise']);

            // When - a file pins Node to mise at that alias
            const said = await planned(dev, { plugins: pinned(version) });

            // Then - refused by its sentence, and mise never asked to resolve it
            expect(said).toBe(
                `plugins.version-alias: @fleet/node: the file pins version "${version}", which is no version but an alias: mise installs the exact version it is asked, so a pin to it starts with a digit, never \`lts\`, \`latest\` or another name it resolves as it chooses`,
            );
            expect(dev.ran.some((line) => line.includes(' latest '))).toBe(false);
        },
    );

    // invariant: an item that names a script and mise is installed by its script wherever no file pins it to mise, mise
    // on the machine or not, and by mise where a file pins it there (`via: mise`), at the version mise resolves (R5).
    test.each([
        [
            'names it alone',
            '["@fleet/runtime"]',
            `run the install script of @fleet/runtime:\ninline command from plugin ${sumOf(runtime)}:\n+true`,
        ],
        [
            'pins it to mise',
            '[{"name":"@fleet/runtime","via":"mise"}]',
            `install runtime (24.1.0) with mise for @fleet/runtime`,
        ],
    ] as const)('on an Ubuntu that holds mise, a file that %s', async (_does, plugins, does) => {
        // Given - an Ubuntu of the world that holds mise
        const dev = world('linux', ['mise']);

        // When - a file that names the runtime is planned
        const steps = await planned(dev, { plugins });

        // Then - the one step of the runtime is its script's, or mise's
        expect(typeof steps === 'string' ? steps : steps.map((one) => one.does)).toStrictEqual([
            does,
        ]);
    });

    // invariant: the store's Bun names no way of mise: a Bun mise installs sits in mise's own folders, which no command
    // of a machine finds, so a `install.bun` item after it could never run; a pin of it to mise is refused, by its name.
    test("a file that pins the store's Bun to mise is refused", async () => {
        // Given - an Ubuntu of the world that holds mise
        const dev = world('linux', ['mise']);

        // When - a file pins the store's Bun to mise
        const said = await planned(dev, { plugins: '[{"name":"@spwn/bun","via":"mise"}]' });

        // Then - refused, nothing planned
        expect(said).toBe(
            'plugins.pinned-unavailable: @spwn/bun via mise on linux: script: the file pins mise',
        );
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
            [`install node@22 (22.24.0) with mise for @fleet/node`],
        ]);
        expect([exit, refused, doesOf(answered)]).toStrictEqual([
            0,
            '',
            [`install node@22 (22.24.0) with mise for @fleet/node`],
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
                    `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        mise: '${asked}'\n`,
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
