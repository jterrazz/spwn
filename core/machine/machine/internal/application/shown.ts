import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Page, Machine as Shown } from '../../contract/documents.ts';
import type { CreateInput } from '../../contract/inputs.ts';
import {
    badMount,
    badNetwork,
    badSize,
    crowded,
    hostFailed,
    lowSpace,
    noImage,
    noMachine,
    resizeRunning,
    running,
    smallDisk,
    taken,
    unlocked,
    unpinned,
    unreached,
} from '../../contract/modes.ts';
import { gigabytes, megabytes, mounts } from '../domain/machine.ts';
import type { Machine, Size } from '../domain/machine.ts';
import { networked } from '../domain/network.ts';
import type { Networking } from '../domain/network.ts';

// invariant: a create's folders, then its network, are read before anything is asked of the host.
export function asking(
    input: Pick<CreateInput, 'mount' | 'network'>,
    unshared: readonly string[],
): { readonly mounts: readonly string[]; readonly network: Networking } {
    return { mounts: mounts(input.mount, unshared), network: networked(input.network) };
}

// value: the refusals a host says in the words of this brick, which are answered as they are.
const said = new Set(
    [
        taken,
        noImage,
        noMachine,
        running,
        lowSpace,
        smallDisk,
        badMount,
        badNetwork,
        crowded,
        unlocked,
        unpinned,
        unreached,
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

// value: a machine as the wire writes it, a disk of none and a machine kept leaving their keys out.
export function shown(machine: Machine): Shown {
    return {
        id: machine.id,
        name: machine.name,
        state: machine.state,
        ...(machine.disk === undefined || machine.disk === 0 ? {} : { disk: machine.disk }),
        ...(machine.ephemeral === true ? { ephemeral: true } : {}),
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

// value: a count of processors as Go's `strconv.Atoi` reads it: digits with a sign before them at most, within an int.
function atoi(raw: string): number | undefined {
    return /^[+-]?[0-9]+$/u.test(raw) && Number.isSafeInteger(Number(raw))
        ? Number(raw)
        : undefined;
}

// invariant: a size is read before anything is asked of the host, so a size that does not read changes nothing.
export function sized(cpus: string, memory: string, given: string): Size {
    const processors = cpus === '' ? 0 : atoi(cpus);
    if (processors === undefined || (cpus !== '' && processors < 1)) {
        throw badSize.of(cpus);
    }
    return { cpus: processors, disk: gigabytes(given), memory: megabytes(memory) };
}

// value: whether a size asks anything of the host.
export function sizes(size: Size): boolean {
    return size.cpus !== 0 || size.memory !== 0 || size.disk !== 0;
}
