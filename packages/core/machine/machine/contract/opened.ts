import { only } from '../../../kernel/call/opened.ts';
import type { Explained, Opened, Spared } from '../../../kernel/call/opened.ts';
import { changed } from '../../../kernel/confirmation/known.ts';
import { libraryName } from '../../machinefile/contract/machinefile.ts';
import type { Console, Copied, Deleted, Detail, Fleet, Machine, Reached } from './documents.ts';
import { strange, unproved } from './guests.ts';
import type {
    copyInput,
    createInput,
    editInput,
    execInput,
    fleetInput,
    logsInput,
    machineInput,
    nameInput,
    removeInput,
    startInput,
} from './inputs.ts';
import { lowSpace, noMemory, overMac, twoMacs } from './modes.ts';

// invariant: a note may hold a path, and a title the name of the Mac.
function seen(one: Machine): Machine {
    return only(one, ['disk', 'ephemeral', 'id', 'maker', 'name', 'state', 'system', 'waits']);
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

// invariant: a machine starts, stops, restarts, changes and deletes what it made, and nothing else: not itself, not the
// one that made it, and nothing its owner protected.
const itsOwn: readonly Spared[] = ['itself', 'others', 'protected'];

// value: why a start has no room, with the machines that hold it, which a machine sees in its list too.
const room: readonly Explained[] = [noMemory, twoMacs].map((mode) => ({
    mode,
    repair: 'stop a machine you made, then start this one again, or ask the owner of this Mac to make room',
}));

// invariant: what starts beyond the room of this Mac, or waits for it, is the owner's to say.
export const started: Opened<typeof startInput, Machine> = {
    explains: room,
    needs: 'machines:use',
    on: (input) => [input.name],
    owner: (input) => input.wait === 'true' || input.anyway === 'true',
    spares: itsOwn,
    tells: seen,
};

export const turned: Opened<typeof machineInput, Machine> = {
    explains: room,
    needs: 'machines:use',
    on: (input) => [input.machine],
    spares: itsOwn,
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

// invariant: a machine makes one of an image, or of a Machinefile by its name in the Library of the owner: a path of
// this Mac, a folder of it, a network beyond its own, a preview and a press are the owner's.
export const made: Opened<typeof createInput, Machine> = {
    explains: [
        { mode: overMac },
        { mode: lowSpace, repair: 'ask a smaller disk, or the owner of this Mac to make space' },
    ],
    here: () => false,
    needs: 'machines:manage',
    owner: (input) =>
        (input.from !== '' && !libraryName(input.from)) ||
        input.mount !== '' ||
        !['', 'nat'].includes(input.network) ||
        input.preview !== '' ||
        input.press !== '',
    tells: seen,
};

export const reshaped: Opened<typeof editInput, Machine> = {
    needs: 'machines:manage',
    on: (input) => [input.machine],
    spares: itsOwn,
    tells: seen,
};

// invariant: a machine deletes what it means by its mark, never by a name, which another machine may have since; a
// guest nothing proves waits for a person, so the owner alone deletes it.
export const removed: Opened<typeof removeInput, Deleted> = {
    explains: [
        ...[unproved, strange].map((mode) => ({
            mode,
            repair: 'ask the owner to look at it on the Mac',
        })),
        { mode: changed, repair: 'read its mark again with --plan' },
    ],
    marked: (input) => input.seen,
    needs: 'machines:manage',
    on: (input) => [input.name],
    spares: itsOwn,
    tells: (one) => only(one, ['id', 'name']),
};
