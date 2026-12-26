import { asksFor, isPlanning } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Meta } from '../../../../kernel/call/meta.ts';
import { withBegins } from '../../../../kernel/confirmation/doing.ts';
import type { Begins } from '../../../../kernel/confirmation/doing.ts';

// value: whether the process that serves this call tells its end itself, as it does for an act that asks the yes.
function endTold(meta: Meta, raw: string): boolean {
    try {
        return meta.confirms && asksFor(meta, raw);
    } catch {
        return false;
    }
}

// value: says that an act begins, and answers what says that it ended, `settled` when what it settled is read again.
export type Acting = (act: string) => (settled?: boolean) => void;

// value: what every act tells: that it begins, that it ended; then that the needs are to be
// read again, whether or not the process tells its end itself. `seen` ends once whoever looks was handed what it did, and
// `settle` once the checks it settled on its machine were read again.
export type Told = {
    readonly acting: Acting;
    readonly seen?: (act: string) => Promise<void>;
    readonly settle?: (act: Meta, raw: string) => Promise<void>;
    readonly wake: (told: boolean) => void;
};

// invariant: an act the engine does by itself, in a beat, tells what an act somebody called does.
export function begun({ acting, wake }: Pick<Told, 'acting' | 'wake'>): Begins {
    return (acts) => {
        const ends = acts.map((act) => acting(act));
        return () => {
            for (const ended of ends) {
                ended();
            }
            wake(false);
        };
    };
}

// invariant: every act tells that it begins and that it ended; a read or a plan tells nothing, so no page a window
// reads makes the engine beat sooner. An act answers once who looks at the machines was handed what it did to them, so
// no page says that an act ended beside a list that does not know it. One that did what it was asked answers once the
// checks it settles say so too; what one that failed may have changed is read behind it.
export function watching(program: readonly Handler[], told: Told): readonly Handler[] {
    return program.map((handler): Handler => {
        const meta = handler.meta();
        if (!(meta.acts || meta.confirms || meta.plans)) {
            return handler;
        }

        // invariant: even a failed act may have changed the fleet. A plan or a read never wakes it.
        return {
            invoke: async (context, raw, each) => {
                if (isPlanning(context)) {
                    return await handler.invoke(context, raw, each);
                }
                const ended = told.acting(meta.name);
                let settled: Promise<void> | undefined;
                try {
                    const answer = await handler.invoke(
                        withBegins(context, begun(told)),
                        raw,
                        each,
                    );
                    settled = told.settle?.(meta, raw);
                    await settled;
                    return answer;
                } finally {
                    settled ??= told.settle?.(meta, raw);
                    ended(settled !== undefined);
                    told.wake(endTold(meta, raw));
                    await told.seen?.(meta.name);
                }
            },
            meta: () => meta,
        };
    });
}
