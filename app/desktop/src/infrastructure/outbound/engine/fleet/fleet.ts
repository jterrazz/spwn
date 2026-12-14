import { ENGINE_ACTS, PAST } from '../../../../application/fleet/commands.ts';
import type { Answer, Fleet, Ran } from '../../../../application/fleet/gateway.ts';
import type {
    Call,
    Image,
    MachineMachinefile,
    Operation,
} from '../../../../application/fleet/model.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { nextEngine } from '../engine.ts';
import { imagesOf } from '../images.ts';
import { fedOf } from '../operations.ts';
import { heardOnce, once } from '../watched.ts';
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
    planOf,
} from './documents.ts';
import { hypervisorOf, thisDeviceOf } from './shown.ts';
import { wiredOf } from './wired.ts';
import type { Asking } from './wired.ts';

// value: the name of the app the engine's sentences are said in.
const APP = 'Spwn';

// value: the digest of the plan last served to the window for each machine, which an apply on it is handed.
type Seen = Map<string, string>;

// invariant: a contract that names what it destroys takes that name typed, and the yes when the owner typed none, which
// the engine then refuses; every other contract takes the yes, whichever way the owner gave his word.
const wordOf = (answer: Answer, asking: Asking): Word => ({
    ...(asking.word === 'typed' && answer.kind === 'typed'
        ? { typed: answer.name }
        : { confirmed: true as const }),
    ...(asking.target === '' ? {} : { target: asking.target }),
});

// invariant: an apply is handed the digest of the plan the window read of that machine and drew, so only that plan
// runs; with no plan read here it is never asked, since the engine would then run a plan nobody saw.
function inputOf(asking: Asking, seen: Seen): Asking['input'] | undefined {
    if (asking.call !== 'machinefile.apply') {
        return asking.input;
    }
    const digest = seen.get(asking.target);
    return digest === undefined ? undefined : { ...asking.input, seen: digest };
}

// invariant: an act no contract of the engine carries, in the form the window gave it, is never asked; every other
// is asked once per target with the owner's word, and what it became is the engine's: done, said in the window's
// words, or refused in the engine's sentence.
async function run(link: Link, seen: Seen, call: Call, answer: Answer): Promise<Ran> {
    const askings = wiredOf(call);
    if (askings === undefined || askings.some((one) => !ENGINE_ACTS.has(one.call))) {
        return { kind: 'refused', said: 'not built yet' };
    }
    const done: string[] = [];
    for (const asking of askings) {
        const input = inputOf(asking, seen);
        if (input === undefined) {
            return {
                kind: 'refused',
                said: `the plan of ${asking.target} was not read here: open its Machinefile tab, then apply`,
            };
        }
        const told = await once(link.transport, asking.call, input, wordOf(answer, asking));
        if (told.kind !== 'answer') {
            return {
                kind: 'refused',
                said: told.kind === 'failure' ? told.failure.when : unreadOf(told, 'an answer'),
            };
        }
        if (asking.call === 'machinefile.apply') {
            seen.delete(asking.target);
        }
        done.push(`${PAST[call.name] ?? 'Done:'} ${asking.said}`.trim());
    }
    return { kind: 'done', said: done.join('; ') };
}

// invariant: a machine's Machinefile is read once per subscription, never in a loop: machinefile.list first, then, for
// a file the machine follows and the engine did not refuse, the plan an apply would run, served beside it; the digest
// of that plan is kept for the apply only while this read serves it.
function machinefileFollowed(link: Link, seen: Seen, machine: string): Follow<MachineMachinefile> {
    return (heard) => {
        let planned = (): void => undefined;
        seen.delete(machine);
        heard({ kind: 'waiting' });
        const listed = heardOnce(
            link.transport,
            { call: 'machinefile.list', input: { machine }, word: {} },
            (told) => {
                const value =
                    told.kind === 'answer' ? machinefileOf(machine, told.answer) : undefined;
                if (value === undefined) {
                    heard({ kind: 'unread', said: unreadOf(told, 'a Machinefile') });
                    return;
                }
                heard({ at: heardAt(link), kept: false, kind: 'read', value });
                if (value.refused !== undefined) {
                    return;
                }
                planned = heardOnce(
                    link.transport,
                    { call: 'machinefile.plan', input: { machine }, word: {} },
                    (answered) => {
                        const plan =
                            answered.kind === 'answer' ? planOf(answered.answer) : undefined;
                        if (plan === undefined) {
                            return;
                        }
                        seen.set(machine, plan.digest);
                        heard({
                            at: heardAt(link),
                            kept: false,
                            kind: 'read',
                            value: { ...value, plan },
                        });
                    },
                );
            },
        );
        return () => {
            listed();
            planned();
        };
    };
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

// invariant: the fleet as the engine of this tree serves it, through the transport the window already holds: the
// machines and the operations are followed, needs.list, machinefile.list and machinefile.plan are asked once per
// subscription and never in a loop, the other reads (hypervisor.show and devices.show among them) once each, and every field no
// engine call serves is unserved, never drawn from the fixture. It maps the contracts' documents and nothing else.
export function engineFleet(link: Link): Fleet {
    const seen: Seen = new Map();
    return {
        built: (name: string, call?: Call) =>
            call === undefined ? ENGINE_ACTS.has(name) : wiredOf(call) !== undefined,
        device: askedOnce(link, { call: 'devices.show', read: thisDeviceOf, what: 'this device' }),
        devices: devicesFollowed(link),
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
        machinefile: (machine) => machinefileFollowed(link, seen, machine),
        needs: askedOnce(link, { call: 'needs.list', read: needsOf, what: 'needs' }),
        operations: operationsFollowed(link),
        permissions: askedOnce(link, {
            call: 'permissions.list',
            read: permissionsOf,
            what: 'permissions',
        }),
        rules: answered(link, UNSERVED),
        run: async (call, answer) => await run(link, seen, call, answer),
        source: 'engine',
        usage: () => answered(link, UNSERVED),
        usual: () => UNSERVED,
    };
}
