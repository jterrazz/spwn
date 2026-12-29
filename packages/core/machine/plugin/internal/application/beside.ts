import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { stepFailed } from '../../contract/modes.ts';
import { providerOf } from '../domain/providers/registry.ts';
import type { Why } from '../domain/reasons.ts';
import { inC } from '../domain/spoken.ts';
import { listedAsGlobal } from './listed.ts';
import type { Exact } from './plan.ts';

// value: whether a manager that can touch the packages beside the one it is asked for (`refuses`) would leave them.
async function agrees(context: Context, machine: Machine, way: string): Promise<boolean> {
    if (providerOf(way)?.globals?.refuses === undefined) {
        return true;
    }
    return await listedAsGlobal(context, machine, way)
        .then(() => true)
        .catch(() => false);
}

// invariant: Bun may list nothing while its folders stand, so a copy it cannot show is not said to be missing while its
// own files do not agree. A manager that does not answer says nothing of them.
export async function whyBeside(
    context: Context,
    machine: Machine,
    way: string,
    why: undefined | Why,
): Promise<undefined | Why> {
    const globals = why === 'unreadable' ? providerOf(way)?.globals : undefined;
    if (globals?.refuses === undefined) {
        return why;
    }
    const ran = await machine.run(context, ...inC(globals.asks)).catch(() => undefined);
    return ran?.exit === 0 && globals.refuses(ran.output) !== undefined ? 'apart' : why;
}

// value: why a package cannot be said to take no command that is there as something else; none when it takes none.
type Crowd = { readonly says: string; readonly why: 'closed' | 'crowded' | 'unclear' | 'unlinked' };

async function crowded(
    context: Context,
    machine: Machine,
    { name, version, way }: Exact,
): Promise<Crowd | undefined> {
    const commands = providerOf(way)?.commands;
    if (commands === undefined) {
        return undefined;
    }
    const read = async (words: readonly string[]): Promise<string | undefined> => {
        const ran = await machine.run(context, ...inC(words)).catch(() => undefined);
        return ran?.exit === 0 ? ran.output : undefined;
    };
    const said = await read(commands.asks(name, version));
    const brought = said === undefined ? undefined : commands.brings(name, said);
    if (brought === undefined) {
        return { says: `${way} does not say which commands it brings`, why: 'unclear' };
    }
    const there = brought.length === 0 ? '' : await read(commands.there(name, brought));
    if (there === undefined) {
        return { says: `${way} does not say which commands are there`, why: 'unclear' };
    }
    const folder = commands.closed(there);
    if (folder !== undefined) {
        return { says: `${way} cannot write its folder of commands, ${folder}`, why: 'closed' };
    }
    if (commands.unlinked(there)) {
        return {
            says: `${way} gives it a command, and nothing can be written in ~/.local/bin, where a shell finds it`,
            why: 'unlinked',
        };
    }
    const taken = commands.taken(there);
    if (taken.length === 0) {
        return undefined;
    }
    const says =
        taken.length === 1
            ? `the command ${taken.join('')} is already there as something else, and ${way} would replace it`
            : `the commands ${taken.join(', ')} are already there as something else, and ${way} would replace them`;
    return { says, why: 'crowded' };
}

// invariant: an update by a manager that links its commands never takes one from another package or a file of the
// person, and never runs while the manager's own files would have it move or remove the packages beside it.
export async function besideOf(
    context: Context,
    machine: Machine,
    exact: Exact,
): Promise<undefined | Why> {
    if (!(await agrees(context, machine, exact.way))) {
        return 'apart';
    }
    const crowd = await crowded(context, machine, exact);
    return crowd?.why;
}

// invariant: the same, for an install: nothing is run, and the refusal names the command.
export async function takesNone(
    context: Context,
    machine: Machine,
    plugin: string,
    exact: Exact,
): Promise<void> {
    const crowd = await crowded(context, machine, exact);
    if (crowd !== undefined) {
        throw stepFailed.of(
            `${plugin}: nothing was installed for ${exact.name}, because ${crowd.says}${crowd.why === 'crowded' ? '. Move what you no longer want away yourself, then plan again' : ''}`,
        );
    }
}
