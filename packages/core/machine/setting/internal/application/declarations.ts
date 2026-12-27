import type { Context } from '../../../../kernel/confirmation/context.ts';
import { storeFailed } from '../../contract/errors.ts';
import type { Shelf } from './gateway/contract.ts';

// invariant: one read sees one set of plugin declarations and opens each followed file at most once.
export async function declarations(
    context: Context,
    {
        shelf,
        effects,
        wanted,
    }: {
        readonly shelf: Shelf;
        readonly effects: readonly string[];
        readonly wanted: (context: Context, machine: string) => Promise<string>;
    },
    only: string,
) {
    try {
        const view = (await shelf.snapshot?.(context)) ?? shelf;
        const names = only === '' ? ((await view.names?.()) ?? []) : [];
        const list = only === '' ? [...new Set([...names, ...effects])].toSorted() : [only];
        const files = new Map<string, Promise<string>>();
        const followed = async (at: Context, machine: string) => {
            const file = files.get(machine) ?? wanted(at, machine);
            files.set(machine, file);
            return await file;
        };
        const { unread = [] } = view;
        const lacking = only === '' && unread.length > 0 ? { unread } : {};
        return { list, view, followed, lacking };
    } catch (error) {
        throw storeFailed.because(only || 'settings', error);
    }
}
