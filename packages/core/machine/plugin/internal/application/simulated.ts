import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { stepFailed, stillRequired, widens } from '../../contract/modes.ts';
import { broughtWith, remembering } from '../domain/brought.ts';
import { aptGet } from '../domain/pathed.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { needing, simulation, users, widened } from '../domain/simulation.ts';
import { inC } from '../domain/spoken.ts';
import type { Exact } from './exact.ts';

async function asked(
    context: Context,
    machine: Machine,
    record: Install,
    words: readonly string[],
): Promise<string> {
    const ran = await machine.run(context, ...inC(words)).catch(() => undefined);
    if (ran?.exit !== 0) {
        throw stepFailed.of(
            `${record.plugin}: ${words.join(' ')} (exit ${String(ran?.exit ?? 0)})`,
        );
    }
    return ran.output;
}

// value: whether apt says that every other package a removal would take came with the ones it names, and with nothing
// else; an answer that cannot be read says no.
export async function brought(
    context: Context,
    machine: Machine,
    taken: readonly string[],
    wider: readonly string[],
): Promise<boolean> {
    const words = ['/bin/sh', '-c', remembering, 'apt', ...taken, ...wider];
    const ran = await machine.run(context, ...inC(words)).catch(() => undefined);
    return ran?.exit === 0 && broughtWith(ran.output, taken, wider);
}

// invariant: a removal never widens: what the manager's simulation would take besides the names refuses it first, but
// for the packages that came with them (`allows`), which are answered so the step names each. A
// formula's removal asks Homebrew which formulae and casks the machine holds need it, and one that another needs is
// refused by their names before any step, its record kept: Homebrew would refuse the uninstall itself.
export async function simulated(
    context: Context,
    machine: Machine,
    { record, taken }: { readonly record: Install; readonly taken: readonly string[] },
    allows: (wider: readonly string[]) => Promise<boolean>,
): Promise<readonly string[]> {
    let along: readonly string[] = [];
    const simulating = simulation(record.way, taken);
    if (simulating.length > 0) {
        const wider = widened(await asked(context, machine, record, simulating), taken);
        along = wider;
        if (wider.length > 0 && !(await allows(wider))) {
            throw widens.of(`${record.plugin}: ${wider.join(', ')}`);
        }
    }
    const asking = users(record.way, taken);
    if (asking.length > 0) {
        const needed = needing(await asked(context, machine, record, asking));
        if (needed.length > 0) {
            throw stillRequired.of(
                `${record.plugin}: ${taken.join(', ')} is required by ${needed.join(', ')}, which the machine holds`,
            );
        }
    }
    return along;
}

// invariant: a manager that finds a command of the same name says so and installs nothing: its reason is passed on, and
// never the word it gives to write over it. apt installs or upgrades nothing that needs another package removed. Asked again as the user, it names
// what stands in the way.
export async function inTheWay(
    context: Context,
    machine: Machine,
    act: { readonly plugin: string; readonly exact?: Exact },
    done: Ran,
): Promise<Error | undefined> {
    const taken =
        act.exact && providerOf(act.exact.way)?.taken?.(`${done.output}\n${done.errors ?? ''}`);
    if (act.exact !== undefined && taken !== undefined) {
        const { name, way } = act.exact;
        return stepFailed.of(
            `${act.plugin}: ${way} installed nothing for ${name}, because a command it brings is already there and is not its own: ${taken}. Remove or rename it yourself, then try again`,
        );
    }
    if (act.exact?.way !== 'apt') {
        return undefined;
    }
    const { name, version } = act.exact;
    const ran = await machine
        .run(context, ...inC([aptGet, '-s', 'install', `${name}=${version}`]))
        .catch(() => undefined);
    const wider = widened(ran?.output ?? '', [name]).join(', ');
    return wider === ''
        ? undefined
        : stepFailed.of(
              `${act.plugin}: nothing was installed for ${name}, because apt would have to remove ${wider}. Remove it yourself first if you no longer want it`,
          );
}
