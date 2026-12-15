import {
    chmodSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Default, Manifest } from '../../../../../plugin/manifest.ts';
import { homeOf } from '../../../internal/application/agentry.ts';
import {
    defaultKeys,
    defaultsOf,
    defaultSteps,
    defaultTakings,
} from '../../../internal/application/defaulting.ts';
import { filePaths, marksOf } from '../../../internal/application/filing.ts';
import { acted } from '../../../internal/application/giving.ts';
import { consented } from '../../../internal/application/judged.ts';
import { markAt } from '../../../internal/application/marking.ts';
import type { Given } from '../../../internal/domain/agented.ts';
import { isSaid } from '../../../internal/domain/agented.ts';
import { unwritesDefault } from '../../../internal/domain/defaulted.ts';
import { marks } from '../../../internal/domain/filed.ts';
import { shell } from '../__setup__/shell.ts';
import { home, owner, plugin, roots } from './__setup__/home.ts';

// value: a `defaults` of the proofs, on the PATH before the system's: each key a pair of files under the home, read
// and written as macOS's own answers, a bool read back as `1` or `0`.
const fake = [
    '#!/bin/sh',
    's="$HOME/.fake-defaults"; c=$1; d=$2; k=$3',
    'case $c in',
    '  read-type) [ -f "$s/$d/$k.t" ] || { echo "does not exist" >&2; exit 1; }',
    '    case $(cat "$s/$d/$k.t") in bool) echo "Type is boolean";; int) echo "Type is integer";; float) echo "Type is float";; string) echo "Type is string";; *) echo "Type is array";; esac ;;',
    '  read) [ -f "$s/$d/$k.v" ] || exit 1; cat "$s/$d/$k.v" ;;',
    `  write) mkdir -p "$s/$d"; t=$(printf '%s' "$4" | cut -c2-) v=$5`,
    '    if [ "$t" = bool ]; then if [ "$v" = true ]; then v=1; else v=0; fi; fi',
    `    printf '%s\\n' "$t" > "$s/$d/$k.t"; printf '%s\\n' "$v" > "$s/$d/$k.v" ;;`,
    '  delete) rm -f "$s/$d/$k.t" "$s/$d/$k.v" ;;',
    '  *) exit 2 ;;',
    'esac',
].join('\n');

function mac(): string {
    const at = home();
    mkdirSync(join(at, '.bin'));
    writeFileSync(join(at, '.bin/defaults'), fake);
    chmodSync(join(at, '.bin/defaults'), 0o755);
    return at;
}

function pathOf(at: string): string {
    return `${at}/.bin:/usr/bin:/bin`;
}

function held(at: string, domain: string, key: string): string {
    const file = join(at, '.fake-defaults', domain, `${key}.v`);
    return existsSync(join(at, '.fake-defaults', domain, `${key}.t`))
        ? `${readFileSync(join(at, '.fake-defaults', domain, `${key}.t`), 'utf8').trim()} ${readFileSync(file, 'utf8').trim()}`
        : 'none';
}

function set(
    at: string,
    [domain, key, type, value]: readonly [string, string, string, string],
): void {
    mkdirSync(join(at, '.fake-defaults', domain), { recursive: true });
    writeFileSync(join(at, '.fake-defaults', domain, `${key}.t`), `${type}\n`);
    writeFileSync(join(at, '.fake-defaults', domain, `${key}.v`), `${value}\n`);
}

function manifestOf(
    defaults: readonly Default[],
): Pick<Manifest, 'contents' | 'defaults' | 'files'> {
    return { defaults };
}

async function planned(
    at: string,
    manifest: Pick<Manifest, 'contents' | 'defaults' | 'files'>,
    as = owner,
    path = pathOf(at),
): Promise<readonly Given[]> {
    const machine = shell(at, path);
    const read = await homeOf(background(), machine, filePaths([{ manifest, name: as.plugin }]));
    const found = marksOf(read);
    const seen = await defaultsOf(background(), machine, defaultKeys([{ manifest }], found));
    return defaultSteps(as, manifest, seen, found);
}

function run(at: string, words: readonly string[]): number {
    return Bun.spawnSync([...words], {
        cwd: at,
        env: { HOME: at, PATH: pathOf(at) },
        stderr: 'pipe',
        stdout: 'pipe',
    }).exitCode;
}

async function applied(
    at: string,
    manifest: Pick<Manifest, 'contents' | 'defaults' | 'files'>,
    as = owner,
): Promise<{ readonly exits: readonly number[]; readonly said: readonly string[] }> {
    const steps = await planned(at, manifest, as);
    return {
        exits: steps.filter((one) => !isSaid(one.step)).map((one) => run(at, one.step.run())),
        said: steps.filter((one) => isSaid(one.step)).map((one) => one.step.does()),
    };
}

async function removed(at: string, name = plugin): Promise<readonly number[]> {
    const read = await homeOf(background(), shell(at, pathOf(at)), [`${marks}/*`]);
    return defaultTakings(name, marksOf(read)).map((step) => run(at, step.run()));
}

// value: one plan of several plugins, as the engine makes it: the home and the defaults read once, then each
// plugin's steps in turn, the keys an earlier one writes handed to the next by that one read (`claimed`).
async function plannedTogether(
    at: string,
    given: readonly (readonly [typeof owner, Pick<Manifest, 'contents' | 'defaults' | 'files'>])[],
): Promise<readonly Given[]> {
    const machine = shell(at, pathOf(at));
    const manifests = given.map(([as, manifest]) => ({ manifest, name: as.plugin }));
    const read = await homeOf(background(), machine, filePaths(manifests));
    const found = marksOf(read);
    const seen = await defaultsOf(background(), machine, defaultKeys(manifests, found));
    return given.flatMap(([as, manifest]) => defaultSteps(as, manifest, seen, found));
}

function markNames(at: string): readonly string[] {
    return existsSync(join(at, marks)) ? readdirSync(join(at, marks)) : [];
}

const other = { plugin: '@fleet/other-prefs', sum: `sha256:${'b'.repeat(64)}` };

function keyOf(value: string): Default {
    return { domain: 'com.example', key: 'k', type: 'string', value };
}

const autohide: Default = {
    domain: 'com.apple.dock',
    key: 'autohide',
    restarts: 'Dock',
    type: 'bool',
    value: 'true',
};
const tilesize: Default = {
    domain: 'com.apple.dock',
    key: 'tilesize',
    restarts: 'Dock',
    type: 'int',
    value: '48',
};
const scaling: Default = {
    domain: 'NSGlobalDomain',
    key: 'com.apple.mouse.scaling',
    type: 'float',
    value: '0.5',
};

describe('defaults', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: a default is written over what the plan read, its mark keeping what the key held before, and a taking
    // back gives that back: the key deleted where it held none, his value written again where it held one.
    test('defaults are written, planned empty once written, and given back what they held before', async () => {
        // Given - a Mac whose Dock has a size of his and no autohide
        const at = mac();
        set(at, ['com.apple.dock', 'tilesize', 'int', '36']);
        const manifest = manifestOf([autohide, tilesize, scaling]);

        // When - the defaults are written, planned again, then taken back
        const first = await planned(at, manifest);
        const exits = first.map((one) => run(at, one.step.run()));
        const written = [
            held(at, 'com.apple.dock', 'autohide'),
            held(at, 'com.apple.dock', 'tilesize'),
            held(at, 'NSGlobalDomain', 'com.apple.mouse.scaling'),
        ];
        const again = await planned(at, manifest);
        const taken = await removed(at);

        // Then - three writes then the one restart of the Dock, last and by day alone; nothing more to do; and his size is back
        expect(first.map((one) => [one.step.does(), one.changed, one.daytime])).toStrictEqual([
            [
                `${plugin}: write the default com.apple.dock autohide as bool "true"`,
                undefined,
                undefined,
            ],
            [
                `${plugin}: write the default com.apple.dock tilesize as int "48"`,
                undefined,
                undefined,
            ],
            [
                `${plugin}: write the default NSGlobalDomain com.apple.mouse.scaling as float "0.5"`,
                undefined,
                undefined,
            ],
            ['restart Dock, so it reads the defaults written', undefined, 'it restarts Dock'],
        ]);
        expect([exits, written, again, taken]).toStrictEqual([
            [0, 0, 0, 0],
            ['bool 1', 'int 48', 'float 0.5'],
            [],
            [0, 0, 0],
        ]);
        expect([
            held(at, 'com.apple.dock', 'autohide'),
            held(at, 'com.apple.dock', 'tilesize'),
            held(at, 'NSGlobalDomain', 'com.apple.mouse.scaling'),
            readdirSync(join(at, marks)),
        ]).toStrictEqual(['none', 'int 36', 'none', []]);
    });

    // invariant: a key he set since Spwn wrote it is his, left by the plan and by the taking back; a key that holds a
    // kind no plugin writes is his; a key he set between the plan and its step stops the step with nothing written.
    test('a value he set since, a kind no plugin writes, and a value changed under the plan are left', async () => {
        // Given - a Mac, autohide written by Spwn, then set by him; and a key of his that holds an array
        const at = mac();
        await applied(at, manifestOf([autohide]));
        set(at, ['com.apple.dock', 'autohide', 'bool', '0']);
        set(at, ['com.apple.dock', 'persistent-others', 'array', '()']);
        const others: Default = {
            domain: 'com.apple.dock',
            key: 'persistent-others',
            type: 'string',
            value: 'x',
        };

        // When - planned again, the plugin taken back, then a plan of a new key whose value changes before its step
        const again = await applied(at, manifestOf([autohide, others]));
        const taken = await removed(at);
        const [late] = await planned(at, manifestOf([tilesize]));
        set(at, ['com.apple.dock', 'tilesize', 'int', '20']);
        const stopped = run(at, late?.step.run() ?? []);

        // Then - his values stay, and the plan says why
        expect(again).toStrictEqual({
            exits: [],
            said: [
                `${plugin}: the default com.apple.dock autohide was set since Spwn wrote it: it is the owner's now, and left`,
                `${plugin}: the default com.apple.dock persistent-others holds a kind no plugin writes, an array, a dictionary, a date or bytes: it is the owner's, and left`,
            ],
        });
        expect([
            taken,
            held(at, 'com.apple.dock', 'autohide'),
            stopped,
            held(at, 'com.apple.dock', 'tilesize'),
        ]).toStrictEqual([[0], 'bool 0', 1, 'int 20']);
    });

    // invariant: a key another plugin's mark names is that plugin's (ADR-037 §3): the later plugin is told and writes
    // nothing, its taking back leaves the key and the mark, even a step handed that mark; and in one plan the first
    // plugin that gives the key holds it.
    test("a key another plugin wrote is that plugin's: the later one is told, its taking back leaves it, and in one plan the first holds it", async () => {
        // Given - a Mac where the plugin wrote com.example k
        const at = mac();
        const first = await applied(at, manifestOf([keyOf('a')]));
        const written = markNames(at);

        // When - another plugin gives the same key, is taken back, and a step takes back the mark in its name
        const later = await applied(at, manifestOf([keyOf('b')]), other);
        const taken = await removed(at, other.plugin);
        const handed = run(
            at,
            unwritesDefault(other.plugin, {
                domain: 'com.example',
                key: 'k',
                mark: markAt('default', '', 'com.example/k'),
            }).run(),
        );

        // Then - the key and its mark stay the plugin's, and the other is told why
        expect([first, later]).toStrictEqual([
            { exits: [0], said: [] },
            {
                exits: [],
                said: [
                    `${other.plugin}: the default com.example k is written by ${plugin}: one key has one value, and it is left`,
                ],
            },
        ]);
        expect([taken, handed, held(at, 'com.example', 'k'), markNames(at)]).toStrictEqual([
            [],
            0,
            'string a',
            written,
        ]);

        // When - on a fresh Mac, two plugins that no mark names give the key in one plan
        const fresh = mac();
        const together = await plannedTogether(fresh, [
            [owner, manifestOf([keyOf('a')])],
            [other, manifestOf([keyOf('b')])],
        ]);
        const exits = together
            .filter((one) => !isSaid(one.step))
            .map((one) => run(fresh, one.step.run()));

        // Then - the first writes it, the second is told, and the apply runs through
        expect([
            exits,
            together.filter((one) => isSaid(one.step)).map((one) => one.step.does()),
            held(fresh, 'com.example', 'k'),
        ]).toStrictEqual([
            [0],
            [
                `${other.plugin}: the default com.example k is written by ${plugin}: one key has one value, and it is left`,
            ],
            'string a',
        ]);
    });

    // invariant: a machine with no `defaults` is no Mac: the plan says so and writes nothing.
    test('a machine with no defaults is said to be no Mac', async () => {
        // Given - a home with no `defaults` on its PATH
        const at = home();

        // When - the plugin is planned
        const steps = await planned(at, manifestOf([autohide]), owner, '/usr/bin:/bin');

        // Then - one sentence, and nothing to run
        expect(steps.map((one) => [isSaid(one.step), one.step.does()])).toStrictEqual([
            [
                true,
                `${plugin}: the machine has no \`defaults\`, being no Mac: its defaults are not written`,
            ],
        ]);
    });

    // invariant: a restart runs only on the word given to the day's apply: the night refuses the plan that holds one.
    test('the night refuses a plan that restarts a process', async () => {
        // Given - the steps of a default that restarts the Dock, as acts of a plan
        const at = mac();
        const { acts } = acted(plugin, await planned(at, manifestOf([autohide])));

        // When - the night's apply, which withholds the word, is asked to consent
        let refused = '';
        try {
            consented(background(), acts);
        } catch (error) {
            refused = error instanceof Error ? error.message : String(error);
        }

        // Then - refused before anything runs, naming the restart, with the repair of a changed plugin: apply it by day
        expect(refused).toBe(
            `plugins.source-changed: ${plugin}: it restarts Dock, a step that runs only on the word given to the day's apply of the plan that shows it, which the night never gives`,
        );
    });
});
