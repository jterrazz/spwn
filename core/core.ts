import type { Core, Fleet, Given, Reach, Spaces, World } from './engine/engine/composition.ts';
import { hereAlone, over, rooted } from './engine/engine/composition.ts';
import { noMachine as hostNoMachine, unreachable } from './engine/host/host.ts';
import { guestDial } from './engine/link/composition.ts';
import { confined, createRoot, escalates } from './engine/system/composition.ts';
import type { Files } from './engine/system/contract/files.ts';
import type { Kernel } from './engine/system/contract/kernel.ts';
import type { System } from './engine/system/contract/local.ts';
import type { Extension } from './extension/extension.ts';
import { ask, Router } from './kernel/call/call.ts';
import type { Handler } from './kernel/call/call.ts';
import type { Context } from './kernel/confirmation/context.ts';
import { from } from './kernel/failure/mode.ts';
import type { Mode } from './kernel/failure/mode.ts';
import type { Store } from './kernel/record/record.ts';
import { tart } from './machine/hypervisor/composition.ts';
import type { Given as Tart } from './machine/hypervisor/composition.ts';
import type { Hypervisor } from './machine/hypervisor/contract/hypervisor.ts';
import { store as images, keyOf, locks, own as ownImages } from './machine/image/composition.ts';
import {
    behindTheMarker,
    macCalls,
    store as machines,
    markedAlone,
    own,
    pairedMacs,
    place,
    shipped,
} from './machine/machine/composition.ts';
import type { Guest, Home, SSH } from './machine/machine/composition.ts';
import { read } from './machine/machine/contract/machines.ts';
import { badMount, badName, noMachine } from './machine/machine/contract/modes.ts';
import { baked, declared, compose as machinefile } from './machine/machinefile/composition.ts';
import type { Library } from './machine/machinefile/composition.ts';
import { compose as overview } from './machine/overview/composition.ts';
import {
    store as installs,
    compose as plugin,
    carried as pluginsCarried,
} from './machine/plugin/composition.ts';
import type { Given as Plugged } from './machine/plugin/composition.ts';
import { lead, compose as setting } from './machine/setting/composition.ts';
import { here, store as named, compose as setup } from './machine/setup/composition.ts';
import { initOf, unnamed } from './machine/setup/contract/setup.ts';

// value: a guest program this build ships, the words of a login to a machine and the calls a face runs ssh for.
export { type Guest, login, reaches } from './machine/machine/composition.ts';

// value: what the program composes beside the core and hands its bricks: the calls of the Library, of its sources and
// of the journal, the readers of the plugins and of the Library, and the recipes an image is built from; none of them
// is the core's to make (PLAN-TS amendment 88).
export type Besides = Pick<Plugged, 'file' | 'plugin' | 'plugins'> & {
    readonly calls?: readonly Handler[];
    readonly library?: Library;
    readonly recipes?: Parameters<typeof ownImages>[0]['recipes'];
};

// value: what only the composition root has: the kernel root is made over, the system it made, the folders of the
// program's data and state, the program itself, the home of the account, the project the engine runs in, the opening of
// a folder through the door, how `tart` waits and on which system, the guest programs this build ships, none until
// T5-GUESTS hands them, and what the program composes beside the core, with the stores it keeps.
export type Grounds = {
    readonly beside?: (given: Given) => Besides;
    readonly data: string;
    readonly folder: (root: string) => Promise<Files>;
    readonly guests?: readonly Guest[];
    readonly home: { readonly homed?: (context: Context) => Promise<Home>; readonly path: string };
    readonly hosting: Tart['hosting'];
    readonly kernel: Kernel;
    readonly project: { readonly files: Files; readonly path: string };
    readonly self: string;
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

// value: the user every machine Spwn made is reached as, and the most a command run through its sshd is kept of, on
// each stream.
const guestLogin = { most: 1_048_576, user: 'admin' };

// invariant: the engine's own hypervisor is opened once, at the first call that needs it, on the engine's folder of
// data and its own `tart`; a hypervisor that could not be opened is asked again at the next call.
function opener(grounds: Grounds): (context: Context) => Promise<Hypervisor> {
    let opening: Promise<Hypervisor> | undefined;
    return async (context) => {
        opening ??= (async () =>
            await tart(context, {
                data: grounds.data,
                files: await grounds.folder(grounds.data),
                hosting: grounds.hosting,
                installs: grounds.system.installs,
                runner: grounds.system.programs,
            }))();
        try {
            return await opening;
        } catch (error) {
            opening = undefined;
            throw error;
        }
    };
}

// invariant: the home a machine shares folders of is the one the composition root opened, whose door reaches nothing
// past it and follows no link; a home that could not be opened shares nothing.
function homed(grounds: Grounds): (context: Context) => Promise<Home> {
    return async (context) => {
        const { homed: opened } = grounds.home;
        if (opened === undefined) {
            throw badMount.of('the home');
        }
        try {
            return await opened(context);
        } catch (error) {
            throw badMount.because('the home', error);
        }
    };
}

// invariant: the owner's ssh reaches the machines of this Mac through files Spwn keeps in the folder of the program's
// state, opened by its path each time they are written, and through one block led in his ssh configuration, written
// as a setting writes its block; with no state folder or no program to carry a session, it reaches none.
function spelled(grounds: Grounds, reach: Reach): { readonly ssh?: SSH } {
    if (grounds.state === '' || grounds.self === '') {
        return {};
    }
    const [led, unled] = lead('ssh', 'include', '#');
    return {
        ssh: {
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
        const { code } = from(error).mode;
        if (code === noMachine.code || code === badName.code) {
            throw hostNoMachine.of(name);
        }
        throw unreachable.because(name, error);
    }
}

// value: what the parts compose once, read by the fleet that is composed after them: the bake of an image build, and
// the recipes the program hands, none of which answers `image.no-recipe`.
type Builds = {
    bake?: (context: Context, machine: string, file: string) => Promise<void>;
    recipes?: Besides['recipes'];
};

// invariant: the program's besides are asked once, with what every part gave.
function besideOf(grounds: Grounds): (given: Given) => Besides {
    let held: Besides | undefined;
    return (given) => {
        held ??= grounds.beside?.(given) ?? {};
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
            ...setup({
                data: grounds.data,
                home: grounds.home.path,
                open: grounds.folder,
                shelf: given.shelf,
            }),
            ...(besides(given).calls ?? []),
        ],
        declared: (given) => declared(project, given.open(machinefile(project, [], undefined))),
        fleet: (reach) => fleetOf(grounds, reach, { builds, root: root.guest }),
        here: (shelf) => here(shelf),
        lists: [],
        parts: (given): readonly Extension[] => {
            const ported = port(given.made);
            const { file, library, plugin: reader, plugins: names, recipes } = besides(given);
            builds.recipes = recipes;
            const settings = setting(project, given.effects);
            const plugins = plugin({
                confine: confined,
                escalates,
                file,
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
            const files = machinefile(project, keys, ported);
            builds.bake = baked({ keys, library, open: given.open(files), project, root: ported });
            return [overview(given.needs, given.briefs), settings, files, plugins];
        },
        root: port,
        stores: [machines, images, installs, named, ...(grounds.stores ?? [])],
    };
}

// value: what the fleet is composed with beside the reach of the engine: what the parts composed for a build, and the
// guest's raw port of root.
type Fleeted = {
    readonly builds: Builds;
    readonly root: Parameters<typeof own>[0]['root'];
};

// invariant: the machines are the engine's own, run by its own `tart`, opened only behind the owner's marker; the images
// are built on a guest the same fleet writes down as Spwn's, from the recipes the program hands, sealed for This Mac
// alone: a paired device reaches the raw port for the boot's key and the poweroff, never the seal (amendment 99).
function fleetOf(grounds: Grounds, reach: Reach, fleeted: Fleeted): Fleet {
    const home = homed(grounds);
    const open = behindTheMarker(home, opener(grounds));
    const owned = own({
        carries: [...reach.carries, pluginsCarried],
        clock: reach.now,
        follow: reach.follow,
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
    const { find: located } = marked;
    return {
        calls: [...fleet.calls, ...built, ...macCalls(macs)],
        locate: async (context, name) => {
            await said(name, located(context, name));
        },
        made: fleet.made,
        names: marked.names,
        pinned: owned.pinnedKey,
        place: async (context, name) => place(await ask(context, shows, read, { name })),
        run: async (context, name, command) => {
            const ran = await said(name, fleet.run(context, name, command));
            return { exit: ran.exit, output: ran.output };
        },
        spell: marked.spell,
        unled: owned.unled,
    };
}

// invariant: the core is the engine with the bricks of the Machine space standing on it; it holds whatever extensions
// it is handed, none by name, and the empty list included.
export function compose(world: World, grounds: Grounds, ...extensions: readonly Extension[]): Core {
    return over(world, spaced(grounds), ...extensions);
}
