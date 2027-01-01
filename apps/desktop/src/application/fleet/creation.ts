import type { Fleet, Job } from './gateway.ts';
import type { Call } from './model.ts';
import { covers, imaged } from './setup.ts';

export type Pressed = {
    readonly call: Call;
    readonly job: Job | undefined;
    readonly presses: readonly string[];
};

type Preparation =
    | { readonly kind: 'ready'; readonly creation: Pressed }
    | { readonly kind: 'review'; readonly job: Job | undefined };

export async function readJob(read: Fleet['job'], file: string): Promise<Job | undefined> {
    try {
        const job = await read?.(file);
        return job?.file === file ? job : undefined;
    } catch {
        return undefined;
    }
}

// invariant: the owner pressed the steps in this file, under the terms the engine showed at that time.
function unchanged(shown: Job, current: Job | undefined): boolean {
    return (
        current !== undefined &&
        current.file === shown.file &&
        current.snapshot === shown.snapshot &&
        current.foreseen?.digest === shown.foreseen?.digest &&
        current.foreseen?.coverable === shown.foreseen?.coverable
    );
}

export async function prepareCreation(
    sources: { readonly read: Fleet['job']; readonly press: () => string },
    request: {
        readonly call: Call;
        readonly count: number;
        readonly file: string;
        readonly shown: Job | undefined;
    },
): Promise<Preparation> {
    const { call, count, file, shown } = request;
    if (shown) {
        const current = await readJob(sources.read, file);
        if (!unchanged(shown, current)) {
            return { kind: 'review', job: current };
        }
    }

    const job = shown && imaged(shown, call.inputs.image);
    const seen = job?.foreseen;
    if (seen === undefined || !covers(job)) {
        return { kind: 'ready', creation: { call, job, presses: [] } };
    }
    const presses = Array.from({ length: count }, sources.press);
    return {
        kind: 'ready',
        creation: {
            call: { ...call, inputs: { ...call.inputs, presses, preview: seen.digest } },
            job,
            presses,
        },
    };
}
