import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { source } from '../../../internal/application/source.ts';
import { recordOf } from '../__setup__/bench.ts';
import { holding, plannedByKey } from '../__setup__/keyed.ts';
import { planOf } from '../__setup__/store.ts';
import type { inWorld } from '../__setup__/store.ts';

const context = background();
const encoder = new TextEncoder();

// value: a tool apt, Homebrew, Bun and uv can each install, and a script for Linux of its own.
const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n        brew: tool\n        bun: tool\n        uv: tool\n        script:\n            - family: linux\n              run: make install\n              installed-if: { path: /usr/local/bin/tool }\n";

// value: the same tool as its file said before one byte of it changed.
const toolBefore = tool.replace("'A tool.'", "'A tool, before.'");

// value: a tool Bun installs, or a script of its own where Bun is not.
const bunOrScript =
    "kind: plugin\nsummary: 'By Bun or a script.'\napp:\n    install:\n        bun: tool\n        script:\n            - run: make install\n              installed-if: { path: ~/.tool }\n";

// value: a tool apt or uv installs, its uv name written with `_`, which uv keeps and lists as `my-tool`.
const underscored =
    "kind: plugin\nsummary: 'Underscored.'\napp:\n    install:\n        apt: [my-tool]\n        uv: my_tool\n";

// value: a tool a script alone installs, seen by the path it creates, written from the home or whole.
function madeOf(creates: string): string {
    return `kind: plugin\nsummary: 'Made.'\napp:\n    install:\n        script:\n            - run: make made\n              installed-if: { path: '${creates}' }\n`;
}

// value: an app seen by its folder, which apt and Homebrew can each install.
const seen =
    "kind: plugin\nsummary: 'Seen.'\napp:\n    installed-if: { path: /opt/seen }\n    install:\n        apt: [seen]\n        brew: seen\n";

// value: an app seen by its command in a folder of the home, which apt and Homebrew can each install.
const seenHome =
    "kind: plugin\nsummary: 'Seen.'\napp:\n    installed-if: { path: ~/.local/opt/seen/bin/seen }\n    install:\n        apt: [seen]\n        brew: seen\n";

// value: an app seen by its command on the user's PATH, which apt and Homebrew can each install.
const seenOnPath =
    "kind: plugin\nsummary: 'Seen.'\napp:\n    installed-if: { command: seen }\n    install:\n        apt: [seen]\n        brew: seen\n";

// value: a record of @fleet/tool on dev, laid on the machine's shelf: its way, its names, what it added, the file it
// was read from, and whether it is still begun.
function recorded(
    machine: ReturnType<typeof inWorld>,
    given: {
        readonly way: string;
        readonly names: readonly string[];
        readonly added: readonly string[];
        readonly file: string;
        readonly begun: boolean;
    },
): void {
    const sum = source(encoder.encode(given.file), []);
    machine.shelf.lay(
        '@fleet/tool on dev',
        JSON.stringify({
            added: given.added,
            ...(given.begun ? { begun: true } : {}),
            kind: 'install',
            machine: 'dev',
            names: given.names,
            plugin: '@fleet/tool',
            source: sum,
            way: given.way,
        }),
    );
}

// value: of what a plan said, the steps that name a manager, each without the sum a changed plugin's step carries, or
// its refusal.
function managed(said: readonly string[] | string): readonly string[] | string {
    return typeof said === 'string'
        ? said
        : said
              .filter((one) => /with (?:apt|bun|uv)|install script/u.test(one))
              .map((one) => one.replace(/, its sum now .*$/u, ''));
}

describe('held', () => {
    afterEach(settled);

    // invariant: an install cut short is finished by the manager that began it: a manager that appeared since, and
    // would win now, never installs a second copy (ADR-022, a begun record holds its manager as a settled one does).
    test('an install by a script cut short is finished by the script once Bun appeared', async () => {
        // Given - an Ubuntu that holds Bun now, and a record begun by the script while Bun was absent
        const dev = holding('linux', { '@fleet/tool': bunOrScript }, ['bun']);
        recorded(dev, {
            added: [],
            begun: true,
            file: bunOrScript,
            names: ['make install'],
            way: 'script',
        });

        // When - the tool is planned again
        const [exit, answered] = await planOf(dev, '@fleet/tool');

        // Then - the script runs again, and Bun installs nothing
        expect([
            exit,
            answered.includes('run the install script of @fleet/tool'),
            answered.includes('with bun'),
        ]).toStrictEqual([0, true, false]);
    });

    // invariant: a policy edited between an install cut short and the next plan never moves the item: a `managers.prefer` of
    // another manager finishes it by the one that began it, and a `managers.deny` of that one refuses the plan rather than run
    // it or a second one (ADR-022: it moves only once removed).
    test.each([
        [
            'managers.prefer: [uv] finishes it by apt',
            { managers: '{"prefer":["uv"]}' },
            ['install tool (1.0) with apt for @fleet/tool'],
        ],
        [
            'managers.deny: [apt] refuses the plan',
            { managers: '{"deny":["apt"]}' },
            'plugins.held-forbidden: @fleet/tool: held by apt; the file denies apt, and the policy now picks uv: remove it, then apply',
        ],
    ])('an install by apt cut short, then a file that says %s', async (_does, documents, told) => {
        // Given - an Ubuntu that holds uv, and a record of the tool begun by apt
        const dev = holding('linux', { '@fleet/tool': tool }, ['uv']);
        recorded(dev, { added: ['tool'], begun: true, file: tool, names: ['tool'], way: 'apt' });

        // When - the key `plugins` is planned under the edited policy
        const said = await plannedByKey(dev, documents);

        // Then - apt finishes it, or the plan is refused, and uv installs nothing
        expect(managed(said)).toStrictEqual(told);
    });

    // invariant: a recorded item whose file changed is planned again by the manager it is held by while the policy
    // only ranks another first; a `managers.deny` of that manager or a `via:` to another refuses the plan by name, so a
    // forbidden manager never acts and a pin is never silently ignored (ADR-022).
    test.each([
        [
            'managers.prefer: [uv] plans it again by apt',
            { managers: '{"prefer":["uv"]}' },
            ['install tool (1.0) with apt for @fleet/tool; changed since its install'],
        ],
        [
            'managers.deny: [apt] refuses the plan',
            { managers: '{"deny":["apt"]}' },
            'plugins.held-forbidden: @fleet/tool: held by apt; the file denies apt, and the policy now picks uv: remove it, then apply',
        ],
        [
            'via: uv refuses the plan',
            { plugins: '[{"name":"@fleet/tool","via":"uv"}]' },
            'plugins.held-forbidden: @fleet/tool: held by apt; the file pins uv, and the policy now picks uv: remove it, then apply',
        ],
    ])(
        'a tool installed by apt whose file changed, under a file that says %s',
        async (_does, documents, told) => {
            // Given - an Ubuntu that holds uv and the tool, recorded by apt from the file as it was before
            const dev = holding('linux', { '@fleet/tool': tool }, ['uv', 'apt:tool']);
            recorded(dev, {
                added: ['tool'],
                begun: false,
                file: toolBefore,
                names: ['tool'],
                way: 'apt',
            });

            // When - the key `plugins` is planned under the policy
            const said = await plannedByKey(dev, documents);

            // Then - apt plans it again, or the plan is refused, and uv installs nothing
            expect(managed(said)).toStrictEqual(told);
        },
    );

    // invariant: a forbidden manager that would run no step refuses nothing: a tool Bun's globals hold plans nothing
    // under a file that denies Bun.
    test('a tool Bun holds plans nothing under a file that denies Bun', async () => {
        // Given - a Mac with Homebrew and Bun, Bun holding the tool, no record of it
        const mac = holding('macos', { '@fleet/tool': tool }, ['bun', 'bun:tool@1.0.0']);

        // When - a file that denies Bun is planned
        const said = await plannedByKey(mac, { managers: '{"deny":["bun"]}' });

        // Then - nothing is planned, and nothing refused
        expect(said).toStrictEqual([]);
    });

    // invariant: a tool uv holds is read as uv compares names (`listsName`): written `my_tool` and listed `my-tool`, it
    // plans nothing, and stays with uv under a file that prefers apt, pins it to apt or denies uv: apt never installs
    // a second copy, and a forbidden uv that runs no step refuses nothing.
    test.each([
        ['with no file', {}],
        ['under prefer: [apt]', { managers: '{"prefer":["apt"]}' }],
        ['under a pin to apt', { plugins: '[{"name":"@fleet/tool","via":"apt"}]' }],
        ['under deny: [uv]', { managers: '{"deny":["uv"]}' }],
    ])(
        'a tool written my_tool that uv lists as my-tool plans nothing, %s',
        async (_does, documents) => {
            // Given - an Ubuntu with uv, uv holding the tool under its kept name, no record of it
            const dev = holding('linux', { '@fleet/tool': underscored }, ['uv', 'uv:my-tool']);

            // When - a file that names the tool is planned
            const said = await plannedByKey(dev, documents);

            // Then - nothing is planned, by uv or by apt
            expect(said).toStrictEqual([]);
        },
    );

    // invariant: a script no record holds whose path it `creates` is already on the machine plans no step and begins
    // no record, read as the user and only read; with the path absent it runs (ADR-021, the script's `installed-if: { path }`).
    test.each([
        ['linux', '~/.made'],
        ['linux', '/opt/made/bin/made'],
        ['macos', '~/.made'],
        ['macos', '/opt/made/bin/made'],
    ] as const)('on %s, a script that creates %s', async (os, creates) => {
        // Given - a machine that holds the path, and one that does not
        const there = holding(os, { '@fleet/tool': madeOf(creates) }, [`path:${creates}`]);
        const absent = holding(os, { '@fleet/tool': madeOf(creates) });

        // When - the tool is installed on the owner's word where the path is, and planned where it is not
        const [exit, answered] = await planOf(there, '@fleet/tool');
        const [installed] = await there.command(
            'plugins',
            'install',
            '--on',
            'dev',
            '@fleet/tool',
            '--confirm',
            '@fleet/tool',
        );
        const [, wanted] = await planOf(absent, '@fleet/tool');

        // Then - where the path is, no step, no run and no record; where it is not, the script is planned
        expect([
            exit,
            answered.includes('install script'),
            installed,
            there.ran.some((one) => one.includes('make made')),
            await recordOf(there.shelf, context, '@fleet/tool'),
            wanted.includes('run the install script of @fleet/tool'),
        ]).toStrictEqual([0, false, 0, false, undefined, true]);
    });

    // invariant: a script install that did not finish keeps its record begun, so the next plan runs it again and never
    // reads its `installed-if: { path }` in its place: a path a failed script left midway never stands for its having run; a second
    // failure stays planned, and a success settles it, after which nothing is planned (R5, round L1d).
    test.each(['linux', 'macos'] as const)(
        'on %s, a script that creates its path and then fails is planned again until it ends well',
        async (os) => {
            // Given - a machine whose script fails
            const dev = holding(os, { '@fleet/tool': madeOf('~/.made') });
            dev.fails.add('/bin/sh -c make made');
            const round = async (): Promise<readonly unknown[]> => {
                const [exit] = await dev.command(
                    'plugins',
                    'install',
                    '--on',
                    'dev',
                    '@fleet/tool',
                    '--confirm',
                    '@fleet/tool',
                );
                dev.held.add('path:~/.made');
                const [, answered] = await planOf(dev, '@fleet/tool');
                const record = await recordOf(dev.shelf, context, '@fleet/tool');
                return [exit, answered.includes('run the install script of'), record?.begun];
            };

            // When - it fails once, leaving the path it creates, fails again, then ends well
            const first = await round();
            const second = await round();
            dev.fails.clear();
            const third = await round();

            // Then - begun and planned again after each failure; settled and planning nothing after the success
            expect([first, second, third]).toStrictEqual([
                [1, true, true],
                [1, true, true],
                [0, false, undefined],
            ]);
            expect(dev.ran.filter((one) => one.endsWith('make made'))).toHaveLength(3);
        },
    );

    // invariant: an app that says how it is seen (`installed-if:`) beside the managers that install it, and that nothing of
    // Spwn holds, plans no step where it is seen, so an app installed by hand is never installed again; where it is not
    // seen, its `install:` installs it (ADR-021, decided question 8).
    test.each([
        ['linux', 'install seen (1.0) with apt for @fleet/seen'],
        ['macos', 'install the formula seen (1.0) for @fleet/seen'],
    ] as const)('on %s, an app seen by its folder', async (os, step) => {
        // Given - a machine where its folder is, and one where it is not
        const there = holding(os, { '@fleet/seen': seen }, ['path:/opt/seen']);
        const absent = holding(os, { '@fleet/seen': seen });

        // When - it is planned on both
        const [exit, answered] = await planOf(there, '@fleet/seen');
        const [, wanted] = await planOf(absent, '@fleet/seen');

        // Then - nothing where it is seen; its manager's step where it is not
        expect([exit, answered.includes('@fleet/seen'), wanted.includes(step)]).toStrictEqual([
            0,
            false,
            true,
        ]);
    });

    // invariant: an `installed-if: { path }` written from the home is read under the user's `$HOME`, by the shell named
    // from the root, as a script's is (`pathProbe`): the app is seen there, never under the probe's folder.
    test.each([
        ['linux', 'install seen (1.0) with apt for @fleet/seen'],
        ['macos', 'install the formula seen (1.0) for @fleet/seen'],
    ] as const)('on %s, an app seen at a path of the home', async (os, step) => {
        // Given - a machine whose home holds its command, and one whose home does not
        const there = holding(os, { '@fleet/seen': seenHome }, ['path:~/.local/opt/seen/bin/seen']);
        const absent = holding(os, { '@fleet/seen': seenHome });

        // When - it is planned on both
        const [exit, answered] = await planOf(there, '@fleet/seen');
        const [, wanted] = await planOf(absent, '@fleet/seen');

        // Then - nothing where it is seen, asked under $HOME; its manager's step where it is not
        expect([
            exit,
            answered.includes('@fleet/seen'),
            there.ran.includes('/bin/sh -c test -e "$HOME/$1" sh .local/opt/seen/bin/seen'),
            wanted.includes(step),
        ]).toStrictEqual([0, false, true, true]);
    });

    // invariant: an app seen by its command alone is looked for on the user's PATH by the shell named from the root,
    // never a `sh` the PATH finds first, since the probe runs before the owner's consent (plan amendment 204).
    test('an app seen by its command on the PATH is asked of /bin/sh, and plans nothing where it is', async () => {
        // Given - a Linux machine whose PATH finds its command, and one whose PATH does not
        const there = holding('linux', { '@fleet/seen': seenOnPath }, ['command:seen']);
        const absent = holding('linux', { '@fleet/seen': seenOnPath });

        // When - it is planned on both
        const [exit, answered] = await planOf(there, '@fleet/seen');
        const [, wanted] = await planOf(absent, '@fleet/seen');

        // Then - nothing where it is seen, asked of /bin/sh; apt's step where it is not
        expect([
            exit,
            answered.includes('@fleet/seen'),
            there.ran.includes('/bin/sh -c command -v "$1" sh seen'),
            wanted.includes('install seen (1.0) with apt for @fleet/seen'),
        ]).toStrictEqual([0, false, true, true]);
    });
});
