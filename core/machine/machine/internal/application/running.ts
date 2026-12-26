import { steppingOf } from '../../../../kernel/call/stepping.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Machine } from '../domain/machine.ts';
import type { Word } from '../domain/upheld.ts';
import type { Host } from './gateway/host.ts';
import { hosting } from './shown.ts';
import { unkept } from './unkept.ts';
import type { Keep } from './unkept.ts';

// value: what keeps the last word a machine's owner said of it; none is kept where nothing keeps one.
export type Said = (context: Context, id: string, word: Word) => Promise<void>;

export const unsaid: Said = async () => {
    await Promise.resolve();
};

// invariant: every start of a machine, its owner's and the engine's own, is this one: started, brought to the program this
// build ships and handed the secrets approved for it, or stopped again when it cannot be kept. It answers what whoever
// asked the start should know. The whole of it is one step of its machine, so no act on another one waits for it.
export async function booted(
    context: Context,
    host: Host,
    started: Machine,
    keep: Keep | undefined,
): Promise<string | undefined> {
    // invariant: a machine still starts while its guest is brought to this build, so nothing it needs is judged before.
    const up = host.moves?.begin(started.id);
    try {
        return await steppingOf(context)(async (inside) => {
            await hosting(started.name, host.start(inside, started.id));
            try {
                return await keep?.(inside, started.id, started.system ?? '');
            } catch (error) {
                throw await unkept(inside, host, started, error);
            }
        });
    } finally {
        up?.();
    }
}

// invariant: a machine restarted counts among those that run from its stop to the end of its start, so none started
// meanwhile takes its place and leaves it off.
export async function restarted<Answer>(
    context: Context,
    host: Host,
    machine: Machine,
    start: () => Promise<Answer>,
): Promise<Answer> {
    const up = host.moves?.begin(machine.id);
    try {
        await ended(context, host, machine);
        return await start();
    } finally {
        up?.();
    }
}

// invariant: a machine that runs is stopped, its disk kept; one that does not run is left as it is, and says so,
// what an interrupted start left on it settled. Its stop is a step of its machine, as its start is.
export async function ended(context: Context, host: Host, machine: Machine): Promise<boolean> {
    return await steppingOf(context)(async (inside) => {
        if (machine.state !== 'running') {
            if (host.settle) {
                await hosting(machine.name, host.settle(inside, machine.id));
            }
            return false;
        }
        await hosting(machine.name, host.stop(inside, machine.id));
        return true;
    });
}
