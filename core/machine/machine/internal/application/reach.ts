import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Reached } from '../../contract/documents.ts';
import type { ExecInput, MachineInput } from '../../contract/inputs.ts';
import { badCommand, elsewhere, hostFailed, unpinned } from '../../contract/modes.ts';
import { runs } from '../domain/machine.ts';
import { identified } from '../domain/name.ts';
import type { Machines } from './machines.ts';

async function asked<T>(name: string, answer: Promise<T>): Promise<T> {
    try {
        return await answer;
    } catch (error) {
        throw hostFailed.because(name, error);
    }
}

// invariant: a machine is reached only when it is one of this Mac, runs, and has a host key pinned: a machine of
// another Mac (`mac/machine`) is refused by that Mac's name before anything is read, since its machines trust that
// Mac's key alone, and a machine is asked by its id alone, as ssh knows it (plan amendment 160), found among the
// machines of this Mac before any pin, so no word ssh reads as an option is ever handed on. Spwn's own ssh files are
// written again before the answer, so the configuration the owner's ssh reads holds the machine.
export async function reach(machines: Machines, context: Context, raw: string): Promise<Reached> {
    const slash = raw.indexOf('/');
    if (slash !== -1) {
        throw elsewhere.of(raw.slice(0, slash));
    }
    const machine = await machines.machine(context, identified(raw));
    runs(machine);
    const r = machines.reaching;
    const fingerprint = await asked(machine.name, r.pinned(context, machine.id));
    if (fingerprint === '') {
        throw unpinned.of(machine.name);
    }
    await asked(machine.name, r.spell(context));
    const address = await asked(machine.name, r.address(context, machine.id));
    return { machine: machine.id, address, config: r.config };
}

export async function ssh(
    machines: Machines,
    context: Context,
    input: MachineInput,
): Promise<Reached> {
    return await reach(machines, context, input.machine);
}

// invariant: a command reaches no machine when it is empty or a word of it holds a NUL, which no shell carries; its
// words are never read here, and cross to the machine one word each.
export async function exec(
    machines: Machines,
    context: Context,
    input: ExecInput,
): Promise<Reached> {
    const command = input.command ?? [];
    if (command.length === 0 || command.some((word) => word.includes('\0'))) {
        throw badCommand.of(input.machine);
    }
    return await reach(machines, context, input.machine);
}
