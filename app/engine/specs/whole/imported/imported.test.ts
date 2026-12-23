import { createSystem, realKernel } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { settled } from '@spwn/test/double';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { anew, composing } from '../../../shipped.ts';
import { recorded, seeded } from '../__setup__/footprint.ts';
import { homed, unmade } from '../__setup__/homes.ts';
import { inventory, moved, ownPath } from '../__setup__/kept.ts';

afterEach(settled);

afterAll(async () => {
    await unmade();
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the words Homebrew is asked what it holds by, before the kind it is asked of.
const bundle = ['/usr/bin/env', 'HOMEBREW_NO_AUTO_UPDATE=1', 'brew', 'bundle', 'dump', '--file=-'];

// value: what a Mac of the proof answers of each read an import asks: it is a Mac, its Homebrew lists two formulae
// and one cask, and says which it was asked for, one of them a plugin of the store the engine carries, which it
// describes when a plan of the draft asks; every other program is one no folder holds.
const answered: ReadonlyMap<string, string> = new Map([
    [recorded(['uname', '-s']), 'Darwin\n'],
    [recorded(['brew', 'list', '--formula']), 'pcre2\nripgrep\n'],
    [recorded(['brew', 'list', '--cask']), 'vlc\n'],
    [recorded([...bundle, '--formula']), 'brew "ripgrep"\nbrew "htop"\n'],
    [recorded([...bundle, '--cask']), 'cask "vlc"\n'],
    [
        recorded(['brew', 'info', '--formula', '--json=v2', 'ripgrep']),
        '{"formulae":[{"name":"ripgrep","full_name":"ripgrep","tap":"homebrew/core","versions":{"stable":"14.1.1","head":"HEAD","bottle":true},"revision":0,"dependencies":["pcre2"]}],"casks":[]}\n',
    ],
]);

// value: how a read whose words Spwn parses begins, asked in English on every Mac.
const inC = /^\/usr\/bin\/env \[LC_ALL=C\] \[(?<program>[^\]]+)\]/u;

// value: the reads an import may ask of a Mac beside those answered: whether it holds mas, Bun, uv and mise.
const detects: ReadonlySet<string> = new Set([
    recorded(['mas', 'version']),
    recorded(['bun', '--version']),
    recorded(['uv', '--version']),
    recorded(['mise', '--version']),
]);

// invariant: the recorder stands in for the one door every program of the engine is run through: it writes each run
// down and runs none; a read of the proof's Mac is answered as that Mac would, any other ends 127 with nothing said.
function recorder(runs: string[]): Runner {
    return {
        run: async (_context, command) => {
            const line = recorded([command.program, ...(command.args ?? [])]);
            runs.push(line);
            const output = answered.get(line.replace(inC, '$<program>'));
            return await Promise.resolve(
                output === undefined
                    ? { errors: '', exit: 127, output: '' }
                    : { errors: '', exit: 0, output },
            );
        },
    };
}

// value: whether a new path of the home is one an import may make: the engine's own, the folder named, or a file in it.
function allowed(name: string): boolean {
    return ownPath(name) || name === 'spwn-import' || name.startsWith('spwn-import/');
}

describe('imported', () => {
    // invariant: the import, asked of the shipped composition of the engine built as a Mac by the words the owner
    // types, runs reads alone on This Mac, each one a manager's `detect` or `dump`, and writes its two files in the
    // folder named through the real door: every path of the home that was there keeps its bytes and its time of
    // change, and every new path is one of the two files, their folder, or the program's own four folders. The draft
    // it wrote is validated and planned, by its path, as it is written (E2E-FIX-A #2). Typed again into the same
    // folder, it is refused and the draft keeps its bytes.
    test('plugins import, typed for This Mac, runs reads alone and writes its two files in the folder named and nothing else of the home', async () => {
        // Given - a seeded home, and the engine composed as a Mac in it, its memory open, a recorder standing in for its door
        const home = homed();
        seeded(home);
        const project = join(home, 'project');
        mkdirSync(project, { mode: 0o700 });
        const shipping = { cwd: project, executable: '/usr/bin/true', home, kernel, mac: true };
        const made = anew({ ...shipping, mac: false });
        const runs: string[] = [];
        const programs = recorder(runs);
        const core = await composing(
            shipping,
            { ...made, system: { ...made.system, programs } },
            { ...made.world, programs },
            Promise.resolve([]),
        );
        if (core instanceof FailureError) {
            throw core;
        }
        const state = join(home, '.local', 'state', 'spwn-next');
        const told = await createSystem(kernel).opened(state, home);
        if ('refused' in told) {
            throw new Error(told.refused);
        }
        const folder = await told.local.held(state);
        if (typeof folder === 'string') {
            throw new TypeError(folder);
        }
        const forget = await core.remember(folder, told.local.uid);
        const program = new Program({ calls: core.calls, name: 'spwn' });
        const before = new Map([...inventory(home)].filter(([name]) => !ownPath(name)));
        const typed = ['plugins', 'import', join(home, 'spwn-import'), '--on', 'This Mac'];

        // When - the import is typed, then typed again
        const [exit, said, refused] = await program.told(background(), typed);
        const imported = runs.splice(0);
        const draft = readFileSync(join(home, 'spwn-import', 'machinefile.yaml'), 'utf8');
        const drafted = join(home, 'spwn-import', 'machinefile.yaml');
        const validated = await program.told(background(), ['machinefile', 'validate', drafted]);
        const planned = await program.told(background(), [
            'machinefile',
            'plan',
            drafted,
            '--on',
            'This Mac',
        ]);
        runs.splice(0);
        const [again, , refusedAgain] = await program.told(background(), typed);
        await forget();

        // Then - it answered what it read, ran reads alone, wrote its two files, and the second run changed nothing
        expect({
            imported: [exit, refused],
            planned: [planned[0], planned[2], planned[1].includes(`"file":"${drafted}"`)],
            validated: [validated[0], validated[1].includes('"valid":true'), validated[2]],
        }).toStrictEqual({ imported: [0, ''], planned: [0, '', true], validated: [0, true, ''] });
        expect(JSON.parse(said)).toMatchObject({
            absent: ['mas', 'bun', 'uv', 'mise'],
            files: ['~/spwn-import/machinefile.yaml', '~/spwn-import/to-sort.yaml'],
            machine: 'This Mac',
            managers: ['brew', 'cask'],
            plugins: [
                { brought: false, manager: 'brew', packages: ['ripgrep'], plugin: '@spwn/ripgrep' },
            ],
            unsorted: [
                { manager: 'brew', package: 'htop' },
                { manager: 'cask', package: 'vlc' },
            ],
        });
        expect({
            dumps: imported.filter((line) => line.includes('[bundle]')).length,
            draft: draft.slice(draft.indexOf('plugins:')),
            headed:
                draft.startsWith('# ') && !draft.includes('kind:') && !draft.includes('summary:'),
            toSort: readFileSync(join(home, 'spwn-import', 'to-sort.yaml'), 'utf8'),
            unpinned: imported
                .map((line) => line.replace(inC, '$<program>'))
                .filter((line) => !answered.has(line) && !detects.has(line)),
        }).toStrictEqual({
            dumps: 2,
            draft: "plugins:\n    - '@spwn/ripgrep'\n",
            headed: true,
            toSort: '- { brew: htop }\n- { cask: vlc }\n',
            unpinned: [],
        });
        expect([
            again === 0,
            refusedAgain.includes('plugins.draft-there'),
            readFileSync(join(home, 'spwn-import', 'machinefile.yaml'), 'utf8'),
        ]).toStrictEqual([false, true, draft]);
        expect(moved(before, inventory(home), allowed)).toStrictEqual([]);
    }, 60_000);
});
