import type { Core, Fleet, Given, Reach, Spaces, World } from './engine/engine/composition.ts';
import { over, rooted } from './engine/engine/composition.ts';
import { noMachine as hostNoMachine, unreachable } from './engine/host/host.ts';
import type { Shell as Dialed } from './engine/link/composition.ts';
import { compose as composeLink } from './engine/link/composition.ts';
import { confined, createRoot, escalates } from './engine/system/composition.ts';
import type { Files } from './engine/system/contract/files.ts';
import type { Kernel } from './engine/system/contract/kernel.ts';
import type { System } from './engine/system/contract/local.ts';
import type { Extension } from './extension/extension.ts';
import type { Key } from './extension/key.ts';
import { ask, Router } from './kernel/call/call.ts';
import type { Handler } from './kernel/call/call.ts';
import type { Context } from './kernel/confirmation/context.ts';
import { from } from './kernel/failure/mode.ts';
import type { Mode } from './kernel/failure/mode.ts';
import type { Store } from './kernel/record/record.ts';
import { tart } from './machine/hypervisor/composition.ts';
import type { Given as Tart } from './machine/hypervisor/composition.ts';
import type { Hypervisor } from './machine/hypervisor/contract/hypervisor.ts';
import { keyOf, locks, own as ownImages, store as images } from './machine/image/composition.ts';
import {
    behindTheMarker,
    macCalls,
    own,
    place,
    store as machines,
} from './machine/machine/composition.ts';
import type { Home, Macs, Program, Shell, SSH } from './machine/machine/composition.ts';
import { read } from './machine/machine/contract/machines.ts';
import { badMount, badName, noMachine } from './machine/machine/contract/modes.ts';
import { baked, compose as machinefile, declared } from './machine/machinefile/composition.ts';
import type { Library } from './machine/machinefile/composition.ts';
import { compose as overview } from './machine/overview/composition.ts';
import {
    carried as pluginsCarried,
    compose as plugin,
    store as installs,
} from './machine/plugin/composition.ts';
import type { Given as Plugged } from './machine/plugin/composition.ts';
import { lead, compose as setting } from './machine/setting/composition.ts';
import { compose as setup, here, store as named } from './machine/setup/composition.ts';
import { initOf, unnamed } from './machine/setup/contract/setup.ts';

// value: a guest program this build ships, by the system and the architecture Go names it for, and the version it
// answers.
export type Guest = {
    readonly arch: string;
    readonly bytes: Uint8Array;
    readonly os: string;
    readonly version: string;
};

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
const guestUser = 'admin';
const shellMost = 1_048_576;

// value: the systems of a machine, by the name Go gives the system of a guest, and the one architecture a guest of
// this Mac runs.
const systems: ReadonlyMap<string, string> = new Map([
    ['darwin', 'macos'],
    ['linux', 'linux'],
]);
const guestArch = 'arm64';

// invariant: a machine is kept at the program this build ships for its system and the architecture of a guest; a
// program for another architecture, or a system no machine runs, is never written into one. With none handed, a start
// keeps nothing.
function shipped(guests: readonly Guest[] | undefined): ReadonlyMap<string, Program> {
    const programs = new Map<string, Program>();
    for (const guest of guests ?? []) {
        const system = systems.get(guest.os);
        if (system !== undefined && guest.arch === guestArch) {
            programs.set(system, { bytes: guest.bytes, version: guest.version });
        }
    }
    return programs;
}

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

// value: a guest's sshd as the link dialed it, read as the machine brick reads one.
function shellOf(reached: Dialed): Shell {
    const encoder = new TextEncoder();
    return {
        close: async () => {
            reached.close();
            await Promise.resolve();
        },
        run: async (context, words, input) => {
            const ran = await reached.run(context, words, input ?? new Uint8Array(), shellMost);
            return { errors: ran.errors, exit: ran.exit, output: encoder.encode(ran.output) };
        },
    };
}

// invariant: a machine's own sshd is dialed by the link alone, composed once with this Mac's device key and nothing
// else: no agent, no other key, as `admin`, and only under the print of the host key pinned for it.
function dialed(
    reach: Reach,
): (context: Context, address: string, fingerprint: string) => Promise<Shell> {
    const guest = composeLink({
        build: { commit: '', version: '' },
        calls: [],
        channels: [],
        own: reach.own,
        recognize: async (_context, line) =>
            await Promise.reject(new Error(`${line}: the dial of a guest recognizes no device`)),
        sign: reach.sign,
    });
    return async (context, address, fingerprint) => {
        const at = address.includes(':') ? `[${address}]:22` : `${address}:22`;
        return shellOf(await guest.reachGuest(context, at, guestUser, fingerprint));
    };
}

// invariant: a paired Mac is the one this Mac's book holds under the name; the link names no address of a paired Mac
// yet, nor its hardware address, nor whether its engine answers, so an unlock and a wake are refused as unaddressed,
// and a told wake tells nothing, until the link's door opens on the network. A told wake tells through the engine's
// notices; its pre-boot known hosts lie in the folder of the program's state.
function paired(reach: Reach, state: string): Macs {
    return {
        answers: async () => await Promise.resolve(false),
        held: (watch) => {
            void heard(watch, reach.tell);
        },
        known: `${state}/ssh`,
        look: async (context) =>
            await new Promise<boolean>((resolve) => {
                const timer = setTimeout(() => {
                    resolve(true);
                }, 10_000);
                context.signal.addEventListener(
                    'abort',
                    () => {
                        clearTimeout(timer);
                        resolve(false);
                    },
                    { once: true },
                );
            }),
        mac: async (context, name) =>
            (await reach.paired(context, name)) ? { address: '', hardware: '' } : undefined,
        send: undefined,
        tell: reach.tell,
        within: 60 * 60 * 1000,
    };
}

// invariant: a told wake that fails is told the owner, never lost.
async function heard(watch: Promise<void>, tell: Reach['tell']): Promise<void> {
    try {
        await watch;
    } catch (error) {
        tell('A wake was not watched to its end', from(error).message);
    }
}

// invariant: the owner's ssh reaches the machines of this Mac through files Spwn keeps in the folder of the program's
// state, opened by its path each time they are written, and through one block led in his ssh configuration, written
// as a setting writes its block; with no state folder or no program to carry a session, it reaches none.
function spelled(grounds: Grounds, reach: Reach): SSH | undefined {
    if (grounds.state === '' || grounds.self === '') {
        return undefined;
    }
    const [led, unled] = lead('ssh', 'include', '#');
    return {
        lead: led,
        own: reach.own,
        path: grounds.state,
        program: grounds.self,
        state: async () => await grounds.folder(grounds.state),
        unlead: unled,
    };
}

// invariant: a machine that is not there, or cannot be reached, is said in the words of the API, whichever brick was
// asked.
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

// invariant: what an image bakes is installed by the plugin brick's key `plugins` alone.
function installer(keys: readonly Key[]): Key | undefined {
    return keys.find((key) => key.name === 'plugins');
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
            const installing = installer(plugins.keys ?? []);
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
// are built on a guest the same fleet writes down as Spwn's, from the recipes the program hands.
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
        reach: dialed(reach),
        ...(fleeted.root === undefined ? {} : { root: fleeted.root }),
        shelf: reach.shelf,
        ...(spelledOf(grounds, reach) ?? {}),
    });
    const fleet = owned.reaching(grounds.project.path);
    const built = ownImages({
        builds: {
            ...(fleeted.builds.bake === undefined ? {} : { bake: fleeted.builds.bake }),
            mark: owned.mark,
            seal: owned.seal,
            unmark: owned.unmark,
        },
        clock: reach.now,
        open,
        recipes: fleeted.builds.recipes,
        shelf: reach.shelf,
    });
    const shows = new Router();
    shows.list(...fleet.calls);
    return {
        calls: [...fleet.calls, ...built, ...macCalls(paired(reach, grounds.state))],
        locate: async (context, name) => {
            const { find: located } = fleet;
            await said(name, located(context, name));
        },
        made: fleet.made,
        names: fleet.names,
        pinned: owned.pinnedKey,
        place: async (context, name) => place(await ask(context, shows, read, { name })),
        run: async (context, name, command) => {
            const ran = await said(name, fleet.run(context, name, command));
            return { exit: ran.exit, output: ran.output };
        },
        spell: owned.spell,
        unled: owned.unled,
    };
}

function spelledOf(grounds: Grounds, reach: Reach): { readonly ssh: SSH } | undefined {
    const ssh = spelled(grounds, reach);
    return ssh === undefined ? undefined : { ssh };
}

// invariant: the core is the engine with the bricks of the Machine space standing on it; it holds whatever extensions
// it is handed, none by name, and the empty list included.
export function compose(world: World, grounds: Grounds, ...extensions: readonly Extension[]): Core {
    return over(world, spaced(grounds), ...extensions);
}
