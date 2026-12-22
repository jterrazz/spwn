import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { served } from './post.ts';
import type { Tile } from './post.ts';
import { capitalised } from './said.ts';

// invariant: what an older Spwn does not give is said once, with what to do, and never on a tile of its own.
export function olderLine(lacks: {
    readonly checks: boolean;
    readonly memory: boolean;
    readonly rules: boolean;
}): string | undefined {
    const names = [
        ...(lacks.checks ? ['check results'] : []),
        ...(lacks.rules ? ['rules'] : []),
        ...(lacks.memory ? ['free memory'] : []),
    ];
    if (names.length === 0) {
        return undefined;
    }
    const listed =
        names.length < 2
            ? names.join('')
            : `${names.slice(0, -1).join(', ')} or ${names.at(-1) ?? ''}`;
    return `This Spwn is older: it does not give ${listed}. Install the latest Spwn to see them.`;
}

// invariant: a read that failed keeps the engine's words, and one that has not come says so.
export const tileOf = <T>(read: Read<Served<T>>, drawn: (value: T | undefined) => Tile): Tile =>
    read.kind === 'unread'
        ? { measured: false, said: capitalised(read.said).replace(/\.?$/u, '.') }
        : drawn(served(read));
