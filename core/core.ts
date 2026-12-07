import type { Core, Fleet, Given, Reach, Spaces, World } from './engine/engine/composition.ts';
import { hereAlone, over, rooted } from './engine/engine/composition.ts';
import { noMachine as hostNoMachine, unreachable } from './engine/host/host.ts';
import { guestDial } from './engine/link/composition.ts';
import { confined, createRoot, escalates } from './engine/system/composition.ts';
import type { Files } from './engine/system/contract/files.ts';
import type { Kernel } from './engine/system/contract/kernel.ts';
import type { System } from './engine/system/contract/local.ts';
import type { Extension } from './extension/extension.ts';
import { thisMac } from './extension/machine.ts';
import { Router } from './kernel/call/call.ts';
import type { Handler } from './kernel/call/call.ts';
import { hosts, leaf } from './kernel/configuration/place.ts';
import type { Context } from './kernel/confirmation/context.ts';
import { from } from './kernel/failure/mode.ts';
import type { Mode } from './kernel/failure/mode.ts';
import type { Store } from './kernel/record/record.ts';
import { opener, showing } from './machine/hypervisor/composition.ts';
import type { Opening, Given as Tart } from './machine/hypervisor/composition.ts';
import { leaseOf } from './machine/hypervisor/contract/hypervisor.ts';
import { store as images, keyOf, locks, own as ownImages } from './machine/image/composition.ts';
import {
    behindTheMarker,
    computerNamed,
    creationOf,
    homeOf,
    isUnmarked,
    listedFirst,
    macCalls,
    store as machines,
    markedAlone,
    marker,
    own,
    pairedMacs,
    shipped,
    shownBy,
    thisMacBeside,
} from './machine/machine/composition.ts';
import type { Guest, Home, SSH } from './machine/machine/composition.ts';
import { badName, noMachine } from './machine/machine/contract/modes.ts';
import {
    baked,
    followed,
    compose as machinefile,
    resolved,
} from './machine/machinefile/composition.ts';
import { compose as overview } from './machine/overview/composition.ts';
import { store as installs, compose as plugin } from './machine/plugin/composition.ts';
import type { Given as Plugged } from './machine/plugin/composition.ts';
import { forgetting, lead, compose as setting } from './machine/setting/composition.ts';
import { here, owning, compose as setup, store as setups } from './machine/setup/composition.ts';
import { initOf, unnamed } from './machine/setup/contract/setup.ts';

// value: a guest program this build ships, a machine's login and its name judged, the calls a face runs ssh for; and
// what the engine's lock table keys an act by: the id a make derives from a name, and the guest an image is built in,
// and the images fetched alone, which no clash of a make's id may name.
export { type Guest, identified, idOf, login, reaches } from './machine/machine/composition.ts';
export { buildGuestOf, pinned } from './machine/image/composition.ts';

// value: what the program composes beside the core and hands its bricks: the calls of the Library, its sources and the
// journal; the readers of the plugins, the packs, the store's files, the Library's files and its images' names (amendment 112).
export type Besides = Pick<Plugged, 'file' | 'pack' | 'plugin' | 'plugins'> & {
    readonly calls?: readonly Handler[];
    readonly images?: NonNullable<Parameters<typeof ownImages>[0]['recipes']>['images'];
    readonly library?: Parameters<typeof resolved>[1];
};

// value: what only the composition root has: the kernel root is made over, the system it made, the program's data and
// state, the program, the home, the project, a folder opened through the door, how `tart` waits and on which system,
// the guests this build ships (none for a build of the sources), the program's besides, stores, and Machine space pages
// (the Library and the journal: QA-REAL part 3, R6, R17), and whether this computer is a Mac, then This Mac.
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
    readonly project: { readonly files: Files; readonly path: string };
    readonly self: string;
    // value: the data folder of an engine with no project, its settings' values kept there (plan amendment 202).
    readonly settings?: Parameters<typeof forgetting>[0];
    readonly state: string;
    readonly stores?: readonly Store[];
    readonly system: System;
};

// value: a refusal a face answers by asking the person at its terminal one input of the call that refused, then asking
// the call again with it: the call, the mode it refused with, and the input, by its name.
export type Question = { readonly call: string; readonly input: string; readonly refused: Mode };

// value: the questions a face may ask a person, named here since this file alone names the bricks of the spaces:
// `init` on a Mac that has no name asks its name, as `core/machine/setup` says.
export const questions: readonly Question[] = [
    { call: initOf.name, input: 'name', refused: unnamed },
];

// value: the user every machine Spwn made is reached as, and the most kept of each stream of a command run by sshd.
const guestLogin = { most: 1_048_576, user: 'admin' };

// value: the engine's own `tart` as its brick opens it: on the engine's folder of data, by the system it made.
function tartOf(grounds: Grounds): Opening {
    return {
        data: grounds.data,
        folder: grounds.folder,
        hosting: grounds.hosting,
        installs: grounds.system.installs,
        runner: grounds.system.programs,
    };
}

// invariant: the owner's ssh reaches the machines of this Mac through files Spwn keeps in the folder of the program's
// state, opened by its path each time they are written, and through one block led in his ssh configuration, written
// as a setting writes its block, marked by the program's leaf, so each channel keeps its own block in the one file and
// names its machines by its own hosts; with no state folder or no program to carry a session, it reaches none.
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

// invariant: a machine that is not there or cannot be reached is said in the API's words, whichever brick was asked.
async function said<T>(name: string, asked: Promise<T>): Promise<T> {
    try {
        return await asked;
    } catch (error) {
        if ([noMachine.code, badName.code].includes(from(error).mode.code)) {
            throw hostNoMachine.of(name);
        }
        throw unreachable.because(name, error);
    }
}

// value: what the parts compose once for the fleet composed after them: an image's bake, and its recipes.
type Builds = {
    bake?: (context: Context, machine: string, file: string) => Promise<void>;
    recipes?: Parameters<typeof ownImages>[0]['recipes'];
};

// invariant: the program's besides are asked once, with what every part gave, and what the setting brick keeps by.
function besideOf(grounds: Grounds): (given: Given) => Besides & Parameters<typeof setting>[2] {
    let held: ReturnType<ReturnType<typeof besideOf>> | undefined;
    return (given) => {
        const born = creationOf(given.shelf);
        held ??= { ...grounds.beside?.(given), born, data: grounds.settings };
        return held;
    };
}

// invariant: root is made once, here, over the kernel the composition root hands. The parts, the Machinefile and the
// plugins reach it through the one port that refuses every far call (`rooted`); the machines reach the guest's raw port
// for the fleet's two fixed step lists alone, the admin key at a boot and the poweroff, none read from an input.
function spaced(grounds: Grounds): Spaces {
    const root = createRoot(grounds.kernel);
    const port = rooted(root);
    const besides = besideOf(grounds);
    const project = grounds.project.files;
    const builds: Builds = {};
    return {
        calls: (given) => [
            ...showing({ ...grounds, installs: grounds.system.installs }),
            ...setup({
                data: grounds.data,
                home: grounds.home.path,
                judge: computerNamed,
                marker,
                open: grounds.folder,
                shelf: given.shelf,
            }),
            ...(besides(given).calls ?? []),
        ],
        declared: (given) => followed(project, given.open, besides(given).library),
        fleet: (reach) => fleetOf(grounds, reach, { builds, root: root.guest }),
        here: (shelf) => here(shelf),
        lists: grounds.lists ?? [],
        parts: (given): readonly Extension[] => {
            const ported = port(given.made);
            const { file, library, pack, plugin: reader, plugins: names } = besides(given);
            builds.recipes = { images: besides(given).images, read: resolved(project, library) };
            const settings = setting(project, given.effects, besides(given));
            const plugins = plugin({
                born: besides(given).born,
                confine: confined,
                escalates,
                file,
                pack,
                plugin: reader,
                plugins: names,
                root: ported,
                shelf: given.shelf,
            });
            // invariant: what an image bakes is installed by the plugin brick's key `plugins` alone.
            const installing = plugins.keys?.find((key) => key.name === 'plugins');
            const keys = [
                ...given.keys,
                ...(plugins.keys ?? []),
                ...(settings.keys ?? []),
                ...(installing === undefined ? [] : [keyOf(installing)]),
            ];
            const files = machinefile(project, keys, ported, library);
            builds.bake = baked({ keys, library, open: given.open(files), project, root: ported });
            return [
                overview(given.needs, given.briefs, given.stopped, given.reads),
                settings,
                files,
                plugins,
            ];
        },
        root: port,
        stores: [machines, images, installs, setups, ...(grounds.stores ?? [])],
    };
}

// invariant: a machine deleted has every record the program keeps about its creation forgotten: the values of its
// settings in the data folder, then every row of the memory about it, each tried whatever the other did; what could
// not be forgotten is thrown once, every cause named, for the delete to tell as a warning (plan amendment 206).
function forgottenBy(
    grounds: Grounds,
    reach: Reach,
): (context: Context, creation: string) => Promise<void> {
    const settings = grounds.settings === undefined ? undefined : forgetting(grounds.settings);
    return async (context, creation) => {
        const causes: string[] = [];
        for (const [what, forget] of [
            ['the values of its settings', settings],
            ['its records in the memory', reach.forget],
        ] as const) {
            await forget?.(context, creation).catch((error: unknown) => {
                causes.push(`${what}: ${error instanceof Error ? error.message : String(error)}`);
            });
        }
        if (causes.length > 0) {
            throw new Error(causes.join('; '));
        }
    };
}

// value: what the fleet is composed with beside the engine's reach: the parts' builds and the guest's raw port of root.
type Fleeted = { readonly builds: Builds; readonly root: Parameters<typeof own>[0]['root'] };

// invariant: the machines are the engine's own, run by its own `tart`, opened only behind the owner's marker, and a
// refusal of them for want of that marker, known by its mode, has the remedy `setup.own`, no other refusal one
// (QA-FIX-8 ruling); This Mac is listed by the name its first run gave it (F3). The images are built on a guest the
// same fleet writes down as Spwn's, from the recipes the parts read, sealed for This Mac alone: a paired device
// reaches the raw port for the boot's key and the poweroff, never the seal (amendment 99).
function fleetOf(grounds: Grounds, reach: Reach, fleeted: Fleeted): Fleet {
    const home = homeOf(grounds.home);
    const open = behindTheMarker(home, opener(tartOf(grounds)));
    const owned = own({
        clock: reach.now,
        forget: forgottenBy(grounds, reach),
        home,
        key: reach.own,
        locks: locks(reach.shelf),
        open,
        pages: reach.pages,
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
    const built = ownImages({
        builds: {
            ...(fleeted.builds.bake === undefined ? {} : { bake: fleeted.builds.bake }),
            mark: owned.mark,
            seal: hereAlone(owned.seal),
            unmark: owned.unmark,
        },
        clock: reach.now,
        open,
        recipes: fleeted.builds.recipes,
        shelf: reach.shelf,
    });
    const shows = new Router();
    shows.list(...fleet.calls);
    const marked = markedAlone(home, { find: fleet.find, names: fleet.names, spell: owned.spell });
    const { find: located, run: ranOn } = thisMacBeside(grounds, { ...marked, run: fleet.run });
    const titled = { mac: grounds.mac === true, named: here(reach.shelf) };
    return listedFirst<Fleet & Required<Pick<Fleet, 'calls' | 'names' | 'place'>>>(titled, home, {
        address: async (context, name) => await leaseOf(open, context, name),
        building: async (context, name) =>
            name !== thisMac && (await fleet.building(context, name)),
        calls: [...fleet.calls, ...built, ...macCalls(macs)],
        creation: creationOf(reach.shelf),
        locate: async (context, name) => await said(name, located(context, name)),
        made: fleet.made,
        names: marked.names,
        pinned: owned.pinnedKey,
        remedy: (error) => (isUnmarked(error) ? owning : undefined),
        ...shownBy(shows),
        run: async (context, name, command) => {
            const ran = await said(name, ranOn(context, name, command));
            return { exit: ran.exit, output: ran.output };
        },
        spell: marked.spell,
        stop: async (context, name) => await said(name, fleet.stop(context, name)),
        system: async (context, name) => await fleet.system(context, name),
        unled: owned.unled,
    });
}

// invariant: the core is the engine with the bricks of the Machine space standing on it; it holds whatever extensions
// it is handed, none by name, and the empty list included.
export function compose(world: World, grounds: Grounds, ...extensions: readonly Extension[]): Core {
    return over(world, spaced(grounds), ...extensions);
}
