import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { InstalledIf } from '../../../../plugin/manifest.ts';
import { heldForbidden, neededByHand, stepFailed } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import type { Method, System } from '../domain/method.ts';
import { dpkgQuery } from '../domain/pathed.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { listedAsGlobal, listing } from './listed.ts';
import type { Inventory } from './listed.ts';

// invariant: a named lookup exits nonzero for both missing packages and errors. Only a
// successful listing can prove absence. A version can survive an interrupted installation.
const format = ['--showformat=$', String.raw`{Package}\t$`, String.raw`{Status}\n`].join('');

const status =
    /^(?:unknown|install|hold|deinstall|purge) (?:ok|reinstreq) (?:not-installed|config-files|half-installed|unpacked|half-configured|triggers-awaited|triggers-pending|installed)$/u;

// invariant: a package whose settings alone remain, as `apt-get remove` leaves it, is not installed: an install of Spwn
// brings it, and its receipt is Spwn's.
function packages(output: string): Inventory {
    const states = new Map<string, string>();
    const multiple = new Set<string>();
    for (const row of output.split('\n')) {
        if (row === '') {
            continue;
        }
        const [name = '', value = '', extra] = row.split('\t');
        if (!/^[a-z0-9][a-z0-9+.-]*$/u.test(name) || !status.test(value) || extra !== undefined) {
            throw stepFailed.of('dpkg-query returned an unreadable package status');
        }
        if (states.has(name)) {
            multiple.add(name);
        }
        if (!/ (?:not-installed|config-files)$/u.test(value)) {
            states.set(name, value);
        }
    }
    const state = (name: string): string | undefined => {
        if (multiple.has(name)) {
            throw stepFailed.of(`dpkg-query returned multiple architectures for ${name}`);
        }
        return states.get(name);
    };
    return {
        installed: (name) => state(name)?.endsWith(' ok installed') === true,
        known: (name) => state(name) !== undefined,
    };
}

// value: the words that make the shell print `absent` for a program it does not find.
export function lookup(program: string): readonly string[] {
    return ['/bin/sh', '-c', 'command -v "$1" >/dev/null 2>&1 || echo absent', 'sh', program];
}

// invariant: absence is the word of a shell that ran whole, never a status.
export function saysAbsent(ran: Ran | undefined): boolean {
    return ran?.exit === 0 && ran.output.trim() === 'absent';
}

// invariant: a manager is said absent only by the shell, which finds no program of its name: never by a list that
// failed, whose reason is not known, and never by the status of `command -v`: dash, the `sh` of Ubuntu, ends it 127, as
// a run that found no shell ends, and bash, a Mac's, ends it 1.
async function absent(context: Context, machine: Machine, manager: string): Promise<boolean> {
    const [program] = providerOf(manager)?.detect ?? [];
    return (
        program !== undefined &&
        saysAbsent(await machine.run(context, ...lookup(program)).catch(() => undefined))
    );
}

// invariant: what other plugins need to run (`why`) is refused with its reason where no manager its plugin names is on the
// machine, as apt on a Linux that is no Debian: its step would fail, and nothing would say what to install.
export async function installable(
    context: Context,
    machine: Machine,
    why: string | undefined,
    ways: readonly Method[],
): Promise<void> {
    if (why === undefined) {
        return;
    }
    for (const one of ways) {
        if (!(await absent(context, machine, way(one)))) {
            return;
        }
    }
    throw neededByHand.of(`${why} Spwn does not find it here and cannot install it`);
}

// invariant: a manager the machine lacks holds nothing; one that is there and cannot say what it holds refuses the read.
export async function heldUnlessAbsent(
    context: Context,
    machine: Machine,
    manager: string,
    holds: () => Promise<boolean>,
): Promise<boolean> {
    try {
        return await holds();
    } catch (error) {
        if (await absent(context, machine, manager)) {
            return false;
        }
        throw error;
    }
}

export async function inventoryOf(
    context: Context,
    machine: Machine,
    given: string,
): Promise<Inventory> {
    if (given === 'apt') {
        return packages(await listing(context, machine, dpkgQuery, '--show', format));
    }
    if (providerOf(given)?.globals !== undefined) {
        return await listedAsGlobal(context, machine, given);
    }
    const installed = await listedBy(context, machine, given);
    return { installed, known: installed };
}

export async function heldOf(
    context: Context,
    machine: Machine,
    given: string,
): Promise<(name: string) => boolean> {
    const { installed } = await inventoryOf(context, machine, given);
    return installed;
}

async function listedBy(
    context: Context,
    machine: Machine,
    given: string,
): Promise<(name: string) => boolean> {
    if (given === 'cask' || given === 'brew') {
        const listed = await listing(
            context,
            machine,
            'brew',
            'list',
            given === 'brew' ? '--formula' : '--cask',
        );
        const tokens = listed.split(/\r?\n/u).filter((line) => line !== '');
        if (tokens.some((token) => !/^[\w@+./-]+$/u.test(token))) {
            throw stepFailed.of('brew returned an unreadable package inventory');
        }
        const kegs = new Set(tokens.map((token) => token.split('/').at(-1)));
        return (name) => kegs.has(name);
    }
    if (given === 'mas') {
        const listed = await listing(context, machine, 'mas', 'list');
        const ids = new Set(listed.split('\n').map((line) => line.trim().split(/\s+/u)[0]));
        return (name) => ids.has(name);
    }
    return () => false;
}

// value: a plugin of a plan as what holds it is read: its name, the method chosen for the machine, and, for an item
// kept where it was installed, the manager the policy now picks and what in the policy forbids the kept one.
type Kept = {
    readonly name: string;
    readonly method: Method;
    readonly moves?: string | undefined;
    readonly forbidden?: string | undefined;
};

// value: the words that ask, as the user and reading only, whether a path is on the machine, a file or a folder
// (`-e`), by the shell named from the root (plan amendment 204), which tests by itself: one written from the home
// (`~/`) is read under the user's `$HOME`; `places.ts` refuses every other path that is not absolute.
export function pathProbe(path: string): readonly string[] {
    return path.startsWith('~/')
        ? ['/bin/sh', '-c', 'test -e "$HOME/$1"', 'sh', path.slice('~/'.length)]
        : ['/bin/sh', '-c', 'test -e "$1"', 'sh', path];
}

// value: the words that ask whether the sign of an app or a script is on the machine, a read for each place it can be
// at; none for a sign nothing asks.
export function signProbes(sign: InstalledIf): readonly (readonly string[])[] {
    const { command, path } = sign;
    if (path !== undefined) {
        return path.map(pathProbe);
    }
    return command === undefined ? [] : [['/bin/sh', '-c', 'command -v "$1"', 'sh', command]];
}

// invariant: an app or a script that says how it is seen (`installed-if:`) is seen on the machine, as the user and
// reading only: by its command on the user's PATH, or by one of its paths, each asked of the shell named from the root, as
// the probe of a path is (`pathProbe`, plan amendment 204), so a command run before the owner's consent never takes a
// `sh` the PATH finds first. A `script` is a command of the plugin's source, and running one before the owner's
// consent waits on the security read of L5: it sees nothing yet.
export async function installedOn(
    context: Context,
    sign: InstalledIf,
    machine: Machine,
): Promise<boolean> {
    for (const asked of signProbes(sign)) {
        const ran = await machine.run(context, ...asked).catch(() => undefined);
        if (ran?.exit === 0) {
            return true;
        }
    }
    return false;
}

// value: whether an app that says how it is seen is seen on the machine; never one that says nothing of it.
export async function seenBy(
    context: Context,
    sign: InstalledIf | undefined,
    machine: Machine,
): Promise<boolean> {
    return sign !== undefined && (await installedOn(context, sign, machine));
}

// invariant: a script whose `installed-if` sees it on the machine has been run, by hand or by another, so where no
// record holds it, it plans no step and begins no record, as a tool Bun's globals hold does; the probe only reads, as
// the user (`installedOn`).
export async function created(context: Context, machine: Machine, one: Kept): Promise<boolean> {
    const sign = one.method.installedIf;
    if (way(one.method) !== 'script' || sign === undefined) {
        return false;
    }
    return await installedOn(context, sign, machine);
}

// invariant: a manager Spwn installed by a script, whose program is on the machine no longer, is planned as on a machine
// that never had it: the shell finds none of the programs it brings, and nothing the script says it is seen by is there.
export async function lost(
    context: Context,
    machine: Machine,
    one: Kept & { readonly brings: readonly string[] },
): Promise<boolean> {
    if (way(one.method) !== 'script' || one.brings.length === 0) {
        return false;
    }
    for (const manager of one.brings) {
        if (!(await absent(context, machine, manager))) {
            return false;
        }
    }
    return !(await created(context, machine, one));
}

// invariant: an item kept by a manager the policy now forbids, a `deny` of it or a `via` to another, that would run a
// step refuses the whole plan: the forbidden manager never acts, no second one installs a copy, and the item moves only
// once the owner removes it and applies (ADR-022). One that would run no step refuses nothing.
export function forbids(one: Kept, steps: boolean): void {
    if (!steps || one.forbidden === undefined) {
        return;
    }
    const picks = one.moves === undefined || one.moves === '' ? 'none' : one.moves;
    throw heldForbidden.of(
        `${one.name}: held by ${way(one.method)}; ${one.forbidden}, and the policy now picks ${picks}: remove it, then apply`,
    );
}

async function holdsAll(context: Context, machine: Machine, one: Method): Promise<boolean> {
    return one.names.every(await heldOf(context, machine, one.manager));
}

// invariant: an item no record holds is held by a manager that keeps records (apt, Homebrew's formulae or casks) when
// that manager is the system's and, asked as a settle asks it (`heldOf`: `dpkg-query`, `brew list`), already holds
// every name its way installs, read once per plan as the user: installed by hand, the item stays there as a recorded
// one does, and a policy never installs a second copy beside it (decided question 8: a preference never reinstalls a
// machine). The manager the policy picks (`picked`) is not asked: if it holds the item, it is already the one that
// keeps it, so a plan where the system's own manager wins asks nothing more of the machine.
export async function handHeld(
    context: Context,
    ways: readonly Method[],
    given: {
        readonly machine: Machine;
        readonly system: System;
        readonly seen: Map<string, Promise<boolean>>;
        readonly picked: string;
    },
): Promise<string | undefined> {
    for (const one of ways) {
        if (
            one.manager === given.picked ||
            providerOf(one.manager)?.records !== true ||
            !given.system.ways.includes(one.manager) ||
            one.names.length === 0
        ) {
            continue;
        }
        const key = `${one.manager} holds ${one.names.join(' ')}`;
        const holds = given.seen.get(key) ?? holdsAll(context, given.machine, one);
        given.seen.set(key, holds);
        if (await holds) {
            return one.manager;
        }
    }
    return undefined;
}
