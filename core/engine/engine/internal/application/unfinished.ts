import type { Ran } from '../../../../extension/machine.ts';
import { failed } from '../../../system/contract/errors.ts';

// value: an erase that could not finish, with the name what is left has now, which the guest says by a number alone, and
// the way out. Another folder that took the name meanwhile is whole there, and is never said to be a rest.
export function asideOf(machine: string, folder: string, { exit, output: told }: Ran): Error {
    const cut = folder.lastIndexOf('/') + 1;
    const number = /^\d+$/u.test(told) ? told : '<number>';
    const now = `${folder.slice(0, cut)}.${folder.slice(cut)}.erased.${number}`;
    if (exit === 87) {
        return failed.of(
            `${machine}: ${folder}: another folder took its name meanwhile and is whole at ~/${now}; give it its name back by hand`,
        );
    }
    return failed.of(
        `${machine}: ${folder}: what is left of it is ~/${now}; unmount what is mounted in it, then remove it by hand`,
    );
}

// value: why a move kept both once its copy landed, what that copy is, and what to do before it is moved again.
export const kept: ReadonlyMap<number, readonly [why: string, copy: string, first: string]> =
    new Map([
        [90, ['it changed as it was moved', 'a copy without that change', '']],
        [91, ['something was mounted in it as it was moved', 'its copy', 'unmount that, ']],
        [92, ['what is mounted in it could not be read once it was copied', 'its copy', '']],
    ]);

// value: a move that kept its source once its copy landed, with where both are and the way out: neither is removed,
// since the copy at its place may hold what another program wrote since.
export function bothKept(
    [machine, from = '', to = '']: readonly string[],
    [why, copy, first]: readonly [string, string, string],
): Error {
    return failed.of(
        `${machine}: ${from}: ${why}, so it is whole there still, and ~/${to} is ${copy}; ${first}move ~/${to} aside, then move ~/${from} again`,
    );
}
