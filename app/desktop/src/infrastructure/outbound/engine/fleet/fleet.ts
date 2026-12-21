import { ENGINE_ACTS } from '../../../../application/fleet/commands.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call, Device, Image, Operation } from '../../../../application/fleet/model.ts';
import type { Follow, Served } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { nextEngine } from '../engine.ts';
import { imagesOf } from '../images.ts';
import { fedOf } from '../operations.ts';
import type { Link } from '../watched.ts';
import { run } from './acted.ts';
import { usageOf } from './activity.ts';
import { answered, askedOnce, everyOf, heardAt, isObject, textOf } from './asked.ts';
import { choicesOf, previewOf } from './choices.ts';
import { devicesFollowed } from './devices.ts';
import { extensionsOf, libraryOf, needsOf, operationOf, permissionsOf } from './documents.ts';
import {
    jobsOf,
    accountsOf,
    awakeOf,
    networkOf,
    seriesOf,
    servingOf,
    storageOf,
} from './exposed.ts';
import { healthOf, rulesOf } from './observed.ts';
import { placedOf, targetsOf } from './placed.ts';
import type { Known, Placed } from './placed.ts';
import { machinefileFollowed } from './planned.ts';
import { hypervisorOf, thisDeviceOf } from './shown.ts';
import { secretsOf } from './vault.ts';
import { wiredOf } from './wired.ts';

// value: the name of the app the engine's sentences are said in.
const APP = 'Spwn';

function renewed<T>(link: Link, follow: Follow<T>): Follow<T> {
    return (heard) => {
        let stop = follow(heard);
        const off = link.acts?.heard(() => {
            stop();
            stop = follow(heard);
        });
        return () => {
            off?.();
            stop();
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
        return imagesOf(link)((images) => {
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

function remembered(follow: Follow<readonly Device[]>, known: Known): Follow<readonly Device[]> {
    return (heard) =>
        follow((read) => {
            if (read.kind === 'read') {
                known.devices = read.value;
            }
            heard(read);
        });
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
function journalOf(link: Link): Fleet['journal'] {
    return askedOnce(link, {
        call: 'journal.show',
        what: 'the journal',
        read: (answer) =>
            isObject(answer)
                ? everyOf(answer.lines, (item) => {
                      const at = Date.parse(textOf(item, 'at') ?? '');
                      const who = textOf(item, 'call');
                      const result = textOf(item, 'outcome');
                      const output = textOf(item, 'output');
                      if (
                          !isObject(item) ||
                          !Number.isFinite(at) ||
                          who === undefined ||
                          result === undefined
                      ) {
                          return;
                      }
                      return {
                          at,
                          who,
                          what: textOf(item, 'failure') ?? result,
                          result,
                          ...(typeof item.actor === 'string' ? { actor: item.actor } : {}),
                          ...(typeof item.rule === 'string' ? { rule: item.rule } : {}),
                          ...(typeof item.took === 'number' ? { took: item.took } : {}),
                          call: who,
                          ...(typeof item.sentence === 'string' ? { sentence: item.sentence } : {}),
                          where: textOf(item, 'target') ?? '',
                          duration: 0,
                          ...(output === undefined ? {} : { output }),
                      };
                  })
                : undefined,
    });
}

function exposed(
    link: Link,
    known: Known,
): Pick<
    Fleet,
    'accounts' | 'automations' | 'awake' | 'network' | 'passwords' | 'servers' | 'storage' | 'usage'
> {
    const of =
        <T>(asked: Exposed<T>) =>
        (place: string): Follow<Served<T>> =>
            exposedOf(link, known, place, asked);
    return {
        accounts: of({ call: 'accounts.list', read: accountsOf, what: 'accounts' }),
        automations: of({ call: 'automations.list', read: jobsOf, what: 'background jobs' }),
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
        usage: usageOf(link.timer, (machine, span) =>
            exposedOf(link, known, machine, {
                call: 'activity.show',
                input: { span },
                what: 'activity',
                read: (answer) => {
                    const cpu = seriesOf(answer, 'cpu');
                    const memory = seriesOf(answer, 'memory');
                    return cpu && memory ? { cpu, memory } : undefined;
                },
            }),
        ),
    };
}

// invariant: the fleet as the engine of this tree serves it, through the transport the window already holds: the
// machines and the operations are followed, needs.list, machinefile.list and machinefile.plan are asked once per
// subscription and never in a loop, the other reads (hypervisor.show and devices.show among them) once each, and every field no
// engine call serves is unserved, never drawn from the fixture. It maps the contracts' documents and nothing else.
export function engineFleet(link: Link): Fleet {
    const known: Known = { devices: undefined };
    const { local } = targetsOf(known);
    return {
        ...exposed(link, known),
        ...reports(link),
        choices: renewed(
            link,
            askedOnce(link, { call: 'settings.levels', what: 'plugin settings', read: choicesOf }),
        ),
        canReview: local,
        preview: previewOf(link, local),
        built: (name: string, call?: Call) =>
            call === undefined ? ENGINE_ACTS.has(name) : wiredOf(call, known) !== undefined,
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
        hypervisor: askedOnce(link, {
            call: 'hypervisor.show',
            read: hypervisorOf,
            what: 'the hypervisor',
        }),
        images: imagesFollowed(link),
        journal: journalOf(link),
        leftovers: answered(link, UNSERVED),
        library: askedOnce(link, { call: 'library.list', read: libraryOf, what: 'a Library' }),
        machinefile: (machine) => renewed(link, machinefileFollowed(link, machine, local)),
        needs: askedOnce(link, { call: 'needs.list', read: needsOf, what: 'needs' }),
        operations: operationsFollowed(link),
        permissions: askedOnce(link, {
            call: 'permissions.list',
            read: permissionsOf,
            what: 'permissions',
        }),
        run: async (call, answer) => {
            const ran = await run(link, known, call, answer);
            link.acts?.answered();
            return ran;
        },
        source: 'engine',
        usual: () => UNSERVED,
    };
}
function reports(link: Link): Pick<Fleet, 'health' | 'rules' | 'upkeep'> {
    return {
        health: renewed(
            link,
            askedOnce(link, {
                call: 'checks.list',
                what: 'checks',
                read: healthOf,
                at: (answer) => Date.parse(textOf(answer, 'at') ?? ''),
            }),
        ),
        rules: renewed(link, askedOnce(link, { call: 'rules.list', what: 'rules', read: rulesOf })),
        upkeep: renewed(
            link,
            askedOnce(link, {
                call: 'upkeep.show',
                what: 'upkeep',
                read: (answer) => textOf(answer, 'at'),
            }),
        ),
    };
}
