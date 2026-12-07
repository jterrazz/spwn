import { readFileSync, writeFileSync } from 'node:fs';

// value: what one run of a program of the guest answers: its status and what it printed.
type Ran = { readonly exit: number; readonly output: string };

// value: the state of an emulated guest, kept in one file between its runs: its system, what is on it, every run it
// answered, as root or as the user, and every run it had no answer for.
type State = {
    readonly held: string[];
    readonly ran: string[];
    readonly refused: string[];
    readonly system: 'linux' | 'macos';
};

// value: the folder a plan reads apt's archive in, which the guest's `mktemp -d` names.
const archive = '/tmp/spwn-apt.proof';

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: what an address of the guest's network serves: a script that says which installer it is.
function served(address: string): string {
    return `echo the installer served at ${address}\n`;
}

// value: the program each installer puts on the guest once it ran, by the address that served it.
const installers = new Map([
    [served('https://bun.sh/install'), 'bun'],
    [served('https://brew.sh/install.sh'), 'brew'],
]);

const done: Ran = { exit: 0, output: '' };

// value: what a manager answers of a name it is asked for: the one package of that very name, at a version, as apt
// and Homebrew print it.
const managed: readonly (readonly [RegExp, (name: string) => string])[] = [
    [
        /^apt-cache (?:-o \S+ -o \S+ )?show --no-all-versions (?<name>\S+)$/u,
        (name) => `Package: ${name}\nVersion: 1.0\n`,
    ],
    [
        /^brew info --cask --json=v2 (?<name>\S+)$/u,
        (name) =>
            `{"formulae":[],"casks":[{"token":"${name}","full_token":"${name}","tap":"homebrew/cask","version":"2.0"}]}\n`,
    ],
    [
        /^brew info --formula --json=v2 (?<name>\S+)$/u,
        (name) =>
            `{"formulae":[{"name":"${name}","full_name":"${name}","versions":{"stable":"1.0"}}],"casks":[]}\n`,
    ],
];

// value: what every guest answers alike, by its words: its kernel, and the reads of apt's archive a plan makes.
function fixed(state: State): ReadonlyMap<string, Ran> {
    return new Map<string, Ran>([
        ['uname -s', { exit: 0, output: state.system === 'linux' ? 'Linux\n' : 'Darwin\n' }],
        ['mktemp -d', { exit: 0, output: `${archive}\n` }],
        [`mkdir -p ${archive}/lists/partial ${archive}/cache/archives/partial`, done],
        [
            `apt-get -qq -o Dir::State::Lists=${archive}/lists -o Dir::Cache=${archive}/cache update`,
            done,
        ],
        [`rm -rf -- ${archive}`, done],
        ['apt-get update -qq', done],
        ['brew list --cask', done],
        ['brew list --formula', done],
        ['mkdir -p .config/git', done],
    ]);
}

// value: what git answers of a key it is asked to write to a file of the home: it is written.
function git(argv: readonly string[]): Ran | undefined {
    const [program, verb, where] = argv;
    return program === 'git' && verb === 'config' && (where === '--file' || where === '--global')
        ? done
        : undefined;
}

// value: what Bun answers once it is on the guest: its registry's one package of the name asked, at 1.0.0, and an
// install, which puts the package on it; with no Bun, a shell finds no program `bun`.
function bun(state: State, argv: readonly string[]): Ran | undefined {
    if (argv[0] !== 'bun') {
        return undefined;
    }
    if (!state.held.includes('bun')) {
        return { exit: 127, output: 'bun: command not found\n' };
    }
    const [, verb, ...rest] = argv;
    if (verb === 'pm' && rest[0] === 'view' && rest[2] === '--json' && rest[1] !== undefined) {
        return { exit: 0, output: `{"name":"${rest[1]}","version":"1.0.0"}\n` };
    }
    if (verb === 'add' && rest[0] === '-g' && rest[1] !== undefined) {
        state.held.push(`bun:${rest[1]}`);
        return done;
    }
    return undefined;
}

// value: what apt and dpkg answer: an install puts each package on the guest, and dpkg-query answers a version of each
// package it holds alone.
function apt(state: State, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    if (program === 'apt-get' && args[0] === 'install') {
        state.held.push(...args.slice(3).map((one) => `apt:${one.split('=')[0] ?? one}`));
        return done;
    }
    if (program === 'dpkg-query' && args[0] === '--show' && args[1] === format) {
        return state.held.includes(`apt:${args[2] ?? ''}`)
            ? { exit: 0, output: '1.0\n' }
            : { exit: 1, output: '' };
    }
    return undefined;
}

// value: what a script answers: fetched from an address, the installer it serves; run, it ends well, and an installer
// puts its program on the guest.
function script(state: State, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    if (program === 'curl' && args.length === 5 && args[3] === '=https') {
        return { exit: 0, output: served(args[4] ?? '') };
    }
    if (program === 'sh' && args[0] === '-c' && args.length === 2) {
        const installer = installers.get(args[1] ?? '');
        if (installer !== undefined) {
            state.held.push(installer);
        }
        return done;
    }
    return undefined;
}

// value: what root answers of the four runs a start on a Mac makes to place its device key in the guest's admin
// account: each is done, and the guest holds the key after.
function placing(state: State, argv: readonly string[]): Ran | undefined {
    const [program = '', ...args] = argv;
    const placed = ['/bin/chmod', '/bin/chown', '/bin/mkdir', '/bin/sh', '/usr/sbin/chown'].includes(
        program,
    );
    if (!placed || !args.some((one) => one.includes('/admin/.ssh'))) {
        return undefined;
    }
    state.held.push('key');
    return done;
}

function answered(state: State, argv: readonly string[]): Ran | undefined {
    const line = argv.join(' ');
    const told = fixed(state).get(line) ?? bun(state, argv) ?? apt(state, argv) ?? git(argv);
    if (told !== undefined) {
        return told;
    }
    const ran = script(state, argv);
    if (ran !== undefined) {
        return ran;
    }
    for (const [asked, answer] of managed) {
        const name = asked.exec(line)?.groups?.name;
        if (name !== undefined) {
            return { exit: 0, output: answer(name) };
        }
    }
    return undefined;
}

// invariant: a program of the emulated guest answers from the state the run before it left, and writes the state it
// leaves; a run as root comes through `sudo -n --`. A run it has no answer for is written down as refused and answers
// as a program the guest lacks, so the proof sees every run the engine asked that no fresh guest would answer so.
const [kept = '', program = '', ...args] = process.argv.slice(2);
const state = JSON.parse(readFileSync(kept, 'utf8')) as State;
const root = program === 'sudo' && args[0] === '-n' && args[1] === '--';
const argv = root ? args.slice(2) : [program, ...args];
const words = argv.join(' ');
state.ran.push(root ? `root: ${words}` : words);
const ran = (root ? placing(state, argv) : undefined) ?? answered(state, argv);
if (ran === undefined) {
    state.refused.push(words);
}
writeFileSync(kept, JSON.stringify(state));
process.stdout.write(ran?.output ?? '');
process.exit(ran?.exit ?? 127);
