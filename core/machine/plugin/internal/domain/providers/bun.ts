import type { Ran } from '../../../../../extension/machine.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import type { Provider } from '../../../contract/provider.ts';
import { bin, dropped, linking, links } from './bunlinks.ts';
import { brings, closed, globals, holding, packages, refuses, taken, there } from './kept.ts';
import { exactly, printed, text } from './read.ts';

const written = ['.bun', '.local/bin'];

// value: the version Bun's registry holds a package at, when the package it answers is named that very name.
function holds(name: string, output: string): string {
    const one = printed(output);
    return text(one, 'name') === name ? text(one, 'version') : '';
}

// invariant: Bun ends 1 for a package its registry does not hold, which it says in these words (Bun 1.5.0, and an
// earlier one after `error: `), and for a
// registry it could not ask. Only the first says that there is no such package.
function unheard(name: string, { errors = '', exit, output }: Ran): string | undefined {
    const absent = /^(?:error: )?404 Not Found: |"No matching version found"/mu.test(
        `${errors}\n${output}`,
    );
    if (exit === 0 || absent) {
        return undefined;
    }
    return exit === 127
        ? 'the shell finds no Bun on the machine'
        : `Bun could not read ${name} from its registry`;
}

// value: the words that ask Bun for a package, then link its commands where every shell looks.
function adding(asked: string): readonly string[] {
    return ['/bin/sh', '-c', `bun add -g "$1" || exit $?\np=$1\n${linking}`, 'sh', asked];
}

// value: the words that take a package back, then the links that led to it.
function removing(pkg: string): readonly string[] {
    const body = `${bin}\nbun remove -g "$1" || exit $?\n[ -n "$b" ] || exit 0\n${dropped}`;
    return ['/bin/sh', '-c', body, 'sh', pkg];
}

// value: Bun, which installs a command written for it into the user's home, at the very version the plan named. It
// links the commands of a package over those of another, so it is asked first what is there.
export const bun: Provider = {
    can: { batch: false, behind: true, root: 'never', versions: 'names' },
    commands: {
        asks: (name, version) => ['bun', 'pm', 'view', `${name}@${version}`, '--json'],
        brings,
        closed,
        taken,
        there: (name, commands) => ['/bin/sh', '-c', there, 'bun', name, ...commands],
    },
    detect: ['bun', '--version'],
    dump: { asks: ['bun', 'pm', 'ls', '-g'], holds: packages },
    globals: { asks: ['/bin/sh', '-c', holding, 'bun'], names: globals, refuses },
    exact: { asks: (name) => ['bun', 'pm', 'view', name, '--json'], holds, unheard },
    install: ({ pkg, plugin, version }) =>
        writes(
            `install ${exactly(pkg, version)} with bun for ${plugin}`,
            adding(`${pkg}@${version}`),
            ...written,
        ),
    key: 'bun',
    links,
    later: (pkg, plugin, checked) =>
        writes(
            `install ${pkg} with bun for ${plugin}${checked}`,
            adding(pkg),
            ...written,
        ),
    one: 'package',
    rank: 30,
    records: true,
    remove: (pkgs, plugin) =>
        pkgs.map((pkg) =>
            writes(
                `remove ${pkg} with bun for ${plugin}`,
                removing(pkg),
                ...written,
            ),
        ),
    runs: { os: ['linux', 'macos'] },
    says: 'Bun',
    update: ({ pkg, plugin, version }) =>
        writes(
            `update ${exactly(pkg, version)} with bun for ${plugin}`,
            adding(`${pkg}@${version}`),
            ...written,
        ),
    writes: written,
};
