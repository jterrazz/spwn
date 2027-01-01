import { steppingOf } from '../../../../kernel/call/stepping.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Machine as Shown } from '../../contract/documents.ts';
import { noMemory, twoMacs } from '../../contract/modes.ts';
import type { Machine } from '../domain/machine.ts';
import type { Word } from '../domain/upheld.ts';
import type { Host } from './gateway/host.ts';
import { hosting, shown } from './shown.ts';
import { entered, placeOf } from './starting.ts';
import { unkept } from './unkept.ts';
import type { Keep } from './unkept.ts';

// value: what keeps the last word a machine's owner said of it; none is kept where nothing keeps one.
export type Said = (context: Context, id: string, word: Word) => Promise<void>;

export const unsaid: Said = async () => {
    await Promise.resolve();
};

// invariant: whoever asks a machine to run may have it started before that word is written and before it is stopped.
export async function running(context: Context, host: Host, said: Said, id: string): Promise<void> {
    await host.allowed?.(context, id);
    await said(context, id, 'running');
}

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

// value: a machine booted as its owner asked, shown with what its start has to tell him.
export async function shownUp(
    context: Context,
    { host, keep }: { readonly host: Host; readonly keep: Keep | undefined },
    started: Machine,
): Promise<Shown> {
    const note = await booted(context, host, started, keep);
    const answer = shown({ id: started.id, name: started.name, state: started.state });
    const notes = [host.told?.(started.id), note].filter((one) => one !== undefined);
    return notes.length === 0 ? answer : { ...answer, note: notes.join(' ') };
}

// invariant: a machine restarted holds its room and counts among those that run from its stop to the end of its start,
// so none started meanwhile takes its place and leaves it off.
export async function restarted<Answer>(
    context: Context,
    host: Host,
    machine: Machine,
    start: () => Promise<Answer>,
): Promise<Answer> {
    const up = host.moves?.hold(await placeOf(context, host, machine));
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

// invariant: a machine the engine starts by itself holds its room as any other does, and without room is not started and
// says why, which is no failed start. What its boot has to tell its owner is heard before what is told of its program.
export async function upkept(
    { host, keep }: { readonly host: Host; readonly keep: Keep | undefined },
    context: Context,
    id: string,
    heard: (note: string) => void,
): Promise<FailureError | undefined> {
    const found = await entered(context, { host }, { name: id, unwatched: true }).catch(
        (error: unknown) => {
            const refusal = held(error);
            if (refusal?.mode === noMemory || refusal?.mode === twoMacs) {
                return refusal;
            }
            throw error;
        },
    );
    if (found instanceof Error) {
        return found;
    }
    try {
        await booted(context, host, found.started, async (...given) => {
            const note = host.told?.(id);
            if (note !== undefined) {
                heard(note);
            }
            return await keep?.(...given);
        });
        return undefined;
    } finally {
        found.over();
    }
}
