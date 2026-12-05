import type { Extension } from '../../extension/extension.ts';
import { Router } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Build, Description } from '../../kernel/channel/channel.ts';
import type { Connection } from '../../kernel/command/lines.ts';
import type { Section } from '../../kernel/configuration/configuration.ts';
import { preferences } from '../../kernel/configuration/place.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import type { Effect } from '../../plugin/plugin.ts';
import { compose as composeDevice, store as deviceStore } from '../device/composition.ts';
import {
    clearedStore,
    compose as composeFindings,
    store as findingsStore,
} from '../findings/composition.ts';
import type { Need } from '../findings/contract/findings.ts';
import type { Link } from '../link/composition.ts';
import { compose as composeMemory, disk } from '../memory/composition.ts';
import type { Memory } from '../memory/composition.ts';
import type { Held, Runner } from '../system/contract/local.ts';
import { compose as composeVault, store as vaultStore } from '../vault/composition.ts';
import type { Keychain, Presence } from '../vault/composition.ts';
import type { Status } from './contract/status.ts';
import { beatsOf, watching } from './internal/application/beats.ts';
import { judged } from './internal/application/channels.ts';
import { doorsOf } from './internal/application/doors.ts';
import type { Doors } from './internal/application/doors.ts';
import type { Sections } from './internal/application/gateway/configuration.ts';
import type { Histories } from './internal/application/gateway/histories.ts';
import type { Log } from './internal/application/gateway/log.ts';
import type { Names } from './internal/application/gateway/preferences.ts';
import type { Process } from './internal/application/gateway/process.ts';
import { homedOf } from './internal/application/handle.ts';
import { forgettingOf, keychainOf } from './internal/application/installed.ts';
import type { Home, Installed } from './internal/application/installed.ts';
import { listed } from './internal/application/listed.ts';
import type { Listing } from './internal/application/listed.ts';
import { composeNotices } from './internal/application/notices.ts';
import { actsOf } from './internal/application/pages.ts';
import { composeParts } from './internal/application/parts.ts';
import type { Parts } from './internal/application/parts.ts';
import { peered } from './internal/application/peers.ts';
import { homed } from './internal/application/preferences.ts';
import { reachOf, ready } from './internal/application/reach.ts';
import type { Late } from './internal/application/reach.ts';
import { reporting } from './internal/application/reporting.ts';
import { followed } from './internal/application/sources.ts';
import type { Deliver, Reach, Spaces } from './internal/application/spaces.ts';
import { store as switchesStore } from './internal/application/switches.ts';
import { historyStores, openHistories } from './internal/infrastructure/books/histories.ts';
import { linked } from './internal/infrastructure/link/linked.ts';
import { clock as processClock } from './internal/infrastructure/process/clock.ts';
import { preferenceNames } from './internal/infrastructure/process/preferences.ts';

export type { Line } from './contract/life.ts';
export type { Doors } from './internal/application/doors.ts';
export type { Log } from './internal/application/gateway/log.ts';
export type { Process } from './internal/application/gateway/process.ts';
export { devicesOf, keptIn } from './internal/infrastructure/devices/devices.ts';
export type { Mac, Standing, Wrapped } from './internal/infrastructure/devices/devices.ts';

// value: the declaration of the call a face asks the engine this Mac's device key by (plan amendment 135, N8).
export { keyAsked } from '../device/composition.ts';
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
export type { List } from './internal/application/lists.ts';
export type { Declared } from './internal/application/switches.ts';
export type { Source, Sources } from './contract/sources.ts';
export { errTaken } from './contract/sources.ts';
export { followed, openSources as sources } from './internal/application/sources.ts';

export { channels, guards } from './internal/application/channels.ts';
export { told } from './internal/application/notices.ts';
export { oldInstall, oldPlaces, oldStands } from './internal/application/old-install.ts';
export { forgetRoot, hereAlone, rooted, rootOnThisMac } from './internal/application/rooted.ts';
export { atTheTerminal, home } from './internal/infrastructure/process/environment.ts';
export { terminalPath } from './internal/infrastructure/process/environment.ts';
export { fileConfiguration } from './internal/infrastructure/process/configuration.ts';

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
    // value: the log the engine writes, which `engine.logs` reads; the process the program runs in, which the calls of
    // its life ask, and `uninstall` asks whether an engine answers: none is the engine that answers to it.
    readonly log?: Log;
    readonly process?: Process;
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
    // value: the calls the pages of every part the engine holds declare as acts, the core's own and the extensions',
    // each once and in the order of their names: the acts a face may let through to the engine.
    readonly acts: readonly string[];
    readonly agent: (context: Context, connection: Connection) => Promise<void>;
    // value: the engine's own beat of its jobs, which the process that holds the engine ticks on its clock, telling
    // each tick the moment of that clock; a read of a page marks its machine watched, so it is beaten faster.
    readonly beats: { readonly tick: (context: Context, at: number) => Promise<void> };
    readonly calls: readonly Handler[];
    // value: what the process that holds the engine hands it of every act that ended: the name of its call, how long
    // it ran in milliseconds, and what it ended on, none when it answered; the engine judges which one to tell the
    // owner of, through `engine.notices`.
    readonly ended: (name: string, took: number, error: unknown) => void;
    // value: what every part lets go as the engine ends, which the process that holds the engine runs once it took no
    // more calls.
    readonly end: (context: Context) => Promise<void>;
    readonly link: (
        build: Build,
        channels: readonly Description[],
        program: readonly Handler[],
    ) => Link;
    readonly open: (context: Context) => Promise<void>;
    readonly remember: (folder: Held, uid: number) => Promise<() => Promise<void>>;
};

// value: the stores of the memory the engine's own bricks keep, and the record of the shared sources it keeps for the
// Library a program lists beside it.
const stores = [deviceStore, vaultStore, findingsStore, clearedStore, switchesStore, followed];

// value: what the needs read on the machines: every check, the machines there, and whether one is stopped.
function readOn(held: Parts): Pick<Parts, 'checks' | 'machines' | 'stopped'> {
    return { checks: held.checks, machines: held.machines, stopped: held.stopped };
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
    const keychain = keychainOf(world);
    const peers = new Router();
    const forgetting = forgettingOf(keychain, () => secrets);
    const deliver: Deliver = async (...asked) => await secrets.deliver(...asked);
    const late: Late = {};
    const { held, remembered } = holding(world, spaces, extensions, {
        forgetting,
        needs: async (context, machine) => await ready(late.needs).of(context, machine),
        peers,
        reach: reachOf(world.home, clock, deliver, late),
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
        ...readOn(held),
        peers,
        reporters: () => reporting(last),
        shelf: () => remembered.shelf,
    });
    const notices = composeNotices(peers);
    Object.assign(late, { devices, needs, notices });
    const bricks = { devices, held, needs, notices, remembered, secrets };
    const beats = beatsOf(clock, held);
    const program = watching(listed(listing(world, spaces), bricks), beats);
    families = judged(held.parts, program);
    peers.list(...program.map(peered));
    return {
        ...linked(devices, needs, {
            joined: (link) => {
                last = link;
            },
            pinned: held.pinned,
        }),
        acts: actsOf(held.parts, spaces?.lists),
        beats,
        calls: program,
        end: held.ends,
        ended: notices.ended,
        open: held.opens,
        remember: async (folder, uid) => await remembered.open(placeOf(folder, uid)),
    };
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

// value: the world as the program's list reads it.
function listing(world: World, spaces: Spaces | undefined): Listing {
    return {
        ...world,
        life: { ...world, clock: world.clock ?? processClock, pid: world.started.pid },
        names: namesOf(world.home),
        spaced: spaces !== undefined,
    };
}

// value: the place the memory opens in: the folder the engine holds, and the user it runs as.
function placeOf(folder: Held, uid: number): Parameters<Memory['open']>[0] {
    return { at: folder.stat, here: folder.here, made: folder.made, path: folder.path, uid };
}
