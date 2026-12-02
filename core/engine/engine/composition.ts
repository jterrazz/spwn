import { bind, brick, Router } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { of } from '../../kernel/channel/channel.ts';
import type { Build, Description } from '../../kernel/channel/channel.ts';
import type { Connection } from '../../kernel/command/lines.ts';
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
import { compose as composeLink } from '../link/composition.ts';
import type { Link } from '../link/composition.ts';
import { compose as composeMemory, disk } from '../memory/composition.ts';
import { compose as composePermissions } from '../permissions/composition.ts';
import type { Held, Runner } from '../system/contract/local.ts';
import {
    compose as composeVault,
    keychainFile,
    sheet,
    store as vaultStore,
} from '../vault/composition.ts';
import type { Keychain, Presence } from '../vault/composition.ts';
import type { Status } from './contract/status.ts';
import { statusOf } from './contract/status.ts';
import { clock as processClock } from './internal/infrastructure/process/clock.ts';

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
const stores = [deviceStore, vaultStore, findingsStore, clearedStore];

// value: the machines the engine knows with no space handed: none.
async function machines(): Promise<readonly string[]> {
    return await Promise.resolve([]);
}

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
// the one clock; the needs, and the permissions of this Mac. The families of its far calls are known once the program
// is listed, as the devices ask. No machine is known until a space is handed, and the tree and its pages wait for the
// Machine composition that gives them their lists (PLAN-TS amendment 76). The link and the agent hold the device key
// the devices hold, and the link's door answers the calls it is handed behind their book; with no machine known, the
// agent pins no host key and so signs no login.
export function compose(world: World): Core {
    const clock = world.clock ?? processClock;
    const remembered = composeMemory({ driver: disk, stores });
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
        machines,
        shelf: remembered.shelf,
        ...(world.keychain === undefined ? {} : { keychain: world.keychain }),
        ...(world.presence === undefined ? {} : { presence: world.presence }),
    });
    const needs = composeFindings({ machines, peers, shelf: () => remembered.shelf });
    const program: readonly Handler[] = [
        bind(
            statusOf,
            async () =>
                await Promise.resolve({
                    open: true,
                    pid: world.started.pid,
                    since: world.started.since,
                    socket: world.started.socket,
                }),
        ),
        ...composePermissions(world.programs),
        ...needs.calls,
        ...remembered.calls,
        ...devices.calls,
        ...secrets.calls,
    ];
    families = [
        ...new Set(
            program.filter((handler) => handler.meta().far).map((handler) => brick(handler.meta())),
        ),
    ];
    channels(program);
    peers.list(...program);
    return {
        ...linked(devices, needs),
        calls: program,
        remember: async (folder, uid) =>
            await remembered.open({
                at: folder.stat,
                here: folder.here,
                made: folder.made,
                path: folder.path,
                uid,
            }),
    };
}

// invariant: the calls the engine composes, each bound to the engine that started: the one list the shipped engine
// serves, and the one the differential reads as the calls the port declares.
export function calls(started: Omit<Status, 'open'>): readonly Handler[] {
    return compose({ started }).calls;
}
