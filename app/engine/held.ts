import { thisMac } from '@spwn/core/extension';

import { namedIn, naming } from './naming.ts';
import { placesOf } from './placing.ts';
import { spelled } from './spelled.ts';
import type { Identified, Spelled } from './spelled.ts';

// value: what the table reads of the core, handed by the engine: the images this build fetches, never builds, by name,
// the id a make derives from a name, the guest any other image is built in, and the guest a new copy of an image is
// made in beside the one it replaces.
export type Named = {
    readonly built: (image: string) => string;
    // value: the id of the machine a word names, as the fleet says it now; none reads every word as an id.
    readonly identified?: Identified;
    readonly next: (image: string) => string;
    readonly idOf: (name: string) => string;
    readonly pinned: readonly string[];
};

// value: one key of the engine's lock table, by its name, taken shared or exclusive.
export type Key = { readonly name: string; readonly shared: boolean };

// value: the input of a call, as its line carried it, read for the words its keys are named by.
export type Given = Readonly<Record<string, unknown>>;

// value: the keys a call takes, from its input alone.
export type Hold = (input: Given) => readonly Key[];

// value: the old turn of the engine, every act's until it is narrowed out of it.
export const turn = 'turn';

// value: the steps an act runs inside one guest: shared by every act that names its machine, each beside that guest,
// and exclusive for every other act that takes the turn, so none of those runs while such an act lent the turn.
export const steps = 'steps';

// value: the image store whole: shared by a fetch and a make, exclusive for what prunes it or builds by names no input
// gives.
export const images = 'images';

// value: the operations the registry holds and their store `engine.operations`: shared by every act that writes them,
// since the registry alone writes them, one change at a time (specs/architecture/locks/resources.txt).
export const operations = 'operations';

// value: what the window told the engine of the permissions, held by the engine's memory alone and replaced whole by
// value: each tell: the one key of the act that writes it, so a tell never waits for the turn of a long act.
export const heard = 'heard';

// value: this Mac's device key and the file that wraps it: shared by every act that makes it, since its own store makes
// it once, whoever asks, so a person who asks for the key never waits for the turn of a long act nor for a pairing's word.
export const deviceKey = 'device-key';

// value: a guest of the hypervisor, machine or image alike, since both live in its one list of names.
export function guest(name: string): string {
    return `guest:${name}`;
}

// value: the sign-in a machine waits for a person at, one at a time on each.
export function signing(machine: string): string {
    return `sign-in:${machine}`;
}

export const exclusive = (name: string): Key => ({ name, shared: false });
const shared = (name: string): Key => ({ name, shared: true });

const alone: Key = exclusive(turn);

// invariant: an act that takes the turn and says nothing of the steps takes them exclusive: it waits for the whole of
// an apply, whatever turn that apply lent meanwhile.
export function whole(keys: readonly Key[]): readonly Key[] {
    const turned = keys.some((key) => key.name === turn && !key.shared);
    return turned && !keys.some((key) => key.name === steps) ? [...keys, exclusive(steps)] : keys;
}
const registered: Key = shared(operations);

export function word(input: Given, field: string): string {
    const value = input[field];
    return typeof value === 'string' ? value : '';
}

// invariant: an update of one image is narrowed out of the turn, a fetch of an image this build pins by digest and a
// build of one of the Library alike: it holds its guest's name exclusive, the name its new copy is made under, and a
// build the name of the guest it is built in too, the image store shared, and nothing else, so an act on any other
// guest runs beside it. A bare update fetches every image held: it keeps the turn.
function updated(named: Named, input: Given): readonly Key[] {
    const image = word(input, 'image');
    if (image === '') {
        return [alone, exclusive(images), registered];
    }
    const builds = named.pinned.includes(image) ? [] : [exclusive(guest(named.built(image)))];
    return [
        exclusive(guest(image)),
        exclusive(guest(named.next(image))),
        ...builds,
        shared(images),
        registered,
    ];
}

// invariant: an act that names its machines holds each to its end, and the turn but for the steps it runs inside a
// guest (`lending`), so each writes the engine's memory alone and an act on one machine waits for none of the commands
// of another's. A machine is named by its id, whatever word was typed (`spelled`). An act on this Mac, which every
// machine stands on, or whose input names no machine, takes the turn whole.
function filed(named: Named, name: string, input: Given): readonly Key[] {
    const machines = [...new Set(namedIn(name, input))];
    const every = machines.some((one) => one === '' || named.idOf(one) === named.idOf(thisMac));
    return machines.length === 0 || every
        ? [alone]
        : [alone, ...machines.map((one) => exclusive(guest(one))), shared(steps)];
}

// invariant: a copy is narrowed out of the turn: it holds the machines it names, and on this Mac the one place it
// lands at or reads, so acts on other machines run beside it however long it lasts. Two copies wait for each other when
// one lands where the other lands or reads, above it or below it, so no copy reads a folder half replaced; two that
// read one place wait too, since a key told exclusive is what holds a landing below it. It shares the steps, so an act
// on every machine waits for it. One between no machine takes the turn, and is refused there.
function copied(named: Named, input: Given): readonly Key[] {
    const machines = filed(named, 'machines.cp', input).filter((key) => key.name !== turn);
    if (machines.length === 0) {
        return [alone];
    }
    const read = placesOf(word(input, 'source'));
    const landed = placesOf(word(input, 'destination'));
    return [
        ...machines,
        ...(landed.at === undefined ? [] : [exclusive(`place:${landed.at}`)]),
        ...landed.above.flatMap((at) => [shared(`place:${at}`), shared(`below:${at}`)]),
        ...(read.at === undefined
            ? []
            : [shared(`place:${read.at}`), exclusive(`below:${read.at}`)]),
        ...read.above.map((at) => shared(`place:${at}`)),
    ];
}

// invariant: a make names its own machine as every act that names one does, so it shares the steps: it waits for what an
// act on another machine writes, never for the commands that act runs inside its guest. It never runs beside a fetch of
// an image named as its id, or of its own image.
function made(id: string, input: Given): readonly Key[] {
    return [
        alone,
        exclusive(guest(id)),
        shared(guest(word(input, 'image'))),
        shared(images),
        shared(steps),
        registered,
    ];
}

// value: an act that takes its keys one phase at a time: the keys of its claim, from its input; those of its make, from
// the id its claim wrote and its image; and whether the engine fetches that image, between the two, when it is absent.
// Its row holds every key of both phases.
export type Stage = {
    readonly claim: Hold;
    readonly fetches: (image: string) => boolean;
    readonly make: (guests: { readonly id: string; readonly image: string }) => readonly Key[];
};

// value: the phases of an act, by its name, none for an act that takes its row's keys whole.
export type Staged = (name: string) => Stage | undefined;

// value: what a staged act holds from its first phase to its end: the registry's key alone, so it holds nothing
// another act waits for while it waits.
export const across: readonly Key[] = [registered];

// invariant: a make claims under the turn and its id's guest exclusive, fetches the image it names, absent, holding
// nothing, by the one images.update that fetches a pinned image or builds one of the Library, and makes under the turn,
// its own guest exclusive and its image's guest, the image store and the steps shared: the keys of `made`, its row,
// split, so a make never holds a key while it waits for a fetch.
export function staged(named: Named): Staged {
    const stages: Readonly<Record<string, Stage>> = {
        'machines.create': {
            claim: (input) => {
                const id = named.idOf(word(input, 'name'));
                return [alone, exclusive(guest(id)), shared(steps)];
            },
            fetches: (image) => image !== '',
            make: ({ id, image }) => [
                alone,
                exclusive(guest(id)),
                shared(guest(image)),
                shared(images),
                shared(steps),
            ],
        },
    };
    return (name) => stages[name];
}

// invariant: a sign-in waits minutes for a person, so it holds its machine's sign-in alone: a stop ends it at once.
function signedIn(named: Named, input: Given): readonly Key[] {
    const [machine = ''] = namedIn('accounts.sign-in', input);
    return machine === '' ? [alone, registered] : [exclusive(signing(machine)), registered];
}

// value: the rows of the lock table that take more than the turn: each call that writes a resource a narrowed act
// writes, with the key it takes for it (specs/architecture/locks/resources.txt).
function rowsOf(named: Named): Readonly<Record<string, Hold>> {
    const filing = Object.keys(naming).map((name): [string, Hold] => [
        name,
        (input) => filed(named, name, input),
    ]);
    return {
        ...Object.fromEntries(filing),
        'accounts.sign-in': (input) => signedIn(named, input),
        'devices.key': () => [shared(deviceKey)],
        'devices.link': () => [alone, shared(deviceKey)],
        'devices.pair': () => [alone, shared(deviceKey)],
        'engine.uninstall': () => [alone, exclusive(images), registered, exclusive(deviceKey)],
        'images.build': () => [alone, exclusive(images), registered],
        'images.delete': (input) => {
            const image = word(input, 'image');
            const guests = [image, named.next(image), named.built(image)];
            return [alone, ...guests.map((name) => exclusive(guest(name))), shared(images)];
        },
        'images.update': (input) => updated(named, input),
        'machines.cp': (input) => copied(named, input),
        'machines.create': (input) => made(named.idOf(word(input, 'name')), input),
        'memory.reset': () => [alone, exclusive(images), registered],
        'operations.cancel': () => [registered],
        'permissions.tell': () => [exclusive(heard)],
        'plugins.install': (input) => [...filed(named, 'plugins.install', input), registered],
        'plugins.update': (input) => [...filed(named, 'plugins.update', input), registered],
    };
}

// value: every other act the program declares, each holding the turn alone.
export const turned: readonly string[] = [
    'rules.enable',
    'rules.disable',
    'upkeep.set',
    'devices.forget',
    'engine.beat',
    'engine.open',
    'engine.quit',
    'engine.restart',
    'engine.use',
    'library.copy',
    'library.new',
    'machines.rebuild',
    'machines.wake',
    'needs.clear',
    'needs.fix',
    'preferences.edit',
    'setup.init',
    'sources.add',
    'sources.remove',
    'sources.update',
    'vault.add',
    'vault.grant',
    'vault.remove',
    'vault.revoke',
];

// value: the names of the acts the table holds a row of beyond the turn.
export const keyed: readonly string[] = Object.keys(
    rowsOf({ built: String, idOf: String, next: String, pinned: [] }),
).toSorted();

// value: the keys an act takes, by its name, from its input.
export type Holds = (name: string, input: Given) => readonly Key[];

// invariant: an act with no row, a call the table does not know among them, takes the turn exclusive.
export function holds(named: Named): Holds {
    const rows = rowsOf(named);
    return (name, input) => whole(rows[name]?.(input) ?? [alone]);
}

// value: the table of an engine handed no names of the core: every act takes the turn, as before the table.
export const unnamed: Holds = () => [alone];

// invariant: a line whose input is no object of words is read as no words, so its act keeps the turn or names keys of
// empty words, never fewer keys than its row says.
export function given(raw: string): Given {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return {};
    }
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? Object.fromEntries(Object.entries(parsed))
        : {};
}

// value: the keys of a machine's beat, its guest and the turn shared.
export function beaten(machine: string): readonly Key[] {
    return [shared(guest(machine)), shared(turn)];
}

// value: the lock table of an engine handed the core's names; one handed none takes the turn for every act.
export function tableOf(named: Named | undefined): {
    readonly keyed?: Holds;
    readonly spelled?: Spelled;
    readonly staged?: Staged;
} {
    return named === undefined
        ? {}
        : {
              keyed: holds(named),
              spelled: spelled(named),
              staged: staged(named),
          };
}
