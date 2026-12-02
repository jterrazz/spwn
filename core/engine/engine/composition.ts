import type { Extension } from '../../extension/extension.ts';
import { thisMac } from '../../extension/machine.ts';
import { bind, brick, Router } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { of } from '../../kernel/channel/channel.ts';
import type { Build, Description } from '../../kernel/channel/channel.ts';
import type { Connection } from '../../kernel/command/lines.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Effect } from '../../plugin/plugin.ts';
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
import { refused, unanswered } from '../host/host.ts';
import { compose as composeLink } from '../link/composition.ts';
import type { Link } from '../link/composition.ts';
import { compose as composeMemory, disk } from '../memory/composition.ts';
import type { Memory } from '../memory/composition.ts';
import { compose as composeNavigation } from '../navigation/composition.ts';
import { compose as composePermissions } from '../permissions/composition.ts';
import { forgetRoot as forgetRootOf, guest } from '../system/composition.ts';
import type { Kernel } from '../system/contract/kernel.ts';
import type { Held, Runner } from '../system/contract/local.ts';
import type { Root } from '../system/contract/root.ts';
import {
    compose as composeVault,
    keychainFile,
    sheet,
    store as vaultStore,
} from '../vault/composition.ts';
import type { Keychain, Presence } from '../vault/composition.ts';
import type { Status } from './contract/status.ts';
import { statusOf } from './contract/status.ts';
import type { Port } from './internal/application/handle.ts';
import { composeParts } from './internal/application/parts.ts';
import type { Made, Spaces } from './internal/application/parts.ts';
import { store as switchesStore } from './internal/application/switches.ts';
import { clock as processClock } from './internal/infrastructure/process/clock.ts';

export type { Port } from './internal/application/handle.ts';
export type { Fleet, Given, Made, Reach, Spaces } from './internal/application/parts.ts';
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
export type World = {
    readonly clock?: { readonly now: () => Date };
    readonly devices?: Doors;
    // value: the effects of the plugins of the store, which the engine holds for the spaces; none when none is handed.
    readonly effects?: readonly Effect[];
    readonly keychain?: Keychain;
    readonly presence?: Presence;
    readonly programs?: Runner;
    readonly started: Omit<Status, 'open'>;
};

// value: the engine composed: the calls it answers, and the opening of its memory in the folder it holds once it holds
// its lock, which answers what closes it. `link` is the link of this Mac, joined once the program knows every call it
// answers and their channels: its door answers those calls behind the book of devices. `agent` is the ssh agent the
// owner's own ssh signs a login to a machine of this Mac through, over one connection the engine took: this Mac's
// device key alone, for a session bound to a host key pinned for a machine of this Mac, and nothing else. `open` is what
// the parts set right on This Mac as the engine opens, before it takes a call.
export type Core = {
    readonly agent: (context: Context, connection: Connection) => Promise<void>;
    readonly calls: readonly Handler[];
    readonly link: (
        build: Build,
        channels: readonly Description[],
        program: readonly Handler[],
    ) => Link;
    readonly open: (context: Context) => Promise<void>;
    readonly remember: (folder: Held, uid: number) => Promise<() => Promise<void>>;
};

// value: the program that asks the owner for the rights of an administrator on This Mac: none, while no face draws
// its question.
const askpass = '';

// value: whether a plan with an admin step can run on This Mac, so that a child of one may have been killed holding
// sudo's ticket; while none can, the engine has no ticket to give back, and runs no `sudo` at its start.
export const rootOnThisMac: boolean = askpass.length > 0;

// value: what the engine runs at its start to give back the rights of an administrator a killed child of a plan may
// have left: nothing while no plan with an admin step runs on This Mac.
export const forgetRoot: ((kernel: Kernel) => Promise<void>) | undefined = rootOnThisMac
    ? forgetRootOf
    : undefined;

// invariant: root is reached through the one port of the system, over the one root of the composition, made once by
// its root: This Mac is a host, and no face draws its question yet, so every plan with an admin step is refused there
// before any child of a plan starts. Every other machine is a guest; whether Spwn made it is read from the record the
// engine of this Mac wrote when it made it, never from the guest.
export function rooted(root: Root): (made: Made) => Port {
    return (made) => async (context, machine) => {
        const name = machine.name();
        if (name === thisMac) {
            return root.host(askpass);
        }
        const spwns = await made(context, name);
        return guest(name, spwns, async (running, argv) => {
            const ran = await machine.run(running, ...argv);
            return { errors: '', exit: ran.exit, output: ran.output };
        });
    };
}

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
    const remembered = composeMemory({ driver: disk, stores });
    const held = composeParts({
        effects: world.effects ?? [],
        extensions,
        process: world.started.pid,
        shelf: () => remembered.shelf,
        spaces,
    });
    const peers = new Router();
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
        machines: held.machines,
        peers,
        shelf: () => remembered.shelf,
    });
    const program: readonly Handler[] = [
        bind(statusOf, async () => await Promise.resolve({ open: true, ...world.started })),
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
        open: held.opens,
        remember: async (folder, uid) => await remembered.open(placeOf(folder, uid)),
    };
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
