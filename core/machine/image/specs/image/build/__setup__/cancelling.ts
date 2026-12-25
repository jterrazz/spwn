import { background, withCancel, withStop } from '../../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import type { Technology } from '../../../../../hypervisor/specs/__setup__/technology.adapter.ts';

const context = background();

// value: a call as an engine runs it, and the cancel a person asks of it: their stop first, then the end of the call.
export function cancellable(): readonly [Context, () => void] {
    const [stoppable, stop] = withStop(context);
    const [asked, end] = withCancel(stoppable);
    return [
        asked,
        () => {
            stop();
            end();
        },
    ];
}

// value: that act of the technology, before which a person cancels; `broken` for one the cancel cuts.
export function before(
    technology: Technology,
    act: 'delete' | 'fetch' | 'rename',
    cancel: () => void,
    broken = false,
): void {
    const real: unknown = technology[act].bind(technology);
    Object.assign(technology, {
        [act]: async (...args: unknown[]): Promise<unknown> => {
            cancel();
            if (broken || typeof real !== 'function') {
                throw new Error(`the ${act} was cut`);
            }
            const done: unknown = await Reflect.apply(real, technology, args);
            return done;
        },
    });
}

export async function said(done: Promise<unknown>): Promise<readonly [string, string]> {
    try {
        await done;
    } catch (error) {
        return [failure(error)?.mode.code ?? '', String(error)];
    }
    return ['', ''];
}
