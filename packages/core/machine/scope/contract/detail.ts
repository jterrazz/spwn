import type { scopes } from './scope.ts';

type Now = {
    readonly doubted: boolean;
    readonly guarded: boolean;
    readonly scope: (typeof scopes)[number];
};

// value: what the details of a machine say it was given: nothing of one that only looks.
type Told = {
    readonly protected?: boolean;
    readonly scope?: 'unknown' | Exclude<Now['scope'], 'machines:view'>;
};

// invariant: what cannot be told is said so, never as a machine that was given nothing.
export async function toldOf(read: Promise<Now | undefined> | undefined): Promise<Told> {
    try {
        const now = await read;
        if (now === undefined) {
            return {};
        }
        const { doubted, guarded, scope } = now;
        return {
            ...(doubted ? { scope: 'unknown' } : scope === 'machines:view' ? {} : { scope }),
            ...(guarded ? { protected: true } : {}),
        };
    } catch {
        return { scope: 'unknown' };
    }
}
