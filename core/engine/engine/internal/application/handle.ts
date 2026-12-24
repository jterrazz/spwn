import type { Extension } from '../../../../extension/extension.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Home, Machine, Ran, Traits, Upheld } from '../../../../extension/machine.ts';
import type { Values } from '../../../../kernel/configuration/configuration.ts';
import { clean } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Mark } from '../../../../kernel/secret/mark.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import {
    entries,
    homeless,
    home as hostHome,
    keeps,
    noMachine,
    plan,
    root,
} from '../../../host/host.ts';
import { noDoor, rootRefused } from '../../../system/contract/errors.ts';
import type { Files } from '../../../system/contract/files.ts';
import type { RootPort } from '../../../system/contract/root.ts';
import { guestDoor, guestHome } from './door.ts';
import type { Histories, Place } from './gateway/histories.ts';
import { keptBy, unkept } from './keeping.ts';
import type { Upholding } from './spaces.ts';
import type { Switches } from './switches.ts';

// value: the one port of root of a machine, reached through the handle the engine opened on it.
export type Port = (context: Context, machine: Machine) => Promise<RootPort>;

// value: the machines as a part of the program meets them: the id of the one a word names, its name or its id in any
// case, and a command run on one, each refused in the words of the space that gave them, and the address This Mac
// reaches one at, as its hypervisor says it; with no space, no machine is there, and none has an address.
export type Fleet = {
    readonly address: (context: Context, machine: string) => Promise<string>;
    readonly locate: (context: Context, machine: string) => Promise<string>;
    readonly run: (
        context: Context,
        machine: string,
        command: readonly string[],
        input?: Value,
    ) => Promise<Ran>;
    readonly upheld: Upholding['upheld'];
};

// value: the machine a part of the program is handed: its name, a way to run a command on it, the entries its kinds
// ship, whether it is on there, the process the engine runs as when it runs on that machine, the engine's one clock,
// the values of the one section of the configuration that part declared, the histories of the memory, the home of
// This Mac, as the engine opened it once, none when the engine was handed no home, and the one port of root of the
// machine, none when no space hands one. Its histories are kept under its creation, so a machine made again under
// its name reads none of the ones of the machine deleted (plan amendment 206). The files of a guest's home, and the
// home itself, are reached through the guest's own commands (`guestDoor`, `guestHome`, plan amendment 159); This
// Mac's plain files are not yet, so the handle refuses each there in the words of what it lacks. Root is asked of
// the port alone, which refuses a far call a paired device asked (`rooted`).
export type Handed = {
    readonly creation: string;
    readonly facts: Traits;
    readonly fleet: Fleet;
    readonly histories: Histories;
    readonly homed: (() => Promise<Home>) | undefined;
    readonly machine: string;
    readonly mark: Mark;
    readonly now: () => Date;
    readonly of: Extension;
    readonly port: Port | undefined;
    readonly process: number;
    readonly switches: Switches;
    readonly values: Values;
};

// invariant: This Mac's home is the one the engine opened through the door of its files; a guest's is its own commands
// (`guestHome`), so a machine the engine reaches by its commands is never reached through the files of this one; a home
// the engine cannot open is refused in the words of a machine with no home, with why.
async function homeOf(given: Handed): Promise<Home> {
    if (given.machine !== thisMac) {
        return guestHome(
            given.machine,
            async (context, command) => await given.fleet.run(context, given.machine, command),
            given.creation,
        );
    }
    if (given.homed === undefined) {
        throw homeless.of(given.machine);
    }
    try {
        return await given.homed();
    } catch (error) {
        throw homeless.because(given.machine, error);
    }
}

// value: the home of the account the engine is handed: its path, and the door opened on it when it is first asked.
export type Account = { readonly files: () => Promise<Files>; readonly path: string };

// invariant: the home of This Mac is opened once, through the door on the home the engine is handed, when a part
// first asks it; with no home, or a home that is no whole path (`place.clean`), no part is handed one.
export function homedOf(home: Account | undefined): (() => Promise<Home>) | undefined {
    if (home === undefined || !clean(home.path)) {
        return undefined;
    }
    const opening = async (): Promise<Home> => hostHome(home.path, await home.files());
    let door: Promise<Home> | undefined;
    return async () => {
        door ??= opening();
        return await door;
    };
}

// value: how a handle reads and turns the switch of its own extension on its machine.
function switching(
    given: Handed,
): Pick<Machine, 'fileNaming' | 'turn' | 'turnedHere' | 'turnedOn'> {
    const { machine, of, switches } = given;
    return {
        turn: async (context, on) => await switches.own(context, machine, of.name, on),
        fileNaming: async (context) => await switches.fileNaming(context, machine, of.name),
        turnedHere: async (context) => await switches.turnedHere(context, machine, of.name),
        turnedOn: async (context) => await switches.turnedOn(context, machine, of.name),
    };
}

export function handle(given: Handed): Machine {
    const { creation, fleet, machine, of, port } = given;
    const kept = (history: string): Place => ({
        history: `${of.name}.${history}`,
        machine: creation,
    });
    const run = async (context: Context, command: readonly string[]): Promise<Ran> =>
        await fleet.run(context, machine, command);
    const door = machine === thisMac ? undefined : guestDoor(machine, run);
    const opened: Machine = {
        address: async (context, name) =>
            name === thisMac ? '' : await fleet.address(context, name),
        configuration: () => given.values,
        engine: () => (machine === thisMac ? given.process : 0),
        facts: () => given.facts,
        entries: async (context, kind) => {
            const declared = (of.kinds ?? []).find((one) => one.name === kind);
            return declared === undefined ? [] : await entries(context, declared, undefined);
        },
        guest: () => machine !== thisMac,
        history: async (context, history) => {
            keeps(of, history);
            return await given.histories.read(context, kept(history));
        },
        home: async () => await homeOf(given),
        installed: async (context, path) =>
            door === undefined
                ? await Promise.reject(noDoor.of(machine))
                : await door.installed(context, path),
        installedEach: async (context, paths) =>
            door === undefined
                ? await Promise.reject(noDoor.of(machine))
                : await door.installedEach(context, paths),
        mark: (input) => given.mark(input),
        name: () => machine,
        now: () => given.now().toISOString(),
        read: async (context, folder, name) =>
            door === undefined
                ? await Promise.reject(noDoor.of(machine))
                : await door.read(context, folder, name),
        readEach: async (context, folder, names) =>
            door === undefined
                ? await Promise.reject(noDoor.of(machine))
                : await door.readEach(context, folder, names),
        remember: async (context, history, document) => {
            const most = keeps(of, history);
            await given.histories.append(context, kept(history), document, most);
        },
        remove: async (context, folder, name) => {
            await (door === undefined
                ? Promise.reject(noDoor.of(machine))
                : door.remove(context, folder, name));
        },
        root: async (context, name) => {
            const declared = plan(of, name);
            if (port === undefined || declared === undefined) {
                throw rootRefused.of(machine);
            }
            return await root(context, await port(context, opened), declared);
        },
        run: async (context, ...command) => await run(context, command),
        runGiven: async (context, input, ...command) =>
            await fleet.run(context, machine, command, input),
        ...switching(given),
        upheld: async (context, keep) => await upheldOf(context, given, keep),
    };
    return opened;
}

async function upheldOf(
    context: Context,
    given: Handed,
    keep: boolean | undefined,
): Promise<Upheld> {
    const { fleet, machine, of, switches } = given;
    if (machine === thisMac) {
        return { ...unkept, asked: false };
    }
    if (keep !== undefined) {
        await switches.chosen.approve(context, { machine, name: of.name }, keep);
    }
    return {
        ...(await fleet.upheld(context, machine, keep === true)),
        asked: await keptBy(switches, of.name)(context, machine),
    };
}

// value: the machines when no space gave them: none is there, and nothing runs.
export const noFleet: Fleet = {
    address: async () => await Promise.resolve(''),
    locate: async (_context, machine) => await Promise.reject(noMachine.of(machine)),
    run: async (_context, machine) => await Promise.reject(noMachine.of(machine)),
    upheld: async (_context, machine) => await Promise.reject(noMachine.of(machine)),
};
