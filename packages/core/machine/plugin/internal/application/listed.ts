import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { stepFailed } from '../../contract/modes.ts';
import { holdsName, listsName, providerOf } from '../domain/providers/registry.ts';
import { inC } from '../domain/spoken.ts';

// value: the most of a shell's own first line of error a refusal repeats.
const mostWords = 240;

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
        const [first = ''] = words;
        const named = words[3] ?? first;
        const shell = first === '/bin/sh';
        const why = shell ? (ran.errors ?? '').split('\n')[0]?.trim().slice(0, mostWords) : '';
        const says = `cannot read package inventory with ${shell ? named : (first.split('/').at(-1) ?? first)}`;
        throw stepFailed.of((why ?? '') === '' ? says : `${says}: ${why ?? ''}`);
    }
    return ran.output;
}

// value: what is on the machine by a manager: a name it holds for Spwn or its owner, and, before an install, any copy
// that is there at the version given, whoever put it there.
export type Inventory = {
    readonly installed: (name: string) => boolean;
    readonly known: (name: string, version?: string) => boolean;
    // value: a name as each version its manager holds for it, for a manager of several; the name alone otherwise.
    readonly whole?: (name: string) => readonly string[];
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
        whole: (name) => {
            const meeting = names.filter((one) => globals.meets?.(one, name) === true);
            return meeting.length === 0 ? [name] : meeting;
        },
        known: (name, version) =>
            installed(name) || (version !== undefined && there?.(listed, name, version) === true),
    };
}
