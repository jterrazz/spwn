import type { Ran } from '../../../../../extension/machine.ts';

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Package}\t$`, String.raw`{Status}\n`].join('');

// value: the packages a machine of the world holds, as `apt:<name>`, and the version its archive holds a name at where
// it is not 1.0.
type Apt = { readonly held: Set<string>; readonly archive: ReadonlyMap<string, string> };

// value: what apt-cache answers of a name the archive holds at another version than 1.0: that one package, at it.
function archived(state: Apt, argv: readonly string[]): Ran | undefined {
    const asked = argv.at(-1) ?? '';
    const at = state.archive.get(asked);
    return argv[0] === 'apt-cache' && argv.includes('--no-all-versions') && at !== undefined
        ? { exit: 0, output: `Package: ${asked}\nVersion: ${at}\n` }
        : undefined;
}

// value: what apt and dpkg answer of the packages the machine holds: an install at a version puts the package on it,
// and dpkg-query answers the status of each package it holds.
export function aptAnswers(state: Apt, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    if (program === 'apt-get' && args[0] === 'install') {
        for (const one of args.slice(3).filter((word) => !word.startsWith('-'))) {
            state.held.add(`apt:${one.split('=')[0] ?? one}`);
        }
        return { exit: 0, output: '' };
    }
    if (program === 'dpkg-query' && args[0] === '--show' && args[1] === format) {
        const output = [...state.held]
            .filter((one) => one.startsWith('apt:'))
            .map((one) => `${one.slice(4)}\tinstall ok installed\n`)
            .join('');
        return { exit: 0, output };
    }
    return archived(state, argv);
}
