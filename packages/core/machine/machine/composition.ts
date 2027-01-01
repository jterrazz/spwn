import { randomBytes } from 'node:crypto';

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
import type { Random } from './internal/application/marks.ts';
import type { Reaching } from './internal/application/reaching.ts';
import { login as worded } from './internal/domain/login.ts';
import { unshared as kept } from './internal/domain/machine.ts';
import { inGuest } from './internal/infrastructure/here/local.ts';
import { unkept } from './internal/infrastructure/memory/copies.ts';
import { copiesOn } from './internal/infrastructure/own/copies.ts';
import { doored } from './internal/infrastructure/own/doored.ts';
import type { Dial } from './internal/infrastructure/own/doored.ts';
import { memoryOn, processorsOn } from './internal/infrastructure/own/ground.ts';
import { claimsOf } from './internal/infrastructure/own/holder.ts';
import { Host as OwnHost } from './internal/infrastructure/own/host.ts';
import type { Root } from './internal/infrastructure/own/host.ts';
import { awake } from './internal/infrastructure/own/late.ts';
import { reachOnLoan } from './internal/infrastructure/own/lent.ts';
import { Keyed } from './internal/infrastructure/own/lockdown.ts';
import { reachingOn } from './internal/infrastructure/own/reaching.ts';
import { config as sshConfig } from './internal/infrastructure/own/ssh.ts';
import type { Home, SSH } from './internal/infrastructure/own/ssh.ts';
import { trustedOn } from './internal/infrastructure/own/trusted.ts';
import { enginesOf, upholdingOn } from './internal/infrastructure/own/upheld.ts';
import type { Reads } from './internal/infrastructure/own/upheld.ts';

export { keys } from './internal/application/defaulting.ts';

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
    door?: Parameters<typeof worded>[3],
): readonly string[] {
    const run =
        words !== undefined && words.length > 0
            ? inGuest(words, seated ? 'seated' : 'asked')
            : words;
    return worded(reached, run, seated, door);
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
export type { Answer, Caller, Inward } from './internal/application/doors.ts';
export type { SSH } from './internal/infrastructure/own/ssh.ts';

// value: This Mac beside the machines of a fleet, on a Mac: found always, run through the system's door.
export {
    foldersOf,
    inGuest,
    ownersFolders,
    beside as thisMacBeside,
} from './internal/infrastructure/here/local.ts';

export { homeOf } from './internal/infrastructure/own/homed.ts';

// value: the machines as a face lists them: This Mac first on a Mac, by its title, and found by every call that names
// one.
export { listedHere as listedFirst } from './internal/infrastructure/here/listed.ts';

// value: what a fleet of the engine's own is composed with beside its host, and the fleet as the engine holds it.
export type { Fleet } from './internal/application/fleet.ts';
export type Given = Omit<FleetPorts, 'clock' | 'marks'> &
    Partial<Pick<FleetPorts, 'clock' | 'marks'>>;

// value: the machines over a host, a start keeping the program this build ships.
export function over(host: Host, pages: readonly Page[], given: Given = {}): Fleet {
    return fleetOver(host, pages, {
        ...given,
        clock: given.clock ?? (() => new Date()),
        marks: given.marks ?? new Marks(unkept(), randomBytes),
    });
}

// value: what the machines the engine makes itself are composed with, each named as the own host names it.
export type Owned = Reads &
    Pick<FleetPorts, 'clock' | 'programs' | 'scoped' | 'started' | 'unplaced'> & {
        readonly monotonic?: () => number;
        readonly random?: Random;
        readonly pressure?: (context: Context, disk: number) => Promise<string>;
        readonly follow?: (context: Context, from: string, to: string) => Promise<void>;
        readonly forget?: (context: Context, creation: string) => Promise<void>;
        readonly home?: (context: Context) => Promise<Home>;
        readonly key?: (context: Context) => Promise<string>;
        readonly knows?: (context: Context, image: string) => Promise<boolean>;
        readonly locks?: (context: Context, image: string) => Promise<boolean>;
        // value: the reader and the follow of a Machinefile a create `--from` is an instance of.
        readonly machinefiles?: Machinefiles | undefined;
        // value: whether the memory of this computer is asked at each start, on a Mac alone.
        readonly measured?: boolean;
        readonly open: (context: Context) => Promise<Hypervisor>;
        readonly pages?: readonly Page[];
        readonly reach?: Dial;
        readonly reached?: number;
        readonly root?: Root;
        readonly shelf: Shelf;
        readonly ssh?: SSH | undefined;
        readonly thisMac?: (context: Context) => Promise<readonly [name: string, found: boolean]>;
        readonly warn?: (title: string, body: string) => void;
    };

// value: the fleet of the engine's own, and what the engine alone asks of its host: whether a host key is pinned for a
// machine of this Mac, the owner's ssh files written again, Spwn's block taken back from his ssh configuration, and a
// build guest written down as Spwn's, proved by its identity, waited for until it answers, sealed, read back, and forgotten, with
// the builds never finished.
export type OwnFleet = Fleet &
    Readonly<Pick<OwnHost, 'mark' | 'readBack' | 'seal' | 'unmark'>> &
    ReturnType<typeof claimsOf> &
    ReturnType<typeof trustedOn> & {
        // value: what the engine asks of the machines as a whole, handed on as it is.
        readonly engines: ReturnType<typeof enginesOf>;
        readonly awake: (context: Context, name: string) => Promise<void>;
        readonly benches: ReturnType<typeof cleanupOf>;
    };

// value: the machine records the engine keeps in its memory, one per machine it made, and the creation each says; and
// the copies that may have left something in one.
export { stores } from './internal/infrastructure/own/copies.ts';
export { creationOf, madeBy } from './internal/infrastructure/own/made.ts';
export { inventory, store, takenOn } from './internal/infrastructure/own/record.ts';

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
        memory: given.measured === true && given.mac ? memoryOn(given.mac) : undefined,
        processors: given.measured === true && given.mac ? processorsOn(given.mac) : undefined,
        ssh: given.ssh,
        unshared,
        ...(key !== undefined &&
            reach !== undefined && { keys: new Keyed({ own: key, reach }), reach }),
    });
}

// value: the two operations available to cleanup, bound to the benches that have been tracking guest ages.
function cleanupOf(benches: Pick<OwnHost['benches'], 'inspect' | 'remove'>) {
    return { inspect: benches.inspect.bind(benches), remove: benches.remove.bind(benches) };
}

// value: the machines the engine makes itself, each known by its record: with key and reach, this Mac's device key is
// put in for `admin` and proved under the pin, else a lockdown refuses and nothing is dialed; a start's keep waits for
// the guest's sshd within its boot, and for a machine booted onto the network, for an address of its own newer than
// the boot within `reached` milliseconds after it, 90 s when none is given; with ssh, `machines ssh` and `machines
// exec` reach a machine through Spwn's own ssh files. A rename writes the machine's new name alone, under its id.
export function own(given: Owned): OwnFleet {
    const { ssh: files } = given;
    const door = doored(given);
    const host = hosted(door.given);
    const pinned = async (context: Context, name: string): Promise<string> =>
        await host.pinned(context, name);
    const reaching: Reaching | undefined = files && reachingOn(host, sshConfig(files));
    const upholding = upholdingOn(host, {
        journal: given.journal,
        mac: given.mac,
        start: async (...asked) => await fleet.start(...asked),
        warn: given.warn,
    });
    const fleet: Fleet = commanding(host, given.pages ?? [], {
        owed: upholding.owed.bind(upholding),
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
        marks: new Marks(copiesOn(given.shelf, given.clock), given.random ?? randomBytes),
        scoped: given.scoped,
        started: door.given.started,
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
        benches: cleanupOf(host.benches),
        engines: enginesOf(host, upholding, door.stand(host, fleet.keep)),
        ...trustedOn(host),
        readBack: host.readBack,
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
