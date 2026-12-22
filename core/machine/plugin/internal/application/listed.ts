import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { stepFailed } from '../../contract/modes.ts';
import { holdsName, listsName, providerOf } from '../domain/providers/registry.ts';
import { inC } from '../domain/spoken.ts';

export async function listing(
    context: Context,
    machine: Machine,
    ...words: string[]
): Promise<string> {
    const ran = await machine.run(context, ...inC(words)).catch((error: unknown) => {
        if (held(error) !== undefined) {
            throw error;
        }
        throw stepFailed.because('cannot read package inventory', error);
    });
    if (ran.exit !== 0) {
        const first = words[0] ?? '';
        const named = words[3] ?? first;
        throw stepFailed.of(
            `cannot read package inventory with ${first === '/bin/sh' ? named : first}`,
        );
    }
    return ran.output;
}

// value: what is on the machine by a manager: a name it holds for Spwn or its owner, and, before an install, any copy
// that is there at the version given, whoever put it there.
export type Inventory = {
    readonly installed: (name: string) => boolean;
    readonly known: (name: string, version?: string) => boolean;
};

// value: what a manager that lists its own globals holds. A name it keeps a part of and does not list is refused.
export async function listedAsGlobal(
    context: Context,
    machine: Machine,
    given: string,
): Promise<Inventory> {
    const globals = providerOf(given)?.globals;
    if (globals === undefined) {
        return { installed: () => false, known: () => false };
    }
    const listed = await listing(context, machine, ...globals.asks);
    const why = globals.refuses?.(listed);
    if (why !== undefined) {
        throw stepFailed.of(`nothing is done with ${given}: ${why}`);
    }
    const names = globals.names(listed);
    const broken = globals.broken?.(listed) ?? [];
    const installed = (name: string): boolean => {
        if (listsName(globals, broken, name)) {
            throw stepFailed.of(
                `${given} keeps a folder for ${name} and does not list it, so nothing is done with it. To remove what is left, run \`${given} tool uninstall ${name}\``,
            );
        }
        return holdsName(globals, names, name);
    };
    const { there } = globals;
    return {
        installed,
        known: (name, version) =>
            installed(name) || (version !== undefined && there?.(listed, name, version) === true),
    };
}
