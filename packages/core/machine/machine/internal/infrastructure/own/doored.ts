import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { identityOf } from '../../../../hypervisor/contract/hypervisor.ts';
import { sameDisk } from '../../../../hypervisor/contract/same.ts';
import { Doors } from '../../application/doors.ts';
import type { Doorway, Running } from '../../application/doors.ts';
import type { Fleet } from '../../application/fleet.ts';
import type { Reach, Shell } from '../../application/gateway/guest.ts';
import type { Program } from '../../application/program.ts';
import { ShutError } from '../../application/shut.ts';
import { waited } from '../../application/timed.ts';
import { allowed } from '../../domain/door.ts';
import type { Host } from './host.ts';
import { looking } from './lookup.ts';
import { over } from './mending.ts';
import { building, creationIn, systemOf, unread } from './record.ts';
import type { Record } from './record.ts';
import { withoutCancel } from './said.ts';

// value: the dial of a guest's sshd, and what only a door asks of it, which a stand-in may lack.
type Reached = Partial<Pick<Doorway, 'gone' | 'inward'>> & Shell;
export type Dial = (...asked: Parameters<Reach>) => Promise<Reached>;

type Given = {
    readonly forget?: (context: Context, creation: string) => Promise<void>;
    readonly programs?: ReadonlyMap<string, Program> | undefined;
    readonly reach?: Dial | undefined;
    readonly started?: Started | undefined;
};
type Started = (context: Context, id: string) => Promise<string | undefined>;
type Ways = Pick<Given, 'programs' | 'reach'>;
type Keeping = Pick<Given, 'programs'> & { readonly keep: Fleet['keep'] };

const unshipped = 'this build of Spwn has no program for it';
const unpinned = 'no key of its SSH server is pinned';
const doorless = 'this engine opens no door';

// value: why no door ever opens in the machine of a record, none when one may.
function barred(one: Record, { programs, reach }: Ways): string | undefined {
    if ((one.guest ?? '') === '') {
        return 'Spwn cannot prove it made it';
    }
    if (programs?.has(systemOf(one)) !== true) {
        return unshipped;
    }
    if (reach === undefined) {
        return doorless;
    }
    return (one.host_key ?? '') === '' ? unpinned : undefined;
}

// value: the machines of these records a door may open in once they run: each made whole, by its creation, its disk, its
// system and what bars its door for good; a build guest, one whose system is not read yet and one still being made left out.
export function doorable(records: readonly Record[], ways: Ways): readonly Running[] {
    return records
        .filter((one) => !building(one) && one.system !== unread)
        .filter((one) => (one.operation ?? '') === '')
        .map((one) => ({
            barred: barred(one, ways),
            creation: creationIn(one),
            disk: one.guest ?? '',
            id: one.id,
            system: systemOf(one),
        }));
}

async function keptOn(host: Host, ways: Ways, context: Context): Promise<readonly Running[]> {
    const [rows] = await host.book.list(context);
    return doorable(
        rows.map((row) => row.document),
        ways,
    );
}

// value: the machines made whole that run now.
// invariant: the hypervisor is asked what runs only when a record could have a door, so an engine that keeps no machine
// runs nothing as it opens.
async function runningOn(host: Host, ways: Ways, context: Context): Promise<readonly Running[]> {
    const made = await keptOn(host, ways, context);
    if (made.length === 0) {
        return [];
    }
    const machines = await host.machines(looking(context, false));
    const on = new Set(machines.filter((one) => one.state === 'running').map((one) => one.id));
    return made.filter((one) => on.has(one.id));
}

// value: what the sshd of a guest says it allows, read as root there; nothing when Spwn has no root in it.
async function allowedBy(host: Host, context: Context, id: string, shell: Shell): Promise<string> {
    if (host.root === undefined) {
        return '';
    }
    const made = await host.made(context, id);
    const authorized = await host.root(id, made, over(shell)).authorize(context, [allowed]);
    try {
        const { output } = await authorized.run(context, allowed.command);
        return output;
    } finally {
        await authorized.end(withoutCancel(context)).catch(() => undefined);
    }
}

// invariant: a machine whose record pins no key of its sshd is never dialed for its door.
async function pinOf(host: Host, context: Context, id: string): Promise<string> {
    const print = await host.pinned(context, id);
    if (print === '') {
        throw new ShutError(unpinned);
    }
    return print;
}

// invariant: a door is dialed over a connection of its own, at the address the hypervisor says and under the pinned
// key alone, known as a door's before its first byte, as is the one its program is kept over: until a door stands a
// guest is owed no more of this engine than after. Another key that answers is tried again, since an address just leased may still be another guest's.
async function dialed(
    host: Host,
    reach: Dial | undefined,
    context: Context,
    id: string,
): Promise<Doorway> {
    const print = await pinOf(host, context, id);
    if (reach === undefined) {
        throw new ShutError(doorless);
    }
    const { gone, inward, ...shell } = await reach(
        context,
        await host.address(context, id),
        print,
        { brings: 'door', machine: id },
    );
    if (gone === undefined || inward === undefined) {
        await shell.close();
        throw new ShutError(doorless);
    }
    const allows = async (asked: Context) => await allowedBy(host, asked, id, shell);
    return { ...shell, allows, gone, inward };
}

// invariant: a door needs the very program of this build in the guest, so a build that ships none opens none, and a
// disk too full for it keeps its door shut. Anything else that stops it, as a connection cut while it is read or laid, is
// thrown as it is, so the door is tried again.
async function kept(
    host: Host,
    { keep, programs }: Keeping,
    context: Context,
    { id, system }: Running,
): Promise<string | undefined> {
    const program = programs?.get(system);
    if (program === undefined) {
        return unshipped;
    }
    await pinOf(host, context, id);
    const guests = {
        dial: async (asked: Context, name: string, print: string) =>
            await host.dial(asked, name, print, 'door'),
        pinned: host.pinned.bind(host),
    };
    const { full } = await keep(context, id, guests, program);
    return full === undefined
        ? undefined
        : 'its disk is full, so it has not got the program of this Spwn: free some room, then restart it';
}

// value: the doors of the machines of this host, each opened by `dialed` and `kept`.
function doorsOn(host: Host, keep: Fleet['keep'], { programs, reach }: Given): Doors {
    return new Doors({
        dial: async (context, id) => await dialed(host, reach, context, id),
        keep: async (context, one) => await kept(host, { keep, programs }, context, one),
        kept: async (context) => await keptOn(host, { programs, reach }, context),
        now: () => performance.now(),
        proved: async (context, one) => {
            const live = await identityOf(await host.open(context), context, one.id);
            return live === '' ? undefined : sameDisk(one.disk, live);
        },
        running: async (context) => await runningOn(host, { programs, reach }, context),
        wait: waited,
    });
}

// value: what the machines are composed with, their doors told of each start and of each creation forgotten, before
// anything else forgets it; and what opens those doors once there is a fleet to open them with.
export function doored<T extends Given>(
    given: T,
): {
    readonly given: Required<Pick<Given, 'forget'>> & T & { readonly started: Started };
    readonly stand: (host: Host, keep: Fleet['keep']) => Doors;
} {
    const held: { doors?: Doors } = {};
    return {
        given: {
            ...given,
            forget: async (context, creation) => {
                held.doors?.forget(creation);
                await given.forget?.(context, creation);
            },
            started: async (context, id) => {
                const said = await given.started?.(context, id);
                held.doors?.started(id);
                return said;
            },
        },
        stand: (host, keep) => {
            held.doors = doorsOn(host, keep, given);
            host.shut = held.doors.told;
            return held.doors;
        },
    };
}
