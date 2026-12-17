import type { Core, Fleet, Given, Reach, Spaces, World } from './engine/engine/composition.ts';
import { hereAlone, over, rooted } from './engine/engine/composition.ts';
import { noMachine as hostNoMachine, unreachable } from './engine/host/host.ts';
import { guestDial } from './engine/link/composition.ts';
import { stores as ruleStores, Upkeep } from './engine/rules/composition.ts';
import type { Journal } from './engine/rules/composition.ts';
import { confined, createRoot, escalates } from './engine/system/composition.ts';
import type { Files } from './engine/system/contract/files.ts';
import type { Kernel } from './engine/system/contract/kernel.ts';
import type { System } from './engine/system/contract/local.ts';
import type { Extension } from './extension/extension.ts';
import { thisMac } from './extension/machine.ts';
import type { Handler } from './kernel/call/call.ts';
import { hosts, leaf } from './kernel/configuration/place.ts';
import type { Context } from './kernel/confirmation/context.ts';
import { from, silent } from './kernel/failure/mode.ts';
import type { Mode } from './kernel/failure/mode.ts';
import { forgettingEach } from './kernel/record/forgotten.ts';
import type { Store } from './kernel/record/record.ts';
import { compose as checks, listing, sources, store } from './machine/checks/composition.ts';
import { noneUnplaced, opener, showing } from './machine/hypervisor/composition.ts';
import type { Opening, Given as Tart } from './machine/hypervisor/composition.ts';
import { leaseOf } from './machine/hypervisor/contract/hypervisor.ts';
import {
    forRebuild,
    store as images,
    keyOf,
    locks,
    own as ownImages,
    reclaimable,
} from './machine/image/composition.ts';
import {
    computerNamed,
    creationOf,
    keys as defaultKeys,
    homeOf,
    inventory,
    listedFirst,
    macCalls,
    store as machines,
    own,
    pairedMacs,
    shipped,
    shownBy,
    takenOn,
    thisMacBeside,
} from './machine/machine/composition.ts';
import type { Guest, Home, SSH } from './machine/machine/composition.ts';
import { badName, noMachine } from './machine/machine/contract/modes.ts';
import {
    followed,
    forFleet,
    composed as machinefile,
    placed,
    resolved,
} from './machine/machinefile/composition.ts';
import { list } from './machine/machinefile/contract/machinefile.ts';
import { judging, compose as overview } from './machine/overview/composition.ts';
import { store as installs, composed as plugin } from './machine/plugin/composition.ts';
import type { Given as Plugged } from './machine/plugin/composition.ts';
import { forgetting, lead, levelStore, compose as setting } from './machine/setting/composition.ts';
import { here, compose as setup, store as setups } from './machine/setup/composition.ts';
import { initOf, unnamed } from './machine/setup/contract/setup.ts';

export { type Guest, identified, idOf, login, reaches } from './machine/machine/composition.ts';
export { buildGuestOf, pinned } from './machine/image/composition.ts';
export { libraryName } from './machine/machinefile/contract/machinefile.ts';

export type Besides = Pick<Plugged, 'file' | 'pack' | 'plugin' | 'plugins'> & {
    readonly calls?: readonly Handler[];
    readonly journal?: Journal;
    readonly images?: NonNullable<Parameters<typeof ownImages>[0]['recipes']>['images'];
    readonly library?: Parameters<typeof resolved>[1];
};

export type Grounds = {
    readonly beside?: (given: Given) => Besides;
    readonly lists?: Spaces['lists'];
    readonly data: string;
    readonly folder: (root: string) => Promise<Files>;
    readonly guests?: readonly Guest[];
    readonly home: { readonly homed?: (context: Context) => Promise<Home>; readonly path: string };
    readonly hosting: Tart['hosting'];
    readonly kernel: Kernel;
    readonly mac?: boolean;
    // value: the program that asks the owner the rights of an administrator on This Mac, named by the face that draws
    // its question (ADR-011); none where no face draws it, and every plan with an admin step is refused there.
    readonly askpass?: string;
    readonly project: { readonly files: Files; readonly path: string };
    readonly self: string;
    // value: the data folder of an engine with no project, its settings' values kept there (plan amendment 202).
    readonly settings?: Parameters<typeof forgetting>[0];
    readonly state: string;
    readonly stores?: readonly Store[];
    readonly system: System;
};

// value: a refusal a face answers by asking the person one input of the call that refused, then the call again with it.
export type Question = { readonly call: string; readonly input: string; readonly refused: Mode };

export const questions: readonly Question[] = [
    { call: initOf.name, input: 'name', refused: unnamed },
];

const stores = [machines, images, installs, setups, store, levelStore, ...ruleStores];
const guestLogin = { most: 1_048_576, user: 'admin' };

// value: the engine's own `tart` as its brick opens it: on the engine's folder of data, by the system it made.
function tartOf(grounds: Grounds): Opening {
    const { data, folder, hosting, system } = grounds;
    return { data, folder, hosting, installs: system.installs, runner: system.programs };
}

// invariant: each channel writes only its own block in the shared ssh configuration.
function spelled(grounds: Grounds, reach: Reach): { readonly ssh?: SSH } {
    if (grounds.state === '' || grounds.self === '') {
        return {};
    }
    const [led, unled] = lead('ssh', leaf, '#');
    return {
        ssh: {
            hosts,
            lead: led,
            own: reach.own,
            path: grounds.state,
            program: grounds.self,
            state: async () => await grounds.folder(grounds.state),
            unlead: unled,
        },
    };
}

// invariant: a machine not there, unreachable or silent is said in the API's words, whichever brick was asked.
async function said<T>(name: string, asked: Promise<T>): Promise<T> {
    try {
        return await asked;
    } catch (error) {
        if ([noMachine.code, badName.code].includes(from(error).mode.code)) {
            throw hostNoMachine.of(name);
        }
        throw from(error).mode === silent ? from(error) : unreachable.because(name, error);
    }
}

type Builds = {
    declared?: ReturnType<typeof followed>;
    readonly upkeep: Upkeep;
    by?: ReturnType<typeof forFleet>;
    recipes?: Parameters<typeof ownImages>[0]['recipes'];
};

function besideOf(grounds: Grounds): (given: Given) => Besides & Parameters<typeof setting>[2] {
    let held: ReturnType<ReturnType<typeof besideOf>> | undefined;
    return (given) => {
        const born = creationOf(given.shelf);
        held ??= { ...grounds.beside?.(given), born, data: grounds.settings };
        return held;
    };
}

function setupOf(grounds: Grounds, { shelf }: Given) {
    const { data, folder: open, home } = grounds;
    return { data, home: home.path, judge: computerNamed, open, shelf, taken: takenOn(shelf) };
}

// invariant: one root serves all parts. Only the fleet receives its raw guest port.
function spaced(grounds: Grounds, clock: World['clock']): Spaces {
    const root = createRoot(grounds.kernel);
    const port = rooted(root, grounds.askpass ?? '');
    const besides = besideOf(grounds);
    const project = placed(grounds.project.files, grounds.folder);
    const builds: Builds = { upkeep: new Upkeep(inventory, list, clock) };
    const declaredBy = (given: Given) => followed(project, given.open, besides(given).library);
    const historyPart = machinefile({ keys: [], project, root: undefined });
    const observing = (given: Given) => sources(given, given.open(historyPart), declaredBy(given));
    return {
        denied: builds.upkeep.denied,
        calls: (given) => [
            ...(builds.upkeep.rules?.calls ?? []),
            listing(observing(given)),
            ...showing({ ...grounds, installs: grounds.system.installs }),
            ...setup(setupOf(grounds, given)),
            ...(besides(given).calls ?? []),
        ],
        declared: declaredBy,
        fleet: (reach) => fleetOf(grounds, reach, { builds, root: root.guest }),
        here,
        lists: grounds.lists ?? [],
        parts: (given): readonly Extension[] => {
            const ported = port(given.made);
            const { library, journal } = besides(given);
            builds.upkeep.setup(given, journal);
            builds.recipes = { images: besides(given).images, read: resolved(project, library) };
            const declared = declaredBy(given);
            builds.declared = declared;
            const prefs = setting(project, given.effects, besides(given), { ...given, declared });
            const { part: plugins, standing: items } = plugin({
                ...besides(given),
                confine: confined,
                declared,
                escalates,
                home: { open: grounds.folder, path: grounds.home.path },
                root: ported,
                shelf: given.shelf,
                wait: grounds.hosting.wait,
            });
            const reads = { ...given.reads, checked: { ...besides(given), declared, items } };
            const read = overview(given.needs, given.briefs, given.stopped, reads);
            const installing = plugins.keys?.find((key) => key.name === 'plugins');
            const keys = [
                ...given.keys,
                ...defaultKeys(),
                ...[plugins, prefs, read].flatMap((part) => part.keys ?? []),
                ...(installing === undefined ? [] : [keyOf(installing)]),
            ];
            const judges = judging(reads.checked);
            const files = machinefile({ judges, keys, library, project, root: ported });
            builds.by = forFleet({ keys, library, open: given.open(files), project, root: ported });
            const inspect = judging({ ...besides(given), declared, clock: given.now });
            const checked = checks({ ...observing(given), judges: inspect });
            return [read, prefs, builds.upkeep.maintain(files, declared), plugins, checked];
        },
        root: port,
        stores: [...stores, ...(grounds.stores ?? [])],
    };
}

type ListedFleet = Fleet &
    Pick<ReturnType<typeof own>, 'watching'> &
    Required<Pick<Fleet, 'calls' | 'names' | 'place'>>;

type Fleeted = { readonly builds: Builds; readonly root: Parameters<typeof own>[0]['root'] };
function imageCalls(given: Parameters<typeof ownImages>[0]) {
    const { builds, clock, open, recipes, shelf } = given;
    return ownImages({ builds, clock, open, recipes, shelf });
}

function fleetOf(grounds: Grounds, reach: Reach, fleeted: Fleeted): Fleet {
    const open = opener(tartOf(grounds));
    const owned = own({
        clock: reach.now,
        forget: forgettingEach([forgetting(grounds.settings), reach.forget]),
        home: homeOf(grounds.home),
        key: reach.own,
        locks: locks(reach.shelf),
        machinefiles: fleeted.builds.by?.instances,
        declared: fleeted.builds.declared,
        rebuildImages: forRebuild(reach.shelf, open),
        volume: { path: grounds.data, runner: grounds.system.programs },
        monotonic: grounds.kernel.clock.monotonic,
        open,
        pages: reach.pages,
        pressure: fleeted.builds.upkeep.pressure(grounds.system, grounds.home.path),
        programs: shipped(grounds.guests),
        reach: guestDial({ own: reach.own, sign: reach.sign }, guestLogin),
        ...(fleeted.root === undefined ? {} : { root: fleeted.root }),
        shelf: reach.shelf,
        ...spelled(grounds, reach),
        thisMac: here(reach.shelf),
        warn: reach.tell,
    });
    const macs = pairedMacs({ paired: reach.paired, state: grounds.state, tell: reach.tell });
    const fleet = owned.reaching(grounds.project.path);
    const { by, recipes } = fleeted.builds;
    const { mark, seal, unmark } = owned;
    const bake = by === undefined ? {} : { bake: by.bake };
    const builds = { ...bake, mark, seal: hereAlone(seal), unmark };
    const imageGrounds = { builds, clock: reach.now, open, recipes, shelf: reach.shelf };
    const creation = creationOf(reach.shelf);
    fleeted.builds.upkeep.connect(owned.benches, reclaimable(imageGrounds), creation);
    const { find: located, run: ranOn } = thisMacBeside(grounds, fleet);
    const titled = { mac: grounds.mac === true, named: here(reach.shelf) };
    return listedFirst<ListedFleet>(titled, {
        watching: fleet.watching,
        address: async (context, name) => await leaseOf(open, context, name),
        building: async (context, id) => id !== thisMac && (await fleet.building(context, id)),
        calls: [...fleet.calls, ...imageCalls(imageGrounds), ...macCalls(macs)],
        creation,
        locate: async (context, name) => await said(name, located(context, name)),
        made: fleet.made,
        names: async (context) => await fleet.names(context).catch(noneUnplaced),
        pinned: owned.pinnedKey,
        ...shownBy(fleet.calls),
        run: async (context, name, command) => {
            const ran = await said(name, ranOn(context, name, command));
            return { exit: ran.exit, output: ran.output };
        },
        spell: owned.spell,
        stop: async (context, name) => await said(name, fleet.stop(context, name)),
        system: async (context, name) => await fleet.system(context, name),
        unled: owned.unled,
    });
}

export function compose(world: World, grounds: Grounds, ...extensions: readonly Extension[]): Core {
    return over(world, spaced(grounds, world.clock), ...extensions);
}
