import type { Call, Device } from '../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../application/fleet/read.ts';
import { list, text } from '../../../../application/fleet/viewed.ts';
import type { Failure, Told } from '../watched.ts';

// value: the devices last read through this fleet, by which a place is found.
export type Known = { devices: readonly Device[] | undefined };

// value: what the window knows of the fleet, whether its list waits for a fresh answer, and whether the list of the
// value: other devices was answered since the last act or reveal.
export type Seen = Known & { peers: boolean; pending: boolean };

// invariant: a guest of a list not read again may be gone or renamed: until the list is fresh no guest is a target.
// invariant: The other devices have their own list and stay targets while it is fresh.
export function withoutGuests({ devices, peers }: Seen): Known {
    return {
        devices: devices
            ?.filter((one) => one.local || peers)
            .map((one) => (one.local ? { ...one, machines: UNSERVED } : one)),
    };
}

// value: a place the engine of this device answers for: this device itself, asked with no machine named, or one of its
// value: machines, asked by its id and known by its name too.
export type Placed = { readonly machine?: string; readonly names: readonly string[] };

// invariant: a read of a place reaches the engine of this device alone: a paired device, its machines, and a place no
// invariant: read of the devices told yet are found nowhere, and nothing is asked for them.
export function placedOf(known: Known, place: string): Placed | undefined {
    const here = known.devices?.find((one) => one.local);
    if (here === undefined) {
        return undefined;
    }
    if (here.id === place) {
        return { names: [] };
    }
    const machine = (servedOf(here.machines) ?? []).find((one) => one.id === place);
    return machine === undefined
        ? undefined
        : { machine: machine.id, names: [machine.id, machine.name] };
}

type Named = { readonly said: string; readonly target: string };

// value: the name a place of this device is shown by, for the id an act is made on.
export function shownAs(known: Known, target: string): string | undefined {
    const here = known.devices?.find((one) => one.local);
    return target === 'This Mac' || target === here?.id
        ? here?.name
        : (servedOf(here?.machines) ?? []).find((one) => one.id === target)?.name;
}

// value: the failure of an act on this Mac, which the engine names `This Mac`, under the name its person gave it.
function namedHere(failure: Failure, { said, target }: Named): Failure {
    if (target !== 'This Mac') {
        return failure;
    }
    const called = (words: string): string => words.replaceAll('This Mac', () => said);
    return {
        ...failure,
        ...(failure.holds === undefined
            ? {}
            : { holds: namedHere(failure.holds, { said, target }) }),
        ...(failure.said === undefined ? {} : { said: called(failure.said) }),
        ...(failure.subject === undefined ? {} : { subject: called(failure.subject) }),
    };
}

export const toldHere = <T extends Told>(told: T, named: Named): T =>
    told.kind === 'failure' ? { ...told, failure: namedHere(told.failure, named) } : told;

// value: the power of a machine of this device, by its id or its name.
export const powerOf = (known: Known, target: string): string | undefined =>
    (servedOf(known.devices?.find((one) => one.local)?.machines) ?? []).find(
        (one) => one.id === target || one.name === target,
    )?.power;

// value: the input each act names its machine by.
const SEATS: Readonly<Record<string, string>> = {
    'accounts.sign-in': 'on',
    'accounts.sign-out': 'on',
    'automations.remove': 'on',
    'checks.run': 'machine',
    'extensions.off': 'on',
    'extensions.on': 'on',
    'extensions.unset': 'on',
    'machinefile.apply': 'machines',
    'machinefile.follow': 'machine',
    'machines.delete': 'name',
    'machines.edit': 'machine',
    'machines.keep': 'machine',
    'machines.restart': 'name',
    'machines.start': 'name',
    'machines.stop': 'names',
    'plugins.update': 'on',
    'ports.unshare': 'on',
    'servers.disable': 'machine',
    'servers.enable': 'machine',
    'storage.free': 'device',
    'storage.move': 'on',
    'rules.choose': 'machine',
    'settings.refresh': 'machine',
};

export const seatOf = (name: string): string | undefined => SEATS[name];

// value: the machine an act names that no device is known to hold, once the devices were read.
export function goneOf(call: Call, { devices }: Known): string | undefined {
    const key = SEATS[call.name];
    const level = call.level?.kind === 'machine' ? [call.level.machine] : [];
    const named = key === undefined ? level : list(call, key);
    if (devices === undefined) {
        return undefined;
    }
    const held = new Set(
        devices
            .flatMap((device) => [device, ...(servedOf(device.machines) ?? [])])
            .flatMap((one) => [one.id, one.name]),
    );
    return named.find((one) => !['', 'this-mac', 'This Mac'].includes(one) && !held.has(one));
}

// value: whether a name is a machine an act may be asked for.
export type Mine = (machine: string) => boolean;

// invariant: an act made on a machine reaches the engine of this device alone, as a read does: it is carried only for
// invariant: a machine the devices last read hold on this device, named by its id or its name. This device itself, a
// invariant: paired device, a machine of a paired device and any place before the devices were read are no machine of
// invariant: this engine, which would take the name given for one of its own.
export function mineOf(known: Known): Mine {
    return (machine) => {
        const here = known.devices?.find((one) => one.local);
        return (servedOf(here?.machines) ?? []).some(
            (one) => one.id === machine || one.name === machine,
        );
    };
}

// invariant: Machinefile seats use exact window IDs. A guest display name can be a remote
// window ID. Only the listed host with its real engine ID can join guests for review.
export function targetsOf(known: Known) {
    const guest = mineOf(known);
    const local: Mine = (id) => {
        const place = placedOf(known, id);
        return place !== undefined && (place.machine === id || id === 'This Mac');
    };
    const follower: Mine = (id) => placedOf(known, id)?.machine === id;
    const host: Mine = (id) => {
        const place = placedOf(known, id);
        return place !== undefined && place.machine === undefined;
    };
    const forCall = (call: Call): Mine => {
        if (call.name === 'awake.keep' || call.name === 'awake.off') {
            return host;
        }
        if (call.name === 'machinefile.apply') {
            return local;
        }
        // invariant: a sign-in is made on this Mac too (packages/extensions/machines/accounts/internal/application/signins.ts, `offers`).
        if (call.name === 'accounts.sign-in') {
            return (id) => guest(id) || local(id);
        }
        return ['machinefile.follow', 'machines.edit', 'machines.keep', 'rules.choose'].includes(
            call.name,
        )
            ? follower
            : guest;
    };
    return { local, forCall };
}

// invariant: an unlink or reach check needs a currently listed peer.
export function verified(call: Call, known: Known): boolean {
    if (call.name !== 'devices.forget' && call.name !== 'devices.reach') {
        return true;
    }
    return (
        known.devices?.some(
            (one) =>
                !one.local &&
                one.name === text(call, 'device') &&
                (call.windowDevice === undefined || one.id === call.windowDevice),
        ) === true
    );
}
