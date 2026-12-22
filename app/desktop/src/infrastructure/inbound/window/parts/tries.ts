import { createContext } from 'react';

// value: a try to reach a Mac that is away: running, or when it last got no answer.
export type Tried = { readonly failed?: number; readonly trying: boolean };

export type Tries = Readonly<Record<string, Tried>>;

// value: the tries of this window by device, whichever button began them.
export const TriesGiven = createContext<Tries>({});
