import type { Call } from '../../../../application/fleet/model.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import { given } from './asking.ts';
import type { Asking } from './asking.ts';
import { placedOf } from './placed.ts';
import type { Known } from './placed.ts';

// value: an act made on one place of this device: the inputs the window gives beside the place, those the engine
// value: takes, the input whose name is typed when there is one, and the sentence it ends in.
type Seated = {
    readonly done: (call: Call, place: string) => string;
    readonly input: (call: Call) => Asking['input'];
    readonly may?: readonly string[];
    readonly must: readonly string[];
    readonly names?: string;
    readonly place?: 'device' | 'machine';
    // value: its place is what it is asked on, and that name is what is typed.
    readonly typed?: true;
    // value: a call that takes its machine as an input of its own, never as its target.
    readonly aside?: true;
};

const named = (id: string): string => `${id.charAt(0).toUpperCase()}${id.slice(1)}`;

const turning = (done: Seated['done']): Seated => ({
    aside: true,
    done,
    input: (call) => ({ extension: text(call, 'extension') }),
    must: ['extension'],
});

// value: each act by its call: packages/extensions/machines/accounts, automations, ports, servers and storage, and packages/core/engine/engine's switches.
const SEATED: Readonly<Record<string, Seated>> = {
    'accounts.sign-out': {
        done: (_, place) => `${place} is signed out`,
        input: (call) => ({ service: text(call, 'account') }),
        must: ['account'],
    },
    'automations.remove': {
        done: (call, place) => `Removed ${text(call, 'label')} from ${place}`,
        input: (call) => ({ label: text(call, 'label') }),
        must: ['label'],
        names: 'label',
    },
    'extensions.off': turning(
        (call, place) => `${named(text(call, 'extension'))} is off for ${place}`,
    ),
    'extensions.on': turning(
        (call, place) => `${named(text(call, 'extension'))} is on for ${place}`,
    ),
    'extensions.unset': turning(
        (call, place) => `Your choice of ${named(text(call, 'extension'))} for ${place} is removed`,
    ),
    'plugins.update': {
        // value: what moved is told from the engine's answer (`moved.ts`), and from none when it names no step.
        done: (_, place) => `The update of ${place} ended. Check now shows what moved`,
        input: (call) => ({ plugin: text(call, 'plugin') }),
        must: ['plugin'],
        names: 'plugin',
    },
    'ports.unshare': {
        done: (call, place) => `Port ${text(call, 'port')} of ${place} is no longer shared`,
        input: (call) => ({ port: text(call, 'port') }),
        must: ['port'],
    },
    'servers.disable': {
        done: (_, place) => `${place} is no longer kept running`,
        // value: the window offers it only where the Machinefile marks the machine, and the engine holds it to that.
        input: () => ({ 'by-file': 'true' }),
        must: [],
        place: 'machine',
    },
    'servers.enable': {
        done: (_, place) => `${place} is a server`,
        input: () => ({}),
        must: [],
        place: 'machine',
        typed: true,
    },
    'storage.free': {
        done: (_, place) => `Freed space on ${place}`,
        input: (call): Asking['input'] =>
            text(call, 'folder') === '' ? {} : { folder: text(call, 'folder') },
        may: ['folder'],
        must: [],
        place: 'device',
    },
    'storage.move': {
        done: (call, place) => `Moved what ${text(call, 'plugin')} left on ${place}`,
        input: (call) => ({ plugin: text(call, 'plugin') }),
        must: ['plugin'],
        names: 'plugin',
    },
};

const HERE = 'This Mac';

type Placed = { readonly input: Asking['input']; readonly machine: string; readonly one: Seated };

// invariant: a place this device does not hold, or a form the window did not give whole, is no act at all.
function placedIn(call: Call, known: Known): Placed | undefined {
    const one = Object.hasOwn(SEATED, call.name) ? SEATED[call.name] : undefined;
    const key = one?.place ?? 'on';
    const seat = placedOf(known, text(call, key));
    const whole =
        one !== undefined && seat !== undefined && given(call, [key, ...one.must], one.may);
    // invariant: this Mac empties the one folder that is named, and another machine never takes one.
    const folder =
        call.name !== 'storage.free' || (seat?.machine === undefined) === 'folder' in call.inputs;
    return !whole || !folder
        ? undefined
        : { input: one.input(call), machine: seat.machine ?? HERE, one };
}

export const isSeated = (call: Call): boolean => Object.hasOwn(SEATED, call.name);

// value: the name the window shows for the place of an act.
function shownAs(call: Call, known: Known, { machine, one }: Placed): string {
    return (
        placedOf(known, text(call, one.place ?? 'on'))?.names[1] ??
        known.devices?.find((each) => each.local)?.name ??
        machine
    );
}

export function seatedOf(call: Call, known: Known): readonly Asking[] | undefined {
    const placed = placedIn(call, known);
    if (placed === undefined) {
        return undefined;
    }
    const { input, machine, one } = placed;
    const whole = one.done(call, shownAs(call, known, placed));
    if (one.names !== undefined) {
        const { [one.names]: target = '', ...rest } = input;
        return [
            {
                call: call.name,
                input: { ...rest, machine },
                said: target,
                target,
                whole,
                word: 'typed',
            },
        ];
    }
    return [
        {
            call: call.name,
            input: one.aside === true ? { ...input, machine } : input,
            said: machine,
            target: one.aside === true ? '' : machine,
            whole,
            word: one.typed === true ? 'typed' : 'yes',
            checked: 'folder' in input,
        },
    ];
}

// value: the acts on a device, by the one input that names it.
const DEVICES: Readonly<Record<string, string>> = {
    'devices.forget': 'device',
    'devices.link': 'name',
};

// value: what the plan of an act is asked with: everything the act names, in its input.
export function plannedInput(call: Call, known: Known): Asking['input'] | undefined {
    const device = Object.hasOwn(DEVICES, call.name) ? DEVICES[call.name] : undefined;
    if (device !== undefined) {
        return given(call, [device]) ? { [device]: text(call, device) } : undefined;
    }
    const placed = placedIn(call, known);
    return placed && { ...placed.input, machine: placed.machine };
}
