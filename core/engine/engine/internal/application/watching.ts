import { isPlanning } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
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

// invariant: a page read tells the beats which machine is visible before the page is answered.
export function watching(
    program: readonly Handler[],
    beats: Beats,
    wake?: () => void,
): readonly Handler[] {
    return program.map((handler): Handler => {
        const meta = handler.meta();

        // invariant: even a failed act may have changed the fleet. A plan or a read never wakes it.
        if (wake !== undefined && (meta.acts || meta.confirms || meta.plans)) {
            return {
                invoke: async (context, raw, each) => {
                    try {
                        return await handler.invoke(context, raw, each);
                    } finally {
                        if (!isPlanning(context)) {
                            wake();
                        }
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
