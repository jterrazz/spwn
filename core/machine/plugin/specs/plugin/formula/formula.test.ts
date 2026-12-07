import { settled } from '@spwn/test/double';

import { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { named } from '../../../internal/domain/places.ts';
import { cask, confine, escalates, recordOf, Shelf, zed } from '../__setup__/bench.ts';

const context = background();
const encoder = new TextEncoder();

const brewing = 'env HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_AUTOREMOVE=1 brew ';
const done: Ran = { exit: 0, output: '' };

// value: a step of Homebrew as the double reads it: the variables it runs with, its verb, a cask or a formula, a name.
const stepped =
    /^(?:env (?<env>(?:HOMEBREW_\w+=1 )+))?brew (?<verb>install|upgrade|uninstall) --(?<kind>cask|formula) (?<name>\S+)$/u;

// value: what `brew list` prints of what it holds, one name a line.
function listed(held: ReadonlySet<string>): Ran {
    return {
        exit: 0,
        output: [...held]
            .toSorted()
            .map((one) => `${one}\n`)
            .join(''),
    };
}

// value: a Mac of the proofs whose Homebrew holds formulae as kegs and casks, as Homebrew 7.0.19 does (read on the
// macOS VM, 2026-12-06 and 2026-12-07): `brew list --formula` and `brew list --cask` list them, one a line; an install
// of a formula it holds pours nothing, and of one it lacks pours it and each dependency it lacks, those marked as
// poured for another; `brew uses --installed` lists the kegs that need one; an uninstall of a formula another keg needs
// is refused (`uninstall.rb`, `DependentsMessage`); and every install, upgrade or uninstall ends by removing each keg
// poured for another that no keg needs any more, unless `HOMEBREW_NO_AUTOREMOVE` is set: the uninstall's own autoremove
// (`cmd/uninstall.rb:168`), or the periodic `brew cleanup` an install or an upgrade runs once it is due
// (`install.rb:351`, `cleanup.rb:466`), due on this Mac. Every other command answers as it was told.
class Brewed extends Machine {
    readonly kegs = new Set<string>();
    readonly casks = new Set<string>();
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

    // value: a keg Homebrew poured for a formula since removed, which no keg needs any more.
    orphan(keg: string): this {
        this.kegs.add(keg);
        this.#poured.add(keg);
        return this;
    }

    #brewed(line: string): Ran | undefined {
        if (line === 'brew list --formula') {
            return listed(this.kegs);
        }
        if (line === 'brew list --cask') {
            return listed(this.casks);
        }
        const used = /^brew uses --installed (?<keg>\S+)$/u.exec(line)?.groups?.keg;
        if (used !== undefined) {
            return listed(new Set(this.#users(used)));
        }
        const step = stepped.exec(line)?.groups;
        if (step === undefined) {
            return undefined;
        }
        const { env = '', kind = '', name = '', verb = '' } = step;
        const users = this.#users(name);
        if (kind === 'formula' && verb === 'uninstall' && users.length > 0) {
            return {
                exit: 1,
                output: `Error: Refusing to uninstall /opt/homebrew/Cellar/${name}/1.8.2\nbecause it is required by ${users.join(' and ')}, which is currently installed.\n`,
            };
        }
        this.#stepped(kind, verb, name);
        if (!env.includes('HOMEBREW_NO_AUTOREMOVE=1')) {
            this.#autoremove();
        }
        return done;
    }

    #stepped(kind: string, verb: string, name: string): void {
        const held = kind === 'cask' ? this.casks : this.kegs;
        if (verb === 'uninstall') {
            held.delete(name);
            return;
        }
        if (kind === 'cask') {
            this.casks.add(name);
            return;
        }
        this.#pour(name);
    }

    #users(keg: string): readonly string[] {
        return [...this.kegs].filter((one) => (this.#needs.get(one) ?? []).includes(keg)).toSorted();
    }

    #autoremove(): void {
        for (const keg of this.#poured) {
            if (this.#users(keg).length === 0) {
                this.kegs.delete(keg);
            }
        }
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
const poured = `${brewing}install --formula jq`;
const removed = `${brewing}uninstall --formula jq`;

const manifests = new Map([
    ['jq', jq],
    ['zed', zed],
]);

// value: a Mac of the proofs with Homebrew, whose plugin `jq` installs the formula jq, which pours oniguruma with it,
// and whose plugin `zed` installs the cask zed; scripts run there confined.
function aMac(): readonly [Brewed, Shelf] {
    const shelf = new Shelf();
    const part = compose({
        confine,
        escalates,
        plugin: async (_context, name) => {
            const raw = manifests.get(name);
            return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
        },
        plugins: async () => await Promise.resolve([...manifests.keys()]),
        shelf,
    });
    const mac = new Brewed('mac', part)
        .pours('jq', 'oniguruma')
        .answer('Darwin\n', 0, 'uname', '-s')
        .answer(cask('zed'), 0, 'brew', 'info', '--cask', '--json=v2', 'zed')
        .answer(formula('jq'), 0, ...asked);
    return [mac, shelf];
}

function on(verb: string, plugin = 'jq'): readonly string[] {
    return ['plugins', verb, '--on', 'mac', plugin, '--confirm', plugin];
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

        // When - jq is updated
        const [exit, , told] = await mac.command(...on('update'));

        // Then - the upgrade asked the formula, with Homebrew's auto-update and its autoremove off
        expect([exit, told, mac.ran.filter((line) => line.includes('upgrade'))]).toStrictEqual([
            0,
            '',
            [`${brewing}upgrade --formula jq`],
        ]);
    });

    // invariant: no step of Homebrew removes a keg its record does not hold: every install, upgrade and uninstall runs
    // with Homebrew's autoremove off, so neither the uninstall's own nor the periodic `brew cleanup` an install or an
    // upgrade runs once it is due takes a keg the owner keeps that no formula needs any more.
    test('an install and an update of a formula leave a keg no formula needs, which the cleanup Homebrew runs after them would autoremove', async () => {
        // Given - a Mac that holds libyaml, poured once for a formula since removed, whose periodic cleanup is due
        const [mac] = aMac();
        mac.orphan('libyaml');

        // When - jq is installed, then updated
        const [installed] = await mac.command(...on('install'));
        const [updated] = await mac.command(...on('update'));

        // Then - libyaml is still there
        expect([installed, updated, [...mac.kegs].toSorted()]).toStrictEqual([
            0,
            0,
            ['jq', 'libyaml', 'oniguruma'],
        ]);
    });

    test("a cask's install and removal leave a keg no formula needs: Homebrew's autoremove is off for a cask's steps too", async () => {
        // Given - a Mac that holds libyaml, poured once for a formula since removed
        const [mac] = aMac();
        mac.orphan('libyaml');

        // When - zed is installed, then removed
        const [installed] = await mac.command(...on('install', 'zed'));
        const [taken] = await mac.command(...on('remove', 'zed'));

        // Then - the cask came and went with the autoremove off, and libyaml stayed
        expect([
            installed,
            taken,
            mac.ran.filter((line) => line.includes(' --cask zed') && !line.includes(' info ')),
            [...mac.casks],
            [...mac.kegs],
        ]).toStrictEqual([
            0,
            0,
            [`${brewing}install --cask zed`, `${brewing}uninstall --cask zed`],
            [],
            ['libyaml'],
        ]);
    });

    // invariant: a formula's removal asks Homebrew first which formulae and casks the machine holds need it (`brew uses
    // --installed`); one that another needs is refused before any step, by the names of those that need it, and its
    // record is kept, since Homebrew would refuse the uninstall itself.
    test('a formula another formula has come to need is not removed: the refusal names the formula that needs it, and nothing runs', async () => {
        // Given - jq installed by its plugin, then yq, the owner's, which needs jq
        const [mac, shelf] = aMac();
        await mac.command(...on('install'));
        mac.pours('yq', 'jq').kegs.add('yq');

        // When - jq is removed on the owner's word
        const told = await mac.command(...on('remove'));
        const record = await recordOf(shelf, context, 'jq', 'mac');

        // Then - refused by the name of yq; nothing was uninstalled, and the record still holds jq
        expect([
            told,
            mac.ran.some((line) => line.includes('uninstall')),
            [...mac.kegs].toSorted(),
            record?.names,
        ]).toStrictEqual([
            [2, '', 'plugins.still-required: jq: jq is required by yq, which the machine holds'],
            false,
            ['jq', 'oniguruma', 'yq'],
            ['jq'],
        ]);
    });
});
