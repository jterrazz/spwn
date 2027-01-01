import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Operation } from '../../../../application/fleet/model.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import { UPDATE } from '../../../../application/fleet/updated.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import { engineLine } from '../engine.ts';
import { imagesIn } from '../images.ts';
import { fedOf } from '../operations.ts';
import { storeOf } from '../store.ts';
import type { Store } from '../store.ts';
import { waitsOf } from '../transport.ts';
import { shared } from '../visible.ts';
import type { Link } from '../watched.ts';
import { run } from './acted.ts';
import { aimedAt } from './aimed.ts';
import { askedOnce, heardAt, textOf } from './asked.ts';
import { causeRead } from './cause.ts';
import { choicesOf } from './choices.ts';
import { composingOf } from './composed.ts';
import { observed } from './devices.ts';
import { extensionsOf, libraryOf, machinefileOf, permissionsOf } from './documents.ts';
import { doingOf } from './doing.ts';
import type { Doing } from './doing.ts';
import { foldersOf } from './folders.ts';
import { plansOf } from './foreseen.ts';
import { gateOf } from './gate.ts';
import { knownNow } from './identified.ts';
import { jobs } from './jobs.ts';
import { leftoversOf } from './leftovers.ts';
import { machinefilesOf } from './machinefiles.ts';
import { makesOf } from './making.ts';
import { needsOf } from './needed.ts';
import { healthOf, rulesOf } from './observed.ts';
import { targetsOf } from './placed.ts';
import { exposed } from './places.ts';
import { reachingOf } from './reached.ts';
import type { Reaching } from './reached.ts';
import { journalOf } from './reports.ts';
import { hypervisorOf, thisDeviceOf } from './shown.ts';
import { planOf } from './steps.ts';
import { unlistedOf } from './unlisted.ts';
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

// invariant: an act says its word on its machine from the press to the first list read after its answer. On a list not
// invariant: read again it waits for it, and one that cannot be done there any more is refused in words, never sent.
function running(
    link: Link,
    {
        doing,
        gate,
        own,
        reaching,
    }: {
        readonly doing: Doing;
        readonly gate: ReturnType<typeof gateOf>;
        readonly own: Own;
        readonly reaching: Reaching;
    },
): Fleet['run'] {
    return async (call, answer, attempt, progress) => {
        const word = doing.begin(call);
        const refused = gate.held(call) ? await gate.ready(call) : gate.gone(call);
        if (refused !== undefined) {
            word.over();
            return refused;
        }
        const sent = gate.built(call.name, call);
        const mine = call.name === UPDATE ? 1 : 0;
        own.updates += mine;
        try {
            const ran = await run(link, gate.acting(), call, { answer, attempt, progress });
            if (call.name === 'devices.reach' && (ran.kind === 'done' || ran.unanswered === true)) {
                reaching.tried(text(call, 'device'), ran.kind === 'done');
            }
            if (ran.kind === 'refused' && ran.unanswered !== true) {
                word.over();
            }
            word.answered();
            if (sent) {
                link.acts?.answered(call.name);
            }
            return ran;
        } catch (error) {
            word.over();
            throw error;
        } finally {
            own.updates -= mine;
        }
    };
}

// value: whether a machine follows a Machinefile, asked once.
const followedOn =
    (link: Parameters<typeof askedOnce>[0]): NonNullable<Fleet['followed']> =>
    (machine) =>
        askedOnce(link, {
            call: 'machinefile.list',
            input: { machine },
            read: (answer) => {
                const file = machinefileOf(machine, answer);
                return file && file.follows !== false;
            },
            what: 'its Machinefile',
        });

// invariant: the fleet as the engine of this tree serves it, through the transport the window already holds: the
// reads the engine keeps are watched and the operations followed, the others are asked once per subscription and never in a
// loop, and every field no engine call serves is unserved, never drawn from the fixture. It maps the contracts' documents and nothing else.
export function engineFleet(source: Link): Fleet {
    const waits = waitsOf();
    const own: Own = { updates: 0 };
    const link = { ...source, waits };
    const known = { devices: undefined, peers: false, pending: false };
    const doing = doingOf();
    const reaching = reachingOf(link);
    const store = storeOf(link);
    const devices = observed({ link, store }, known, { doing, reaching });
    const gate = gateOf(link, known, { devices, doing });
    const { local } = targetsOf(known);
    const timed = timedBy(journalOf(store), known);
    return {
        aimed: async (name) => await aimedAt(link, name),
        waiting: waits.waiting,
        ...exposed({ link, store }, known, devices),
        ...reports(store),
        cause: causeRead(store, known),
        choices: store.follow({
            call: 'settings.levels',
            what: 'plugin settings',
            read: choicesOf,
        }),
        canReview: local,
        composing: composingOf({ link, store }),
        making: makesOf(link),
        followed: followedOn(link),
        ...plansOf(link, (id) => targetsOf(gate.acting()).local(id)),
        built: gate.built,
        fresh: gate.fresh,
        device: store.follow({ call: 'devices.show', read: thisDeviceOf, what: 'this device' }),
        ...jobs({ link, store }, gate.acting),
        devices,
        leftovers: leftoversOf(devices),
        engine: shared(engineLine(link)),
        ...listed(store),
        hypervisor: store.follow({
            call: 'hypervisor.show',
            read: hypervisorOf,
            what: 'the hypervisor',
        }),
        journal: timed.journal,
        known: async (call) => await knownNow(link, known, call),
        look: reaching.look,
        library: store.follow({ call: 'library.list', read: libraryOf, what: 'a Library' }),
        machinefile: machinefilesOf({ link, store }, known, { devices, local }),
        needs: store.follow({ call: 'needs.list', read: needsOf, what: 'needs' }),
        plan: planOf(link, gate.acting),
        operations: shared(operationsFollowed(link, own), link.visibility),
        ready: gate.ready,
        held: gate.held,
        run: running(link, { doing, gate, own, reaching }),
        source: 'engine',
        usual: timed.usual,
    };
}
// value: the extensions the engine has, and what each may do.
function listed(store: Store): Pick<Fleet, 'extensions' | 'folders' | 'permissions' | 'unlisted'> {
    return {
        extensions: store.follow({
            call: 'extensions.list',
            read: extensionsOf,
            what: 'extensions',
        }),
        folders: store.follow({ call: 'library.list', read: foldersOf, what: 'a Library' }),
        permissions: store.follow({
            call: 'permissions.list',
            read: permissionsOf,
            what: 'permissions',
        }),
        unlisted: store.follow({ call: 'library.list', read: unlistedOf, what: 'a Library' }),
    };
}

function reports(store: Store): Pick<Fleet, 'health' | 'images' | 'rules' | 'rulesFor' | 'upkeep'> {
    return {
        health: store.follow({
            call: 'checks.list',
            what: 'checks',
            read: healthOf,
        }),
        images: store.follow({
            call: 'images.list',
            read: imagesIn,
            what: 'images',
        }),
        rulesFor: (machine) =>
            store.follow({
                call: 'rules.list',
                input: { machine },
                what: 'guest rules',
                read: rulesOf,
            }),
        rules: store.follow({ call: 'rules.list', what: 'rules', read: rulesOf }),
        upkeep: store.follow({
            call: 'upkeep.show',
            what: 'upkeep',
            read: (answer) => textOf(answer, 'at'),
        }),
    };
}
