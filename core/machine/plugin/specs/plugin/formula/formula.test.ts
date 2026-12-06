import { settled } from '@spwn/test/double';

import { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { named } from '../../../internal/domain/places.ts';
import { confine, escalates, recordOf, Shelf } from '../__setup__/bench.ts';

const context = background();
const encoder = new TextEncoder();

const install = 'env HOMEBREW_NO_AUTO_UPDATE=1 brew install --formula ';
const uninstall = 'brew uninstall --formula ';
const kept = 'env HOMEBREW_NO_AUTOREMOVE=1 ';
const done: Ran = { exit: 0, output: '' };

// value: a Mac of the proofs whose Homebrew holds formulae as kegs, as Homebrew 7.0.19 does (read on the macOS VM,
// 2026-12-06): `brew list --formula` lists every keg, one a line; an install of a formula it holds pours nothing, and
// of one it lacks pours it and each dependency it lacks, those marked as poured for another; an uninstall removes the
// formula, then every keg poured for another, unless `HOMEBREW_NO_AUTOREMOVE` is set (`cmd/uninstall.rb:168`). Every
// other command answers as it was told.
class Brewed extends Machine {
    readonly kegs = new Set<string>();
    readonly #poured = new Set<string>();
    readonly #needs = new Map<string, readonly string[]>();

    constructor(name: string, of: Extension) {
        super(name, of);
        const told = this.run;
        Object.defineProperty(this, 'run', {
            value: async (...given: Parameters<Machine['run']>): Promise<Ran> => {
                const [, ...command] = given;
                const line = command.join(' ');
                const answered = this.#brewed(line);
                if (answered === undefined) {
                    return await told(...given);
                }
                this.ran.push(line);
                return await Promise.resolve(answered);
            },
        });
    }

    // value: a formula Homebrew pours with the dependencies it names.
    pours(keg: string, ...dependencies: readonly string[]): this {
        this.#needs.set(keg, dependencies);
        return this;
    }

    #brewed(line: string): Ran | undefined {
        if (line === 'brew list --formula') {
            return {
                exit: 0,
                output: [...this.kegs]
                    .toSorted()
                    .map((keg) => `${keg}\n`)
                    .join(''),
            };
        }
        if (line.startsWith(install)) {
            this.#pour(line.slice(install.length));
            return done;
        }
        const at = line.indexOf(uninstall);
        if (at === -1) {
            return undefined;
        }
        this.kegs.delete(line.slice(at + uninstall.length));
        if (!line.startsWith(kept)) {
            for (const keg of this.#poured) {
                this.kegs.delete(keg);
            }
        }
        return done;
    }

    #pour(keg: string): void {
        if (this.kegs.has(keg)) {
            return;
        }
        for (const dependency of this.#needs.get(keg) ?? []) {
            if (!this.kegs.has(dependency)) {
                this.kegs.add(dependency);
                this.#poured.add(dependency);
            }
        }
        this.kegs.add(keg);
    }
}

const jq =
    "kind: plugin\nsummary: 'A JSON tool.'\napp:\n    methods:\n        - os: macos\n          formula: jq\n";

// value: one formula as `brew info --formula --json=v2` prints it (Homebrew 7.0.19, 2026-12-06).
function entry(name: string, full = name, stable = '1.8.2'): string {
    return `{"name":"${name}","full_name":"${full}","tap":"homebrew/core","versions":{"stable":"${stable}","head":"HEAD","bottle":true},"revision":0,"dependencies":["oniguruma"]}`;
}

function formula(name: string, full = name, stable = '1.8.2'): string {
    return `{"formulae":[${entry(name, full, stable)}],"casks":[]}\n`;
}

const asked = ['brew', 'info', '--formula', '--json=v2', 'jq'] as const;
const poured = 'env HOMEBREW_NO_AUTO_UPDATE=1 brew install --formula jq';
const removed = 'env HOMEBREW_NO_AUTOREMOVE=1 brew uninstall --formula jq';

// value: a Mac of the proofs with Homebrew, whose one plugin `jq` installs the formula jq, which pours oniguruma with
// it; scripts run there confined.
function aMac(): readonly [Brewed, Shelf] {
    const shelf = new Shelf();
    const part = compose({
        confine,
        escalates,
        plugin: async (_context, name) =>
            await Promise.resolve(
                name === 'jq'
                    ? ([encoder.encode(jq), true] as const)
                    : ([new Uint8Array(), false] as const),
            ),
        plugins: async () => await Promise.resolve(['jq']),
        shelf,
    });
    const mac = new Brewed('mac', part)
        .pours('jq', 'oniguruma')
        .answer('Darwin\n', 0, 'uname', '-s')
        .answer('', 0, 'brew', 'list', '--cask')
        .answer(formula('jq'), 0, ...asked);
    return [mac, shelf];
}

function on(verb: string): readonly string[] {
    return ['plugins', verb, '--on', 'mac', 'jq', '--confirm', 'jq'];
}

describe('formula', () => {
    afterEach(settled);

    test.each(['jq', 'rtk', 'c-ares', 'gtk+3', 'libsigc++', 'openssl@3', 'python@3.12', 'x264'])(
        'the name of one formula of the core, %s, is one Homebrew may be asked for',
        (name) => {
            // Given - the name of a formula Homebrew's core holds

            // When - it is read as a formula's name
            const read = named('formula', name);

            // Then - it is one
            expect(read).toBe(true);
        },
    );

    test('the plan of a formula asks Homebrew for that very formula, and names it at the stable version it answered', async () => {
        // Given - a Mac whose Homebrew holds jq at 1.8.2

        // When - the install of jq is planned
        const [mac] = aMac();
        const [exit, answered] = await mac.command('plugins', 'plan', '--on', 'mac', 'jq');

        // Then - Homebrew was asked for the formula by its name, and the step names it at its version
        expect([
            exit,
            mac.ran.includes(asked.join(' ')),
            answered.includes('"does":"install the formula jq (1.8.2) for jq"'),
            mac.ran.includes(poured),
        ]).toStrictEqual([0, true, true, false]);
    });

    test.each([
        ['another name, as it answers an alias', formula('python@3.15', 'python@3.15'), 0],
        ['a formula of another tap', formula('jq', 'someone/tap/jq'), 0],
        ['two formulae', `{"formulae":[${entry('jq')},${entry('jq')}],"casks":[]}`, 0],
        [
            'a cask alone',
            '{"formulae":[],"casks":[{"token":"jq","full_token":"jq","version":"2.0"}]}',
            0,
        ],
        ['no formula', 'Error: No available formula with the name "jq".\n', 1],
        ['no JSON', 'jq: 1.8.2\n', 0],
        ['a version that is no version', formula('jq', 'jq', '1.8 $(id)'), 0],
    ])(
        'a formula Homebrew answers with %s is refused before it is recorded or installed',
        async (_what, answer, exit) => {
            // Given - a Mac whose Homebrew does not hold jq as exactly one formula of that name
            const [mac, shelf] = aMac();
            mac.answer(answer, exit, ...asked);

            // When - jq is installed on the owner's word
            const told = await mac.command(...on('install'));
            const rows = await shelf.rows(context);

            // Then - refused by name; nothing was recorded or poured
            expect([told, [...rows.keys()], mac.ran.includes(poured)]).toStrictEqual([
                [
                    2,
                    '',
                    'plugins.no-such-package: jq: Homebrew holds no formula named exactly "jq"',
                ],
                [],
                false,
            ]);
        },
    );

    // invariant: an install records the names its method asked Homebrew for that the machine did not hold, never what
    // Homebrew poured with them; a removal takes only what was recorded, with Homebrew's own removal of the dependencies
    // nothing needs turned off, so a dependency the formula pulled in stays, as apt's do.
    test('a formula with one dependency: the record lists the formula alone as added, and its removal takes the formula alone', async () => {
        // Given - a Mac that holds no keg, where jq pours oniguruma with it
        const [mac, shelf] = aMac();

        // When - jq is installed, then removed, each on the owner's word
        const installed = await mac.command(...on('install'));
        const record = await recordOf(shelf, context, 'jq', 'mac');
        const between = [...mac.kegs];
        const taken = await mac.command(...on('remove'));

        // Then - the record names jq alone, as asked and added, though oniguruma was poured too
        expect([installed[0], record?.way, record?.names, record?.added, between]).toStrictEqual([
            0,
            'formula',
            ['jq'],
            ['jq'],
            ['oniguruma', 'jq'],
        ]);

        // Then - the removal uninstalled jq alone, with the autoremove off; oniguruma stays, and the record is gone
        expect([
            taken[0],
            mac.ran.filter((line) => line.includes('uninstall')),
            [...mac.kegs],
            await recordOf(shelf, context, 'jq', 'mac'),
        ]).toStrictEqual([0, [removed], ['oniguruma'], undefined]);
    });

    test('a formula the machine held before its install is added by nothing, and its removal takes nothing', async () => {
        // Given - a Mac that holds jq already, the owner's
        const [mac, shelf] = aMac();
        mac.kegs.add('jq');

        // When - jq is installed, then removed
        await mac.command(...on('install'));
        const record = await recordOf(shelf, context, 'jq', 'mac');
        const taken = await mac.command(...on('remove'));

        // Then - the record added nothing, and the removal ran no uninstall: jq is still there
        expect([
            record?.added,
            taken[0],
            mac.ran.some((line) => line.includes('uninstall')),
            [...mac.kegs],
        ]).toStrictEqual([[], 0, false, ['jq']]);
    });

    // invariant: a step of a manager runs the program its words name and is not confined: Homebrew starts a sandbox
    // of its own, which macOS refuses inside another.
    test('a formula step runs bare on a Mac where scripts run confined', async () => {
        // Given - a Mac that confines every script that is no admin step
        const [mac] = aMac();

        // When - jq is installed on the owner's word
        const [exit] = await mac.command(...on('install'));

        // Then - Homebrew poured jq bare, and nothing ran under the sandbox
        expect([
            exit,
            mac.ran.includes(poured),
            mac.ran.some((line) => line.startsWith('/usr/bin/sandbox-exec')),
        ]).toStrictEqual([0, true, false]);
    });

    test('a formula step asks Homebrew again just before it runs: a version changed since the plan refuses it, and Homebrew pours nothing', async () => {
        // Given - a Mac whose Homebrew holds jq at 1.8.2, then at 1.8.3 once the plan's record is written
        const [mac, shelf] = aMac();
        shelf.putting = () => {
            mac.answer(formula('jq', 'jq', '1.8.3'), 0, ...asked);
        };

        // When - jq is installed on the owner's word
        const told = await mac.command(...on('install'));

        // Then - refused by name, and Homebrew poured nothing
        expect([told, mac.ran.includes(poured)]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: jq: Homebrew holds "jq" at 1.8.3, not at the 1.8.2 the plan showed',
            ],
            false,
        ]);
    });

    test('the update of a formula upgrades it by Homebrew with its auto-update off', async () => {
        // Given - jq installed on a Mac
        const [mac] = aMac();
        await mac.command(...on('install'));
        mac.answer('', 0, 'env', 'HOMEBREW_NO_AUTO_UPDATE=1', 'brew', 'upgrade', '--formula', 'jq');

        // When - jq is updated
        const [exit, , told] = await mac.command(...on('update'));

        // Then - the upgrade asked the formula, with Homebrew's auto-update off
        expect([exit, told, mac.ran.filter((line) => line.includes('upgrade'))]).toStrictEqual([
            0,
            '',
            ['env HOMEBREW_NO_AUTO_UPDATE=1 brew upgrade --formula jq'],
        ]);
    });
});
