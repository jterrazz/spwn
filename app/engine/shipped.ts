import { compose } from '@spwn/core';
import type { Grounds, Guest } from '@spwn/core';
import { compose as composeEngine, devicesOf, loginOf, sheetOf } from '@spwn/core/engine/engine';
import type { Installed } from '@spwn/core/engine/engine';
import { createSystem, judgeOf } from '@spwn/core/engine/system';
import type { realKernel } from '@spwn/core/engine/system';
import type { Local } from '@spwn/core/engine/system/contract';
import { channelOf, channels } from '@spwn/core/kernel/configuration/channels';
import { data, loginKeychain, placeOf, socket, state } from '@spwn/core/kernel/configuration/place';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { effects } from '@spwn/store';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';

import { configured, joined, settingsOf } from './composing.ts';
import { enclaveOf } from './enclaving.ts';
import type { Keep } from './ended.ts';
import { extensions } from './extensions.ts';
import { faces } from './faces.ts';
import { grounded } from './grounded.ts';
import { homeOf, openedOnce } from './homing.ts';
import { housing } from './housing.ts';
import { keychainOf } from './keying.ts';
import { socketBytes } from './modes.ts';
import { composedOr } from './opening.ts';
import { gitSearched, program as programOf } from './program.ts';
import type { Yours } from './program.ts';
import { deferred } from './registry.ts';
import type { Kept } from './registry.ts';
import { timing } from './spent.ts';
import { stamped } from './stamped.ts';
import { store } from './stored.ts';

type Kernel = ReturnType<typeof realKernel>;
type World = Parameters<typeof composeEngine>[0];

// value: what the shipped composition is given by the process it runs in: the real kernel, the home of the account,
// the folder it was started from, the file of the program it runs, and whether it runs on a Mac.
export type Shipping = {
    // value: the program that asks the owner the rights of an administrator, as `askpassOf` names it; none names none.
    readonly askpass?: string;
    readonly cwd: string;
    readonly executable: string;
    readonly home: string;
    readonly kernel: Kernel;
    readonly mac: boolean;
};

// value: where the engine lies inside its app, and the command line beside it, which the installer links the command
// to: the folder of the app's resources, where the desktop places them, under names of no channel.
export const inside = 'Contents/Resources/bin/spwn-engine';
export const commandLine = 'Contents/Resources/bin/spwn';

// invariant: the program is installed when the file it runs, every link followed, is the engine at `inside` in a
// folder whose name ends in `.app`: what is answered is the folder that holds that app, by its path, and the app's
// name there (Go `held.Installed`), with the command line its link leads to. A program run from anywhere else is
// installed nowhere.
export function installedAt(
    resolved: string,
): undefined | { readonly app: string; readonly at: string } {
    const tail = `/${inside}`;
    if (!resolved.endsWith(tail)) {
        return undefined;
    }
    const bundle = resolved.slice(0, -tail.length);
    if (!bundle.endsWith('.app') || !bundle.includes('/')) {
        return undefined;
    }
    return { app: basename(bundle), at: dirname(bundle) };
}

// invariant: the uninstall is handed where the program is installed as the oracle's program hands it
// (Go `program.go:123`): the folder of its app opened through the system's door, and the folder that holds that one,
// which tells whether the folder of the apps is itself a link when the uninstall runs. A program installed nowhere is
// handed nothing; a folder of the apps the door cannot open refuses the composition, as the oracle's does.
export async function installOf(
    kernel: Kernel,
    local: Pick<Local, 'files'>,
    executable: string,
): Promise<FailureError | Installed | undefined> {
    const real = await kernel.boot.realpath(executable);
    const found = 'errno' in real ? undefined : installedAt(real.value);
    if (found === undefined) {
        return undefined;
    }
    try {
        return {
            app: found.app,
            apps: await local.files(found.at),
            at: found.at,
            parent: await local.files(dirname(found.at)),
            program: commandLine,
        };
    } catch (error) {
        if (error instanceof FailureError) {
            return error;
        }
        throw error;
    }
}

// value: the places of the program in the home it is given: its state, its data and the login keychain there, and the
// data of every channel of the program, its own among them.
export function placesOf(home: string): {
    readonly channels: readonly string[];
    readonly data: string;
    readonly keychain: string;
    readonly state: string;
} {
    const variable = (name: string): string | undefined =>
        name === 'HOME' && home !== '' ? home : undefined;
    return {
        channels: Object.keys(channels).map((one) => data(variable, placeOf(channelOf(one)))),
        data: data(variable),
        keychain: loginKeychain(variable),
        state: state(variable),
    };
}

// value: what one run of the engine makes for itself: the system, its door opened once for the run, the home, the
// keychain and the device key read through it, the world they are composed in, the effects of the store's plugins
// among it (Go `program.go:142`), the time the run opened, and the keep of the run's journal, which keeps nothing
// until the composition hands it the journal's (`kept`).
export function anew(given: Shipping) {
    const { home, kernel, mac } = given;
    const place = placesOf(home);
    const created = createSystem(kernel);
    const system = {
        ...created,
        opened: openedOnce(created.opened),
        programs: timing(created.programs, () => kernel.clock.now()),
    };
    const homed = homeOf(system, place.state, home);
    const keys = keychainOf(system, place.state, home);
    const login = loginOf(keys);
    const enclave = enclaveOf(system, place.state, home);
    const since = stamped(kernel.clock.now());
    let journaled: Keep | undefined;
    let operated: Kept | undefined;
    return {
        homed,
        keep: (async (context, name, ended) => {
            await journaled?.(context, name, ended);
        }) satisfies Keep,
        kept: (keep: Keep, operations: Kept) => {
            journaled = keep;
            operated = operations;
        },
        operations: deferred(() => operated),
        system,
        world: {
            effects,
            faces,
            home: homed,
            programs: system.programs,
            started: { pid: kernel.self.pid, since, socket: join(place.state, socket) },
            ...(mac && place.keychain !== '' ? { keychain: login(place.keychain) } : {}),
            ...(mac && place.keychain !== ''
                ? { devices: devicesOf({ ...enclave, keychain: keys, login: place.keychain }) }
                : {}),
            ...(mac ? { presence: sheetOf(system.programs) } : {}),
        },
    };
}

// value: one run's composition: the data home looked at, then its system opened, where the program is installed read
// through its door, and the program grounded in the folder it was started from, with the configuration.yaml of that
// folder read through its door (Go `composition.go:507`), a file that holds no sections refusing the start; with
// neither, the engine is composed for its own calls alone. Either way its link is joined. A place whose socket no one
// could dial opens nothing, so the start it refuses has made nothing in the home (Go `app/specs/engine_test.go:574`).
// The grounded core is handed the guest programs the build ships, listed once for the process, the journal and the
// Library beside it, the extensions the program lists, and the store the engine carries, embedded when it was built;
// the run's keep hands the journal every act that ended through. With no project, it keeps none.
export async function composing(
    given: Shipping,
    made: ReturnType<typeof anew>,
    world: World,
    shippedOnce: Promise<readonly Guest[]>,
) {
    const { cwd, executable, home, kernel } = given;
    const place = placesOf(home);
    const { system } = made;
    const looked =
        Buffer.byteLength(join(place.state, socket)) >= socketBytes
            ? 'no socket can be bound at this place'
            : await housing(system.looked, place.data, home);
    const opened =
        looked === undefined ? await system.opened(place.state, home) : { refused: looked };
    if ('refused' in opened) {
        return joined(composedOr(() => composeEngine(world)));
    }
    const install = await installOf(kernel, opened.local, executable);
    if (install instanceof FailureError) {
        return install;
    }
    const installed = { ...world, ...(install === undefined ? {} : { install }) };
    const project = await opened.local.files(cwd).then(
        (files) => ({ files, path: cwd }),
        () => undefined,
    );
    if (project === undefined) {
        return joined(composedOr(() => composeEngine(installed)));
    }
    const sections = await configured(project.files, opened.local.uid);
    if (sections instanceof FailureError) {
        return sections;
    }
    const guests = await shippedOnce;
    const at = { data: place.data, home, project: project.path };
    const settings = await settingsOf(opened.local, at);
    if (settings instanceof FailureError) {
        return settings;
    }
    const grounds = groundsOf(given, made, { guests, local: opened.local, project, settings });
    return joined(
        composedOr(() =>
            compose({ ...installed, configuration: sections }, grounds, ...extensions),
        ),
    );
}

// value: the folder below the data folder the owner's own files of the Library are kept in when the engine has no
// project.
export const library = 'library';

// invariant: an engine with no project, started in the root of the computer as the app starts it, keeps the owner's
// own files of the Library in the folder `library` of its data folder, made through the door of the home when a file
// of his is first made there, never in `/`; an engine started in a project keeps them in the project, as the oracle
// does (`app/program.go` `Shelve`; plan amendment 138 (Q1), a DIVERGENT row of specs/port/divergences.md). A home that
// gives no data folder keeps the project's.
export function yoursOf(
    local: Pick<Local, 'files'>,
    at: { readonly data: string; readonly home: string; readonly project: string },
): undefined | Yours {
    if (at.project !== sep || at.data === '' || at.home === '') {
        return undefined;
    }
    const folder = join(at.data, library);
    const below = relative(at.home, folder);
    if (below === '' || below.startsWith('..') || isAbsolute(below)) {
        return undefined;
    }
    return {
        at: folder,
        made: async (context) => {
            const opened = await local.files(at.home);
            await opened.make(context, below);
        },
    };
}

// value: the grounds of one run's core: the folders, the home, the kernel and the system the run made, the guest
// programs the build ships, and the program composed beside the core over the folder the engine was started in: the
// journal and the Library, their stores, git searched for in `/usr/bin` alone and the store the engine carries,
// embedded when it was built. The journal's keep is handed to the run, through `made.kept`.
function groundsOf(
    given: Shipping,
    made: ReturnType<typeof anew>,
    run: {
        readonly guests: readonly Guest[];
        readonly local: Local;
        readonly project: {
            readonly files: Awaited<ReturnType<Local['files']>>;
            readonly path: string;
        };
        readonly settings: Grounds['settings'];
    },
): Grounds {
    const { home, kernel } = given;
    const place = placesOf(home);
    const { local, project, settings } = run;
    const composed = programOf({
        channels: place.channels,
        clock: () => new Date(kernel.clock.now()),
        data: place.data,
        files: async (root) => await local.files(root),
        home,
        judged: judgeOf(kernel, []),
        path: gitSearched(process.platform),
        programs: made.system.programs,
        project: project.path,
        store: store(),
        yours: yoursOf(local, { data: place.data, home, project: project.path }),
    });
    made.kept(composed.keep, composed.operations);
    return grounded(local, {
        ...(given.askpass === undefined ? {} : { askpass: given.askpass }),
        beside: composed.beside,
        data: place.data,
        guests: run.guests,
        home: made.homed,
        kernel,
        lists: composed.lists,
        mac: given.mac,
        project,
        ...(settings === undefined ? {} : { settings }),
        state: place.state,
        stores: composed.stores,
        system: made.system,
    });
}
