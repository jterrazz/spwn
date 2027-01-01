import { changed } from '../../../../kernel/confirmation/known.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Page, Machine as Shown } from '../../contract/documents.ts';
import { moved, strange, unproved } from '../../contract/guests.ts';
import type { CreateInput, EditInput } from '../../contract/inputs.ts';
import {
    badMount,
    badNetwork,
    crowded,
    hostFailed,
    interrupted,
    lowSpace,
    noImage,
    noKey,
    noMachine,
    resizeRunning,
    running,
    smallDisk,
    taken,
    unasked,
    unlocked,
    unpinned,
    unreached,
    unready,
} from '../../contract/modes.ts';
import { sized } from '../domain/defaults.ts';
import { mounts } from '../domain/machine.ts';
import type { Machine, Order, Size } from '../domain/machine.ts';
import { idFor, named, unheld } from '../domain/name.ts';
import { networked } from '../domain/network.ts';
import type { Networking } from '../domain/network.ts';

// invariant: a create's folders, then its network, are read before anything is asked of the host.
function connections(
    input: Pick<CreateInput, 'mount' | 'network'>,
    unshared: readonly string[],
): { readonly mounts: readonly string[]; readonly network: Networking } {
    return { mounts: mounts(input.mount, unshared), network: networked(input.network) };
}

// value: an edit as it was read: the machine, the name and the size it is to have, and whether the host is asked for
// that size.
export type Editing = {
    readonly machine: Machine;
    readonly name: string;
    readonly resizes: boolean;
    readonly size: Size;
};

// value: the refusals a host says in the words of this brick, which are answered as they are.
const said = new Set(
    [
        taken,
        noImage,
        noMachine,
        moved,
        running,
        lowSpace,
        smallDisk,
        badMount,
        badNetwork,
        crowded,
        interrupted,
        noKey,
        unlocked,
        unpinned,
        unreached,
        unready,
        strange,
        unproved,
        changed,
    ].map((mode) => mode.code),
);

// invariant: a host that refuses in the words of this brick says so in its own words; any other failure of the host
// is the host's.
function hosted(name: string, error: unknown): FailureError {
    const known = held(error);
    return known !== undefined && said.has(known.mode.code)
        ? known
        : hostFailed.because(name, error);
}

// invariant: a guest can start after the fleet read. Keep the edit advice when the host catches it.
export function resizeFailure(name: string, error: unknown): FailureError {
    const failure = hosted(name, error);
    return failure.mode.code === running.code ? resizeRunning.of(name) : failure;
}

// value: what the host answered to an ask about the machine of that name, its failure said as `hosted` says it.
export async function hosting<T>(name: string, asked: Promise<T>): Promise<T> {
    try {
        return await asked;
    } catch (error) {
        throw hosted(name, error);
    }
}

// value: the systems a face can name. A machine still being made is recorded under a word that is neither.
const systems = new Set(['linux', 'macos']);

// value: a machine as the wire writes it, a disk of none, a machine kept and a system not known leaving their keys out.
export function shown(machine: Machine): Shown {
    return {
        id: machine.id,
        name: machine.name,
        state: machine.state,
        ...(machine.disk === undefined || machine.disk === 0 ? {} : { disk: machine.disk }),
        ...(machine.ephemeral === true ? { ephemeral: true } : {}),
        ...(systems.has(machine.system ?? '') ? { system: machine.system } : {}),
        ...(machine.maker === undefined ? {} : { maker: machine.maker }),
    };
}

// value: a page as the wire writes it, its keys in the order its document declares them, a code left out when empty.
export function ordered(page: Page): Page {
    return {
        id: page.id,
        title: page.title,
        icon: page.icon,
        order: page.order,
        pattern: page.pattern,
        call: page.call,
        ...(page.code === undefined || page.code === '' ? {} : { code: page.code }),
    };
}

// value: whether a size asks anything of the host.
export function sizes(size: Size): boolean {
    return size.cpus !== 0 || size.memory !== 0 || size.disk !== 0;
}

// invariant: an edit that gives no name and no size is refused, by its plan as by itself.
export function changes(name: string, input: EditInput): void {
    if ([input.name, input.cpus, input.memory, input.disk].every((asked) => asked === '')) {
        throw unasked.of(name);
    }
}

export { sized };

export async function asking(
    input: CreateInput,
    unshared: readonly string[],
    list: (name: string) => Promise<readonly Machine[]>,
): Promise<Order> {
    const name = named(input.name);
    const size = sized(input.cpus, input.memory, input.disk);
    const wanted = connections(input, unshared);
    const fleet = await list(name);
    unheld(fleet, name, '');
    return {
        ephemeral: input.ephemeral === 'true',
        id: idFor(fleet, [], name),
        image: input.image,
        ...wanted,
        name,
        size,
    };
}
