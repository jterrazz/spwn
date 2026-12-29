import { Key } from '../../extension/key.ts';
import { refusal } from '../../extension/strict.ts';
import { bind } from '../../kernel/call/call.ts';
import type { Handler, Meta } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import type { Hypervisor } from '../hypervisor/contract/hypervisor.ts';
import type { Page, Reached } from './contract/documents.ts';
import { exec, ssh } from './contract/machines.ts';
import { unlock as unlocking, wake as waking } from './contract/macs.ts';
import { over as fleetOver } from './internal/application/fleet.ts';
import type { Fleet, Given as FleetPorts } from './internal/application/fleet.ts';
import type { Host, Machinefiles } from './internal/application/gateway/host.ts';
import { unlock, wake } from './internal/application/macs.ts';
import type { Macs } from './internal/application/macs.ts';
import { Marks } from './internal/application/marks.ts';
import type { Program } from './internal/application/program.ts';
import type { Reaching } from './internal/application/reaching.ts';
import { imageKey, imageOf, sizeKey, sizeOf } from './internal/domain/defaults.ts';
import { login as worded } from './internal/domain/login.ts';
import { unshared as kept } from './internal/domain/machine.ts';
import { listedHere } from './internal/infrastructure/here/listed.ts';
import type { Listed, Owned as Lists, Named } from './internal/infrastructure/here/listed.ts';
import { inGuest } from './internal/infrastructure/here/local.ts';
import { awake } from './internal/infrastructure/own/boot.ts';
import { copiesOn } from './internal/infrastructure/own/copies.ts';
import { claimsOf } from './internal/infrastructure/own/holder.ts';
import { Host as OwnHost } from './internal/infrastructure/own/host.ts';
import type { Root } from './internal/infrastructure/own/host.ts';
import { reachOnLoan } from './internal/infrastructure/own/lent.ts';
import { Keyed } from './internal/infrastructure/own/lockdown.ts';
import type { Shell } from './internal/infrastructure/own/lockdown.ts';
import { config as sshConfig } from './internal/infrastructure/own/ssh.ts';
import type { Home, SSH } from './internal/infrastructure/own/ssh.ts';
import { trustedOn } from './internal/infrastructure/own/trusted.ts';
import { enginesOf, upholdingOn } from './internal/infrastructure/own/upheld.ts';
import type { Reads } from './internal/infrastructure/own/upheld.ts';

async function none(): Promise<readonly never[]> {
    return await Promise.resolve([]);
}

// invariant: a Machinefile's `image:` and `size:` are the brick's keys: each plans nothing on a machine
// that exists, since they are read once, as defaults, by a create `--from` the file; a document that is no image's
// name or no size is refused when the file is read, by the words a create would refuse it with.
export function keys(): readonly Key[] {
    return [
        new Key({ accepts: (raw) => refusal(() => imageOf(raw)), name: imageKey, plan: none }),
        new Key({ accepts: (raw) => refusal(() => sizeOf(raw)), name: sizeKey, plan: none }),
    ];
}

// value: the paired Macs as the link reaches them, and a paired Mac as it knows it, which `machines unlock` and
// `machines wake` reach: a Mac, not a guest of this one.
export type { Macs } from './internal/application/macs.ts';
export type { Paired } from './internal/domain/mac.ts';

// value: what runs the machines of a host, which whoever composes the fleet hands in.
export type { Host, Machinefiles } from './internal/application/gateway/host.ts';

// value: the paired Macs as the engine's book knows them.
export { pairedMacs } from './internal/application/paired.ts';

// value: the guest's own program of this build; how the owner's ssh reaches a machine.
export type { Program } from './internal/application/program.ts';
export type { Guest } from './internal/application/shipped.ts';
export { shipped } from './internal/application/shipped.ts';
export type { Reaching } from './internal/application/reaching.ts';

// value: the page of a machine's place, folded from what `machines.show` answered; and both reads of a machine the
// engine makes through that call, its place and whether it is stopped.
export { place, shownBy } from './internal/application/place.ts';

// invariant: the words the command line runs a login to a machine reached by, the system's own ssh first. A command,
// with a terminal (`seated`) or without one, is run as the engine runs one there, found in the folders Spwn's plugins
// install into, then on the PATH the person's own login gave, then in the system's.
export function login(
    reached: Reached,
    words: readonly string[] | undefined,
    seated = false,
): readonly string[] {
    const run =
        words !== undefined && words.length > 0
            ? inGuest(words, seated ? 'seated' : 'asked')
            : words;
    return worded(reached, run, seated);
}

// value: a name judged a machine's, as every call of a machine judges it, This Mac refused.
export { identified, idOf } from './internal/domain/name.ts';

// value: the name the first run hands a computer, judged as a machine's: tidied, or the one cause it is refused for.
export { computerNamed } from './internal/domain/name.ts';

// invariant: the declarations of the calls a face answers by running the system's own ssh at its terminal, after the
// engine answered where to reach: a login to a machine, a command run in one, and the unlock of a paired Mac's disk.
// No face answers one through here: each refuses, so a face that has no reach of its own never runs one.
export function reaches(): readonly Meta[] {
    return [bind(ssh, unreached).meta(), bind(exec, unreached).meta()];
}

async function unreached(): Promise<never> {
    return await Promise.reject(new Error('answered by the face that runs ssh'));
}

// value: the folders of the owner's home no machine shares, nor one above them: keys, the Mac's own data, and the
// roots that hold this program's tree.
export const unshared: readonly string[] = [...kept];

// value: the owner's home as a machine shares a folder of it and a copy reaches it: its absolute path, the door of
// its files, and the account's own home as the system's list of users names it.
export type { Home } from './internal/infrastructure/own/ssh.ts';

// value: a machine's sshd as it is dialed, and the files Spwn keeps for the owner's own ssh.
export type { Shell } from './internal/application/gateway/guest.ts';
export type { SSH } from './internal/infrastructure/own/ssh.ts';

// value: This Mac beside the machines of a fleet, on a Mac: found always, run through the system's door.
export {
    foldersOf,
    ownersFolders,
    beside as thisMacBeside,
} from './internal/infrastructure/here/local.ts';
export { inGuest } from './internal/infrastructure/here/local.ts';

export { homeOf } from './internal/infrastructure/own/homed.ts';

// value: the machines as a face lists them: This Mac first on a Mac, by its title, and found by every call that names
// one.
export function listedFirst<Held extends Lists>(
    here: { readonly mac?: boolean; readonly named?: Named },
    owned: Held,
): Held & Listed {
    return listedHere(here, owned);
}

// value: what a fleet of the engine's own is composed with beside its host, and the fleet as the engine holds it.
export type { Fleet } from './internal/application/fleet.ts';
export type Given = Omit<FleetPorts, 'clock'> & Partial<Pick<FleetPorts, 'clock'>>;

// value: the machines over a host, a start keeping the program this build ships.
export function over(host: Host, pages: readonly Page[], given: Given = {}): Fleet {
    return fleetOver(host, pages, { ...given, clock: given.clock ?? (() => new Date()) });
}

// value: what the machines the engine makes itself are composed with, each named as the own host names it.
export type Owned = Reads & {
    readonly monotonic?: () => number;
    readonly pressure?: (context: Context, disk: number) => Promise<string>;
    readonly clock: () => Date;
    readonly follow?: (context: Context, from: string, to: string) => Promise<void>;
    readonly forget?: (context: Context, creation: string) => Promise<void>;
    readonly home?: (context: Context) => Promise<Home>;
    readonly key?: (context: Context) => Promise<string>;
    readonly knows?: (context: Context, image: string) => Promise<boolean>;
    readonly locks?: (context: Context, image: string) => Promise<boolean>;
    // value: the reader and the follow of a Machinefile a create `--from` is an instance of.
    readonly machinefiles?: Machinefiles | undefined;
    readonly open: (context: Context) => Promise<Hypervisor>;
    readonly pages?: readonly Page[];
    readonly programs?: ReadonlyMap<string, Program>;
    readonly reach?: (context: Context, address: string, fingerprint: string) => Promise<Shell>;
    readonly reached?: number;
    readonly root?: Root;
    readonly shelf: Shelf;
    readonly ssh?: SSH;
    readonly started?: Given['started'];
    readonly thisMac?: (context: Context) => Promise<readonly [name: string, found: boolean]>;
    readonly unplaced?: Parameters<typeof fleetOver>[2]['unplaced'];
    readonly warn?: (title: string, body: string) => void;
};

// value: the fleet of the engine's own, and what the engine alone asks of its host: whether a host key is pinned for a
// machine of this Mac, the owner's ssh files written again, Spwn's block taken back from his ssh configuration, and a
// build guest written down as Spwn's, proved by its identity, waited for until it answers, sealed, and forgotten, with
// the builds never finished.
export type OwnFleet = Fleet &
    ReturnType<typeof claimsOf> &
    ReturnType<typeof trustedOn> & {
        // value: what the engine asks of the machines as a whole, handed on as it is.
        readonly engines: ReturnType<typeof enginesOf>;
        readonly awake: (context: Context, name: string) => Promise<void>;
        readonly benches: Pick<OwnHost['benches'], 'inspect' | 'remove'>;
        readonly mark: (context: Context, name: string, image: string) => Promise<void>;
        readonly seal: (context: Context, name: string, system: string) => Promise<void>;
        readonly unmark: (context: Context, name: string) => Promise<void>;
    };

// value: the machine records the engine keeps in its memory, one per machine it made, and the creation each says; and
// the copies that may have left something in one.
export { stores } from './internal/infrastructure/own/copies.ts';
export { creationOf, inventory, store, takenOn } from './internal/infrastructure/own/record.ts';

// invariant: a command run on a machine is held to what the machine is then, in every fleet of the engine's own, so a
// machine stopped or deleted since a read began is said so and never run on.
function commanding(host: OwnHost, ...given: [readonly Page[], Given]): Fleet {
    const again = (fleet: Fleet): Fleet => ({
        ...fleet,
        reaching: (project) => again(fleet.reaching(project)),
        run: async (context, name, command, input) =>
            await fleet.run(
                await host.changes.looks.commanding(context, name),
                name,
                command,
                input,
            ),
    });
    return again(over(host, ...given));
}

// value: the host of the engine's own machines, with the parts of it that are given.
function hosted(given: Owned): OwnHost {
    const { follow, forget, home, key, knows, locks, warn } = given;
    const reach = given.reach && reachOnLoan(given.reach);
    return Object.assign(new OwnHost(given), {
        forget: forget === undefined ? undefined : { forget, warn },
        follow,
        home,
        knows,
        locks,
        ssh: given.ssh,
        unshared,
        ...(key !== undefined &&
            reach !== undefined && { keys: new Keyed({ own: key, reach }), reach }),
    });
}

// value: the machines the engine makes itself, each known by its record: with key and reach, this Mac's device key is
// put in for `admin` and proved under the pin, else a lockdown refuses and nothing is dialed; a start's keep waits for
// the guest's sshd within its boot, and for a machine booted onto the network, for an address of its own newer than
// the boot within `reached` milliseconds after it, 90 s when none is given; with ssh, `machines ssh` and `machines
// exec` reach a machine through Spwn's own ssh files. A rename writes the machine's new name alone, under its id.
export function own(given: Owned): OwnFleet {
    const { ssh: files } = given;
    const host = hosted(given);
    const pinned = async (context: Context, name: string): Promise<string> =>
        await host.pinned(context, name);
    const reaching: Reaching | undefined = files && {
        address: async (context, name) => await host.address(context, name),
        config: sshConfig(files),
        pinned,
        spell: async (context) => {
            await host.spell(context);
        },
    };
    const upholding = upholdingOn(host, {
        journal: given.journal,
        mac: given.mac,
        start: async (context, id) => {
            await fleet.start(context, id);
        },
        warn: given.warn,
    });
    const fleet: Fleet = commanding(host, given.pages ?? [], {
        said: upholding.said.bind(upholding),
        clock: given.clock,
        booted: {
            dial: async (context, name, print) => await host.dialBooted(context, name, print),
            pinned,
        },
        guests: {
            dial: async (context, name, print) => await host.dial(context, name, print),
            pinned,
        },
        made: async (context, name) => await host.made(context, name),
        marks: new Marks(copiesOn(given.shelf, given.clock)),
        started: given.started,
        unplaced: given.unplaced,
        warn: given.warn,
        ...(given.home && { home: given.home }),
        ...(given.machinefiles && { machinefiles: given.machinefiles }),
        ...(given.programs && { programs: given.programs }),
        ...(reaching && { reaching }),
        ...(given.thisMac && { thisMac: given.thisMac }),
    });
    return {
        ...fleet,
        ...claimsOf(host.book),
        awake: async (context, name) => {
            await awake(context, host, { name, opened: await host.open(context) });
        },
        mark: host.mark.bind(host),
        benches: {
            inspect: host.benches.inspect.bind(host.benches),
            remove: host.benches.remove.bind(host.benches),
        },
        engines: enginesOf(host, upholding),
        ...trustedOn(host),
        seal: host.seal.bind(host),
        unmark: host.unmark.bind(host),
    };
}

// value: the calls that reach a paired Mac, on any fleet: a Mac is the link's, whatever runs the machines.
export function macCalls(macs: Macs): readonly Handler[] {
    return [
        bind(unlocking, async (context, input) => await unlock(macs, context, input)),
        bind(waking, async (context, input) => await wake(macs, context, input)),
    ];
}
