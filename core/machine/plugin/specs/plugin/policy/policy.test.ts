import { settled } from '@spwn/test/double';

import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { recordOf } from '../__setup__/bench.ts';
import { recordedAs } from '../__setup__/recorded.ts';
import { inWorld, planOf } from '../__setup__/store.ts';
import type { World } from '../__setup__/world.adapter.ts';

const context = background();
// value: a tool apt, Homebrew, Bun and uv can each install, and a script for Linux of its own, seen by what it creates.
const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n        brew: tool\n        bun: tool\n        uv: tool\n        script:\n            - family: linux\n              run: make install\n              installed-if: { path: /usr/local/bin/tool }\n";

// value: an app Homebrew's casks or Bun install.
const casked =
    "kind: plugin\nsummary: 'An app.'\napp:\n    install:\n        cask: app\n        bun: app\n";

// value: a tool Bun alone installs.
const bunned = "kind: plugin\nsummary: 'By bun.'\napp:\n    install:\n        bun: tool\n";

// value: a tool uv alone installs.
const uvTool = "kind: plugin\nsummary: 'By uv.'\napp:\n    install:\n        uv: tool\n";

// value: the steps a plan said, or its refusal as the one line it said.
function linesOf(said: readonly string[] | string): readonly string[] {
    return typeof said === 'string' ? [said] : said;
}

// value: what each step of a plan the command line answered does.
function doesOf(answered: string): readonly string[] {
    return [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map((one) => one.groups?.does ?? '');
}

function errorOf(thrown: unknown): string {
    return thrown instanceof Error ? thrown.message : String(thrown);
}

// value: a machine of the world beside the store, with the plugins given, the programs it already holds, and the packs.
function world(
    os: 'bare macos' | 'linux' | 'macos',
    beside: Readonly<Record<string, string>>,
    holds: readonly string[] = [],
    packs: ReadonlyMap<string, string> = new Map(),
): ReturnType<typeof inWorld> {
    const made = inWorld(os, { beside: new Map(Object.entries(beside)), store: true }, packs);
    for (const one of holds) {
        made.held.add(one);
    }
    return made;
}

// value: what a key of a Machinefile plans on the machine, the file's documents given: each step's words, or the
// refusal.
async function planned(
    machine: World & { readonly part: ReturnType<typeof inWorld>['part'] },
    key: 'packs' | 'plugins',
    wanted: string,
    documents: Readonly<Record<string, string>> = {},
): Promise<readonly string[] | string> {
    const found = (machine.part.keys ?? []).find((one) => one.name === key);
    const filed = withDocuments(context, new Map(Object.entries(documents)), new Map());
    try {
        const prepared: Prepared | undefined = await found?.prepare?.(filed, machine, wanted, []);
        return (prepared?.steps ?? []).map((step) => step.does());
    } catch (error) {
        return errorOf(error);
    }
}

describe('policy', () => {
    afterEach(settled);

    // invariant: the policy a Machinefile says reaches the plan: `managers.prefer` picks, among the managers present, the one
    // that installs; with none it is the rank, apt first on Ubuntu (ADR-022).
    test.each([
        ['with no policy apt installs it', {}, 'install tool (1.0) with apt for @fleet/tool'],
        [
            'managers.prefer: [uv] has uv, present, install it',
            { managers: '{"prefer":["uv"]}' },
            'install tool (1.0.0) with uv for @fleet/tool',
        ],
        [
            'managers.deny: [apt] leaves uv, present, to install it',
            { managers: '{"deny":["apt"]}' },
            'install tool (1.0.0) with uv for @fleet/tool',
        ],
    ])('on an Ubuntu that holds uv, %s', async (_does, documents, step) => {
        // Given - an Ubuntu of the world that holds uv, and the tool
        const dev = world('linux', { '@fleet/tool': tool }, ['uv']);

        // When - the key `plugins` of a file that names the tool is planned under the policy
        const steps = await planned(dev, 'plugins', '["@fleet/tool"]', documents);

        // Then - the step is the manager's the policy picks
        expect(linesOf(steps).filter((one) => one.includes('@fleet/tool'))).toStrictEqual([step]);
    });

    // invariant: a pin of one plugin to one manager (`via`) keeps that manager alone, and one it cannot install by
    // refuses the plan: a pin never falls back to another manager, through the plan as in the resolution.
    test.each([
        [
            'a pin to a manager this build compiles no provider for',
            '[{"name":"@fleet/tool","via":"mas"}]',
            'plugins.pinned-unavailable: @fleet/tool via mas on linux',
        ],
        [
            'a pin to Homebrew on Linux',
            '[{"name":"@fleet/tool","via":"brew"}]',
            'plugins.pinned-unavailable: @fleet/tool via brew on linux',
        ],
        [
            'a version asked of managers that cannot install one',
            '[{"name":"@fleet/tool","version":"14"}]',
            'plugins.no-manager: @fleet/tool on linux: apt: it cannot install version 14',
        ],
    ])('%s refuses the plan', async (_does, plugins, refused) => {
        // Given - an Ubuntu of the world that holds uv, and the tool
        const dev = world('linux', { '@fleet/tool': tool }, ['uv']);

        // When - a file pins the tool and is planned
        const said = await planned(dev, 'plugins', plugins, { plugins });

        // Then - refused, naming the pin, and no other manager installs it
        expect(typeof said === 'string' ? said : 'planned').toContain(refused);
    });

    // invariant: an entry of `plugins:` is a name or a pin `{ name, via, version }` and nothing else, and a policy names
    // only managers: a key no pin has, or a manager no file may name, refuses the whole document.
    test.each([
        [
            'a pin with a key it does not have',
            { plugins: '[{"name":"@fleet/tool","by":"uv"}]' },
            'plugins[0]',
        ],
        [
            'a pin to a manager no file may name',
            { plugins: '[{"name":"@fleet/tool","via":"snap"}]' },
            'plugins[0]',
        ],
        [
            'a preference for a manager no file may name',
            { managers: '{"prefer":["snap"]}' },
            'snap',
        ],
        ['a denial of a manager no file may name', { managers: '{"deny":["snap"]}' }, 'snap'],
    ])('%s is refused', async (_does, documents, named) => {
        // Given - an Ubuntu of the world, and the tool
        const dev = world('linux', { '@fleet/tool': tool });

        // When - the file is planned
        const said = await planned(dev, 'plugins', '["@fleet/tool"]', documents);

        // Then - refused, naming what is wrong
        expect(typeof said === 'string' ? said : 'planned').toContain(named);
    });

    // invariant: a plugin recorded with a manager plans no install under a policy that now picks another: the item
    // stays where it is, and no second copy is installed (ADR-022, never a second copy).
    test('a tool installed by apt plans nothing when the file now prefers uv, present', async () => {
        // Given - an Ubuntu that holds uv and the tool, recorded as installed by apt from the plugin as it is
        const dev = world('linux', { '@fleet/tool': tool }, ['uv', 'apt:tool']);
        dev.shelf.lay(
            '@fleet/tool on dev',
            recordedAs('@fleet/tool', tool, { names: ['tool'], on: dev, way: 'apt' }),
        );

        // When - a file that prefers uv is planned
        const steps = await planned(dev, 'plugins', '["@fleet/tool"]', {
            managers: '{"prefer":["uv"]}',
        });

        // Then - nothing is planned for it, by uv or by apt
        expect(steps).toStrictEqual([]);
    });

    // invariant: a manager the system does not give is looked for on the machine before the item is resolved, so Bun
    // present and preferred wins over Homebrew, and with no policy Homebrew wins by rank; Bun present is never brought.
    test.each([
        [
            'managers.prefer: [bun] has Bun install it',
            { managers: '{"prefer":["bun"]}' },
            'install tool (1.0.0) with bun for @fleet/tool',
        ],
        [
            'with no policy Homebrew installs it',
            {},
            'install the formula tool (1.0) for @fleet/tool',
        ],
    ])('on a Mac that holds Homebrew and Bun, %s', async (_does, documents, step) => {
        // Given - a Mac of the world with Homebrew and Bun, and the tool
        const mac = world('macos', { '@fleet/tool': tool }, ['bun']);

        // When - the file is planned
        const steps = await planned(mac, 'plugins', '["@fleet/tool"]', documents);

        // Then - the manager named installs it, and no plugin brings Bun
        expect(steps).toStrictEqual([step]);
    });

    // invariant: a word of `managers.deny` or `managers.prefer` names a manager whole (`covers`): `managers.deny: [brew]` leaves Homebrew no
    // cask to install, as `--manager brew` covers its casks, and `managers.deny: [cask]` the casks alone.
    test.each([
        ['with no policy the cask installs it', {}, 'install the cask app (2.0) for @fleet/app'],
        [
            'managers.deny: [brew] has Bun install it',
            { managers: '{"deny":["brew"]}' },
            'install app (1.0.0) with bun for @fleet/app',
        ],
        [
            'managers.deny: [cask] has Bun install it',
            { managers: '{"deny":["cask"]}' },
            'install app (1.0.0) with bun for @fleet/app',
        ],
        [
            'managers.prefer: [bun, brew] has Bun install it',
            { managers: '{"prefer":["bun","brew"]}' },
            'install app (1.0.0) with bun for @fleet/app',
        ],
    ])(
        'on a Mac that holds Homebrew and Bun, an app by cask or Bun: %s',
        async (_does, documents, step) => {
            // Given - a Mac of the world with Homebrew and Bun, and an app its cask or Bun installs
            const mac = world('macos', { '@fleet/app': casked }, ['bun']);

            // When - the file is planned
            const steps = await planned(mac, 'plugins', '["@fleet/app"]', documents);

            // Then - the manager the policy leaves installs it
            expect(steps).toStrictEqual([step]);
        },
    );

    // invariant: uv installs a tool written in Python at the version the Python index answers, asked as the user, and
    // Spwn records it with the receipt of its copy: its plan asks the index first, and its step names the tool at that version (ADR-022: every
    // provider ships its spec on the fake systems).
    test('uv on the machine installs a tool at the version the Python index answers', async () => {
        // Given - an Ubuntu of the world that holds uv, and a tool uv alone installs
        const dev = world('linux', { '@fleet/uv-tool': uvTool }, ['uv']);

        // When - it is planned, then installed on the owner's word
        const [planExit, answered] = await planOf(dev, '@fleet/uv-tool');
        const [exit] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            '@fleet/uv-tool',
            '--confirm',
            '@fleet/uv-tool',
        );

        // Then - the index was asked, uv installed the tool at 1.0.0, and its record holds the receipt of that copy
        expect([
            planExit,
            answered.includes('install tool (1.0.0) with uv for @fleet/uv-tool'),
            exit,
            dev.ran.includes(
                'curl -fsSL --globoff --connect-timeout 20 --max-time 60 --max-filesize 67108864 https://pypi.org/pypi/tool/json',
            ),
            dev.ran.includes('uv tool install tool==1.0.0'),
        ]).toStrictEqual([0, true, 0, true, true]);
        const record = await recordOf(dev.shelf, context, '@fleet/uv-tool');
        expect(record).toMatchObject({ added: ['tool'], receipts: [{ name: 'tool' }] });
    });

    // invariant: a tool uv already holds, though no record says so, stays with uv: the plan installs no second copy by
    // another manager a file now prefers (ADR-022: the globals of a manager that keeps no record are its record).
    test('a tool uv holds stays with uv when the file prefers apt', async () => {
        // Given - an Ubuntu that holds uv and the tool by uv, no record of it
        const dev = world('linux', { '@fleet/tool': tool }, ['uv', 'uv:tool']);

        // When - a file that prefers apt is planned
        const steps = await planned(dev, 'plugins', '["@fleet/tool"]', {
            managers: '{"prefer":["apt"]}',
        });

        // Then - uv keeps it, and apt installs nothing
        expect(linesOf(steps).filter((one) => one.includes('with apt'))).toStrictEqual([]);
    });

    // invariant: whether Bun may be brought is read from every plugin the file names, in any order, under either key,
    // and from what they require: the order of `plugins:` never changes the verdict.
    test.each([
        ['the tool first', '["@fleet/bunned","@spwn/bun"]'],
        ['Bun first', '["@spwn/bun","@fleet/bunned"]'],
    ])(
        'a tool by Bun plans on an Ubuntu with no Bun when the file names @spwn/bun, %s',
        async (_does, wanted) => {
            // Given - an Ubuntu of the world with no Bun, and a tool Bun alone installs
            const dev = world('linux', { '@fleet/bunned': bunned });

            // When - the file is planned
            const steps = await planned(dev, 'plugins', wanted);

            // Then - Bun's script runs first, then the tool, checked once Bun is installed
            expect(linesOf(steps).slice(-2)).toStrictEqual([
                'install tool with bun for @fleet/bunned, checked once Bun is installed',
                'link bun in ~/.local/bin for @spwn/bun, where a shell finds it',
            ]);
        },
    );

    test('a tool by Bun in a pack plans when the file names @spwn/bun under its plugins', async () => {
        // Given - an Ubuntu of the world with no Bun, and a pack that holds a tool Bun alone installs
        const dev = world(
            'linux',
            { '@fleet/bunned': bunned },
            [],
            new Map([
                ['@fleet/tools', "kind: pack\nsummary: 'Tools.'\nplugins: ['@fleet/bunned']\n"],
            ]),
        );

        // When - the key `packs` is planned, the file naming @spwn/bun under `plugins:`
        const steps = await planned(dev, 'packs', '["@fleet/tools"]', { plugins: '["@spwn/bun"]' });

        // Then - the tool is planned, checked once Bun is installed, and nothing refuses it
        expect(linesOf(steps).at(-1)).toBe(
            'install tool with bun for @fleet/bunned, checked once Bun is installed',
        );
    });

    // invariant: an app that says how it is seen plans no step where it is seen, and requires nothing; where it is
    // not, its `install:` installs it: the store's Homebrew by its installer package.
    test.each([
        ['a Mac that has Homebrew plans nothing', 'macos', [0, '', 0]],
        ['a Mac with no Homebrew plans its installer package', 'bare macos', [0, '', 1]],
    ] as const)('the store plugin of Homebrew on %s', async (_does, os, told) => {
        // Given - a Mac of the world
        const mac = world(os, {});

        // When - the store's Homebrew is planned
        const [exit, answered, refused] = await planOf(mac, '@spwn/homebrew');

        // Then - it plans nothing, or the one step of its package
        expect([exit, refused, doesOf(answered).length]).toStrictEqual([...told]);
    });

    // invariant: a record that cannot be read refuses the plan, as it is the manager an item stays with: no resolution
    // chooses a manager without it.
    test('a plan over a damaged record is refused', async () => {
        // Given - an Ubuntu of the world whose records hold one cut short
        const dev = world('linux', { '@fleet/tool': tool });
        dev.shelf.lay('@fleet/tool on dev', '{"kind":"install"');

        // When - the tool is planned
        const [exit, , refused] = await planOf(dev, '@fleet/tool');

        // Then - refused, naming the record
        expect([exit, refused]).toStrictEqual([1, 'plugins.record-unreadable: @fleet/tool on dev']);
    });

    // invariant: an install by apt keeps, beside the names it asked, the version apt answered for each, written in its
    // record and read back as it was (RECONCILED 3.5, the record's two fields).
    test('an install by apt records the version of each name it asked', async () => {
        // Given - an Ubuntu of the world, and the tool
        const dev = world('linux', { '@fleet/tool': tool });

        // When - it is installed on the owner's word, and its record read back
        const [exit] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            '@fleet/tool',
            '--confirm',
            '@fleet/tool',
        );
        const record = await recordOf(dev.shelf, context, '@fleet/tool');

        // Then - the record says apt, the name, and the version apt answered
        expect([exit, record?.way, record?.names, record?.versions]).toStrictEqual([
            0,
            'apt',
            ['tool'],
            [{ name: 'tool', version: '1.0' }],
        ]);
    });

    // invariant: apt takes one package written alone as the list of that one package, as ADR-021 writes it,
    // `install: { apt: ripgrep }` (R4).
    test('a tool whose apt package is written alone plans that package with apt', async () => {
        // Given - an Ubuntu of the world, and a tool that names its one apt package alone
        const dev = world('linux', {
            '@fleet/rg': "kind: plugin\nsummary: 'Ripgrep.'\napp:\n    install: { apt: ripgrep }\n",
        });

        // When - the key `plugins` of a file that names it is planned
        const steps = await planned(dev, 'plugins', '["@fleet/rg"]');

        // Then - apt installs ripgrep
        expect(linesOf(steps).filter((one) => one.includes('@fleet/rg'))).toStrictEqual([
            'install ripgrep (1.0) with apt for @fleet/rg',
        ]);
    });
});
