import type { Extension } from '../../extension/extension.ts';
import { ask, bind, bindWatch, brick, Router } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { of } from '../../kernel/channel/channel.ts';
import type { Build, Description } from '../../kernel/channel/channel.ts';
import type { Connection } from '../../kernel/command/lines.ts';
import type { Section } from '../../kernel/configuration/configuration.ts';
import { preferences } from '../../kernel/configuration/place.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { compose as composeDevice, store as deviceStore } from '../device/composition.ts';
import type {
    Device,
    Anchor as DeviceAnchor,
    Key as DeviceKey,
    Presence as DevicePresence,
} from '../device/composition.ts';
import {
    clearedStore,
    compose as composeFindings,
    store as findingsStore,
} from '../findings/composition.ts';
import type { Findings } from '../findings/composition.ts';
import { list } from '../findings/contract/findings.ts';
import { home as hostHome, refused, unanswered } from '../host/host.ts';
import type { Held as Home } from '../host/host.ts';
import { compose as composeLink } from '../link/composition.ts';
import type { Link } from '../link/composition.ts';
import { compose as composeMemory, disk } from '../memory/composition.ts';
import type { Memory } from '../memory/composition.ts';
import { compose as composeNavigation } from '../navigation/composition.ts';
import { compose as composePermissions } from '../permissions/composition.ts';
import type { Files } from '../system/contract/files.ts';
import type { Held, Runner } from '../system/contract/local.ts';
import {
    compose as composeVault,
    keychainFile,
    sheet,
    store as vaultStore,
} from '../vault/composition.ts';
import type { Keychain, Presence } from '../vault/composition.ts';
import { configurationOf } from './contract/configuration.ts';
import { judgeOf } from './contract/judge.ts';
import { noticesOf } from './contract/notices.ts';
import { preferencesOf } from './contract/preferences.ts';
import type { Status } from './contract/status.ts';
import { statusOf } from './contract/status.ts';
import { shown } from './internal/application/configuration.ts';
import type { Resolved } from './internal/application/configuration.ts';
import type { Sections } from './internal/application/gateway/configuration.ts';
import type { Histories } from './internal/application/gateway/histories.ts';
import type { Names } from './internal/application/gateway/preferences.ts';
import { judge } from './internal/application/judge.ts';
import { Notices } from './internal/application/notices.ts';
import { composeParts, historiesOf } from './internal/application/parts.ts';
import type { Spaces } from './internal/application/parts.ts';
import { homed, showPreferences, whole } from './internal/application/preferences.ts';
import { store as switchesStore } from './internal/application/switches.ts';
import {
    openHistories,
    store as historyStore,
} from './internal/infrastructure/books/histories.ts';
import { clock as processClock } from './internal/infrastructure/process/clock.ts';
import { preferenceNames } from './internal/infrastructure/process/preferences.ts';

export type { Fleet, Given, Reach, Spaces } from './internal/application/parts.ts';
export type { Sections } from './internal/application/gateway/configuration.ts';
export type { Declared } from './internal/application/switches.ts';

export { home } from './internal/infrastructure/process/environment.ts';

// value: the channels of security, the families whose difference between two engines refuses a whole link: the
// identity of a device, what a part was granted, the permissions of this Mac and the vault.
export const guards: readonly string[] = ['device', 'grants', 'permissions', 'vault'];

// invariant: the channels of a program are the families of its far calls alone, each described and marked once, the
// four of security marked guards; a program whose wire names one document twice is refused here.
export function channels(program: readonly Handler[]): readonly Description[] {
    return of(
        program.map((handler) => handler.meta()).filter((meta) => meta.far),
        guards,
    );
}

// value: the keychain in a file, the login keychain the engine opens, reached by `security` through the door to the
// programs of this Mac.
export function loginOf(programs: Runner): (file: string) => Keychain {
    return (file) => keychainFile(programs, file);
}

// value: the sheet of this Mac that asks its owner, Touch ID or the account's password, through the door to its
// programs.
export function sheetOf(programs: Runner): Presence {
    return sheet(programs);
}

// value: the doors of this Mac the devices are handed: its device key, the sheet that asks its owner to let a device
// in, and the keychain item that keeps the head of the book.
export type Doors = {
    readonly anchor: DeviceAnchor;
    readonly key: DeviceKey;
    readonly presence: DevicePresence;
};

// value: what the composition root hands the engine: the process it serves as, the one clock, the door to the
// programs of this Mac, and on a Mac alone the keychain the vault keeps its values in, the sheet that asks its owner,
// and the doors of the devices; none of them for a program composed for its declarations alone, whose devices hold no
// key and let no device in.
// The sections of the file of the configuration, as the composition root read them, and the sections the faces of the
// program declare, resolved beside the engine's; none of them is read from the environment. The home of the account,
// by its path and the door opened on it when it is first asked, which the owner's preferences file is read through.
export type World = {
    readonly clock?: { readonly now: () => Date };
    readonly configuration?: Sections;
    readonly devices?: Doors;
    readonly faces?: readonly Section[];
    readonly home?: { readonly files: () => Promise<Files>; readonly path: string };
    readonly keychain?: Keychain;
    readonly presence?: Presence;
    readonly programs?: Runner;
    readonly started: Omit<Status, 'open'>;
};

// value: the engine composed: the calls it answers, and the opening of its memory in the folder it holds once it holds
// its lock, which answers what closes it. `link` is the link of this Mac, joined once the program knows every call it
// answers and their channels: its door answers those calls behind the book of devices. `agent` is the ssh agent the
// owner's own ssh signs a login to a machine of this Mac through, over one connection the engine took: this Mac's
// device key alone, for a session bound to a host key pinned for a machine of this Mac, and nothing else.
export type Core = {
    readonly agent: (context: Context, connection: Connection) => Promise<void>;
    readonly calls: readonly Handler[];
    // value: what the process that holds the engine hands it of every act that ended: the name of its call, how long
    // it ran in milliseconds, and what it ended on, none when it answered; the engine judges which one to tell the
    // owner of, through `engine.notices`.
    readonly ended: (name: string, took: number, error: unknown) => void;
    readonly link: (
        build: Build,
        channels: readonly Description[],
        program: readonly Handler[],
    ) => Link;
    readonly remember: (folder: Held, uid: number) => Promise<() => Promise<void>>;
};

// value: whether a host key is the one pinned for a machine of this Mac: none is while no space hands the machines.
async function unpinned(): Promise<boolean> {
    return await Promise.resolve(false);
}

// invariant: the devices are handed the three doors by name and nothing else of the object that holds them, so no
// wider object replaces the engine's clock, its families or its shelf.
function doorsOf(doors: Doors | undefined): Partial<Doors> {
    return doors === undefined
        ? {}
        : { anchor: doors.anchor, key: doors.key, presence: doors.presence };
}

// value: the stores of the memory the engine's own bricks keep.
const stores = [deviceStore, vaultStore, findingsStore, clearedStore, switchesStore];

// value: the link of this Mac and its ssh agent, over the device key and the book the devices hold, and the needs that
// are told what a device tried.
function linked(devices: Device, needs: Findings): Pick<Core, 'agent' | 'link'> {
    return {
        agent: async (context, connection) => {
            await composeLink({
                build: { commit: '', version: '' },
                calls: [],
                channels: [],
                own: devices.own,
                recognize: devices.recognize,
                sign: devices.sign,
            }).agent(context, connection, unpinned);
        },
        link: (build, described, answered) =>
            composeLink({
                build,
                calls: devices.door(answered),
                channels: described,
                named: devices.named,
                own: devices.own,
                proves: devices.proves,
                recognize: devices.recognize,
                sign: devices.sign,
                tried: needs.tried,
            }),
    };
}

// invariant: the engine composes the bricks it owns, each handed what it asks and nothing of another's: the memory
// on the stores they keep, held to the shape of this build as it composes; the devices and the vault on its shelf, with
// the one clock; the needs, the permissions of this Mac, and the switches of the parts it holds. The families of its
// far calls are known once the program is listed, as the devices ask. The link and the agent hold the device key the
// devices hold, and the link's door answers the calls it is handed behind their book; with no machine known, the agent
// pins no host key and so signs no login.
export function compose(world: World): Core {
    return over(world, undefined);
}

// invariant: the engine holds whatever parts it is handed, none by name, over the spaces that give the machines. The
// tree and its pages are composed over a space, so a program handed none declares no tree: its tree waits for the
// Machine composition that gives it its lists (PLAN-TS amendment 76), and is never answered empty. The program is
// judged once every call is composed.
export function over(
    world: World,
    spaces: Spaces | undefined,
    ...extensions: readonly Extension[]
): Core {
    const clock = world.clock ?? processClock;
    const peers = new Router();
    const memory: { histories?: Histories; remembered?: Memory } = {};
    const opened = (): Memory => {
        if (memory.remembered === undefined) {
            throw new TypeError('the memory is read before the engine composed it');
        }
        return memory.remembered;
    };
    const held = composeParts({
        extensions,
        faces: world.faces ?? [],
        file: world.configuration,
        histories: () => memory.histories ?? openHistories([], opened().shelf),
        homed: homedOf(world.home),
        peers,
        process: world.started.pid,
        shelf: () => opened().shelf,
        spaces,
    });
    const kept = historiesOf(
        held.parts,
        stores.map((one) => one.name),
    ).map((one) => historyStore(one.name, one.says));
    const remembered = composeMemory({ driver: disk, stores: [...stores, ...kept] });
    memory.remembered = remembered;
    memory.histories = openHistories(kept, remembered.shelf);
    let families: readonly string[] = [];
    const devices = composeDevice({
        clock,
        families: () => families,
        shelf: remembered.shelf,
        ...doorsOf(world.devices),
    });
    const secrets = composeVault({
        clock,
        machines: held.machines,
        shelf: remembered.shelf,
        ...(world.keychain === undefined ? {} : { keychain: world.keychain }),
        ...(world.presence === undefined ? {} : { presence: world.presence }),
    });
    const needs = composeFindings({
        checks: held.checks,
        machines: held.machines,
        peers,
        shelf: () => remembered.shelf,
    });
    const notices = new Notices({
        needs: async (context) => (await ask(context, peers, list, {})).needs,
    });
    const program: readonly Handler[] = [
        ...own(world, spaces, held.configuration),
        bind(judgeOf, async (_context, input) => await Promise.resolve(judge(input))),
        bindWatch(noticesOf, async (context, _input, each) => {
            await notices.watch(context, each);
        }),
        ...composePermissions(world.programs),
        ...held.calls,
        ...needs.calls,
        ...(held.pages === undefined
            ? []
            : composeNavigation({ machines: held.machines, pages: held.pages })),
        ...remembered.calls,
        ...devices.calls,
        ...secrets.calls,
    ];
    families = judged(held.parts, program);
    peers.list(...program);
    return {
        ...linked(devices, needs),
        calls: program,
        ended: (name, took, error) => {
            notices.ended(name, took, error);
        },
        remember: async (folder, uid) => await remembered.open(placeOf(folder, uid)),
    };
}

// invariant: the home of This Mac is opened once, through the door on the home the engine is handed, when a part
// first asks it; with no home, or a home that is no whole path, no part is handed one.
function homedOf(home: World['home']): (() => Promise<Home>) | undefined {
    if (home === undefined || !whole(home.path)) {
        return undefined;
    }
    let door: Promise<Home> | undefined;
    return async () => {
        door ??= home.files().then((files) => hostHome(home.path, files));
        return await door;
    };
}

// invariant: the preferences file is read through the one door on the home the engine is handed, by its name at each
// read, so a file written after the engine opened is read as it is now; with no home there is no file to read.
function namesOf(home: World['home']): Names | undefined {
    return home === undefined || home.path === ''
        ? undefined
        : homed(home.path, preferences(), preferenceNames(home.files, preferences()));
}

// value: the engine's own calls of how it runs: its status, its configuration over a space, and the owner's
// preferences. A program handed no space declares no configuration: the sections of the Machine space and of the
// faces are the composition's that names them (PLAN-TS amendment 76), and it is never answered short of them.
function own(world: World, spaces: Spaces | undefined, settled: Resolved): readonly Handler[] {
    return [
        bind(statusOf, async () => await Promise.resolve({ open: true, ...world.started })),
        ...(spaces === undefined
            ? []
            : [bind(configurationOf, async () => await Promise.resolve(shown(settled)))]),
        bind(preferencesOf, showPreferences(`~/${preferences()}`, namesOf(world.home))),
    ];
}

// invariant: an act a part of the core offers is a call of the program, and the program's wire names no document
// twice; then its far calls give the families of its channels, each once.
function judged(parts: readonly Extension[], program: readonly Handler[]): readonly string[] {
    const acted = unanswered(parts, program);
    if (acted !== '') {
        throw refused.of(acted);
    }
    channels(program);
    return [
        ...new Set(
            program.filter((handler) => handler.meta().far).map((handler) => brick(handler.meta())),
        ),
    ];
}

// value: the place the memory opens in: the folder the engine holds, and the user it runs as.
function placeOf(folder: Held, uid: number): Parameters<Memory['open']>[0] {
    return { at: folder.stat, here: folder.here, made: folder.made, path: folder.path, uid };
}

// invariant: the calls the engine composes, each bound to the engine that started: the one list the shipped engine
// serves, and the one the differential reads as the calls the port declares.
export function calls(started: Omit<Status, 'open'>): readonly Handler[] {
    return compose({ started }).calls;
}
