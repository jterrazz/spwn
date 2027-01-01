import type { GuestRun, RootPort } from '../../../../../engine/system/contract/root.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { paused } from '../../../../../kernel/confirmation/paused.ts';
import { ends, find, goingDown, macOS, ownShutdown, powerOff } from '../../domain/machine.ts';
import type { Answer, Machine } from '../../domain/machine.ts';
import { channel, withoutCancel } from './said.ts';
import type { At } from './said.ts';

// value: how long a guest is given to end its own run when it is stopped, and how often it is looked at meanwhile, in
// milliseconds.
const grace = 120_000;
const look = 1000;

// value: what a stop reads of the host whose machine it stops: the time a guest is given and how often it is looked
// at, the port of root, whether Spwn made a guest, and the fleet.
export type Stopping = {
    readonly grace: number;
    readonly look: number;
    readonly machines: (context: Context) => Promise<readonly Machine[]>;
    readonly made: (context: Context, name: string) => Promise<boolean>;
    readonly root: ((name: string, made: boolean, run: GuestRun) => RootPort) | undefined;
};

const dropped: Answer = { dropped: true, exit: 0 };

// invariant: the poweroff runs as root through the one port of root, handed whether this host holds the record that
// Spwn made the guest, never a constant; a port that refuses it, or a record that cannot be read, is a poweroff that
// never answered.
async function poweredOff(
    context: Context,
    host: Stopping,
    at: At,
    system: string,
): Promise<Answer> {
    const [program, args] = powerOff(system);
    const command = { args, program };
    const { root } = host;
    if (root === undefined) {
        return dropped;
    }
    try {
        const made = await host.made(context, at.name);
        const authorized = await root(at.name, made, channel(at)).authorize(context, [
            { command, does: `power the machine ${at.name} off` },
        ]);
        try {
            const ran = await authorized.run(context, command);
            return { dropped: false, exit: ran.exit };
        } finally {
            await authorized.end(withoutCancel(context)).catch(() => undefined);
        }
    } catch {
        return dropped;
    }
}

// value: whether the guest ended its run within its grace.
async function ended(context: Context, host: Stopping, at: At): Promise<boolean> {
    const deadline = Date.now() + (host.grace === 0 ? grace : host.grace);
    const every = host.look === 0 ? look : host.look;
    for (;;) {
        const guests = await at.opened.guests(context).catch(() => undefined);
        if (guests === undefined) {
            return false;
        }
        if (!guests.some((guest) => guest.name === at.name && guest.running)) {
            return true;
        }
        if (Date.now() > deadline || !(await paused(context, every))) {
            return false;
        }
    }
}

async function systemOf(context: Context, host: Stopping, name: string): Promise<string> {
    try {
        return find(await host.machines(context), name).system ?? macOS;
    } catch {
        return macOS;
    }
}

// invariant: a machine is stopped by its own shutdown first: its poweroff line is sent through its dial, and a guest
// that took it, or is already going down, is given its grace to end its run; one that never answered, refused while
// not going down, or outlived its grace is stopped hard by the hypervisor.
export async function stopped(context: Context, host: Stopping, at: At): Promise<void> {
    const system = await systemOf(context, host, at.name);
    const progress = progressOf(context);
    context.signal.throwIfAborted();
    progress.step(`request shutdown ${at.name}`);
    const poweroff = await poweredOff(context, host, at, system);
    context.signal.throwIfAborted();
    const line = goingDown(system);
    let down: Answer | undefined;
    if (line !== undefined && !poweroff.dropped && poweroff.exit !== 0) {
        down = await channel(at)(context, line)
            .then((ran): Answer => ({ dropped: false, exit: ran.exit }))
            .catch((): Answer => dropped);
    }
    if (ends(poweroff, down) === ownShutdown) {
        progress.step(`wait for shutdown ${at.name}`);
        if (await ended(context, host, at)) {
            return;
        }
    }
    context.signal.throwIfAborted();
    progress.step(`force stop ${at.name}`);
    context.signal.throwIfAborted();
    await at.opened.stop(context, at.name);
}
