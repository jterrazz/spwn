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

// invariant: every read of a page tells the beats which machine a window watches, before it is answered; the read
// itself is answered as it was.
export function watching(program: readonly Handler[], beats: Beats): readonly Handler[] {
    return program.map((handler): Handler => {
        if (handler.meta().name !== pageOf.name) {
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
