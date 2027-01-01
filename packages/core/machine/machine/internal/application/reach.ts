import { calledBy } from '../../../../kernel/call/caller.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { sharedHostKey } from '../../contract/alike.ts';
import type { Reached } from '../../contract/documents.ts';
import type { ExecInput, MachineInput } from '../../contract/inputs.ts';
import { badCommand, elsewhere, hostFailed, unpinned } from '../../contract/modes.ts';
import { runs } from '../domain/made.ts';
import { guestNamed } from '../domain/name.ts';
import type { Machines } from './machines.ts';

async function asked<T>(name: string, answer: Promise<T>): Promise<T> {
    try {
        return await answer;
    } catch (error) {
        throw hostFailed.because(name, error);
    }
}

// invariant: a machine is reached only when it is one of this Mac, runs, and has a host key pinned: a machine of
// another Mac (`mac/machine`) is refused by that Mac's name, since its machines trust that Mac's key alone, unless a
// machine of this Mac has that very name. A machine is called by its id or its name, found among those of this Mac
// before any pin, and answered by its id alone, so no word ssh reads as an option is ever handed on. Spwn's own ssh
// files are written again before the answer, so the configuration the owner's ssh reads holds the machine; a machine
// that asks reads none of them, so it is told the host key instead and writes nothing on the Mac. That key must be of
// this machine alone, since the login the agent signs is told from another only by it.
async function reach(machines: Machines, context: Context, raw: string): Promise<Reached> {
    const slash = raw.indexOf('/');
    if (slash !== -1 && guestNamed(await machines.known(context, raw), raw) === undefined) {
        throw elsewhere.of(raw.slice(0, slash));
    }
    const machine = await machines.machine(context, raw);
    runs(machine);
    const r = machines.reaching;
    const fingerprint = await asked(machine.name, r.pinned(context, machine.id));
    if (fingerprint === '') {
        throw unpinned.of(machine.name);
    }
    if (calledBy(context) !== undefined) {
        const hostKey = await asked(machine.name, r.hostKey(context, machine.id));
        if (await asked(machine.name, r.keyShared(context, hostKey))) {
            throw sharedHostKey.of(machine.name);
        }
        const address = await asked(machine.name, r.address(context, machine.id));
        return { address, config: '', hostKey, machine: machine.id };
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
