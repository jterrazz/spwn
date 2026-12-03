import { bind, bindWatch } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { leaf } from '../../kernel/configuration/place.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import type { Hypervisor } from '../hypervisor/contract/hypervisor.ts';
import type { Program as Kept, Page, Ran } from './contract/documents.ts';
import {
    cleanup,
    copy,
    create,
    edit,
    exec as executing,
    list,
    logs,
    read,
    remove,
    restart,
    ssh as session,
    start,
    stop,
    watch,
} from './contract/machines.ts';
import { unlock as unlocking, wake as waking } from './contract/macs.ts';
import { unmarked } from './contract/modes.ts';
import { Copier } from './internal/application/copy.ts';
import type { Guests } from './internal/application/gateway/guest.ts';
import type { Host } from './internal/application/gateway/host.ts';
import { Machines } from './internal/application/machines.ts';
import { unlock, wake } from './internal/application/macs.ts';
import type { Macs } from './internal/application/macs.ts';
import { Keeper } from './internal/application/program.ts';
import type { Program } from './internal/application/program.ts';
import { exec, ssh } from './internal/application/reach.ts';
import type { Reaching } from './internal/application/reaching.ts';
import { unshared as kept } from './internal/domain/machine.ts';
import { Host as OwnHost } from './internal/infrastructure/own/host.ts';
import type { Home, Root, SSH } from './internal/infrastructure/own/host.ts';
import { Keyed } from './internal/infrastructure/own/lockdown.ts';
import type { Shell } from './internal/infrastructure/own/lockdown.ts';
import { config as sshConfig } from './internal/infrastructure/own/ssh.ts';

// value: the paired Macs as the link reaches them, and a paired Mac as it knows it, which `machines unlock` and
// `machines wake` reach: a Mac, not a guest of this one.
export type { Macs } from './internal/application/macs.ts';
export type { Paired } from './internal/domain/mac.ts';

// value: what runs the machines of a host, which whoever composes the fleet hands in.
export type { Host } from './internal/application/gateway/host.ts';

// value: the way into the machines of this Mac, each under the host key pinned for it; the guest's own program of
// this build; how the owner's ssh reaches a machine.
export type { Guests } from './internal/application/gateway/guest.ts';
export type { Program } from './internal/application/program.ts';
export type { Reaching } from './internal/application/reaching.ts';

// value: the page of a machine's place, folded from what `machines.show` answered.
export { place } from './internal/application/place.ts';

// value: the words the command line runs a login to a machine reached by, the system's own ssh first.
export { login } from './internal/domain/login.ts';

// value: the folders of the owner's home no machine shares, nor one above them: keys, the Mac's own data, and the
// roots that hold this program's tree.
export const unshared: readonly string[] = [...kept];

// value: the owner's home as a machine shares a folder of it and a copy reaches it: its absolute path, the door of
// its files, and the account's own home as the system's list of users names it.
export type { Home } from './internal/infrastructure/own/host.ts';

// value: a machine's sshd as it is dialed, and the files Spwn keeps for the owner's own ssh.
export type { Shell } from './internal/application/gateway/guest.ts';
export type { SSH } from './internal/infrastructure/own/host.ts';

// value: the file the owner makes, in the folder of the program's settings in his home, in the one account whose
// engine may run machines of its own; nothing in the program ever writes it.
export const marker = `.config/${leaf}/own-machines`;

// value: the marker as a refusal names it, from the home.
export const markerSaid = `~/${marker}`;

// value: the most the marker may hold; what it holds is never read.
const markerMost = 1024;

// invariant: the machines of the engine's own are composed only in a home that holds the marker, a plain file read
// through the door of the home with no link followed: a home that cannot be opened and a marker not there or not read
// each refuse, in a sentence that names what to do, before anything of the hypervisor is composed.
export async function allowed(
    context: Context,
    home: ((context: Context) => Promise<Home>) | undefined,
): Promise<void> {
    if (home === undefined) {
        throw unmarked.of(markerSaid);
    }
    try {
        const opened = await home(context);
        await opened.files.read(context, marker, markerMost);
    } catch (error) {
        throw unmarked.because(markerSaid, error);
    }
}

// value: what a fleet of the engine's own is composed with beside its host: the way into its machines and whether Spwn
// made each, the owner's home a copy reaches, the folder a path of this Mac that is not absolute is read from, how the
// owner's ssh reaches a machine, and the guest's own program this build ships for each system a machine runs, or a
// keep of the proofs' own. A fleet given none of them pins, dials, reaches and keeps nothing.
export type Given = {
    readonly guests?: Guests;
    readonly home?: (context: Context) => Promise<Home>;
    readonly keep?: (context: Context, name: string, system: string) => Promise<void>;
    readonly made?: (context: Context, name: string) => Promise<boolean>;
    readonly programs?: ReadonlyMap<string, Program>;
    readonly project?: string;
    readonly reaching?: Reaching;
};

// value: the fleet as the engine holds it: the calls anyone asks, and what only the engine does for the parts it hosts
// and itself: finding a machine, naming the machines that are there, running a command on one and stopping it; the
// way into its machines, whether Spwn made one, the guest's own program kept in one, and the same fleet whose copies
// read a path of this Mac that is not absolute from the folder of a project.
export type Fleet = {
    readonly calls: readonly Handler[];
    readonly find: (context: Context, name: string) => Promise<void>;
    readonly guests: Guests;
    readonly keep: (
        context: Context,
        name: string,
        guests: Guests,
        program: Program,
    ) => Promise<Kept>;
    readonly made: (context: Context, name: string) => Promise<boolean>;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly reaching: (project: string) => Fleet;
    readonly run: (context: Context, name: string, command: readonly string[]) => Promise<Ran>;
    // value: whether the machine ran and is stopped now, its disk kept; one that does not run is left as it is.
    readonly stop: (context: Context, name: string) => Promise<boolean>;
};

// value: the way in of a fleet whose machines the engine did not make: none is pinned, and a dial is refused.
const undialed: Guests = {
    dial: async () =>
        await Promise.reject(new Error('this engine dials no machine it did not make')),
    pinned: async () => await Promise.resolve(''),
};

async function unmade(): Promise<boolean> {
    return await Promise.resolve(false);
}

// invariant: a machine that just started is brought to the program this build ships for its system, through the pin
// its record holds, so a start answers only once the guest runs this build's program; a system this build ships no
// program for is left as it is.
function keeping(
    given: Given,
    machines: () => Machines,
): ((context: Context, name: string, system: string) => Promise<void>) | undefined {
    const { programs } = given;
    if (given.keep !== undefined || programs === undefined) {
        return given.keep;
    }
    return async (context, name, system) => {
        const program = programs.get(system);
        if (program !== undefined) {
            const keeper = new Keeper({
                guests: given.guests ?? undialed,
                machines: machines(),
                made: given.made ?? unmade,
                program,
            });
            await keeper.keep(context, name);
        }
    };
}

// value: the calls of the machines over a host, each page every part of the program shows on a machine answered with
// a machine's detail.
export function over(host: Host, pages: readonly Page[], given: Given = {}): Fleet {
    const guests = given.guests ?? undialed;
    const made = given.made ?? unmade;
    const machines: Machines = new Machines({
        host,
        pages,
        unshared,
        ...(given.reaching === undefined ? {} : { reaching: given.reaching }),
        ...withKeep(keeping(given, () => machines)),
    });
    const copier = new Copier({ guests, home: given.home, machines, project: given.project ?? '' });
    return {
        calls: [
            bind(list, async (context, input) => await machines.list(context, input)),
            bind(read, async (context, input) => await machines.read(context, input)),
            bind(create, async (context, input) => await machines.create(context, input)),
            bind(start, async (context, input) => await machines.start(context, input)),
            bind(stop, async (context, input) => await machines.halt(context, input)),
            bind(remove, async (context, input) => await machines.delete(context, input)),
            bind(edit, async (context, input) => await machines.edit(context, input)),
            bind(restart, async (context, input) => await machines.restart(context, input)),
            bind(cleanup, async (context, input) => await machines.cleanup(context, input)),
            bindWatch(watch, async (context, input, each) => {
                await machines.watch(context, input, each);
            }),
            bind(logs, async (context, input) => await machines.logs(context, input)),
            bind(session, async (context, input) => await ssh(machines, context, input)),
            bind(executing, async (context, input) => await exec(machines, context, input)),
            bind(copy, async (context, input) => await copier.copy(context, input)),
        ],
        find: async (context, name) => {
            await machines.machine(context, name);
        },
        guests,
        keep: async (context, name, through, program) =>
            await new Keeper({ guests: through, machines, made, program }).keep(context, name),
        made,
        names: async (context) => {
            const fleet = await machines.list(context, {});
            return fleet.machines.map((one) => one.name);
        },
        reaching: (project) => over(host, pages, { ...given, project }),
        run: async (context, name, command) => await machines.run(context, name, command),
        stop: async (context, name) => await machines.stop(context, name),
    };
}

function withKeep(
    keep: ((context: Context, name: string, system: string) => Promise<void>) | undefined,
): { readonly keep?: (context: Context, name: string, system: string) => Promise<void> } {
    return keep === undefined ? {} : { keep };
}

// invariant: the engine's own hypervisor, as whoever composes the fleet opens it, is opened only once the home was read
// holding the marker; without it the opening is never asked, so nothing of the hypervisor is composed or placed.
export function behindTheMarker<Opened>(
    home: ((context: Context) => Promise<Home>) | undefined,
    open: (context: Context) => Promise<Opened>,
): (context: Context) => Promise<Opened> {
    return async (context) => {
        await allowed(context, home);
        return await open(context);
    };
}

// value: what the machines the engine makes itself are composed with, each named as the own host names it.
export type Owned = {
    readonly clock: () => Date;
    readonly home?: (context: Context) => Promise<Home>;
    readonly key?: (context: Context) => Promise<string>;
    readonly locks?: (context: Context, image: string) => Promise<boolean>;
    readonly open: (context: Context) => Promise<Hypervisor>;
    readonly pages?: readonly Page[];
    readonly programs?: ReadonlyMap<string, Program>;
    readonly reach?: (context: Context, address: string, fingerprint: string) => Promise<Shell>;
    readonly root?: Root;
    readonly shelf: Shelf;
    readonly ssh?: SSH;
};

// value: the machines the engine makes itself, each known by its record: with key and reach, this Mac's device key is
// put in for `admin` and proved under the pin, else a lockdown refuses and nothing is dialed; with ssh, `machines ssh`
// and `machines exec` reach a machine through Spwn's own ssh files.
export function own(given: Owned): Fleet {
    const { key, reach, ssh: files } = given;
    const host = new OwnHost(given);
    Object.assign(host, { home: given.home, locks: given.locks, ssh: files, unshared });
    if (key !== undefined && reach !== undefined) {
        Object.assign(host, { keys: new Keyed({ own: key, reach }), reach });
    }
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
    return over(host, given.pages ?? [], {
        guests: {
            dial: async (context, name, print) => await host.dial(context, name, print),
            pinned,
        },
        made: async (context, name) => await host.made(context, name),
        ...(given.home && { home: given.home }),
        ...(given.programs && { programs: given.programs }),
        ...(reaching && { reaching }),
    });
}

// value: the calls that reach a paired Mac, on any fleet: a Mac is the link's, whatever runs the machines.
export function macCalls(macs: Macs): readonly Handler[] {
    return [
        bind(unlocking, async (context, input) => await unlock(macs, context, input)),
        bind(waking, async (context, input) => await wake(macs, context, input)),
    ];
}
