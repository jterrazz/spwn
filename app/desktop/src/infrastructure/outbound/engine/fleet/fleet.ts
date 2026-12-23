import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Operation } from '../../../../application/fleet/model.ts';
import type { Follow, Served } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import { engineLine } from '../engine.ts';
import { imagesIn } from '../images.ts';
import { fedOf } from '../operations.ts';
import { waitsOf } from '../transport.ts';
import { shared } from '../visible.ts';
import type { Acts, Link } from '../watched.ts';
import { run } from './acted.ts';
import { answered, askedOnce, heardAt, takenAt, textOf } from './asked.ts';
import { choicesOf } from './choices.ts';
import { observed } from './devices.ts';
import { extensionsOf, libraryOf, needsOf, operationOf, permissionsOf } from './documents.ts';
import { accountsOf, awakeOf, networkOf, servingOf, storageOf } from './exposed.ts';
import { plansOf } from './foreseen.ts';
import { gateOf } from './gate.ts';
import { imageKnownOf, knownOf } from './identified.ts';
import { jobs } from './jobs.ts';
import { leftoversOf } from './leftovers.ts';
import { lingering } from './lingering.ts';
import { healthOf, rulesOf } from './observed.ts';
import { goneOf, placedOf, shownAs, targetsOf } from './placed.ts';
import type { Known, Placed } from './placed.ts';
import { machinefileFollowed } from './planned.ts';
import { keeping, renewed, SIGNS } from './renewed.ts';
import { jobsOf, journalOf } from './reports.ts';
import { hypervisorOf, thisDeviceOf } from './shown.ts';
import { usageOf } from './usage.ts';
import { secretsOf } from './vault.ts';

// value: the operations the engine feeds, from operations.list then operations.watch, each the last told of it.
function operationsFollowed(link: Link): Follow<readonly Operation[]> {
    return (heard) => {
        const all = new Map<string, Operation>();
        return fedOf(
            link,
            (fed) => {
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
            },
            heard,
        );
    };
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
            read: (answer) => asked.read(answer, placed, takenAt(link, answer)),
            what: asked.what,
        })(heard);
    };
}

// value: the reads of what an extension exposes on a place, each over its one call of the engine.
function exposed(
    link: Link,
    known: Known,
    left: Acts,
): Pick<
    Fleet,
    'accounts' | 'automations' | 'awake' | 'network' | 'passwords' | 'servers' | 'storage' | 'usage'
> {
    const of =
        <T>(asked: Exposed<T>) =>
        (place: string): Follow<Served<T>> =>
            exposedOf(link, known, place, asked);
    const accounts = of({ call: 'accounts.list', read: accountsOf, what: 'accounts' });
    const awake = of({
        call: 'awake.show',
        read: (answer, _, at) => awakeOf(answer, at),
        what: 'a keep-awake',
    });
    const servers = of({
        call: 'servers.list',
        read: (answer, _, at) => servingOf(answer, at),
        what: 'servers',
    });
    return {
        accounts: (place) => {
            const signed = renewed(link, keeping(accounts(place)), SIGNS);
            return renewed({ ...link, acts: left }, signed);
        },
        automations: of({
            call: 'automations.list',
            input: { all: 'true' },
            read: jobsOf,
            what: 'background jobs',
        }),
        awake: (place) => renewed(link, awake(place)),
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
        servers: (place) => renewed(link, servers(place)),
        storage: of({ call: 'storage.show', read: storageOf, what: 'a disk' }),
        usage: usageOf(link, known),
    };
}

const OLD = {
    kind: 'refused',
    old: true,
    said: 'Refresh the machines before acting on one.',
} as const;

// invariant: an act on a list not read again, or on a machine no device lists, is refused in words and never sent.
function running(
    link: Link,
    {
        away,
        gate,
        known,
    }: {
        readonly away: () => void;
        readonly gate: ReturnType<typeof gateOf>;
        readonly known: Known;
    },
): Fleet['run'] {
    return async (call, answer, attempt, progress) => {
        if (gate.held(call)) {
            return OLD;
        }
        const gone = goneOf(call, known);
        if (gone !== undefined) {
            return {
                kind: 'refused',
                said: `This Mac does not list ${gone}. It may have been renamed or deleted. Nothing was sent.`,
            };
        }
        const sent = gate.built(call.name, call);
        const ran = await run(link, gate.acting(), call, { answer, attempt, away, progress });
        if (sent) {
            link.acts?.answered(call.name);
        }
        return ran;
    };
}

// invariant: the fleet as the engine of this tree serves it, through the transport the window already holds: the
// machines and the operations are followed, needs.list, machinefile.list and machinefile.plan are asked once per
// subscription and never in a loop, the other reads (hypervisor.show and devices.show among them) once each, and every field no
// engine call serves is unserved, never drawn from the fixture. It maps the contracts' documents and nothing else.
export function engineFleet(source: Link): Fleet {
    const waits = waitsOf();
    const link = { ...source, waits };
    const known = { devices: undefined, peers: false, pending: false };
    const devices = observed(link, known);
    const gate = gateOf(link, known, devices);
    const { local } = targetsOf(known);
    const left = lingering(link);
    return {
        waiting: waits.waiting,
        ...exposed(link, known, left.acts),
        ...reports(link),
        choices: renewed(
            link,
            askedOnce(link, { call: 'settings.levels', what: 'plugin settings', read: choicesOf }),
        ),
        canReview: local,
        ...plansOf(link, (id) => targetsOf(gate.acting()).local(id)),
        built: gate.built,
        fresh: gate.fresh,
        device: askedOnce(link, { call: 'devices.show', read: thisDeviceOf, what: 'this device' }),
        ...jobs(link, gate.acting),
        devices,
        leftovers: leftoversOf(devices),
        engine: shared(engineLine(link)),
        ...listed(link),
        hypervisor: askedOnce(link, {
            call: 'hypervisor.show',
            read: hypervisorOf,
            what: 'the hypervisor',
        }),
        journal: journalOf(link),
        known: async (call) => {
            if (call.inputs.image !== undefined) {
                return await imageKnownOf(link, text(call, 'image'));
            }
            const machine = text(call, 'name');
            const now = await knownOf(link, machine);
            if (now?.name !== undefined && now.name !== shownAs(known, machine)) {
                link.acts?.answered('machines.delete');
            }
            return now;
        },
        library: askedOnce(link, { call: 'library.list', read: libraryOf, what: 'a Library' }),
        machinefile: (machine) => renewed(link, machinefileFollowed(link, machine, local)),
        needs: askedOnce(link, { call: 'needs.list', read: needsOf, what: 'needs' }),
        operations: shared(operationsFollowed(link), link.visibility),
        run: running(link, { away: left.away, gate, known }),
        source: 'engine',
        usual: () => UNSERVED,
    };
}
// value: the extensions the engine has, and what each may do.
function listed(link: Link): Pick<Fleet, 'extensions' | 'permissions'> {
    return {
        extensions: askedOnce(link, {
            call: 'extensions.list',
            read: extensionsOf,
            what: 'extensions',
        }),
        permissions: askedOnce(link, {
            call: 'permissions.list',
            read: permissionsOf,
            what: 'permissions',
        }),
    };
}

function reports(link: Link): Pick<Fleet, 'health' | 'images' | 'rules' | 'rulesFor' | 'upkeep'> {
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
        images: renewed(
            link,
            keeping(askedOnce(link, { call: 'images.list', read: imagesIn, what: 'images' })),
        ),
        rulesFor: (machine) =>
            renewed(
                link,
                askedOnce(link, {
                    call: 'rules.list',
                    input: { machine },
                    what: 'guest rules',
                    read: rulesOf,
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
