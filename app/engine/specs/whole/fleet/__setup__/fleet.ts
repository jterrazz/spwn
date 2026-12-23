import { copiedFrom, heldIn } from '@spwn/test/copied';
import type { Copied } from '@spwn/test/copied';
import {
    chmodSync,
    cpSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { answers, homed, inTree, opened, placed, soon, told } from '../../__setup__/homes.ts';
import type { Place } from '../../__setup__/homes.ts';
import { call, guests, ownTart } from '../../__setup__/life.ts';

// value: the files of studio-fleet's main at the commit whose object and tree are recorded beside them, copied as they
// are, its READMEs left out: its Machinefiles, its packs and its plugins.
const fleet = join(import.meta.dir, '../__fixtures__/studio-fleet');

// value: the fixture held to the commit of studio-fleet it was copied from, by that commit's object and the listing of
// its tree recorded beside it.
export function fleetCopied(): Copied {
    return copiedFrom(
        heldIn(fleet),
        readFileSync(join(import.meta.dir, '../__fixtures__/studio-fleet.commit')),
        readFileSync(join(import.meta.dir, '../__fixtures__/studio-fleet.tree'), 'utf8'),
    );
}

// value: the Library name of every file of the fleet, `@fleet/<name>`, its Machinefiles, its packs and its plugins.
export function fleetNames(): readonly string[] {
    return ['machinefiles', 'packs', 'plugins'].flatMap((folder) =>
        readdirSync(join(fleet, folder))
            .filter((file) => file.endsWith('.yaml'))
            .map((file) => `@fleet/${file.slice(0, -'.yaml'.length)}`),
    );
}

// value: the program every program of an emulated guest runs, by its name.
const guestProgram = join(import.meta.dir, '../__fixtures__/guest.ts');

// value: the programs an emulated guest holds, each answered by `guestProgram`; `sudo` runs another as root.
const emulated: readonly string[] = [
    'apt-cache',
    'apt-get',
    'bash',
    'brew',
    'bun',
    'curl',
    'dpkg-query',
    'env',
    'git',
    'test',
];
const emulatedMore: readonly string[] = ['mise', 'mkdir', 'mktemp', 'rm', 'sh', 'sudo', 'uname'];

// value: what an emulated guest kept of its runs: every run, as root or as the user, what it holds, and the runs it
// had no answer for.
type Kept = {
    readonly held: readonly string[];
    readonly ran: readonly string[];
    readonly refused: readonly string[];
};

// value: what the command line said: its exit and its two streams.
export type Said = { exit: number; stderr: string; stdout: string };

// value: the environment the engine and the command line of the proof are handed: the system's own folders alone on
// the PATH, git found in `/usr/bin`, and the engine's own `tart` as its hypervisor.
const adds = { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' };

// invariant: the fleet is a throwaway clone the owner keeps in his home: a repository of git holding the fixture given,
// today's fleet unless another is named, in one commit, its origin the fleet's address, written by its owner alone, as
// `sources add --clone` judges a clone.
export function cloned(home: string, from: string = fleet): string {
    const clone = join(home, 'Developer', 'studio-fleet');
    mkdirSync(clone, { mode: 0o755, recursive: true });
    cpSync(from, clone, { recursive: true });
    chmodSync(join(clone, '..'), 0o755);
    for (const args of [
        ['init', '-q', '-b', 'main'],
        ['add', '-A'],
        ['-c', 'user.name=a', '-c', 'user.email=a@a', 'commit', '-q', '-m', 'fleet'],
        ['remote', 'add', 'origin', 'https://github.com/jterrazz/studio-fleet.git'],
    ]) {
        const ran = inTree(
            ['/bin/sh', '-c', 'umask 022 && exec /usr/bin/git "$@"', 'git', '-C', clone, ...args],
            { HOME: home, PATH: '/usr/bin:/bin' },
        );
        if (ran.exit !== 0) {
            throw new Error(`git ${args.join(' ')}: ${ran.stderr}`);
        }
    }
    chmodSync(clone, 0o755);
    chmodSync(join(clone, '.git'), 0o755);
    return clone;
}

// value: a plugin of the fleet's clone changed by a commit of its owner, as he edits a role in his clone: `added`
// written at its end, or in the place of the words named.
export function edited(clone: string, plugin: string, added: string, place = ''): void {
    const file = join(clone, 'plugins', `${plugin}.yaml`);
    const text = readFileSync(file, 'utf8');
    if (!text.includes(place)) {
        throw new Error(`${plugin} does not say ${place}`);
    }
    writeFileSync(file, place === '' ? `${text}${added}` : text.replace(place, () => added));
    for (const args of [
        ['add', '-A'],
        ['-c', 'user.name=a', '-c', 'user.email=a@a', 'commit', '-q', '-m', `edit ${plugin}`],
    ]) {
        const ran = inTree(
            ['/bin/sh', '-c', 'umask 022 && exec /usr/bin/git "$@"', 'git', '-C', clone, ...args],
            { HOME: join(clone, '..', '..'), PATH: '/usr/bin:/bin' },
        );
        if (ran.exit !== 0) {
            throw new Error(`git ${args.join(' ')}: ${ran.stderr}`);
        }
    }
}

// value: an engine of the proof opened as the app opens it, in the root of the computer, in a home of its own, its
// `tart` holding the image `base` of the system given and every program of a guest emulated; the place, the file of
// the guest's state, and the engine, its stdin held.
export async function openedOver(system: 'linux' | 'macos'): Promise<{
    readonly engine: ReturnType<typeof opened>;
    readonly place: Place;
    readonly state: string;
}> {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    const os = system === 'linux' ? 'linux' : 'darwin';
    writeFileSync(join(base, 'config.json'), `{"os":"${os}"}`, { mode: 0o600 });
    const state = join(homed(), 'guest.json');
    writeFileSync(state, JSON.stringify({ held: [], ran: [], refused: [], system }));
    const programs = join(place.machines, 'programs');
    mkdirSync(programs, { mode: 0o700, recursive: true });
    for (const name of [...emulated, ...emulatedMore]) {
        writeFileSync(
            join(programs, name),
            `exec '${process.execPath}' '${guestProgram}' '${state}' '${name}' "$@"\n`,
            { mode: 0o700 },
        );
    }
    return { engine: await reopened(place), place, state };
}

// value: the engine of the proof opened in the place given, once it answers, its clock in the time zone given.
export async function reopened(place: Place, zone?: string): Promise<ReturnType<typeof opened>> {
    const engine = opened(place.home, zone === undefined ? adds : { ...adds, TZ: zone });
    if (!(await soon(async () => await answers(place.socket)))) {
        throw new Error('the engine of the proof did not open');
    }
    return engine;
}

// value: the machine named, `dev` by default, made from the image `base` and started, each answered.
export async function started(place: Place, name = 'dev'): Promise<readonly boolean[]> {
    const made: boolean[] = [];
    for (const line of [
        `{"call":"machines.create","input":{"name":"${name}","image":"base"}}`,
        `{"call":"machines.start","input":{"name":"${name}"}}`,
    ]) {
        const answered = await call(place, line);
        made.push(answered.startsWith('{"answer"'));
    }
    return made;
}

// value: the most a command of the proof may take: an apply of the whole bench runs some two hundred programs of the
// emulated guest, each a process of its own.
const within = 90_000;

export function said(place: Place, args: readonly string[]): Said {
    return told(place.home, args, adds, { within });
}

// value: how a command ended, as the proof compares it: its exit, and, when it failed, all it said.
export function outcome(ran: Said): readonly [number, string] {
    return [ran.exit, ran.exit === 0 ? ran.stderr : `${ran.stderr}${ran.stdout}`];
}

function isTexts(value: unknown): value is readonly string[] {
    return Array.isArray(value) && value.every((one) => typeof one === 'string');
}

// value: what the emulated guest kept of its runs, read from its file.
export function keptBy(state: string): Kept {
    const read: unknown = JSON.parse(readFileSync(state, 'utf8'));
    const field = (name: keyof Kept): readonly string[] => {
        const value: unknown =
            typeof read === 'object' && read !== null ? Reflect.get(read, name) : undefined;
        if (!isTexts(value)) {
            throw new Error(`the guest kept no list of texts as ${name}`);
        }
        return value;
    };
    return { held: field('held'), ran: field('ran'), refused: field('refused') };
}

// value: a field of what a command answered with `--json` under `data`, read from its document; none when it answered
// no document.
export function dataOf(stdout: string, name: string): unknown {
    let read: unknown;
    try {
        read = JSON.parse(stdout);
    } catch {
        return undefined;
    }
    const data: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'data') : undefined;
    return typeof data === 'object' && data !== null ? Reflect.get(data, name) : undefined;
}

// value: the `does` of every step the plan or the apply answered, in their order.
export function doesOf(stdout: string): readonly string[] {
    const steps = dataOf(stdout, 'steps');
    return (Array.isArray(steps) ? steps : []).map((step: unknown) =>
        typeof step === 'object' && step !== null ? String(Reflect.get(step, 'does')) : '',
    );
}

// value: the openings given that a step of the plan or the apply answered opens its `does` with, in their order.
export function readBy(stdout: string, openings: readonly string[]): readonly string[] {
    const does = doesOf(stdout);
    return openings.filter((opening) => does.some((one) => one.startsWith(opening)));
}

// value: each Machinefile a listing answered: its file, whether the machine matches it, and why not when its plan was
// refused.
export function followedBy(stdout: string): readonly unknown[] {
    const files = dataOf(stdout, 'files');
    return (Array.isArray(files) ? files : []).map((one: unknown) => {
        const field = (name: string): unknown =>
            typeof one === 'object' && one !== null ? Reflect.get(one, name) : undefined;
        const refused = field('refused');
        return {
            file: field('file'),
            matches: field('matches'),
            ...(refused === undefined ? {} : { refused }),
        };
    });
}

// value: the digest a plan or an apply answered, read from its document.
export function digestOf(stdout: string): string {
    const digest = dataOf(stdout, 'digest');
    return typeof digest === 'string' ? digest : '';
}

// value: every row of the memory a dump answered that keeps a record about a machine, with the word its key names the
// machine by: an install's after its ` on `, a switch's before its `/`, what a machine said it is and every history
// by the whole key.
export function aboutMachines(
    stdout: string,
): readonly { readonly creation: string; readonly store: string }[] {
    const rows = dataOf(stdout, 'rows');
    return (Array.isArray(rows) ? rows : []).flatMap((row: unknown) => {
        const field = (name: string): string => {
            const value: unknown =
                typeof row === 'object' && row !== null ? Reflect.get(row, name) : undefined;
            return typeof value === 'string' ? value : '';
        };
        const [store, key, document] = [field('store'), field('key'), field('document')];
        if (store === 'plugins.installs') {
            return [{ creation: key.slice(key.indexOf(' on ') + ' on '.length), store }];
        }
        if (store === 'extensions.switches') {
            return [{ creation: key.slice(0, key.indexOf('/')), store }];
        }
        const history = document.startsWith('{"kind":"history"');
        return (store === 'engine.facts' || history) && key !== 'this-mac'
            ? [{ creation: key, store }]
            : [];
    });
}

// value: the files of values the engine keeps in its data folder, by the creation of each machine (plan amendment
// 202), each of `dev` written as `dev@<made>.json`; none when it kept none.
export function valuesOf(place: Place): readonly string[] {
    const folder = join(place.data, 'settings');
    return existsSync(folder)
        ? readdirSync(folder).map((one) =>
              one.replace(/^dev@\d{8}T\d{6}Z\.json$/u, 'dev@<made>.json'),
          )
        : [];
}

// value: the text of the one file of values the engine keeps, empty when it keeps none or more than one.
export function valuesOfDev(place: Place): string {
    const folder = join(place.data, 'settings');
    const files = existsSync(folder) ? readdirSync(folder) : [];
    const [only] = files;
    return files.length === 1 && only !== undefined ? readFileSync(join(folder, only), 'utf8') : '';
}
