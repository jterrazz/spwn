import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { served } from './post.ts';
import type { Tile } from './post.ts';
import { capitalised } from './said.ts';

// invariant: a read that failed keeps the engine's words, and one that has not come says so.
export const tileOf = <T>(read: Read<Served<T>>, drawn: (value: T | undefined) => Tile): Tile =>
    read.kind === 'unread'
        ? { measured: false, said: capitalised(read.said).replace(/\.?$/u, '.') }
        : drawn(served(read));
