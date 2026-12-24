import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { alreadyThere } from '../../contract/needed.ts';
import { way } from '../domain/method.ts';
import { pathProbe } from './held.ts';
import type { Notice, Planned } from './planning.ts';
import type { Chosen } from './reading.ts';

// value: the command a path is, empty when it stands in no folder of programs.
function commandAt(path: string): string {
    return /\/bin\/(?<command>[^/]+)$/u.exec(path)?.groups?.command ?? '';
}

// value: where a command a plugin gives already is: the copy its shells find, or the file its script would write.
async function fileOf(
    context: Context,
    machine: Machine,
    { manifest, method, theirs }: Chosen,
): Promise<string | undefined> {
    if (theirs !== undefined || method === undefined || way(method) !== 'script') {
        return theirs;
    }
    const given = manifest.provides ?? [];
    for (const path of method.installedIf?.path ?? []) {
        if (given.includes(commandAt(path))) {
            const ran = await machine.run(context, ...pathProbe(path)).catch(() => undefined);
            if (ran?.exit === 0) {
                return path;
            }
        }
    }
    return undefined;
}

// invariant: a plugin a person names, whose command is there with no record of Spwn, plans no step, and the plan says
// which file stands there. What another plugin requires is met by it, and says nothing.
export async function occupied(
    context: Context,
    machine: Machine,
    chosen: readonly Chosen[],
    given: { readonly records: readonly Install[]; readonly wanted: readonly string[] },
): Promise<readonly Notice[]> {
    const taken: Notice[] = [];
    for (const one of chosen) {
        const { name } = one;
        const asked = given.wanted.includes(name) && !given.records.some((r) => r.plugin === name);
        const at = asked ? await fileOf(context, machine, one) : undefined;
        if (at !== undefined) {
            const says = `${name}: ${at} is already there, and Spwn has no record of installing it, so Spwn leaves it and installs nothing in its place. To have the copy Spwn installs, move ${at} away or remove it the way it was installed, then install ${name} again`;
            taken.push({ plugin: name, says });
        }
    }
    return taken;
}

// invariant: an install that would leave a command it was asked for to a file Spwn did not install is refused, whole.
export function vacant({ taken = [] }: Pick<Planned, 'taken'>): void {
    if (taken.length > 0) {
        throw alreadyThere.of(taken.map((one) => one.says).join('; '));
    }
}
