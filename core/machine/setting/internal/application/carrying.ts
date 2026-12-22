import type { AsRoot, Carried } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Alone } from './alone.ts';
import type { Reviewed } from './blocks.ts';
import type { Settings } from './settings.ts';

// value: one setting a plan of the key changes: the value it is set to, or none when it is taken back.
export type Pending = {
    readonly admin: readonly Step[];
    readonly does: string;
    readonly restarts: readonly Step[];
    readonly reviewed: Reviewed;
    readonly name: string;
    readonly set: boolean;
    readonly value: string;
};

function failure(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error));
}

// value: where the key carries its plan out: the context of the act, the machine it acts on, and the rights of the
// plan an admin step runs through.
type On = { readonly context: Context; readonly machine: Machine; readonly root: AsRoot };

async function carriedOne(
    settings: Settings,
    { context, machine, root }: On,
    change: Pending,
): Promise<string> {
    const under = { reviewed: change.reviewed, root };
    if (change.set) {
        const applied = await settings.set(
            context,
            machine,
            { name: change.name, value: change.value },
            under,
        );
        return applied.effect;
    }
    const cleared = await settings.unset(context, machine, { name: change.name }, under);
    return cleared.effect;
}

export async function carried(
    settings: Settings,
    on: On,
    changes: readonly Pending[],
    alone: Alone,
): Promise<readonly [readonly Carried[], Error | undefined]> {
    const done: Carried[] = [];
    for (const change of changes) {
        try {
            done.push(
                { does: change.does, output: await carriedOne(settings, on, change) },
                ...[...change.admin, ...change.restarts].map((step) => ({
                    does: step.does(),
                    output: '',
                })),
            );
        } catch (error) {
            if (!alone.failed(change.name, error)) {
                return [done, failure(error)];
            }
        }
    }
    return [done, undefined];
}
