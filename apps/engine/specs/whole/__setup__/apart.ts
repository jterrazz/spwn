import type { Channel } from '@spwn/core/kernel/program/channels';
import { lstatSync, realpathSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';

// value: the folder of the run, resolved: short enough for a socket's 104 bytes (`packages/test/run/folder.ts`).
export function shortRoot(): string {
    return realpathSync(tmpdir());
}

// value: a path with every link followed, a part not there kept as written under its parent resolved.
function resolved(folder: string): string {
    try {
        return realpathSync(folder);
    } catch {
        const parent = dirname(folder);
        return parent === folder ? folder : join(resolved(parent), basename(folder));
    }
}

function within(folder: string, root: string): boolean {
    const path = relative(root, folder);
    return path !== '..' && !path.startsWith('../') && !isAbsolute(path);
}

// value: the homes of whoever runs the proof: the one the system names for this process and the one of its account.
export function ownHomes(): readonly string[] {
    return [homedir(), userInfo().homedir].filter((one) => one !== '').map(resolved);
}

// invariant: a folder of the short root is a home only inside one `homed` made: right under the root, named `w` then
// six letters or digits, a folder and no link, owned by whoever runs the proof and open to no one else.
function homedIn(folder: string, short: string): boolean {
    if (folder === short || !within(folder, short)) {
        return false;
    }
    const [first = ''] = relative(short, folder).split('/');
    if (!/^w[A-Za-z0-9]{6}$/u.test(first)) {
        return false;
    }
    const stat = lstatSync(join(short, first), { throwIfNoEntry: false });
    return (
        stat !== undefined &&
        stat.isDirectory() &&
        stat.mode % 0o1000 === 0o700 &&
        stat.uid === process.getuid?.()
    );
}

// value: the variables that lead a program out of the home it is handed, to the keys or the folders of whoever runs
// the proof.
const leading = new Set(['SSH_AUTH_SOCK', 'SSH_AGENT_PID', 'GNUPGHOME', 'SPWN_HOME', 'TMPDIR']);

// value: an environment written whole as the pairs of its variables, in their order.
function pairsOf(env: readonly string[]): readonly (readonly [string, string])[] {
    return env.map((pair) => {
        const at = pair.indexOf('=');
        return at === -1 ? [pair, ''] : [pair.slice(0, at), pair.slice(at + 1)];
    });
}

// value: what of a home's variables leads out of it, in one sentence, or nothing.
function leads(pairs: readonly (readonly [string, string])[], home: string): string {
    for (const [name, value] of pairs) {
        if (leading.has(name)) {
            return `the run carries ${name}, which leads out of its home`;
        }
        if (name.startsWith('XDG_') && !within(resolved(value), home)) {
            return `the run keeps ${name} at ${value}, outside its home`;
        }
    }
    return '';
}

// invariant: a run of the program never reaches the home of whoever runs the proof, its `.ssh` or its keychain, which
// a home holds. It is refused unless its environment is written whole, names one home that is a folder `homed` made
// or lies inside one, and none of the real ones, keeps every folder of the system it names inside that home, and
// carries no variable that leads out of it. What is refused is said in one sentence; a run that may go says nothing.
export function homeless(env: readonly string[] | undefined): string {
    if (env === undefined) {
        return 'the run inherits the environment of the proof, and with it its home';
    }
    const pairs = pairsOf(env);
    const homes = pairs.filter(([name]) => name === 'HOME').map(([, value]) => value);
    const [named = ''] = homes;
    if (homes.length !== 1) {
        return `the run names ${String(homes.length)} homes, and a run names one, made for it`;
    }
    const home = resolved(named);
    if (ownHomes().includes(home)) {
        return `the home of the run, ${named}, is the real home of whoever runs the proof`;
    }
    if (!homedIn(home, shortRoot())) {
        return `the home of the run, ${named}, is in no folder homed made in ${shortRoot()}`;
    }
    return leads(pairs, home);
}

// value: the environment a run is handed, written whole: Bun's own cache off, since a built program writes none under
// the home, what the story adds, and the home made for the run. Nothing else of the proof's own environment reaches
// the program: no home, no folder of its own, no agent of keys.
export function apart(
    home: string,
    adds: Readonly<Record<string, string>> = {},
): readonly string[] {
    return [
        'BUN_RUNTIME_TRANSPILER_CACHE_PATH=0',
        ...Object.entries(adds).map(([name, value]) => `${name}=${value}`),
        `HOME=${home}`,
    ];
}

// value: the words that run an entry of the program from its sources as the channel a build would bake in.
export function as(channel: 'guest' | Channel, program: string): readonly string[] {
    if (channel === 'guest') {
        return [process.execPath, '--define', 'SPWN_GUEST:true', program];
    }
    return channel === 'next'
        ? [process.execPath, program]
        : [process.execPath, '--define', `SPWN_CHANNEL:${JSON.stringify(channel)}`, program];
}

// value: an environment written whole as the variables a process reads, the last of two of one name taken.
export function variables(env: readonly string[]): Record<string, string> {
    return Object.fromEntries(pairsOf(env));
}
