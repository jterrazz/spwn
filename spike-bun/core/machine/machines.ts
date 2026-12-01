import { bind, text } from '../kernel/call.js';
import type { Declaration, Handler } from '../kernel/call.js';
import { of } from '../kernel/failure.js';
import type { Mode } from '../kernel/failure.js';

export type Machine = { name: string; state: string };

export const NoMachine: Mode = {
    code: 'machine.no-machine',
    repair: 'run `machines list` to read the names',
    type: 'not-found',
    when: 'this host has no machine of that name',
};

export const Released: Mode = {
    code: 'machine.released',
    repair: 'do it from the released Spwn, which runs the machines of this Mac',
    type: 'refused',
    when: 'this machine is still run by the released Spwn',
};

export const HostFailed: Mode = {
    code: 'machine.host-failed',
    repair: 'check that `machines list` answers, then run it again',
    type: 'failed',
    when: 'what runs the machines on this host did not answer as expected',
};

const life = [NoMachine, Released, HostFailed];

export const Start: Declaration<Machine> = {
    acts: true,
    errors: life,
    example: 'machines start dev',
    inputs: [{ argument: true, help: 'the machine', name: 'machine' }],
    name: 'machines.start',
    summary: 'Start a machine that is stopped.',
};

export const Stop: Declaration<Machine> = {
    confirm: (input) => `what runs on the machine ${text(input, 'machine')} and was not saved`,
    errors: life,
    example: 'machines stop dev --yes',
    inputs: [{ argument: true, help: 'the machine', name: 'machine' }],
    name: 'machines.stop',
    summary: 'Stop a machine that runs, its disk kept.',
};

export const Delete: Declaration<Machine> = {
    confirm: (input) => `the machine ${text(input, 'name')}, its disk and everything on it`,
    errors: life,
    example: 'machines delete dev --confirm dev',
    inputs: [{ argument: true, help: 'the machine', name: 'name' }],
    name: 'machines.delete',
    names: 'name',
    summary: 'Delete a machine and its disk, for good.',
};

// value: the machines of this host as the released Spwn says them, each with whether it still runs it.
export type Fleet = ReadonlyMap<string, { readonly held: boolean; readonly state: string }>;

// invariant: the life of a machine the released Spwn runs is the released Spwn's: every act on one is refused before
// anything runs. This trial composes no hypervisor, so an act on any other machine fails as a host that did not
// answer.
export function machines(fleet: Fleet): Handler[] {
    const act = (name: string): Machine => {
        const found = fleet.get(name);
        if (found === undefined) {
            throw of(NoMachine, name);
        }
        if (found.held) {
            throw of(Released, name);
        }
        throw of(HostFailed, name);
    };
    return [
        bind(Start, (_asked, input) => act(text(input, 'machine'))),
        bind(Stop, (_asked, input) => act(text(input, 'machine'))),
        bind(Delete, (_asked, input) => act(text(input, 'name'))),
    ];
}
