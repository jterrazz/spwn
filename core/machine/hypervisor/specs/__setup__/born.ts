import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Held } from './held.ts';

// value: the name a guest gone from its name stands under now, by the mark its identity begins with, as the folders of
// Tart tell it.
export function bornBy(guests: ReadonlyMap<string, Held>) {
    return async (_context: Context, name: string, kept: string): Promise<string> => {
        if (guests.has(name)) {
            throw new Error(`The folder of ${name} is still there.`);
        }
        const [mark = ''] = kept.split('/');
        const now = [...guests].find(([, one]) => mark !== '' && one.identity.startsWith(mark));
        return await Promise.resolve(now?.[0] ?? '');
    };
}
