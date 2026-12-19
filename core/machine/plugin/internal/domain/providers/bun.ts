import { writes } from '../../../../../kernel/step/step.ts';
import type { Dumped, Provider } from '../../../contract/provider.ts';
import { exactly, printed, text } from './read.ts';

const written = ['.bun'];

// value: the version Bun's registry holds a package at, when the package it answers is named that very name.
function holds(name: string, output: string): string {
    const one = printed(output);
    return text(one, 'name') === name ? text(one, 'version') : '';
}

// value: the names of the global packages Bun holds, as `bun pm ls -g` prints them: each line after the branch of its tree
// read as `name@version`, a scoped `@scope/name` whole (plan amendment 204 (c)).
function held(output: string): readonly Dumped[] {
    return output.split('\n').flatMap((line) => {
        const entry = /^[└├]── (?<entry>\S+)$/u.exec(line.trim())?.groups?.entry ?? '';
        const at = entry.lastIndexOf('@');
        return at > 0 ? [{ name: entry.slice(0, at), version: entry.slice(at + 1) }] : [];
    });
}

function globals(output: string): readonly string[] {
    return held(output).map((one) => one.name);
}

// value: Bun, which installs a command written for it into the user's home, at the very version the plan named; it
// keeps no install record, since it answers itself what it holds (plan amendment 204 (c)).
export const bun: Provider = {
    can: { batch: false, behind: true, root: 'never', versions: 'names' },
    detect: ['bun', '--version'],
    dump: { asks: ['bun', 'pm', 'ls', '-g'], holds: held },
    globals: { asks: ['bun', 'pm', 'ls', '-g'], names: globals },
    exact: { asks: (name) => ['bun', 'pm', 'view', name, '--json'], holds },
    install: ({ pkg, plugin, version }) =>
        writes(
            `install ${exactly(pkg, version)} with bun for ${plugin}`,
            ['bun', 'add', '-g', `${pkg}@${version}`],
            ...written,
        ),
    key: 'bun',
    later: (pkg, plugin, checked) =>
        writes(
            `install ${pkg} with bun for ${plugin}${checked}`,
            ['bun', 'add', '-g', pkg],
            ...written,
        ),
    one: 'package',
    rank: 30,
    records: false,
    runs: { os: ['linux', 'macos'] },
    says: 'Bun',
    writes: written,
};
