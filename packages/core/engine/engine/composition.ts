import type { Extension } from '../../extension/extension.ts';
import { Router } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Build, Description } from '../../kernel/channel/channel.ts';
import type { Connection } from '../../kernel/command/lines.ts';
import type { Section } from '../../kernel/configuration/configuration.ts';
import { preferences } from '../../kernel/configuration/place.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Store } from '../../kernel/record/record.ts';
import type { Effect } from '../../plugin/plugin.ts';
import { compose as composeDevice, stores as deviceStores } from '../device/composition.ts';
import {
    clearedStore,
    compose as composeFindings,
    store as findingsStore,
} from '../findings/composition.ts';
import type { Need } from '../findings/contract/findings.ts';
import type { Link } from '../link/composition.ts';
import type { Memory } from '../memory/composition.ts';
import type { Runner } from '../system/contract/local.ts';
import { compose as composeVault, store as vaultStore } from '../vault/composition.ts';
import type { Field, Keychain, Presence } from '../vault/composition.ts';
import type { Status } from './contract/status.ts';
import { judged } from './internal/application/channels.ts';
import type { Doors } from './internal/application/doors.ts';
import type { Sections } from './internal/application/gateway/configuration.ts';
import type { Histories } from './internal/application/gateway/histories.ts';
import type { Log } from './internal/application/gateway/log.ts';
import type { Names } from './internal/application/gateway/preferences.ts';
import type { Process } from './internal/application/gateway/process.ts';
import { homedOf } from './internal/application/handle.ts';
import { forgettingOf, keychainOf, vaultDoors } from './internal/application/installed.ts';
import type { Home, Installed } from './internal/application/installed.ts';
import { beaten } from './internal/application/listed.ts';
import type { Listing } from './internal/application/listed.ts';
import type { Machinery, Reach } from './internal/application/machinery.ts';
import { composeNotices } from './internal/application/notices.ts';
import { actsOf } from './internal/application/pages.ts';
import { composeParts } from './internal/application/parts.ts';
import type { Parts } from './internal/application/parts.ts';
import { peered } from './internal/application/peers.ts';
import { homed } from './internal/application/preferences.ts';
import { forgettingAt, reachOf, ready, shelfOf } from './internal/application/reach.ts';
import type { Late } from './internal/application/reach.ts';
import { readOn, reporting } from './internal/application/reporting.ts';
import { extensionStores } from './internal/application/rows.ts';
import { followed } from './internal/application/sources.ts';
import { telling } from './internal/application/telling.ts';
import { historyStores, openHistories } from './internal/infrastructure/books/histories.ts';
import { keeping, remembering } from './internal/infrastructure/books/remembering.ts';
import { hardwareOf } from './internal/infrastructure/devices/hardware.ts';
import { linked, outbound } from './internal/infrastructure/link/linked.ts';
import { clock as processClock } from './internal/infrastructure/process/clock.ts';
import {
    preferenceNames,
    preferenceTarget,
} from './internal/infrastructure/process/preferences.ts';
import { following } from './internal/infrastructure/uses/uses.ts';

export type { Line } from './contract/life.ts';
export type { Doors } from './internal/application/doors.ts';
export type { Log } from './internal/application/gateway/log.ts';
export type { Process } from './internal/application/gateway/process.ts';
export { devicesOf, keptIn } from './internal/infrastructure/devices/devices.ts';
export type { Mac, Standing, Wrapped } from './internal/infrastructure/devices/devices.ts';

// value: the declaration of the call a face asks the engine this Mac's device key by.
export { keyAsked } from '../device/composition.ts';
// value: the declaration of the one call of the memory the command line answers with no engine.
export { print as dumpOf } from '../memory/contract/memory.ts';
export type { Port } from './internal/application/handle.ts';
export { guestHomes, settable } from './internal/application/written.ts';
export type { Answering, Installed } from './internal/application/installed.ts';
export { fieldOf, loginOf, sheetOf } from './internal/application/installed.ts';
export type { Fleet, Given, Machinery } from './internal/application/machinery.ts';
export type { Made, Pinned, Reach } from './internal/application/machinery.ts';
export type { Sections } from './internal/application/gateway/configuration.ts';
export type { List } from './internal/application/lists.ts';
export type { Declared } from './internal/application/switches.ts';
export type { Opened, Source, Sources } from './contract/sources.ts';
export { errTaken } from './contract/sources.ts';
export { followed, openSources as sources } from './internal/application/sources.ts';
export { channels, guards } from './internal/application/channels.ts';
export { heard } from './internal/application/heard.ts';
export { told } from './internal/application/notices.ts';
export { hereAlone, rooted, seals } from './internal/application/rooted.ts';
export { atTheTerminal, home } from './internal/infrastructure/process/environment.ts';
export { terminalPath } from './internal/infrastructure/process/environment.ts';
export { fileConfiguration } from './internal/infrastructure/process/configuration.ts';

// value: what the composition root hands the engine: the process it serves as, the one clock, the randomness the key of
// every mark is drawn from, the door to the programs of this Mac, and on a Mac the keychain the vault keeps its values
// in, the hidden field one is typed in, the sheet that asks its owner, and the doors of the devices; none of them for a
// program composed for its declarations alone, which lets no device in. The sections of the configuration's file and
// the ones the program's faces declare, resolved beside the engine's, none read from the environment. The home of the
// account holds the owner's preferences file, its door opened when first asked.
export type World = {
    readonly logSources?: readonly string[];
    readonly clock?: { readonly now: () => Date };
    readonly configuration?: Sections;
    readonly devices?: Doors;
    readonly mac?: boolean;
    // value: the effects of the plugins of the store, which the engine holds for the machinery; none when none is handed.
    readonly effects?: readonly Effect[];
    readonly faces?: readonly Section[];
    readonly field?: Field;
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
    readonly random?: (count: number) => Uint8Array;
    // value: the jobs that run while their switch is off too, each `<extension>.<job>`, which the program alone lists.
    readonly releasing?: readonly string[];
    readonly started: Omit<Status, 'open'>;
};

// value: the engine composed: the calls it answers, and the opening of its memory in the folder it holds once it holds
// its lock, which answers what closes it. `link` is the link of this Mac, joined once the program knows every call it
// answers and their channels, and only once: its door answers those calls behind the book of devices. `agent` is the
// ssh agent of that link the owner's own ssh signs a login to a machine of this Mac through, over one connection the
// engine took: this Mac's device key alone, for a session bound to a host key the machines pin, and nothing else; it
// answers nothing before the link is joined. `open` is what the parts set right on This Mac as the engine opens, before
// it takes a call; `beats`, the engine's own beat of its jobs, which the process that holds the engine ticks.
export type Core = Pick<ReturnType<typeof beaten>['program'], 'beats'> &
    ReturnType<typeof remembering> &
    ReturnType<typeof telling> & {
        // value: the calls the pages of every part the engine holds declare as acts, the core's own and the extensions',
        // each once and in the order of their names: the acts a face may let through to the engine.
        readonly acts: readonly string[];
        readonly agent: (context: Context, connection: Connection) => Promise<void>;
        readonly calls: readonly Handler[];
        // value: the creation of the machine a word names, its id or its name.
        readonly creation: (context: Context, machine: string) => Promise<string>;
        // value: the id of the machine a word names, its id or its name, as the fleet says it now.
        readonly identified: (context: Context, word: string) => Promise<string>;
        readonly logSources: readonly string[];
        // value: what every part lets go once the engine takes no more calls.
        readonly end: (context: Context) => Promise<void>;
        readonly link: (
            build: Build,
            channels: readonly Description[],
            program: readonly Handler[],
        ) => Link;
        readonly open: (context: Context) => Promise<void>;
    };

// value: the stores of the memory the engine's own bricks keep, and the record of the shared sources it keeps for the
// Library a program lists beside it.
const stores = [vaultStore, findingsStore, clearedStore, ...extensionStores, followed];

// invariant: the engine composes the bricks it owns, each handed what it asks and nothing of another's: the memory
// on the stores they keep, held to the shape of this build as it composes; the devices and the vault on its shelf, with
// the one clock; the needs, the permissions of this Mac, and the switches of the parts it holds. The families of its
// far calls are known once the program is listed, as the devices ask. The link and the agent hold the device key the
// devices hold, and the link's door answers the calls it is handed behind their book; with no machine known, the agent
// pins no host key and so signs no login.
export function compose(world: World): Core {
    return over(world, undefined);
}

// value: what a program reads of its parts beside their calls: the id a word names and what opens them.
const handing = ({ creation, identified, opens: open }: Parts) => ({ creation, identified, open });

// invariant: the engine holds whatever parts it is handed, none by name, over the machinery that gives the machines. The
// tree and its pages are composed over the machinery, so a program handed none declares no tree: its tree waits for the
// Machine composition that gives it its lists, and is never answered empty. The program is judged once every call is
// composed.
export function over(
    world: World,
    machinery: Machinery | undefined,
    ...extensions: readonly Extension[]
): Core {
    const clock = world.clock ?? processClock;
    const keychain = keychainOf(world);
    const peers = new Router();
    const late: Late = {};
    const { held, remembered } = holding(world, machinery, extensions, {
        forgetting: forgettingOf(keychain, () => secrets),
        needs: async (context, machine) => await ready(late.needs).of(context, machine),
        peers,
        reach: reachOf(world, clock, { follow: following(world.home), vault: () => secrets }, late),
        unnamed: async (context, creation) => await secrets.unnamed(context, creation),
    });
    let families: readonly string[] = [];
    const devices = composeDevice({
        ...outbound(world, preferenceTarget),
        ...hardwareOf(world, clock),
        families: () => families,
        named: held.called,
        shelf: remembered.shelf,
    });
    const secrets = composeVault({
        denied: machinery?.denied,
        clock,
        creation: held.creation,
        guests: held.guests,
        machines: held.machines,
        shelf: remembered.shelf,
        ...vaultDoors(world, keychain),
    });
    const needs = composeFindings({
        ...readOn(held, clock, late, world.process),
        peers,
        reporters: () => reporting(late.link),
        shelf: () => remembered.shelf,
    });
    const bricks = { devices, held, needs, notices: composeNotices(peers), remembered, secrets };
    Object.assign(late, { devices, needs, notices: bricks.notices });
    const { acting, aged, end, last, program } = beaten(listing(world, machinery), bricks);
    Object.assign(late, { aged, last });
    families = judged(held.core, program.calls);
    peers.list(...program.calls.map(peered));
    return {
        ...linked(devices, needs, {
            joined: (link) => {
                late.link = link;
            },
            pinned: held.pinned,
        }),
        acts: actsOf(held.parts, machinery?.lists),
        end,
        ...program,
        ...handing(held),
        ...remembering(remembered),
        ...telling(bricks.notices, needs, acting),
    };
}

// invariant: the parts are held before the memory, which keeps a store for each history a part declares; until then its
// shelf refuses. The memory is handed the vault's forgetting of the keychain's items, which a fresh start asks first.
function holding(
    world: World,
    machinery: Machinery | undefined,
    extensions: readonly Extension[],
    given: {
        readonly forgetting: ReturnType<typeof forgettingOf>;
        readonly needs: (context: Context, machine: string) => Promise<readonly Need[]>;
        readonly peers: Router;
        readonly reach: Omit<Reach, 'forget' | 'pages' | 'shelf'>;
        readonly unnamed: Reach['forget'];
    },
): { readonly held: Parts; readonly remembered: Memory } {
    const memory: { histories?: Histories; remembered?: Memory; stores?: readonly Store[] } = {};
    const shelf = shelfOf(memory);
    const forget = forgettingAt({
        machines: async (context) => await held.machines(context),
        shelf,
        stores: () => memory.stores ?? [],
        vault: given.unnamed,
    });
    const held = composeParts({
        effects: world.effects ?? [],
        extensions,
        faces: world.faces ?? [],
        file: world.configuration,
        histories: () => memory.histories ?? openHistories([], shelf()),
        homed: homedOf(world.home),
        needs: given.needs,
        now: given.reach.now,
        peers: given.peers,
        process: world.started.pid,
        reach: { ...given.reach, forget },
        releasing: world.releasing ?? [],
        shelf,
        machinery,
    });
    const owned = [...deviceStores, ...stores, ...(machinery?.stores ?? [])];
    const kept = historyStores(held.parts, owned);
    memory.stores = [...owned, ...kept];
    const remembered = keeping(held.parts, memory.stores, given.forgetting);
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
function listing(world: World, machinery: Machinery | undefined): Listing {
    return {
        ...world,
        life: { ...world, clock: world.clock ?? processClock, pid: world.started.pid },
        names: namesOf(world.home),
        machined: machinery !== undefined,
    };
}
