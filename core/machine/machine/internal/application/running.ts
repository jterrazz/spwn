import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Machine } from '../domain/machine.ts';
import type { Word } from '../domain/upheld.ts';
import type { Host } from './gateway/host.ts';
import { hosting } from './shown.ts';
import { unkept } from './unkept.ts';

// value: what keeps the last word a machine's owner said of it; none is kept where nothing keeps one.
export type Said = (context: Context, id: string, word: Word) => Promise<void>;

export const unsaid: Said = async () => {
    await Promise.resolve();
};

// value: a stopped machine started, then brought to the program this build ships, or stopped again when it cannot be.
export async function booted(
    context: Context,
    host: Host,
    started: Machine,
    keep: ((context: Context, name: string, system: string) => Promise<void>) | undefined,
): Promise<void> {
    await hosting(started.name, host.start(context, started.id));
    if (keep !== undefined) {
        try {
            await keep(context, started.id, started.system ?? '');
        } catch (error) {
            throw await unkept(context, host, started, error);
        }
    }
}

// invariant: a machine that runs is stopped, its disk kept; one that does not run is left as it is, and says so,
// what an interrupted start left on it settled.
export async function ended(context: Context, host: Host, machine: Machine): Promise<boolean> {
    if (machine.state !== 'running') {
        if (host.settle) {
            await hosting(machine.name, host.settle(context, machine.id));
        }
        return false;
    }
    await hosting(machine.name, host.stop(context, machine.id));
    return true;
}
