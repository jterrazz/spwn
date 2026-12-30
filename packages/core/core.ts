import type { Core, Fleet, Given, Machinery, Reach, World } from './engine/engine/composition.ts';
import { guestHomes, heard, hereAlone, over, rooted } from './engine/engine/composition.ts';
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
import { listing, compose as run, saved, sources, store } from './machine/checks/composition.ts';
import { opener, showing, standing, unplaced } from './machine/hypervisor/composition.ts';
import type { Opening, Given as Tart } from './machine/hypervisor/composition.ts';
import { leaseOf } from './machine/hypervisor/contract/lease.ts';
import {
    store as images,
    keyOf,
    knowing,
    own as ownImages,
    reclaimable,
    underway,
} from './machine/image/composition.ts';
import {
    computerNamed,
    creationOf,
    keys as defaultKeys,
    homeOf,
    inventory,
    listedFirst,
    macCalls,
    stores as machines,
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
    foreseeing,
    forFleet,
    composed as machinefile,
    placed,
    resolved,
} from './machine/machinefile/composition.ts';
import { list } from './machine/machinefile/contract/machinefile.ts';
import { backing, judging, compose as overview } from './machine/overview/composition.ts';
import { blanks, store as installs, composed as plugin } from './machine/plugin/composition.ts';
import type { Given as Plugged } from './machine/plugin/composition.ts';
import { forgetting, lead, levelStore, compose as setting } from './machine/setting/composition.ts';
import { here, compose as setup, store as setups } from './machine/setup/composition.ts';
import { naming } from './machine/setup/contract/setup.ts';

export { type Guest, identified, idOf, login, reaches } from './machine/machine/composition.ts';
export { buildGuestOf, nextGuestOf, pinned } from './machine/image/composition.ts';
export { imageFiles, imagePath, libraryName } from './machine/machinefile/contract/machinefile.ts';
export { unproved as cleanupLeft, strange as notOurs } from './engine/rules/contract/rules.ts';
export { listDownloading, noSuchPackage, stepFailed } from './machine/plugin/contract/modes.ts';

export type Besides = Pick<Plugged, 'file' | 'pack' | 'plugin' | 'plugins'> & {
    readonly calls?: readonly Handler[];
    readonly manifests?: Parameters<typeof setting>[2]['manifests'];
    readonly journal?: Journal;
    readonly images?: NonNullable<Parameters<typeof ownImages>[0]['recipes']>['images'];
    readonly library?: Parameters<typeof resolved>[1];
};

export type Grounds = {
    readonly beside?: (given: Given) => Besides;
    readonly lists?: Machinery['lists'];
    readonly data: string;
    readonly folder: (root: string) => Promise<Files>;
    readonly guests?: readonly Guest[];
    readonly home: { readonly homed?: (context: Context) => Promise<Home>; readonly path: string };
    readonly hosting: Tart['hosting'];
    readonly kernel: Kernel;
    readonly mac?: boolean;
    // value: the program a face names to ask the owner an administrator's rights (ADR-011); none refuses admin steps.
    readonly askpass?: string;
    readonly project: { readonly files: Files; readonly path: string };
    readonly self: string;
    // value: the data folder of an engine with no project, its settings' values kept there.
    readonly settings?: Parameters<typeof forgetting>[0];
    readonly state: string;
    readonly stores?: readonly Store[];
    readonly system: System;
    readonly unread?: readonly Mode[];
};

// value: a refusal a face answers by asking the person one input of the call that refused, then the call again with it.
export type Question = { readonly call: string; readonly input: string; readonly refused: Mode };

export const questions: readonly Question[] = [naming];

const stores = [...machines, images, installs, setups, store, levelStore, ...ruleStores];
const guestLogin = { most: 1_048_576, user: 'admin' };
// value: the calls that read the Library, whose refusal of a read (`unread`) each says as its own.
const readers = /^(?:checks|images|machinefile|plugins|settings)\.|^machines\.create$/u;

// value: the engine's own `tart` as its brick opens it: on the engine's folder of data, by the system it made.
function tartOf({ data, folder, hosting, system }: Grounds): Opening {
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
    readonly upkeep: Upkeep;
    by?: ReturnType<typeof forFleet>;
    recipes?: Parameters<typeof ownImages>[0]['recipes'];
};

function besideOf({ beside, mac, settings: data }: Grounds, part: Extension) {
    let held: (Besides & Parameters<typeof judging>[0] & Parameters<typeof setting>[2]) | undefined;
    return (given: Given) => {
        const reached = { data, homes: guestHomes, host: backing(mac, given, part) };
        return (held ??= { ...beside?.(given), ...reached, born: creationOf(given.shelf) });
    };
}

function setupOf({ data, folder: open, home }: Grounds, { shelf }: Given) {
    return { data, home: home.path, judge: computerNamed, open, shelf, taken: takenOn(shelf) };
}

// invariant: one root serves all parts. Only the fleet receives its raw guest port.
function handed(grounds: Grounds, clock: World['clock']): Machinery {
    const rights = createRoot(grounds.kernel);
    const port = rooted(rights, grounds.askpass ?? '');
    const project = placed(grounds.project, grounds.folder, grounds.kernel.boot.realpath);
    const historyPart = machinefile({ keys: [], project, root: undefined });
    const besides = besideOf(grounds, historyPart);
    const upkeep = new Upkeep(inventory, list, clock);
    const builds: Builds = { upkeep };
    const declaredBy = (given: Given) => followed(project, given.open, besides(given).library);
    const observing = (given: Given) => sources(given, given.open(historyPart), declaredBy(given));
    return {
        denied: upkeep.denied,
        calls: (given) => [
            ...[upkeep.rules, builds.by].flatMap((one) => one?.calls ?? []),
            listing(observing(given)),
            ...showing({ ...grounds, installs: grounds.system.installs }),
            ...setup(setupOf(grounds, given)),
            ...(besides(given).calls ?? []),
        ],
        declared: declaredBy,
        fleet: (reach) => fleetOf(grounds, reach, { builds, root: rights.guest }),
        here,
        lists: grounds.lists ?? [],
        parts: (given): readonly Extension[] => {
            const [root, { folder }, { open }] = [port(given.made), grounds, given];
            const { born, images: shelf, library, journal } = besides(given);
            upkeep.setup(given, journal);
            builds.recipes = { images: shelf, read: resolved(project, library, grounds.folder) };
            const declared = declaredBy(given);
            const prefs = setting(project, given.effects, besides(given), { ...given, declared });
            const { part: plugins, ...held } = plugin({
                ...besides(given),
                confine: confined,
                declared,
                escalates,
                home: { open: grounds.folder, path: grounds.home.path },
                root,
                shelf: given.shelf,
                wait: grounds.hosting.wait,
            });
            const checked = { ...besides(given), ...held, declared, items: held.standing };
            const reads = { ...given.reads, checked, ...saved(observing(given)) };
            const read = overview(given.needs, given.briefs, given.stopped, reads);
            const [judges, made] = [judging(checked), defaultKeys(knowing(given.shelf).system)];
            const keys = [
                ...given.keys,
                ...[{ keys: made }, plugins, prefs, read].flatMap((one) => one.keys ?? []),
                ...(plugins.keys ?? []).filter((key) => key.name === 'plugins').map(keyOf),
            ];
            const seer = foreseeing({ ...blanks, known: knowing(given.shelf).system }, born, given);
            const files = machinefile({ journal, judges, keys, library, project, root, seer });
            builds.by = forFleet({ folder, keys, library, open: open(files), project, root, seer });
            const inspect = judging({ ...besides(given), ...held, declared, clock: given.now });
            const checks = run({ ...observing(given), judges: inspect });
            return [read, prefs, upkeep.maintain(files, declared), plugins, checks];
        },
        root: port,
        stores: [...stores, ...(grounds.stores ?? [])],
    };
}
type ListedFleet = Fleet &
    Pick<ReturnType<typeof own>, 'watching'> &
    Required<Pick<Fleet, 'calls' | 'names' | 'place'>>;
type Fleeted = { readonly builds: Builds; readonly root: Parameters<typeof own>[0]['root'] };
function buildsOf({ by }: Builds, host: ReturnType<typeof own>) {
    return { ...host, ...(by && { bake: by.bake }), seal: hereAlone(host.seal), ...underway() };
}

function ownOn(grounds: Grounds, reach: Reach, given: Fleeted, open: ReturnType<typeof opener>) {
    return own({
        clock: reach.now,
        follow: reach.follow,
        forget: forgettingEach([forgetting(grounds.settings), reach.forget]),
        home: homeOf({ ...grounds.home, programs: grounds.system.programs }),
        journal: given.builds.upkeep.journal,
        key: reach.own,
        knows: knowing(reach.shelf).knows,
        locks: knowing(reach.shelf).locks,
        mac: grounds.system.programs,
        machinefiles: given.builds.by?.instances,
        monotonic: grounds.kernel.clock.monotonic,
        open,
        pages: reach.pages,
        pressure: given.builds.upkeep.pressure(grounds.system, grounds.home.path),
        programs: shipped(grounds.guests),
        reach: guestDial({ own: reach.own, sign: reach.sign }, guestLogin),
        ...(given.root === undefined ? {} : { root: given.root }),
        shelf: reach.shelf,
        ...spelled(grounds, reach),
        started: reach.started,
        thisMac: here(reach.shelf),
        unplaced,
        warn: reach.tell,
    });
}

function fleetOf(grounds: Grounds, reach: Reach, fleeted: Fleeted): Fleet {
    const open = opener(tartOf(grounds));
    const owned = ownOn(grounds, reach, fleeted, open);
    const fleet = owned.reaching(grounds.project.path);
    const [{ now: clock, paired, shelf, tell }, { recipes }] = [reach, fleeted.builds];
    const macs = macCalls(pairedMacs({ paired, state: grounds.state, tell }));
    const builds = buildsOf(fleeted.builds, owned);
    const disks = reclaimable({ builds, clock, inventory, open, recipes, shelf });
    const imaged = ownImages({ builds, clock, inventory, open, recipes, shelf });
    fleeted.builds.upkeep.connect(owned.benches, disks, creationOf(shelf));
    const { find: located, run: ranOn } = thisMacBeside(grounds, fleet);
    const titled = { mac: grounds.mac === true, named: here(reach.shelf) };
    return listedFirst<ListedFleet>(titled, {
        watching: fleet.watching,
        ...owned.engines,
        rooted: hereAlone(owned.rooted),
        ...standing(tartOf(grounds), open),
        address: async (context, name) => await leaseOf(open, context, name),
        resolve: async (context, name) =>
            grounds.mac === true && name === thisMac
                ? { id: thisMac, name: thisMac }
                : await said(name, fleet.resolve(context, name)),
        calls: [...fleet.calls, ...imaged, ...macs],
        creation: creationOf(shelf),
        locate: async (context, name) => await said(name, located(context, name)),
        made: fleet.made,
        names: async (context) => await fleet.names(context),
        ...shownBy(fleet.calls),
        run: async (...asked) => await said(asked[1], ranOn(...asked)),
        ...disks.opening,
        stop: async (context, name) => await said(name, fleet.stop(context, name)),
        system: async (context, name) => await fleet.system(context, name),
    });
}

export function compose(world: World, grounds: Grounds, ...extensions: readonly Extension[]): Core {
    return over(world, heard(handed(grounds, world.clock), readers, grounds.unread), ...extensions);
}
