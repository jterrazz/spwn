import { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { archiveRead, cask, folder } from './bench.ts';

// value: what a manager of the world answers of a name it is asked for: the one package of that very name, at a
// version, as apt, Homebrew and Bun's registry print it.
const managed: readonly (readonly [RegExp, (name: string) => string])[] = [
    [
        /^apt-cache (?:-o \S+ -o \S+ )?show --no-all-versions (?<name>\S+)$/u,
        (name) => `Package: ${name}\nVersion: 1.0\n`,
    ],
    [/^brew info --cask --json=v2 (?<name>\S+)$/u, (name) => cask(name)],
    [
        /^brew info --formula --json=v2 (?<name>\S+)$/u,
        (name) =>
            `{"formulae":[{"name":"${name}","full_name":"${name}","versions":{"stable":"1.0"}}],"casks":[]}\n`,
    ],
    [/^bun pm view (?<name>\S+) --json$/u, (name) => `{"name":"${name}","version":"1.0.0"}\n`],
];

// value: what the machine answers, by its system, of every other command a plan asks as the user.
const said: ReadonlyMap<string, ReadonlyMap<string, Ran>> = new Map([
    [
        'linux',
        new Map<string, Ran>([
            ['uname -s', { exit: 0, output: 'Linux\n' }],
            [archiveRead.made, { exit: 0, output: `${folder}\n` }],
            [archiveRead.room, { exit: 0, output: '' }],
            [archiveRead.update, { exit: 0, output: '' }],
            [archiveRead.removed, { exit: 0, output: '' }],
        ]),
    ],
    [
        'macos',
        new Map<string, Ran>([
            ['uname -s', { exit: 0, output: 'Darwin\n' }],
            ['brew list --cask', { exit: 0, output: '' }],
            ['brew list --formula', { exit: 0, output: '' }],
        ]),
    ],
]);

// value: a machine of the world of the proofs, a fresh Ubuntu or a fresh Mac whose Homebrew holds nothing: its
// managers hold one package of every name asked, at a version, and it holds none installed (`dpkg-query` knows none,
// `brew list` lists none). Every command no plan asks as the user answers as a program the machine lacks.
export class World extends Machine {
    constructor(name: string, of: Extension, os: 'linux' | 'macos') {
        super(name, of);
        const told = said.get(os) ?? new Map<string, Ran>();
        Object.defineProperty(this, 'run', {
            value: async (...given: Parameters<Machine['run']>): Promise<Ran> => {
                const [, ...command] = given;
                const line = command.join(' ');
                this.ran.push(line);
                return await Promise.resolve(told.get(line) ?? answered(line));
            },
        });
    }
}

function answered(line: string): Ran {
    for (const [asked, answer] of managed) {
        const name = asked.exec(line)?.groups?.name;
        if (name !== undefined) {
            return { exit: 0, output: answer(name) };
        }
    }
    return { exit: line.startsWith('dpkg-query ') ? 1 : 127, output: '' };
}
