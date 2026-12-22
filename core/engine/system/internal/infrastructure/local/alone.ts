import type { Described } from '../../../contract/kernel.ts';

export const noFolder = 'is a link, or no folder';

// value: the one sentence of a refused folder, for the engine and for a reader with none.
export function unowned(path: string, what: string): string {
    return `${path} ${what}: the engine works in a folder of yours alone, at mode 0700`;
}

// value: what keeps a folder from being its user's alone, its owner first, then its mode; nothing when it is.
export function fault(stat: Pick<Described, 'mode' | 'uid'>, user: number): string | undefined {
    if (stat.uid !== user) {
        return `is owned by user ${String(stat.uid)}`;
    }
    const mode = stat.mode % 0o1000;
    if (mode === 0o700) {
        return undefined;
    }
    const written = mode.toString(8).padStart(4, '0');
    return mode % 0o100 === 0 ? `is at mode ${written}` : `is open to others, mode ${written}`;
}
