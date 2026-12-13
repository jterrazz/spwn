import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { heldForbidden } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';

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
