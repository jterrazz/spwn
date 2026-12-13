import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Present } from '../../../../plugin/manifest.ts';
import { heldForbidden } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import type { Method, System } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: which of the names given the machine holds, as the manager of a way confirms it now, each asked once in the
// order given; none for a way that keeps no record. apt holds a name only when dpkg-query answers it with a version,
// never one it knows of with none. Homebrew holds a cask or a formula its list of that way names, every formula poured
// for another among them. A list of Homebrew that cannot be read rejects.
export async function heldOf(
    context: Context,
    machine: Machine,
    given: string,
    names: readonly string[],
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
    const held = new Set<string>();
    if (given === 'apt') {
        for (const name of new Set(names)) {
            const ran = await machine
                .run(context, 'dpkg-query', '--show', format, name)
                .catch(() => undefined);
            if (ran?.exit === 0 && ran.output.trim() !== '') {
                held.add(name);
            }
        }
    }
    return (name) => held.has(name);
}

// value: a plugin of a plan as what holds it is read: its name, the method chosen for the machine, and, for an item
// kept where it was installed, the manager the policy now picks and what in the policy forbids the kept one.
type Kept = {
    readonly name: string;
    readonly method: Method;
    readonly moves?: string | undefined;
    readonly forbidden?: string | undefined;
};

// value: the words that ask, as the user and reading only, whether a path is on the machine, as a file (`-e`), a
// folder (`-d`) or a program (`-x`): one written from the home (`~/`) is read under the user's `$HOME`, by the shell
// named from the root (plan amendment 204); `places.ts` refuses every other path that is not absolute.
export function pathProbe(flag: '-d' | '-e' | '-x', path: string): readonly string[] {
    return path.startsWith('~/')
        ? ['/bin/sh', '-c', `test ${flag} "$HOME/$1"`, 'sh', path.slice('~/'.length)]
        : ['test', flag, path];
}

// value: the words that ask whether the path a script creates is on the machine.
export function createdProbe(path: string): readonly string[] {
    return pathProbe('-e', path);
}

// invariant: an app that says how it is seen (`present:`) is seen on the machine, as the user and reading only, by its
// command in one of its folders, by one of its folders alone, or by its command on the user's PATH, each asked of the
// shell named from the root, as the probe of a script's path is (`pathProbe`, plan amendment 204): a command run before
// the owner's consent never takes a `sh` the PATH finds first.
export async function presentOn(
    context: Context,
    present: Present,
    machine: Machine,
): Promise<boolean> {
    const { command, paths } = present;
    const asked =
        paths === undefined
            ? [['/bin/sh', '-c', 'command -v "$1"', 'sh', command ?? '']]
            : paths.map((path) =>
                  command === undefined
                      ? pathProbe('-d', path)
                      : pathProbe('-x', `${path}/${command}`),
              );
    for (const argv of asked) {
        const ran = await machine.run(context, ...argv).catch(() => undefined);
        if (ran?.exit === 0) {
            return true;
        }
    }
    return false;
}

// value: whether an app that says how it is seen is seen on the machine; never one that says nothing of it.
export async function seenBy(
    context: Context,
    present: Present | undefined,
    machine: Machine,
): Promise<boolean> {
    return present !== undefined && (await presentOn(context, present, machine));
}

// invariant: a script whose path it `creates` is already on the machine has been run, by hand or by another, so where
// no record holds it, it plans no step and begins no record, as a tool Bun's globals hold does; the probe only reads,
// as the user (`test -e`). Its `check:` is not run here: it is a command of the plugin's source, and running one before
// the owner's consent waits on the security read of L5.
export async function created(context: Context, machine: Machine, one: Kept): Promise<boolean> {
    const { creates } = one.method;
    if (way(one.method) !== 'script' || creates === undefined || creates === '') {
        return false;
    }
    const ran = await machine.run(context, ...createdProbe(creates)).catch(() => undefined);
    return ran?.exit === 0;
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
