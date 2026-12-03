import type { Extension } from '../../extension/extension.ts';
import { Router } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Build, Description } from '../../kernel/channel/channel.ts';
import type { Connection } from '../../kernel/command/lines.ts';
import type { Section } from '../../kernel/configuration/configuration.ts';
import { preferences } from '../../kernel/configuration/place.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { from } from '../../kernel/failure/mode.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import type { Effect } from '../../plugin/plugin.ts';
import { compose as composeDevice, store as deviceStore } from '../device/composition.ts';
import type { Device } from '../device/composition.ts';
import { unknown as unknownDevice } from '../device/contract/modes.ts';
import {
    carried as findingsCarried,
    clearedStore,
    compose as composeFindings,
    store as findingsStore,
} from '../findings/composition.ts';
import type { Findings } from '../findings/composition.ts';
import type { Need } from '../findings/contract/findings.ts';
import type { Link } from '../link/composition.ts';
import { compose as composeMemory, disk } from '../memory/composition.ts';
import type { Memory } from '../memory/composition.ts';
import { compose as composeNavigation } from '../navigation/composition.ts';
import { compose as composePermissions } from '../permissions/composition.ts';
import type { Held, Runner } from '../system/contract/local.ts';
import {
    carried as vaultCarried,
    compose as composeVault,
    store as vaultStore,
} from '../vault/composition.ts';
import type { Keychain, Presence, Vault } from '../vault/composition.ts';
import type { Status } from './contract/status.ts';
import { judged } from './internal/application/channels.ts';
import { doorsOf } from './internal/application/doors.ts';
import type { Doors } from './internal/application/doors.ts';
import type { Sections } from './internal/application/gateway/configuration.ts';
import type { Histories } from './internal/application/gateway/histories.ts';
import type { Names } from './internal/application/gateway/preferences.ts';
import { homedOf } from './internal/application/handle.ts';
import { forgettingOf, keychainOf, uninstallCalls } from './internal/application/installed.ts';
import type { Answering, Home, Installed } from './internal/application/installed.ts';
import { composeNotices } from './internal/application/notices.ts';
import { own } from './internal/application/own.ts';
import { composeParts } from './internal/application/parts.ts';
import { peered } from './internal/application/peers.ts';
import type { Parts } from './internal/application/parts.ts';
import { homed } from './internal/application/preferences.ts';
import { reporting } from './internal/application/reporting.ts';
import type { Deliver, Reach, Spaces } from './internal/application/spaces.ts';
import { carried as switchesCarried, store as switchesStore } from './internal/application/switches.ts';
import { historyStores, openHistories } from './internal/infrastructure/books/histories.ts';
import { linked } from './internal/infrastructure/link/linked.ts';
import { clock as processClock } from './internal/infrastructure/process/clock.ts';
import { preferenceNames } from './internal/infrastructure/process/preferences.ts';

export type { Doors } from './internal/application/doors.ts';
export type { Port } from './internal/application/handle.ts';
export type { Answering, Installed } from './internal/application/installed.ts';
export { loginOf, sheetOf } from './internal/application/installed.ts';
export type {
    Deliver,
    Fleet,
    Given,
    Made,
    Pinned,
    Reach,
    Spaces,
} from './internal/application/spaces.ts';
export type { Sections } from './internal/application/gateway/configuration.ts';
export type { Declared } from './internal/application/switches.ts';

export { channels, guards } from './internal/application/channels.ts';
export { told } from './internal/application/notices.ts';
export { forgetRoot, rooted, rootOnThisMac } from './internal/application/rooted.ts';
export { home } from './internal/infrastructure/process/environment.ts';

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
    // value: the effects of the plugins of the store, which the engine holds for the spaces; none when none is handed.
    readonly effects?: readonly Effect[];
    readonly faces?: readonly Section[];
    readonly home?: Home;
    // value: where the program is installed, which `uninstall` takes away; none for a program that runs from no app.
    readonly install?: Installed;
    readonly keychain?: Keychain;
    // value: the keychain in a file, opened on the login keychain of the home when no keychain is handed.
    readonly login?: (file: string) => Keychain;
    readonly presence?: Presence;
    // value: whether an engine answers on the socket, which `uninstall` asks; none for the engine that answers.
    readonly process?: Answering;
    readonly programs?: Runner;
    readonly started: Omit<Status, 'open'>;
};

// value: the engine composed: the calls it answers, and the opening of its memory in the folder it holds once it holds
// its lock, which answers what closes it. `link` is the link of this Mac, joined once the program knows every call it
// answers and their channels, and only once: its door answers those calls behind the book of devices. `agent` is the
// ssh agent of that link the owner's own ssh signs a login to a machine of this Mac through, over one connection the
// engine took: this Mac's device key alone, for a session bound to a host key the machines pin, and nothing else; it
// answers nothing before the link is joined. `open` is what
// the parts set right on This Mac as the engine opens, before it takes a call.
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
    readonly open: (context: Context) => Promise<void>;
    readonly remember: (folder: Held, uid: number) => Promise<() => Promise<void>>;
};

// value: the stores of the memory the engine's own bricks keep.
const stores = [deviceStore, vaultStore, findingsStore, clearedStore, switchesStore];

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
    const keychain = keychainOf(world);
    const peers = new Router();
    const forgetting = forgettingOf(keychain, () => secrets);
    const deliver: Deliver = async (context, machine, name) =>
        await secrets.deliver(context, machine, name);
    const late: Late = {};
    const { held, remembered } = holding(world, spaces, extensions, {
        forgetting,
        needs: async (context, machine) => await ready(late.needs).of(context, machine),
        peers,
        reach: reachOf(world, clock, deliver, late),
    });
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
        ...(keychain === undefined ? {} : { keychain }),
        ...(world.presence === undefined ? {} : { presence: world.presence }),
    });
    let last: Link | undefined;
    const needs = composeFindings({
        checks: held.checks,
        machines: held.machines,
        peers,
        reporters: () => reporting(last),
        shelf: () => remembered.shelf,
    });
    const notices = composeNotices(peers);
    Object.assign(late, { devices, needs, notices });
    const program = listed(world, spaces, { devices, held, needs, notices, remembered, secrets });
    families = judged(held.parts, program);
    peers.list(...program.map(peered));
    return {
        ...linked(devices, needs, {
            joined: (link) => {
                last = link;
            },
            pinned: held.pinned,
        }),
        calls: program,
        ended: notices.ended,
        open: held.opens,
        remember: async (folder, uid) => await remembered.open(placeOf(folder, uid)),
    };
}

// value: the bricks the engine composes after the parts it holds, which what the spaces are handed reads once they
// stand: the devices, the needs and the notices.
type Late = {
    devices?: Device;
    needs?: Findings;
    notices?: ReturnType<typeof composeNotices>;
};

function ready<T>(brick: T | undefined): T {
    if (brick === undefined) {
        throw new TypeError('a brick of the engine is asked before the engine composed it');
    }
    return brick;
}

// invariant: a paired Mac is one this Mac's book holds under the name; a name the book does not hold is no paired
// Mac, and any other failure of the book is said.
async function pairedOf(devices: Device, context: Context, name: string): Promise<boolean> {
    try {
        await devices.named(context, name);
        return true;
    } catch (error) {
        if (from(error).mode.code === unknownDevice.code) {
            return false;
        }
        throw error;
    }
}

// value: what the machines of a space are composed on, beside the shelf and the pages the parts give: the carries of
// the engine's own stores that name a machine, the vault's delivery, the one clock, this Mac's device key, the book of
// paired Macs, and the notices, each read once the engine composed it. A machine renamed follows no file outside the
// memory yet: the uses of the terminals are T5-CLI's.
function reachOf(
    world: World,
    clock: { readonly now: () => Date },
    deliver: Deliver,
    late: Late,
): Omit<Reach, 'pages' | 'shelf'> {
    return {
        carries: [switchesCarried, findingsCarried, vaultCarried],
        deliver,
        follow: async () => {
            await Promise.resolve();
        },
        homed: homedOf(world.home),
        now: () => clock.now(),
        own: async (context) => await ready(late.devices).own(context),
        paired: async (context, name) => await pairedOf(ready(late.devices), context, name),
        sign: async (context, message) => await ready(late.devices).sign(context, message),
        tell: (title, body) => {
            late.notices?.tell(title, body);
        },
    };
}

// value: the bricks the engine composed, whose calls the program lists.
type Bricks = {
    readonly devices: Device;
    readonly held: Parts;
    readonly needs: Findings;
    readonly notices: { readonly calls: readonly Handler[] };
    readonly remembered: Memory;
    readonly secrets: Vault;
};

// value: the calls of the program: the engine's own, its notices, its uninstall, the permissions of this Mac, the
// parts', the needs', the tree's over a space, then the memory's, the devices' and the vault's.
function listed(world: World, spaces: Spaces | undefined, bricks: Bricks): readonly Handler[] {
    const { devices, held, needs, notices, remembered, secrets } = bricks;
    return [
        ...own(world.started, spaces !== undefined, held.configuration, namesOf(world.home)),
        ...notices.calls,
        ...uninstallCalls(world, secrets.forget, held.unled),
        ...composePermissions(world.programs),
        ...held.calls,
        ...needs.calls,
        ...(held.pages === undefined
            ? []
            : composeNavigation({
                  machines: held.machines,
                  needs: needs.count,
                  pages: held.pages,
                  ...(held.place === undefined ? {} : { place: held.place }),
              })),
        ...remembered.calls,
        ...devices.calls,
        ...secrets.calls,
    ];
}

// invariant: the parts are held before the memory is composed, since the memory keeps a store for each history a part
// declares; until then the shelf, and every history read through it, refuses. The memory is handed the vault's
// forgetting of the keychain's items, which a fresh start asks first.
function holding(
    world: World,
    spaces: Spaces | undefined,
    extensions: readonly Extension[],
    given: {
        readonly forgetting: ReturnType<typeof forgettingOf>;
        readonly needs: (context: Context, machine: string) => Promise<readonly Need[]>;
        readonly peers: Router;
        readonly reach: Omit<Reach, 'pages' | 'shelf'>;
    },
): { readonly held: Parts; readonly remembered: Memory } {
    const memory: { histories?: Histories; remembered?: Memory } = {};
    const shelf = (): Shelf => {
        if (memory.remembered === undefined) {
            throw new TypeError('the memory is read before the engine composed it');
        }
        return memory.remembered.shelf;
    };
    const held = composeParts({
        effects: world.effects ?? [],
        extensions,
        faces: world.faces ?? [],
        file: world.configuration,
        histories: () => memory.histories ?? openHistories([], shelf()),
        homed: homedOf(world.home),
        needs: given.needs,
        peers: given.peers,
        process: world.started.pid,
        reach: given.reach,
        shelf,
        spaces,
    });
    const owned = [...stores, ...(spaces?.stores ?? [])];
    const kept = historyStores(held.parts, owned);
    const remembered = composeMemory({
        driver: disk,
        stores: [...owned, ...kept],
        ...given.forgetting,
    });
    memory.remembered = remembered;
    memory.histories = openHistories(kept, remembered.shelf);
    return { held, remembered };
}

// invariant: the preferences file is read through the one door on the home the engine is handed, by its name at each
// read, so a file written after the engine opened is read as it is now; with no home there is no file to read.
function namesOf(home: World['home']): Names | undefined {
    return home === undefined || home.path === ''
        ? undefined
        : homed(home.path, preferences(), preferenceNames(home.files, preferences()));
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
