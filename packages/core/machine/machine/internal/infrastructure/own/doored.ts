import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { identityOf } from '../../../../hypervisor/contract/hypervisor.ts';
import { sameDisk } from '../../../../hypervisor/contract/same.ts';
import { notRunning, unreached } from '../../../contract/modes.ts';
import { Doors, waited } from '../../application/doors.ts';
import type { Doorway, Running } from '../../application/doors.ts';
import type { Fleet } from '../../application/fleet.ts';
import type { Shell } from '../../application/gateway/guest.ts';
import type { Program } from '../../application/program.ts';
import { ShutError } from '../../application/shut.ts';
import { allowed } from '../../domain/door.ts';
import type { Host } from './host.ts';
import { looking } from './lookup.ts';
import { over } from './mending.ts';
import { building, creationIn, systemOf, unread } from './record.ts';
import { is, withoutCancel } from './said.ts';

// value: the dial of a guest's sshd, and what only a door asks of it, which a stand-in may lack.
type Reached = Partial<Pick<Doorway, 'gone' | 'inward'>> & Shell;
export type Dial = (context: Context, address: string, fingerprint: string) => Promise<Reached>;

type Given = {
    readonly forget?: (context: Context, creation: string) => Promise<void>;
    readonly programs?: ReadonlyMap<string, Program> | undefined;
    readonly reach?: Dial | undefined;
    readonly started?: Started | undefined;
};
type Started = (context: Context, id: string) => Promise<string | undefined>;
type Keeping = Pick<Given, 'programs'> & { readonly keep: Fleet['keep'] };

// value: the machines made whole that run now, a build guest and one being changed left out.
// invariant: the hypervisor is asked what runs only when a record could have a door, so an engine that keeps no machine
// runs nothing as it opens.
async function runningOn(host: Host, context: Context): Promise<readonly Running[]> {
    const [rows] = await host.book.list(context);
    const made = rows
        .map((row) => row.document)
        .filter((one) => !building(one) && one.system !== unread)
        .filter((one) => (one.operation ?? '') === '');
    if (made.length === 0) {
        return [];
    }
    const machines = await host.machines(looking(context, false));
    const on = new Set(machines.filter((one) => one.state === 'running').map((one) => one.id));
    return made
        .filter((one) => on.has(one.id))
        .map((one) => ({
            creation: creationIn(one),
            disk: one.guest ?? '',
            id: one.id,
            system: systemOf(one),
        }));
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

// invariant: a door is dialed over a connection of its own, at the address the hypervisor says and under the pinned
// key alone; a machine with no pin has none.
async function dialed(
    host: Host,
    reach: Dial | undefined,
    context: Context,
    id: string,
): Promise<Doorway> {
    const print = await host.pinned(context, id);
    if (print === '' || reach === undefined) {
        throw new ShutError('no key of its SSH server is pinned');
    }
    const { gone, inward, ...shell } = await reach(context, await host.address(context, id), print);
    if (gone === undefined || inward === undefined) {
        await shell.close();
        throw new ShutError('this engine opens no door');
    }
    const allows = async (asked: Context) => await allowedBy(host, asked, id, shell);
    return { ...shell, allows, gone, inward };
}

// invariant: a door needs the very program of this build in the guest, so a build that ships none opens none, and a
// disk too full for it keeps its door shut. What a later try may change is thrown as it is.
async function kept(
    host: Host,
    { keep, programs }: Keeping,
    context: Context,
    { id, system }: Running,
): Promise<string | undefined> {
    const program = programs?.get(system);
    if (program === undefined) {
        return 'this build of Spwn has no program for it';
    }
    const guests = {
        dial: host.dial.bind(host),
        pinned: host.pinned.bind(host),
    };
    try {
        const { full } = await keep(context, id, guests, program);
        return full === undefined
            ? undefined
            : 'its disk is full, so it has not got the program of this Spwn: free some room, then restart it';
    } catch (error) {
        if (is(error, unreached) || is(error, notRunning)) {
            throw error;
        }
        throw new ShutError(error instanceof Error ? error.message : String(error), {
            cause: error,
        });
    }
}

// value: the doors of the machines of this host, each opened by `dialed` and `kept`.
function doorsOn(host: Host, keep: Fleet['keep'], { programs, reach }: Given): Doors {
    return new Doors({
        dial: async (context, id) => await dialed(host, reach, context, id),
        keep: async (context, one) => await kept(host, { keep, programs }, context, one),
        now: () => performance.now(),
        proved: async (context, one) => {
            const live = await identityOf(await host.open(context), context, one.id);
            return live === '' ? undefined : sameDisk(one.disk, live);
        },
        running: async (context) => await runningOn(host, context),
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
            host.shut = held.doors.why;
            return held.doors;
        },
    };
}
