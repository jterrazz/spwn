import { only } from '../../../kernel/call/opened.ts';
import type { Opened, Spared } from '../../../kernel/call/opened.ts';
import type { Console, Copied, Deleted, Detail, Fleet, Machine, Reached } from './documents.ts';
import type {
    copyInput,
    createInput,
    editInput,
    execInput,
    fleetInput,
    logsInput,
    machineInput,
    nameInput,
    startInput,
} from './inputs.ts';

// invariant: a note may hold a path, and a title the name of the Mac.
function seen(one: Machine): Machine {
    return only(one, ['disk', 'ephemeral', 'id', 'maker', 'name', 'state', 'system']);
}

export const seenFleet: Opened<typeof fleetInput, Fleet> = {
    needs: 'machines:view',
    tells: ({ machines }) => ({
        machines: machines.filter((one) => one.kind === undefined).map(seen),
    }),
};

export const seenDetail: Opened<typeof nameInput, Detail> = {
    needs: 'machines:view',
    on: (input) => [input.name],
    tells: (one) => ({
        ...only(one, ['cpus', 'id', 'maker', 'memory', 'name', 'state']),
        pages: [],
    }),
};

// invariant: what starts beyond the room of this Mac, or waits for it, is the owner's to say.
export const started: Opened<typeof startInput, Machine> = {
    needs: 'machines:use',
    on: (input) => [input.name],
    owner: (input) => input.wait === 'true' || input.anyway === 'true',
    tells: seen,
};

export const turned: Opened<typeof machineInput, Machine> = {
    needs: 'machines:use',
    on: (input) => [input.machine],
    tells: seen,
};

// invariant: the address of the machine and the ssh config of this Mac are left out; the host key is public.
function reached({ hostKey, machine }: Reached): Reached {
    return { address: '', config: '', ...(hostKey === undefined ? {} : { hostKey }), machine };
}

// invariant: who enters a machine, writes in it or reads what it says may ask the engine with its scope, so no machine
// reaches into one that has more than its own, nor into one that holds a secret.
const inner: readonly Spared[] = ['higher', 'secret'];

export const entered: Opened<typeof machineInput, Reached> = {
    needs: 'machines:use',
    on: (input) => [input.machine],
    spares: inner,
    tells: reached,
};

export const ran: Opened<typeof execInput, Reached> = {
    needs: 'machines:use',
    on: (input) => [input.machine],
    spares: inner,
    tells: reached,
};

// invariant: an end that names a file of this Mac is refused before, by the `here` of the call.
export const carried: Opened<typeof copyInput, Copied> = {
    needs: 'machines:use',
    on: (input) => [input.source, input.destination].map((end) => end.split(':', 1)[0] ?? end),
    spares: inner,
    tells: (one) => only(one, ['bytes', 'destination', 'source']),
};

export const printed: Opened<typeof logsInput, Console> = {
    needs: 'machines:use',
    on: (input) => [input.machine],
    spares: inner,
    tells: (one) => only(one, ['id', 'lines', 'name']),
};

// invariant: a machine makes one of an image alone: a folder of this Mac, its network beyond its own, a Machinefile, a
// preview and a press are the owner's.
export const made: Opened<typeof createInput, Machine> = {
    needs: 'machines:manage',
    owner: (input) =>
        input.from !== '' ||
        input.mount !== '' ||
        !['', 'nat'].includes(input.network) ||
        input.preview !== '' ||
        input.press !== '',
    tells: seen,
};

export const reshaped: Opened<typeof editInput, Machine> = {
    needs: 'machines:manage',
    on: (input) => [input.machine],
    spares: ['itself', 'protected'],
    tells: seen,
};

export const removed: Opened<typeof nameInput, Deleted> = {
    needs: 'machines:manage',
    on: (input) => [input.name],
    spares: ['itself', 'protected'],
    tells: (one) => only(one, ['id', 'name']),
};
