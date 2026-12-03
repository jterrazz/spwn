import type { Extension } from '../../../../extension/extension.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Values } from '../../../../kernel/configuration/configuration.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { admittedFor } from '../../../device/contract/presented.ts';
import { entries, homeless, noMachine, plan, refused, root } from '../../../host/host.ts';
import { noDoor, rootRefused } from '../../../system/contract/errors.ts';
import type { RootPort } from '../../../system/contract/root.ts';
import type { Switches } from './switches.ts';

// value: the one port of root of a machine, reached through the handle the engine opened on it.
export type Port = (context: Context, machine: Machine) => Promise<RootPort>;

// value: the machines as a part of the program meets them: whether one is there, and a command run on one, each
// refused in the words of the space that gave them; with no space, no machine is there.
export type Fleet = {
    readonly locate: (context: Context, machine: string) => Promise<void>;
    readonly run: (context: Context, machine: string, command: readonly string[]) => Promise<Ran>;
};

// value: the machine a part of the program is handed: its name, a way to run a command on it, the entries its kinds
// ship, whether it is on there, the process the engine runs as when it runs on that machine, the values of the one
// section of the configuration that part declared, and the one port of root of the machine, none when no space hands
// one. The histories and the files of a home are handed by the engine that holds them; this engine holds none yet, so
// the handle refuses each in the words of what it lacks.
// invariant: root is asked only by This Mac's own engine: a far call a paired device asked never reaches the port,
// whatever plan it names, and nothing is asked or run.
export type Handed = {
    readonly fleet: Fleet;
    readonly machine: string;
    readonly of: Extension;
    readonly port: Port | undefined;
    readonly process: number;
    readonly switches: Switches;
    readonly values: Values;
};

export function handle(given: Handed): Machine {
    const { fleet, machine, of, port } = given;
    const unkept = async (name: string): Promise<never> =>
        await Promise.reject(
            refused.of(`${of.name}: the history ${name}: this engine keeps no history`),
        );
    const opened: Machine = {
        configuration: () => given.values,
        engine: () => (machine === thisMac ? given.process : 0),
        entries: async (context, kind) => {
            const declared = (of.kinds ?? []).find((one) => one.name === kind);
            return declared === undefined ? [] : await entries(context, declared, undefined);
        },
        guest: () => machine !== thisMac,
        history: async (_context, name) => await unkept(name),
        home: async () => await Promise.reject(homeless.of(machine)),
        installed: async () => await Promise.reject(noDoor.of(machine)),
        name: () => machine,
        read: async () => await Promise.reject(noDoor.of(machine)),
        remember: async (_context, name) => {
            await unkept(name);
        },
        remove: async () => {
            await Promise.reject(noDoor.of(machine));
        },
        root: async (context, name) => {
            if (admittedFor(context) !== undefined) {
                throw rootRefused.of(
                    `${machine}: root is asked only on This Mac's own engine, never by a paired device`,
                );
            }
            const declared = plan(of, name);
            if (port === undefined || declared === undefined) {
                throw rootRefused.of(machine);
            }
            return await root(context, await port(context, opened), declared);
        },
        run: async (context, ...command) => await fleet.run(context, machine, command),
        turn: async (context, on) => await given.switches.own(context, machine, of.name, on),
        turnedOn: async (context) => await given.switches.turnedOn(context, machine, of.name),
    };
    return opened;
}

// value: the machines when no space gave them: none is there, and nothing runs.
export const noFleet: Fleet = {
    locate: async (_context, machine) => {
        await Promise.reject(noMachine.of(machine));
    },
    run: async (_context, machine) => await Promise.reject(noMachine.of(machine)),
};
