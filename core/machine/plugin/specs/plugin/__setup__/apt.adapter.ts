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

function installed(state: Apt, args: readonly string[]): Ran {
    let output = '';
    for (const one of args.slice(3).filter((word) => !word.startsWith('-'))) {
        const key = `apt:${one.split('=')[0] ?? one}`;
        const update = args.includes('--only-upgrade');
        if (update === state.held.has(key)) {
            const [name, version] = one.split('=');
            output += `Unpacking ${name} (${version})${update ? ' over (1.0)' : ''} ...\n`;
            state.held.add(key);
        }
    }
    return { exit: 0, output };
}

function changed(state: Apt, args: readonly string[]): Ran | undefined {
    if (args[0] === 'install') {
        return installed(state, args);
    }
    if (args[0] === '-s' && args[1] === 'remove') {
        const output = args.slice(2).map((name) => `Remv ${name} [1.0]\n`);
        return { exit: 0, output: output.join('') };
    }
    if (args[0] === 'remove') {
        for (const name of args.slice(1).filter((word) => !word.startsWith('-'))) {
            state.held.delete(`apt:${name}`);
        }
        return { exit: 0, output: '' };
    }
    return undefined;
}

// value: what dpkg-query answers: the status of each package held, the package of Node's file, and the version of one.
function queried(state: Apt, args: readonly string[]): Ran | undefined {
    if (args[0] === '--show' && args[1] === format) {
        const output = [...state.held]
            .filter((one) => one.startsWith('apt:'))
            .map((one) => `${one.slice(4)}\tinstall ok installed\n`)
            .join('');
        return { exit: 0, output };
    }
    if (args[0] === '-S') {
        return args[1] === '/usr/bin/node' && state.held.has('apt:nodejs')
            ? { exit: 0, output: 'nodejs: /usr/bin/node\n' }
            : { exit: 1, output: '' };
    }
    if (args[1]?.includes('Version') === true && args[2] !== undefined) {
        return state.held.has(`apt:${args[2]}`)
            ? { exit: 0, output: '1.0\n' }
            : { exit: 1, output: '' };
    }
    return undefined;
}

// value: what apt and dpkg answer of the packages the machine holds: an install at a version puts the package on it,
// a removal takes it off, its simulation says the names given alone, and dpkg-query answers the status of each package
// it holds.
export function aptAnswers(state: Apt, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    // value: nothing it holds is replaced by an install: this machine's archive holds one version of each.
    if (/^apt-get (?:-o \S+ )*-V --print-uris install /u.test(argv.join(' '))) {
        return { exit: 0, output: '0 upgraded, 0 newly installed, 0 to remove.\n' };
    }
    if (program === 'apt-get') {
        return changed(state, args);
    }
    return (program === 'dpkg-query' ? queried(state, args) : undefined) ?? archived(state, argv);
}
