import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { InstalledIf } from '../../../../plugin/manifest.ts';
import { heldForbidden } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import type { Method, System } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Status}\n`].join('');

// value: what the manager recognizes before an install, including a package left unpacked or with residual
// configuration, and what it confirms installed. Repairing an existing package never makes it ours to remove.
type Inventory = {
    readonly installed: (name: string) => boolean;
    readonly known: (name: string) => boolean;
};

async function aptInventory(
    context: Context,
    machine: Machine,
    names: readonly string[],
): Promise<Inventory> {
    const known = new Set<string>();
    const installed = new Set<string>();
    for (const name of new Set(names)) {
        const ran = await machine
            .run(context, 'dpkg-query', '--show', format, name)
            .catch(() => undefined);
        if (ran?.exit === 0) {
            const status = ran.output.trim();
            if (status !== '' && !status.endsWith(' not-installed')) {
                known.add(name);
            }
            if (status === 'install ok installed') {
                installed.add(name);
            }
        }
    }
    return { installed: (name) => installed.has(name), known: (name) => known.has(name) };
}

export async function inventoryOf(
    context: Context,
    machine: Machine,
    given: string,
    names: readonly string[],
): Promise<Inventory> {
    if (given === 'apt') {
        return await aptInventory(context, machine, names);
    }
    const installed = await listedBy(context, machine, given);
    return { installed, known: installed };
}

export async function heldOf(
    context: Context,
    machine: Machine,
    given: string,
    names: readonly string[],
): Promise<(name: string) => boolean> {
    const inventory = await inventoryOf(context, machine, given, names);
    return inventory.installed;
}

// value: which of the names given the machine holds, as the manager of a way confirms it now, each asked once in the
// order given; none for a way that keeps no record. Homebrew holds a cask or a formula its list of that way names, every formula poured
// for another among them. The App Store holds an app whose id `mas list` begins a line with. A list of Homebrew or of
// the App Store that cannot be read rejects.
async function listedBy(
    context: Context,
    machine: Machine,
    given: string,
): Promise<(name: string) => boolean> {
    if (given === 'cask' || given === 'brew') {
        const listed = await machine.run(
            context,
            'brew',
            'list',
            given === 'brew' ? '--formula' : '--cask',
        );
        const kegs = listed.output.split(/\s+/u);
        return (name) => kegs.includes(name);
    }
    if (given === 'mas') {
        const listed = await machine.run(context, 'mas', 'list');
        const ids = new Set(listed.output.split('\n').map((line) => line.trim().split(/\s+/u)[0]));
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
// (`-e`): one written from the home (`~/`) is read under the user's `$HOME`, by the shell
// named from the root (plan amendment 204); `places.ts` refuses every other path that is not absolute.
export function pathProbe(path: string): readonly string[] {
    return path.startsWith('~/')
        ? ['/bin/sh', '-c', 'test -e "$HOME/$1"', 'sh', path.slice('~/'.length)]
        : ['test', '-e', path];
}

// invariant: an app or a script that says how it is seen (`installed-if:`) is seen on the machine, as the user and
// reading only: by its command on the user's PATH, or by its path, each asked of the shell named from the root, as
// the probe of a path is (`pathProbe`, plan amendment 204), so a command run before the owner's consent never takes a
// `sh` the PATH finds first. A `script` is a command of the plugin's source, and running one before the owner's
// consent waits on the security read of L5: it sees nothing yet.
export async function installedOn(
    context: Context,
    sign: InstalledIf,
    machine: Machine,
): Promise<boolean> {
    const { command, path } = sign;
    const asked =
        path === undefined
            ? command === undefined
                ? undefined
                : ['/bin/sh', '-c', 'command -v "$1"', 'sh', command]
            : pathProbe(path);
    if (asked === undefined) {
        return false;
    }
    const ran = await machine.run(context, ...asked).catch(() => undefined);
    return ran?.exit === 0;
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

// value: whether the manager of a way holds every name it installs, as a settle asks it; a list that cannot be read
// holds nothing.
async function holdsAll(context: Context, machine: Machine, one: Method): Promise<boolean> {
    try {
        const held = await heldOf(context, machine, one.manager, one.names);
        return one.names.every(held);
    } catch {
        return false;
    }
}

// invariant: an item no record holds is held by a manager that keeps records (apt, Homebrew's formulae or casks) when
// that manager is the system's and, asked as a settle asks it (`heldOf`: `dpkg-query`, `brew list`), already holds
// every name its way installs, read once per plan as the user: installed by hand, the item stays there as a recorded
// one does, and a policy never installs a second copy beside it (decided question 8: a preference never reinstalls a
// machine). The manager the policy picks (`picked`) is not asked: if it holds the item, it is already the one that
// keeps it, so a plan where the system's own manager wins asks nothing more of the machine. A list that cannot be read
// holds nothing.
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
