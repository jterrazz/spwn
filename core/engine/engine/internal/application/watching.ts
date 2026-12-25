import { asksFor, isPlanning } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Meta } from '../../../../kernel/call/meta.ts';
import { withBegins } from '../../../../kernel/confirmation/doing.ts';
import type { Begins } from '../../../../kernel/confirmation/doing.ts';
import { page as pageOf } from '../../../navigation/contract/navigation.ts';
import type { Beats } from './beats.ts';

function asked(raw: string): { readonly page: string; readonly scope: string } {
    try {
        const said: unknown = JSON.parse(raw);
        if (typeof said !== 'object' || said === null) {
            return { page: '', scope: '' };
        }
        return {
            page: 'page' in said && typeof said.page === 'string' ? said.page : '',
            scope: 'scope' in said && typeof said.scope === 'string' ? said.scope : '',
        };
    } catch {
        return { page: '', scope: '' };
    }
}

// value: whether the process that serves this call tells its end itself, as it does for an act that asks the yes.
function endTold(meta: Meta, raw: string): boolean {
    try {
        return meta.confirms && asksFor(meta, raw);
    } catch {
        return false;
    }
}

// value: says that an act begins, and answers what says that it ended.
export type Acting = (act: string) => () => void;

// value: what every act tells: that it begins, that it ended; then that the needs are to be
// read again, whether or not the process tells its end itself.
export type Told = {
    readonly acting: Acting;
    readonly wake: (told: boolean) => void;
};

// invariant: an act the engine does by itself, in a beat, tells what an act somebody called does.
export function begun({ acting, wake }: Told): Begins {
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

// invariant: a page read tells the beats which machine is visible before the page is answered.
export function watching(
    program: readonly Handler[],
    beats: Beats,
    told?: Told,
): readonly Handler[] {
    return program.map((handler): Handler => {
        const meta = handler.meta();

        // invariant: even a failed act may have changed the fleet. A plan or a read never wakes it.
        if (told !== undefined && (meta.acts || meta.confirms || meta.plans)) {
            return {
                invoke: async (context, raw, each) => {
                    if (isPlanning(context)) {
                        return await handler.invoke(context, raw, each);
                    }
                    const ended = told.acting(meta.name);
                    try {
                        return await handler.invoke(withBegins(context, begun(told)), raw, each);
                    } finally {
                        ended();
                        told.wake(endTold(meta, raw));
                    }
                },
                meta: () => meta,
            };
        }
        if (meta.name !== pageOf.name) {
            return handler;
        }
        return {
            invoke: async (context, raw, each) => {
                const { page, scope } = asked(raw);
                beats.seen(page, scope);
                return await handler.invoke(context, raw, each);
            },
            meta: () => handler.meta(),
        };
    });
}
