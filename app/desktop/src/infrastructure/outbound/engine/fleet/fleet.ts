import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Operation } from '../../../../application/fleet/model.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import { UPDATE } from '../../../../application/fleet/updated.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import { engineLine } from '../engine.ts';
import { imagesIn } from '../images.ts';
import { fedOf } from '../operations.ts';
import { waitsOf } from '../transport.ts';
import { shared } from '../visible.ts';
import type { Link } from '../watched.ts';
import { run } from './acted.ts';
import { aimedAt } from './aimed.ts';
import { askedOnce, heardAt, textOf } from './asked.ts';
import { causeRead } from './cause.ts';
import { choicesOf } from './choices.ts';
import { observed } from './devices.ts';
import { extensionsOf, libraryOf, needsOf, permissionsOf } from './documents.ts';
import { plansOf } from './foreseen.ts';
import { gateOf } from './gate.ts';
import { knownNow } from './identified.ts';
import { jobs } from './jobs.ts';
import { leftoversOf } from './leftovers.ts';
import { lingering } from './lingering.ts';
import { machinefilesOf } from './machinefiles.ts';
import { healthOf, rulesOf } from './observed.ts';
import { goneOf, targetsOf } from './placed.ts';
import type { Known } from './placed.ts';
import { exposed } from './places.ts';
import { reachingOf } from './reached.ts';
import type { Reaching } from './reached.ts';
import { keeping, renewed } from './renewed.ts';
import { journalOf } from './reports.ts';
import { hypervisorOf, thisDeviceOf } from './shown.ts';
import { planOf } from './steps.ts';
import { runningOf, timedBy } from './usual.ts';

// value: the updates this window has under way, which answer for themselves.
type Own = { updates: number };

const nowOf = ({ timer }: Link): number => timer.now?.().getTime() ?? 0;
const isUpdate = ({ asked }: Operation): boolean => asked?.name === UPDATE;

// value: the updates that ran and that a new list no longer holds, over at the moment it was read.
const lostOf = (
    was: ReadonlyMap<string, Operation>,
    now: readonly { readonly id: string }[],
    ended: number,
): readonly Operation[] =>
    [...was.values()]
        .filter((one) => isUpdate(one) && one.ended === undefined)
        .filter(({ id }) => !now.some((one) => one.id === id))
        .map((one) => ({ ...one, ended, state: 'interrupted' }));

// value: whether an update is over that was not when last told, or that ended unseen since the feed was followed.
const overSince = (was: Operation | undefined, one: Operation, since: number): boolean =>
    isUpdate(one) &&
    one.ended !== undefined &&
    (was === undefined ? one.ended > since : was.ended === undefined);

// value: the operations the engine feeds, from operations.list then operations.watch, each the last told of it.
// invariant: an update this window did not ask, or lost with its page, is an act answered once the engine says it ended or
// invariant: no longer lists it: what it changed is read again. One no longer listed reads ended until the next list.
function operationsFollowed(link: Link, own: Own): Follow<readonly Operation[]> {
    return (heard) => {
        const all = new Map<string, Operation>();
        const since = nowOf(link);
        return fedOf(
            link,
            (fed) => {
                const was = new Map(all);
                if (fed.kind === 'listed') {
                    all.clear();
                    for (const one of [
                        ...lostOf(was, fed.operations, nowOf(link)),
                        ...fed.operations.map(runningOf),
                    ]) {
                        all.set(one.id, one);
                    }
                } else if (fed.kind === 'changed') {
                    all.set(fed.operation.id, runningOf(fed.operation));
                } else {
                    return;
                }
                const value = [...all.values()];
                heard({ at: heardAt(link), kept: false, kind: 'read', value });
                if (
                    own.updates === 0 &&
                    value.some((one) => overSince(was.get(one.id), one, since))
                ) {
                    link.acts?.answered(UPDATE);
                }
            },
            heard,
        );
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
        own,
        reaching,
    }: {
        readonly away: () => void;
        readonly gate: ReturnType<typeof gateOf>;
        readonly known: Known;
        readonly own: Own;
        readonly reaching: Reaching;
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
        const mine = call.name === UPDATE ? 1 : 0;
        own.updates += mine;
        try {
            const ran = await run(link, gate.acting(), call, { answer, attempt, away, progress });
            if (call.name === 'devices.reach' && (ran.kind === 'done' || ran.unanswered === true)) {
                reaching.tried(text(call, 'device'), ran.kind === 'done');
            }
            if (sent) {
                link.acts?.answered(call.name);
            }
            return ran;
        } finally {
            own.updates -= mine;
        }
    };
}

// invariant: the fleet as the engine of this tree serves it, through the transport the window already holds: the
// machines and the operations are followed, needs.list, machinefile.list and machinefile.plan are asked once per
// subscription and never in a loop, the other reads (hypervisor.show and devices.show among them) once each, and every field no
// engine call serves is unserved, never drawn from the fixture. It maps the contracts' documents and nothing else.
export function engineFleet(source: Link): Fleet {
    const waits = waitsOf();
    const own: Own = { updates: 0 };
    const link = { ...source, waits };
    const known = { devices: undefined, peers: false, pending: false };
    const reaching = reachingOf(link);
    const devices = observed(link, known, reaching);
    const gate = gateOf(link, known, devices);
    const { local } = targetsOf(known);
    const left = lingering(link);
    const timed = timedBy(journalOf(link), known);
    return {
        aimed: async (name) => await aimedAt(link, name),
        waiting: waits.waiting,
        ...exposed(link, known, left.acts),
        ...reports(link),
        cause: causeRead(link, known),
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
        journal: renewed(link, timed.journal),
        known: async (call) => await knownNow(link, known, call),
        look: reaching.look,
        library: askedOnce(link, { call: 'library.list', read: libraryOf, what: 'a Library' }),
        machinefile: machinefilesOf(link, known, { devices, local }),
        needs: askedOnce(link, { call: 'needs.list', read: needsOf, what: 'needs' }),
        plan: planOf(link, gate.acting),
        operations: shared(operationsFollowed(link, own), link.visibility),
        run: running(link, { away: left.away, gate, known, own, reaching }),
        source: 'engine',
        usual: timed.usual,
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
