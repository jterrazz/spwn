import { ENGINE_ACTS, PAST } from '../../../../application/fleet/commands.ts';
import type { Answer, Fleet, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call, Device, Image, Operation } from '../../../../application/fleet/model.ts';
import type { Follow, Served } from '../../../../application/fleet/read.ts';
import { servedOf, UNSERVED } from '../../../../application/fleet/read.ts';
import { nextEngine } from '../engine.ts';
import { imagesOf } from '../images.ts';
import { fedOf } from '../operations.ts';
import { once } from '../watched.ts';
import type { Link, Word } from '../watched.ts';
import { answered, askedOnce, heardAt, unreadOf } from './asked.ts';
import { devicesFollowed } from './devices.ts';
import {
    extensionsOf,
    libraryOf,
    machinefileOf,
    needsOf,
    operationOf,
    permissionsOf,
} from './documents.ts';
import { accountsOf, awakeOf, networkOf, seriesOf, servingOf, storageOf } from './exposed.ts';
import { hypervisorOf, thisDeviceOf } from './shown.ts';
import { secretsOf } from './vault.ts';

// value: the name of the app the engine's sentences are said in.
const APP = 'Spwn';

const text = (call: Call, key: string): string => {
    const value = call.inputs[key];
    return typeof value === 'string' ? value : (value ?? []).join(',');
};

// value: the engine inputs of one asking of an act, and the target it is made on: a stop of several machines is one
// value: asking per machine; every other input is carried as the engine names it, a list joined by commas.
function askings(
    call: Call,
): readonly { readonly input: Readonly<Record<string, string>>; readonly target: string }[] {
    if (call.name === 'machines.stop') {
        const { names } = call.inputs;
        return (typeof names === 'string' ? [names] : (names ?? [])).map((name) => ({
            input: { name },
            target: name,
        }));
    }
    const input = Object.fromEntries(Object.keys(call.inputs).map((key) => [key, text(call, key)]));
    const key = ['name', 'machine', 'device', 'on'].find((one) => text(call, one) !== '');
    return [{ input, target: key === undefined ? '' : text(call, key) }];
}

const wordOf = (answer: Answer, target: string): Word =>
    answer.kind === 'yes'
        ? { confirmed: true, ...(target === '' ? {} : { target }) }
        : { ...(target === '' ? {} : { target }), typed: answer.name };

// invariant: an act whose call no engine has is never asked; every other is asked once per target with the owner's
// word, and what it became is the engine's: done, said in the window's words, or refused in the engine's sentence.
async function run(link: Link, call: Call, answer: Answer): Promise<Ran> {
    if (!ENGINE_ACTS.has(call.name)) {
        return { kind: 'refused', said: 'not built yet' };
    }
    const done: string[] = [];
    for (const { input, target } of askings(call)) {
        const told = await once(link.transport, call.name, input, wordOf(answer, target));
        if (told.kind !== 'answer') {
            return {
                kind: 'refused',
                said: told.kind === 'failure' ? told.failure.when : unreadOf(told, 'an answer'),
            };
        }
        done.push(`${PAST[call.name] ?? 'Done:'} ${target}`.trim());
    }
    return { kind: 'done', said: done.join('; ') };
}

// value: the operations the engine feeds, from operations.list then operations.watch, each the last told of it.
function operationsFollowed(link: Link): Follow<readonly Operation[]> {
    return (heard) => {
        const all = new Map<string, Operation>();
        heard({ kind: 'waiting' });
        return fedOf(link, (fed) => {
            if (fed.kind === 'listed') {
                all.clear();
                for (const one of fed.operations) {
                    all.set(one.id, operationOf(one));
                }
            } else if (fed.kind === 'changed') {
                all.set(fed.operation.id, operationOf(fed.operation));
            } else {
                return;
            }
            heard({ at: heardAt(link), kept: false, kind: 'read', value: [...all.values()] });
        });
    };
}

function imagesFollowed(link: Link): Follow<readonly Image[]> {
    return (heard) => {
        heard({ kind: 'waiting' });
        return imagesOf(link.transport)((images) => {
            heard(
                images === undefined
                    ? {
                          kind: 'unread',
                          said: 'the engine answered images this desktop cannot read',
                      }
                    : {
                          at: heardAt(link),
                          kept: false,
                          kind: 'read',
                          value: images.map((one) => ({
                              ...one,
                              size: UNSERVED,
                              usedBy: UNSERVED,
                          })),
                      },
            );
        });
    };
}

// value: the devices last read through this fleet, by which a place is found.
type Known = { devices: readonly Device[] | undefined };

function remembered(follow: Follow<readonly Device[]>, known: Known): Follow<readonly Device[]> {
    return (heard) =>
        follow((read) => {
            if (read.kind === 'read') {
                known.devices = read.value;
            }
            heard(read);
        });
}

// value: a place the engine of this device answers for: this device itself, asked with no machine named, or one of its
// value: machines, asked by its id and known by its name too.
type Placed = { readonly machine?: string; readonly names: readonly string[] };

// invariant: a read of a place reaches the engine of this device alone: a paired device, its machines, and a place no
// invariant: read of the devices told yet are found nowhere, and nothing is asked for them.
function placedOf(known: Known, place: string): Placed | undefined {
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

// value: one read of what an extension exposes on a place: the call asked, what it takes beside its machine, whether
// value: it takes no machine at all (`placeless`: the vault is this device's, and its list is read for the place), how
// value: its answer is read once the place is known, and what it reads, for the sentence of a read that breaks.
type Exposed<T> = {
    readonly call: string;
    readonly input?: Readonly<Record<string, string>>;
    readonly placeless?: true;
    readonly read: (answer: unknown, placed: Placed, at: number) => T | undefined;
    readonly what: string;
};

// invariant: what an extension exposes is asked once per subscription, with no word: its machine is named in its
// invariant: input, as the engine places `--on`, and this device by naming none. A place this engine does not answer
// invariant: for is unserved at once.
function exposedOf<T>(
    link: Link,
    known: Known,
    place: string,
    asked: Exposed<T>,
): Follow<Served<T>> {
    return (heard) => {
        const placed = placedOf(known, place);
        if (placed === undefined) {
            return answered<Served<T>>(link, UNSERVED)(heard);
        }
        return askedOnce<Served<T>>(link, {
            call: asked.call,
            input: {
                ...asked.input,
                ...(placed.machine === undefined || asked.placeless === true
                    ? {}
                    : { machine: placed.machine }),
            },
            read: (answer) => asked.read(answer, placed, heardAt(link)),
            what: asked.what,
        })(heard);
    };
}

// value: the reads of what an extension exposes on a place, each over its one call of the engine.
function exposed(
    link: Link,
    known: Known,
): Pick<Fleet, 'accounts' | 'awake' | 'network' | 'passwords' | 'servers' | 'storage' | 'usage'> {
    const of =
        <T>(asked: Exposed<T>) =>
        (place: string): Follow<Served<T>> =>
            exposedOf(link, known, place, asked);
    return {
        accounts: of({ call: 'accounts.list', read: accountsOf, what: 'accounts' }),
        awake: of({
            call: 'awake.show',
            read: (answer, _, at) => awakeOf(answer, at),
            what: 'a keep-awake',
        }),
        network: of({
            call: 'ports.list',
            input: { all: 'true' },
            read: networkOf,
            what: 'ports',
        }),
        passwords: (place) =>
            exposedOf(link, known, place, {
                call: 'vault.list',
                placeless: true,
                read: (answer, placed) =>
                    secretsOf(answer, placed.machine === undefined ? undefined : placed.names),
                what: 'a vault',
            }),
        servers: of({
            call: 'servers.list',
            read: (answer, _, at) => servingOf(answer, at),
            what: 'servers',
        }),
        storage: of({ call: 'storage.show', read: storageOf, what: 'a disk' }),
        usage: (machine, metric, span) =>
            exposedOf(link, known, machine, {
                call: 'activity.show',
                input: { span },
                read: (answer) => seriesOf(answer, metric),
                what: 'an activity',
            }),
    };
}

// invariant: the fleet as the engine of this tree serves it, through the transport the window already holds: the
// machines and the operations are followed, needs.list and machinefile.list are asked once per subscription and
// never in a loop, the other reads (hypervisor.show and devices.show among them) once each, and every field no
// engine call serves is unserved, never drawn from the fixture. It maps the contracts' documents and nothing else.
export function engineFleet(link: Link): Fleet {
    const known: Known = { devices: undefined };
    return {
        ...exposed(link, known),
        built: (call) => ENGINE_ACTS.has(call),
        device: askedOnce(link, { call: 'devices.show', read: thisDeviceOf, what: 'this device' }),
        devices: remembered(devicesFollowed(link), known),
        engine: (heard) =>
            nextEngine(link.transport, link.timer, APP).follow((line) => {
                heard({ at: heardAt(link), kept: false, kind: 'read', value: line });
            }),
        extensions: askedOnce(link, {
            call: 'extensions.list',
            read: extensionsOf,
            what: 'extensions',
        }),
        health: answered(link, UNSERVED),
        hypervisor: askedOnce(link, {
            call: 'hypervisor.show',
            read: hypervisorOf,
            what: 'the hypervisor',
        }),
        images: imagesFollowed(link),
        journal: answered(link, UNSERVED),
        leftovers: answered(link, UNSERVED),
        library: askedOnce(link, { call: 'library.list', read: libraryOf, what: 'a Library' }),
        machinefile: (machine) =>
            askedOnce(link, {
                call: 'machinefile.list',
                input: { machine },
                read: (answer) => machinefileOf(machine, answer),
                what: 'a Machinefile',
            }),
        needs: askedOnce(link, { call: 'needs.list', read: needsOf, what: 'needs' }),
        operations: operationsFollowed(link),
        permissions: askedOnce(link, {
            call: 'permissions.list',
            read: permissionsOf,
            what: 'permissions',
        }),
        rules: answered(link, UNSERVED),
        run: async (call, answer) => await run(link, call, answer),
        source: 'engine',
        usual: () => UNSERVED,
    };
}
